import { useCallback, useEffect, useState } from 'react';
import { Bell, Send } from 'lucide-react';
import {
  deletePushSubscriptionById,
  fetchPushServerConfig,
  loadAllPushSubscriptionsAdmin,
  sendAdminBroadcastPush,
  type StoredPushSubscription,
} from '../services/pushStorage';

export default function AdminPushCard() {
  const [pushReady, setPushReady] = useState(false);
  const [subs, setSubs] = useState<StoredPushSubscription[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('/');
  const [showComposer, setShowComposer] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [cfg, list] = await Promise.all([
      fetchPushServerConfig(),
      loadAllPushSubscriptionsAdmin().catch(() => [] as StoredPushSubscription[]),
    ]);
    setPushReady(cfg.pushReady);
    setSubs(list);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    if (title.trim().length < 3 || body.trim().length < 5) {
      setError('Enter a short title and message first.');
      return;
    }
    setSending(true);
    try {
      const res = await sendAdminBroadcastPush({
        title: title.trim(),
        body: body.trim(),
        url,
        subscriptions: subs,
      });
      if (!res.ok) {
        setError(res.error || 'Could not send push notification.');
        return;
      }
      if (res.expiredEndpoints && res.expiredEndpoints.length > 0) {
        const staleSet = new Set(res.expiredEndpoints);
        const staleIds = subs.filter((s) => staleSet.has(s.endpoint)).map((s) => s.id);
        await Promise.all(staleIds.map((id) => deletePushSubscriptionById(id)));
      }
      setNotice(
        `Sent to ${res.sent ?? 0} ${res.sent === 1 ? 'device' : 'devices'}${res.failed ? ` (${res.failed} expired/unreachable)` : ''}.`,
      );
      setTitle('');
      setBody('');
      await load();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#0F2942]/15 dark:border-slate-700 overflow-hidden">
      <div className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2 min-w-0">
          <Bell className="w-4 h-4 text-[#0F2942] dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#0F2942] dark:text-white">
              Phone Push Notifications{' '}
              <span
                className={`ml-1 text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                  pushReady
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-slate-100 text-[#4B5563] dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {pushReady ? 'Connected' : 'Not connected yet'}
              </span>
            </p>
            <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
              {pushReady
                ? `${subs.length} subscribed ${subs.length === 1 ? 'device' : 'devices'} can receive alerts even when ChatOAU is closed.`
                : 'Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in your environment variables to send closed-app phone alerts.'}
            </p>
          </div>
        </div>
        {pushReady && (
          <button
            type="button"
            onClick={() => {
              setShowComposer((v) => !v);
              setNotice(null);
              setError(null);
            }}
            className="min-h-[32px] px-3 rounded-lg bg-[#0F2942] text-white text-[11px] font-semibold hover:bg-[#193B5E] shrink-0 cursor-pointer inline-flex items-center gap-1.5"
          >
            <Send className="w-3 h-3" />
            {showComposer ? 'Close' : 'Send Campus Push'}
          </button>
        )}
      </div>

      {showComposer && pushReady && (
        <form
          onSubmit={(e) => void handleSend(e)}
          className="px-3.5 pb-3.5 pt-2.5 border-t border-[#0F2942]/10 dark:border-slate-800 space-y-2.5"
        >
          {notice && (
            <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg px-2.5 py-1.5">
              {notice}
            </p>
          )}
          {error && (
            <p className="text-[11px] font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-2.5 py-1.5">
              {error}
            </p>
          )}
          <div className="grid sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={90}
              placeholder="Title (e.g. OAU Resumption Update)"
              className="min-h-[36px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-xs text-[#0F2942] dark:text-white"
            />
            <select
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              aria-label="Destination page when tapped"
              className="min-h-[36px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-2.5 text-xs text-[#0F2942] dark:text-white"
            >
              <option value="/">Opens: Home Assistant</option>
              <option value="/academics">Opens: Academics &amp; Timetable</option>
              <option value="/directory">Opens: Directory &amp; Board</option>
              <option value="/fresher">Opens: Fresher&apos;s Guide</option>
              <option value="/map">Opens: Campus Map</option>
            </select>
          </div>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={240}
            rows={2}
            placeholder="Short message students will see on their lock screen..."
            className="w-full rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 py-2 text-xs text-[#0F2942] dark:text-white resize-none"
          />
          <button
            type="submit"
            disabled={sending || subs.length === 0}
            className="min-h-[34px] px-3.5 rounded-lg bg-[#008751] hover:bg-[#007043] text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            {sending ? 'Sending...' : `Send to ${subs.length} ${subs.length === 1 ? 'device' : 'devices'}`}
          </button>
        </form>
      )}
    </div>
  );
}
