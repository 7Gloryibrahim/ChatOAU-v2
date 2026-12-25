import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as webpushNs from 'web-push';

const webpush = (
  'default' in webpushNs && (webpushNs as { default?: typeof webpushNs }).default
    ? (webpushNs as unknown as { default: typeof webpushNs }).default
    : webpushNs
) as typeof webpushNs;

function loadFirebaseWebApiKey(): string {
  const fromEnv = process.env.FIREBASE_WEB_API_KEY?.trim();
  if (fromEnv) return fromEnv;
  try {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const cfgPath = path.resolve(dir, '../firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return parsed.apiKey?.trim() || '';
  } catch {
    return '';
  }
}

const ADMIN_EMAIL = 'ibrahimglory14@gmail.com';
const PUSH_WINDOW_MS = 60_000;
const PUSH_MAX_PER_WINDOW = 10;
const rateBuckets = new Map<string, number[]>();

export interface PushSubInput {
  endpoint?: unknown;
  keys?: {
    p256dh?: unknown;
    auth?: unknown;
  };
}

export interface PushRequestBody {
  action?: string;
  subscription?: PushSubInput;
  subscriptions?: PushSubInput[];
  title?: string;
  body?: string;
  url?: string;
}

interface ValidSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

function isRateLimited(clientKey: string): boolean {
  const key = clientKey.slice(0, 80) || 'default';
  const now = Date.now();
  const prev = rateBuckets.get(key) ?? [];
  const recent = prev.filter((ts) => now - ts < PUSH_WINDOW_MS);
  if (recent.length >= PUSH_MAX_PER_WINDOW) {
    rateBuckets.set(key, recent);
    return true;
  }
  recent.push(now);
  if (rateBuckets.size > 400) {
    const oldest = rateBuckets.keys().next().value;
    if (oldest !== undefined) rateBuckets.delete(oldest);
  }
  rateBuckets.set(key, recent);
  return false;
}

function getVapidConfig() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || '';
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || '';
  const subject = process.env.VAPID_SUBJECT?.trim() || `mailto:${ADMIN_EMAIL}`;
  return {
    configured: Boolean(publicKey && privateKey),
    publicKey,
    privateKey,
    subject,
  };
}

export function getPublicPushConfig() {
  const cfg = getVapidConfig();
  return {
    pushReady: cfg.configured,
    publicKey: cfg.configured ? cfg.publicKey : null,
  };
}

function isAllowedPushHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'fcm.googleapis.com' ||
    host === 'android.googleapis.com' ||
    host === 'updates.push.services.mozilla.com' ||
    host === 'push.services.mozilla.com' ||
    host === 'web.push.apple.com' ||
    host === 'notify.windows.com'
  ) {
    return true;
  }
  return (
    host.endsWith('.push.apple.com') ||
    host.endsWith('.notify.windows.com') ||
    host.endsWith('.push.services.mozilla.com') ||
    host.endsWith('.fcm.googleapis.com')
  );
}

function parseSubscription(raw: PushSubInput | undefined): ValidSubscription | null {
  if (!raw || typeof raw !== 'object') return null;
  const endpoint = typeof raw.endpoint === 'string' ? raw.endpoint.trim() : '';
  const p256dh = typeof raw.keys?.p256dh === 'string' ? raw.keys.p256dh.trim() : '';
  const auth = typeof raw.keys?.auth === 'string' ? raw.keys.auth.trim() : '';

  if (endpoint.length < 10 || endpoint.length > 1200) return null;
  if (p256dh.length < 10 || p256dh.length > 300) return null;
  if (auth.length < 8 || auth.length > 150) return null;

  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return null;
    if (!isAllowedPushHost(parsed.hostname)) return null;
  } catch {
    return null;
  }

  return { endpoint, keys: { p256dh, auth } };
}

function safeRelativePath(raw: unknown): string {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  return trimmed.slice(0, 200);
}

