import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

export const ALERT_LEVEL_OPTIONS = [
  'Prospective',
  '100L',
  '200L',
  '300L',
  '400L',
  '500L',
  '600L',
  'Postgrad',
] as const;

export type AlertLevel = '' | (typeof ALERT_LEVEL_OPTIONS)[number];

export interface AlertSubscriberRecord {
  id: string;
  ownerId: string;
  email: string;
  displayName: string;
  level: AlertLevel;
  active: boolean;
  createdAtLabel: string;
}

export interface AdminGrowthStats {
  totalUsers: number;
  totalSubscribers: number;
  activePartners: number;
  pendingRequests: number;
}

function formatTimestamp(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toLocaleDateString('en-NG', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return 'Just now';
}

function sanitizeLevel(raw?: string | null): AlertLevel {
  if (!raw) return '';
  const match = ALERT_LEVEL_OPTIONS.find((opt) => opt === raw);
  return match ?? '';
}

function mapSubscriberDoc(id: string, data: Record<string, unknown>): AlertSubscriberRecord {
  return {
    id,
    ownerId: String(data.ownerId ?? id),
    email: String(data.email ?? ''),
    displayName: String(data.displayName ?? 'Great Ife Student'),
    level: sanitizeLevel(typeof data.level === 'string' ? data.level : ''),
    active: Boolean(data.active),
    createdAtLabel: formatTimestamp(data.createdAt),
  };
}

export async function getMyAlertSubscription(uid: string): Promise<AlertSubscriberRecord | null> {
  const path = `alertSubscribers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'alertSubscribers', uid));
    if (!snap.exists()) return null;
    const rec = mapSubscriberDoc(snap.id, snap.data());
    return rec.active ? rec : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function subscribeToOauAlerts(input: {
  uid: string;
  email: string;
  displayName: string;
  level: AlertLevel;
}): Promise<AlertSubscriberRecord> {
  const path = `alertSubscribers/${input.uid}`;
  const cleanEmail = (auth.currentUser?.email || input.email).trim().slice(0, 254);
  const cleanName = (input.displayName || 'Great Ife Student').trim().slice(0, 80) || 'Great Ife Student';
  const cleanLevel = sanitizeLevel(input.level);
  const ref = doc(db, 'alertSubscribers', input.uid);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        displayName: cleanName,
        level: cleanLevel,
        active: true,
        updatedAt: serverTimestamp(),
      });
      return {
        id: input.uid,
        ownerId: input.uid,
        email: String(existing.data().email ?? cleanEmail),
        displayName: cleanName,
        level: cleanLevel,
        active: true,
        createdAtLabel: formatTimestamp(existing.data().createdAt),
      };
    }

    await setDoc(ref, {
      id: input.uid,
      ownerId: input.uid,
      email: cleanEmail,
      displayName: cleanName,
      level: cleanLevel,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: input.uid,
      ownerId: input.uid,
      email: cleanEmail,
      displayName: cleanName,
      level: cleanLevel,
      active: true,
      createdAtLabel: 'Just now',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function unsubscribeFromOauAlerts(uid: string): Promise<void> {
  const path = `alertSubscribers/${uid}`;
  try {
    await deleteDoc(doc(db, 'alertSubscribers', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadAdminGrowthStats(): Promise<AdminGrowthStats> {
  try {
    const [usersSnap, subsSnap, partnersSnap, pendingSnap] = await Promise.all([
      getCountFromServer(collection(db, 'users')),
      getCountFromServer(collection(db, 'alertSubscribers')),
      getCountFromServer(query(collection(db, 'partnerListings'), where('active', '==', true))),
      getCountFromServer(query(collection(db, 'partnerRequests'), where('status', '==', 'pending'))),
    ]);

    return {
      totalUsers: usersSnap.data().count,
      totalSubscribers: subsSnap.data().count,
      activePartners: partnersSnap.data().count,
      pendingRequests: pendingSnap.data().count,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function loadAllAlertSubscribers(maxItems = 200): Promise<AlertSubscriberRecord[]> {
  const path = 'alertSubscribers';
  try {
    const q = query(
      collection(db, 'alertSubscribers'),
      orderBy('createdAt', 'desc'),
      limit(Math.min(Math.max(1, maxItems), 500)),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapSubscriberDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
