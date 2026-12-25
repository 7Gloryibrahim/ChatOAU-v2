export type NotifyEventKind = 'new_partner_request' | 'new_campus_post' | 'expiring_digest';

export interface NotifyEmailInput {
  kind?: string;
  subject?: string;
  summary?: string;
}

const VALID_KINDS = new Set<string>([
  'new_partner_request',
  'new_campus_post',
  'expiring_digest',
]);

const ADMIN_DEFAULT_EMAIL = 'ibrahimglory14@gmail.com';
const NOTIFY_WINDOW_MS = 60_000;
const NOTIFY_MAX_PER_WINDOW = 8;
const notifyRateBuckets = new Map<string, number[]>();

function isRateLimited(clientKey: string): boolean {
  const key = clientKey.slice(0, 80) || 'default';
  const now = Date.now();
  const prev = notifyRateBuckets.get(key) ?? [];
  const recent = prev.filter((ts) => now - ts < NOTIFY_WINDOW_MS);
  if (recent.length >= NOTIFY_MAX_PER_WINDOW) {
    notifyRateBuckets.set(key, recent);
    return true;
  }
  recent.push(now);
  if (notifyRateBuckets.size > 400) {
    const oldest = notifyRateBuckets.keys().next().value;
    if (oldest !== undefined) notifyRateBuckets.delete(oldest);
  }
  notifyRateBuckets.set(key, recent);
  return false;
}

export function getPublicNotifyConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  return {
    emailAlertsReady: Boolean(apiKey),
    provider: apiKey ? 'resend' : null,
  };
}

export async function handleSendAdminNotification(
  input: NotifyEmailInput,
  clientKey = 'default',
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (isRateLimited(clientKey)) {
    return {
      status: 429,
      body: { ok: false, error: 'Too many alert requests. Please wait a minute.' },
    };
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return {
      status: 503,
      body: {
        ok: false,
        configured: false,
        error: 'Email alerts are not connected yet. Add RESEND_API_KEY in your environment variables to receive automatic emails.',
      },
    };
  }

  const kind = typeof input.kind === 'string' && VALID_KINDS.has(input.kind) ? input.kind : '';
  if (!kind) {
    return { status: 400, body: { ok: false, error: 'Invalid notification type.' } };
  }

  const cleanSubject = typeof input.subject === 'string'
    ? input.subject.replace(/[\r\n]+/g, ' ').trim().slice(0, 140)
    : '';
  const cleanSummary = typeof input.summary === 'string'
    ? input.summary.trim().slice(0, 1500)
    : '';

  if (cleanSubject.length < 3 || cleanSummary.length < 5) {
    return { status: 400, body: { ok: false, error: 'Notification subject and summary are required.' } };
  }

  const toEmail = process.env.ADMIN_ALERT_EMAIL?.trim() || ADMIN_DEFAULT_EMAIL;
  const fromEmail = process.env.NOTIFY_FROM_EMAIL?.trim() || 'ChatOAU Alerts <onboarding@resend.dev>';

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject: `[ChatOAU] ${cleanSubject}`,
        text: `${cleanSummary}\n\n—\nSent automatically by ChatOAU (${kind}).`,
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return {
        status: 502,
        body: {
          ok: false,
          error: errText ? 'Email provider rejected the alert. Check NOTIFY_FROM_EMAIL and RESEND_API_KEY.' : 'Failed to send email alert.',
        },
      };
    }

    return { status: 200, body: { ok: true, sent: true } };
  } catch {
    return { status: 502, body: { ok: false, error: 'Network error reaching email provider.' } };
  }
}