async function verifyFirebaseIdToken(authHeader?: string): Promise<VerifiedFirebaseUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;

  const apiKey = loadFirebaseWebApiKey();
  if (!apiKey) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || !user?.email) return null;
    return {
      uid: user.localId,
      email: user.email,
      emailVerified: Boolean(user.emailVerified),
    };
  } catch {
    return null;
  }
}

export async function handlePushRequest(
  body: PushRequestBody,
  authHeader: string | undefined,
  clientKey = 'default',
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (isRateLimited(clientKey)) {
    return {
      status: 429,
      body: { ok: false, error: 'Too many push requests. Please wait a minute.' },
    };
  }

  const cfg = getVapidConfig();
  if (!cfg.configured) {
    return {
      status: 503,
      body: {
        ok: false,
        configured: false,
        error: 'Phone push is not connected yet. Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in your environment variables.',
      },
    };
  }

  const user = await verifyFirebaseIdToken(authHeader);
  if (!user || !user.emailVerified) {
    return {
      status: 401,
      body: { ok: false, error: 'Please sign in with a verified account to send push notifications.' },
    };
  }

  webpush.setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);

  const action = typeof body.action === 'string' ? body.action : '';

  if (action === 'test') {
    const sub = parseSubscription(body.subscription);
    if (!sub) {
      return { status: 400, body: { ok: false, error: 'Invalid device push subscription.' } };
    }
    const payload = JSON.stringify({
      title: 'ChatOAU Phone Push Works!',
      body: 'Even when ChatOAU is closed, campus alerts and updates can reach this device.',
      url: '/',
      tag: 'chatoau-push-test',
    });
    try {
      await webpush.sendNotification(sub, payload, { TTL: 300 });
      return { status: 200, body: { ok: true, sent: 1 } };
    } catch (err) {
      const statusCode = (err as { statusCode?: number })?.statusCode;
      return {
        status: statusCode === 410 || statusCode === 404 ? 410 : 502,
        body: {
          ok: false,
          expired: statusCode === 410 || statusCode === 404,
          error:
            statusCode === 410 || statusCode === 404
              ? 'This device subscription expired. Turn Phone Push off and back on.'
              : 'Push provider rejected the test alert. Verify your VAPID keys.',
        },
      };
    }
  }

  if (action === 'broadcast') {
    if (user.email.toLowerCase() !== ADMIN_EMAIL) {
      return { status: 403, body: { ok: false, error: 'Only the ChatOAU admin can broadcast push alerts.' } };
    }

    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 90) : '';
    const message = typeof body.body === 'string' ? body.body.trim().slice(0, 240) : '';
    const url = safeRelativePath(body.url);
    if (title.length < 3 || message.length < 5) {
      return { status: 400, body: { ok: false, error: 'Enter both a short title and message.' } };
    }

    const rawSubs = Array.isArray(body.subscriptions) ? body.subscriptions.slice(0, 500) : [];
    const validSubs = rawSubs.map(parseSubscription).filter((s): s is ValidSubscription => Boolean(s));
    if (validSubs.length === 0) {
      return { status: 400, body: { ok: false, error: 'No subscribed devices found yet.' } };
    }

    const payload = JSON.stringify({
      title,
      body: message,
      url,
      tag: `chatoau-broadcast-${Date.now()}`,
    });

    let sent = 0;
    let failed = 0;
    const expiredEndpoints: string[] = [];

    const results = await Promise.allSettled(
      validSubs.map((sub) => webpush.sendNotification(sub, payload, { TTL: 3600 })),
    );
    results.forEach((res, idx) => {
      if (res.status === 'fulfilled') {
        sent += 1;
      } else {
        failed += 1;
        const code = (res.reason as { statusCode?: number })?.statusCode;
        if (code === 404 || code === 410) {
          expiredEndpoints.push(validSubs[idx].endpoint);
        }
      }
    });

    return {
      status: 200,
      body: { ok: true, sent, failed, expiredEndpoints },
    };
  }

  return { status: 400, body: { ok: false, error: 'Unsupported push action.' } };
}
