export type NotifyKind = 'new_partner_request' | 'new_campus_post' | 'expiring_digest';

export async function fetchNotifyStatus(): Promise<{ emailAlertsReady: boolean }> {
  try {
    const res = await fetch('/api/notify');
    if (!res.ok) return { emailAlertsReady: false };
    const data = (await res.json()) as { emailAlertsReady?: boolean };
    return { emailAlertsReady: Boolean(data.emailAlertsReady) };
  } catch {
    return { emailAlertsReady: false };
  }
}

export async function notifyAdminByEmail(input: {
  kind: NotifyKind;
  subject: string;
  summary: string;
}): Promise<{ ok: boolean; configured?: boolean; error?: string }> {
  try {
    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      configured?: boolean;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      configured: data.configured,
      error: data.error,
    };
  } catch {
    return { ok: false, error: 'Unable to reach notification service.' };
  }
}
