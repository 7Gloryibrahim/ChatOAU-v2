import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Loader2 } from 'lucide-react';
import {
  ALERT_LEVEL_OPTIONS,
  getMyAlertSubscription,
  subscribeToOauAlerts,
  unsubscribeFromOauAlerts,
  type AlertLevel,
  type AlertSubscriberRecord,
} from '../services/subscriberStorage';
import type { UserProfile } from '../types';

interface OauUpdatesCardProps {
  userProfile: UserProfile;
  onSubscriptionChanged?: () => void;
}

export default function OauUpdatesCard({
  userProfile,
  onSubscriptionChanged,
}: OauUpdatesCardProps) {
  const [subscription, setSubscription] = useState<AlertSubscriberRecord | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<AlertLevel>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getMyAlertSubscription(userProfile.uid)
      .then((sub) => {
        if (!active) return;
        setSubscription(sub);
        setSelectedLevel(sub?.level ?? '');
      })
      .catch(() => {
        // Keep card graceful if offline briefly
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userProfile.uid]);

  const handleSubscribe = async () => {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const displayName =
        userProfile.preferredCallName ||
        `${userProfile.firstName} ${userProfile.lastName}`.trim() ||
        'Great Ife Student';
      const saved = await subscribeToOauAlerts({
        uid: userProfile.uid,
        email: userProfile.email,
        displayName,
        level: selectedLevel,
      });
      setSubscription(saved);
      setEditing(false);
      setFeedback('Subscribed! We’ll notify you about major OAU updates.');
      onSubscriptionChanged?.();
    } catch {
      setError('Could not save your subscription right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleUnsubscribe = async () => {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await unsubscribeFromOauAlerts(userProfile.uid);
      setSubscription(null);
      setEditing(false);
      setFeedback('You have unsubscribed from OAU Updates.');
      onSubscriptionChanged?.();
    } catch {
      setError('Could not unsubscribe right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return null;
  }

  if (subscription && !editing) {
    return (
      <section className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#0F2942] dark:text-white">
              Subscribed to Free OAU Updates
            </p>
            <p className="text-[11px] text-[#4B5563] dark:text-slate-300 truncate">
              {subscription.email}
              {subscription.level ? ` · ${subscription.level}` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedLevel(subscription.level);
              setEditing(true);
              setFeedback(null);
            }}
            className="min-h-[34px] px-3 rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0F2942] dark:text-slate-200 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 cursor-pointer"
          >
            Edit Level
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleUnsubscribe()}
            className="min-h-[34px] px-3 rounded-lg text-xs font-medium text-[#6B7280] dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-50 cursor-pointer"
          >
            Unsubscribe
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/12 dark:border-slate-800 p-4 shadow-xs space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#0F2942]/8 dark:bg-amber-400/15 text-[#0F2942] dark:text-amber-300 flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[#0F2942] dark:text-white">
              Free OAU Updates &amp; Alerts
            </p>
            <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
              Get resumption dates, Registrar memos, deadlines, and ChatOAU news—always free.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Select your level"
            value={selectedLevel}
            onChange={(e) => setSelectedLevel(e.target.value as AlertLevel)}
            className="min-h-[38px] rounded-xl border border-[#0F2942]/15 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800 px-3 text-xs font-medium text-[#0F2942] dark:text-slate-100"
          >
            <option value="">Any level</option>
            {ALERT_LEVEL_OPTIONS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSubscribe()}
            className="min-h-[38px] px-4 rounded-xl bg-[#008751] text-white text-xs font-semibold hover:bg-[#007043] disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bell className="w-3.5 h-3.5" />}
            {subscription ? 'Save Level' : 'Subscribe Free'}
          </button>

          {editing && (
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="min-h-[38px] px-3 rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-xs font-medium text-[#6B7280] dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{feedback}</p>
      )}
      {error && (
        <p className="text-xs font-medium text-red-700 dark:text-red-300">{error}</p>
      )}
    </section>
  );
}
