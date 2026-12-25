import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Check,
  Clock,
  Copy,
  RefreshCw,
  Store,
  Users,
} from 'lucide-react';
import {
  loadAdminGrowthStats,
  loadAllAlertSubscribers,
  type AdminGrowthStats,
  type AlertSubscriberRecord,
} from '../services/subscriberStorage';

interface AdminGrowthPanelProps {
  refreshSignal?: number;
}

export default function AdminGrowthPanel({ refreshSignal = 0 }: AdminGrowthPanelProps) {
  const [stats, setStats] = useState<AdminGrowthStats | null>(null);
  const [subscribers, setSubscribers] = useState<AlertSubscriberRecord[]>([]);
  const [showSubscribers, setShowSubscribers] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedEmails, setCopiedEmails] = useState(false);

  const showSubscribersRef = useRef(false);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await loadAdminGrowthStats();
      setStats(next);
      if (showSubscribersRef.current) {
        const list = await loadAllAlertSubscribers(200);
        setSubscribers(list);
      }
    } catch {
      setError('Could not load live counts right now. Try refreshing.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    showSubscribersRef.current = showSubscribers;
  }, [showSubscribers]);

  useEffect(() => {
    void loadStats();
  }, [loadStats, refreshSignal]);

  const handleToggleSubscribers = async () => {
    const next = !showSubscribers;
    setShowSubscribers(next);
    if (next) {
      setLoading(true);
      setError(null);
      try {
        const list = await loadAllAlertSubscribers(200);
        setSubscribers(list);
      } catch {
        setError('Could not load subscriber list right now.');
      } finally {
        setLoading(false);
      }
    }
  };

  const handleCopyEmails = async () => {
    const emails = subscribers
      .map((s) => s.email.trim())
      .filter(Boolean)
      .join(', ');
    if (!emails) return;
    try {
      await navigator.clipboard.writeText(emails);
      setCopiedEmails(true);
      setTimeout(() => setCopiedEmails(false), 2000);
    } catch {
      setError('Could not copy emails automatically. Select them from the list below.');
    }
  };

  const statItems = [
    {
      label: 'Registered Students',
      value: stats ? stats.totalUsers.toLocaleString() : '—',
      icon: Users,
      accent: 'text-[#0F2942] dark:text-sky-300 bg-[#0F2942]/8 dark:bg-sky-950/50',
    },
    {
      label: 'Update Subscribers',
      value: stats ? stats.totalSubscribers.toLocaleString() : '—',
      icon: Bell,
      accent: 'text-[#008751] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50',
    },
    {
      label: 'Live Partners',
      value: stats ? stats.activePartners.toLocaleString() : '—',
      icon: Store,
      accent: 'text-[#926B09] dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50',
    },
    {
      label: 'Pending Requests',
      value: stats ? stats.pendingRequests.toLocaleString() : '—',
      icon: Clock,
      accent: 'text-[#4B5563] dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
    },
  ];

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/15 dark:border-slate-800 p-4 space-y-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#008751] shrink-0" />
          <div>
            <p className="text-xs font-bold text-[#0F2942] dark:text-white">
              Admin · Growth &amp; Usage Snapshot
            </p>
            <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
              Private live counts only visible to you.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleToggleSubscribers()}
            className="min-h-[34px] px-3 rounded-lg border border-[#0F2942]/15 dark:border-slate-700 text-xs font-semibold text-[#0F2942] dark:text-slate-200 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 cursor-pointer"
          >
            {showSubscribers ? 'Hide Subscribers' : 'View Subscribers'}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadStats()}
            className="min-h-[34px] px-3 rounded-lg bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {statItems.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="rounded-xl border border-[#0F2942]/10 dark:border-slate-800 bg-[#F8F8F6] dark:bg-slate-800/60 p-3 flex items-center gap-2.5"
            >
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.accent}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-lg font-bold leading-none text-[#0F2942] dark:text-white">
                  {item.value}
                </p>
                <p className="text-[11px] text-[#6B7280] dark:text-slate-400 mt-1 truncate">
                  {item.label}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {showSubscribers && (
        <div className="pt-2 border-t border-[#0F2942]/10 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#0F2942] dark:text-slate-200">
              Latest Update Subscribers ({subscribers.length})
            </p>
            {subscribers.length > 0 && (
              <button
                type="button"
                onClick={() => void handleCopyEmails()}
                className="min-h-[32px] px-3 rounded-lg bg-[#008751] text-white text-xs font-semibold hover:bg-[#007043] inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedEmails ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedEmails ? 'Copied All Emails' : 'Copy All Emails'}
              </button>
            )}
          </div>

          {subscribers.length === 0 ? (
            <p className="text-xs text-[#6B7280] dark:text-slate-400">
              No subscribers yet. Students can opt in using the Free OAU Updates card right below.
            </p>
          ) : (
            <div className="max-h-56 overflow-y-auto divide-y divide-[#0F2942]/8 dark:divide-slate-800 rounded-xl border border-[#0F2942]/10 dark:border-slate-800 bg-[#F8F8F6]/70 dark:bg-slate-800/40">
              {subscribers.map((sub) => (
                <div
                  key={sub.id}
                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0F2942] dark:text-white truncate">
                      {sub.displayName}
                      {sub.level ? (
                        <span className="ml-1.5 font-normal text-[#6B7280] dark:text-slate-400">
                          · {sub.level}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-[11px] text-[#4B5563] dark:text-slate-300 truncate">
                      {sub.email}
                    </p>
                  </div>
                  <span className="text-[11px] text-[#6B7280] dark:text-slate-400 shrink-0">
                    {sub.createdAtLabel}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
