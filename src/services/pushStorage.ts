import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { ReminderLeadMinutes } from './browserNotify';

export interface StoredPushSubscription {
  id: string;
  ownerId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  leadMins: ReminderLeadMinutes;
  isAdminDevice: boolean;
  userAgent?: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function computeSubDocId(uid: string, endpoint: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(`${uid}:${endpoint}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 20);
    return `psub_${hex}`;
  }
  return `psub_${uid.slice(0, 12)}_${endpoint.length}`;
}

export function supportsWebPush(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function fetchPushServerConfig(): Promise<{
  pushReady: boolean;
  publicKey: string | null;
}> {
  try {
    const res = await fetch('/api/push');
    if (!res.ok) return { pushReady: false, publicKey: null };
    const data = (await res.json()) as { pushReady?: boolean; publicKey?: string | null };
    return {
      pushReady: Boolean(data.pushReady && data.publicKey),
      publicKey: data.publicKey ?? null,
    };
  } catch {
    return { pushReady: false, publicKey: null };
  }
}

export async function getCurrentDevicePushSubscription(): Promise<PushSubscription | null> {
  if (!supportsWebPush()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeDeviceForWebPush(input: {
  uid: string;
  publicKey: string;
  leadMins: ReminderLeadMinutes;
  isAdminDevice: boolean;
}): Promise<PushSubscription> {
  if (!supportsWebPush()) {
    throw new Error('This browser does not support closed-app push notifications.');
  }

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(input.publicKey),
    });
  }

  const json = sub.toJSON();
  const endpoint = json.endpoint ?? '';
  const p256dh = json.keys?.p256dh ?? '';
  const authKey = json.keys?.auth ?? '';
  if (!endpoint || !p256dh || !authKey) {
    throw new Error('Browser did not return valid push keys.');
  }

  const subId = await computeSubDocId(input.uid, endpoint);
  const path = `pushSubscriptions/${subId}`;
  try {
    await setDoc(doc(db, 'pushSubscriptions', subId), {
      id: subId,
      ownerId: input.uid,
      endpoint: endpoint.slice(0, 1200),
      p256dh: p256dh.slice(0, 300),
      auth: authKey.slice(0, 150),
      leadMins: input.leadMins,
      isAdminDevice: input.isAdminDevice,
      userAgent: (navigator.userAgent || '').slice(0, 160),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return sub;
}

export async function unsubscribeDeviceFromWebPush(uid: string): Promise<void> {
  const sub = await getCurrentDevicePushSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  try {
    await sub.unsubscribe();
  } catch {
    // Still attempt Firestore cleanup
  }
  const subId = await computeSubDocId(uid, endpoint);
  try {
    await deleteDoc(doc(db, 'pushSubscriptions', subId));
  } catch {
    // Ignore if already deleted
  }
}

export async function sendTestWebPush(
  sub: PushSubscription,
): Promise<{ ok: boolean; error?: string; expired?: boolean }> {
  const token = await auth.currentUser?.getIdToken().catch(() => '');
  if (!token) return { ok: false, error: 'Please sign in first.' };

  const json = sub.toJSON();
  try {
    const res = await fetch('/api/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action: 'test',
        subscription: {
          endpoint: json.endpoint,
          keys: json.keys,
        },
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      expired?: boolean;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      error: data.error,
      expired: data.expired,
    };
  } catch {
    return { ok: false, error: 'Could not reach push server.' };
  }
}

export async function loadAllPushSubscriptionsAdmin(): Promise<StoredPushSubscription[]> {
  const path = 'pushSubscriptions';
  try {
    const snap = await getDocs(collection(db, 'pushSubscriptions'));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const rawLead = Number(data.leadMins);
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        endpoint: String(data.endpoint ?? ''),
        p256dh: String(data.p256dh ?? ''),
        auth: String(data.auth ?? ''),
        leadMins: rawLead === 10 || rawLead === 30 ? rawLead : 15,
        isAdminDevice: Boolean(data.isAdminDevice),
        userAgent: typeof data.userAgent === 'string' ? data.userAgent : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendAdminBroadcastPush(input: {
  title: string;
  body: string;
  url?: string;
  subscriptions: StoredPushSubscription[];
}): Promise<{ ok: boolean; sent?: number; failed?: number; expiredEndpoints?: string[]; error?: string }> {
  const token = await auth.currentUser?.getIdToken().catch(() => '');
  if (!token) return { ok: false, error: 'Please sign in as admin first.' };

  try {
    const res = await fetch('/api/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action: 'broadcast',
        title: input.title,
        body: input.body,
        url: input.url || '/',
        subscriptions: input.subscriptions.map((s) => ({
          endpoint: s.endpoint,
          keys: { p256dh: s.p256dh, auth: s.auth },
        })),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      sent?: number;
      failed?: number;
      expiredEndpoints?: string[];
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      sent: data.sent,
      failed: data.failed,
      expiredEndpoints: data.expiredEndpoints,
      error: data.error,
    };
  } catch {
    return { ok: false, error: 'Could not reach push server.' };
  }
}

export async function deletePushSubscriptionById(subId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'pushSubscriptions', subId));
  } catch {
    // Best-effort cleanup of stale 410 subscriptions
  }
}
