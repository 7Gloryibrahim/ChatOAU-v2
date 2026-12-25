import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CalendarDays,
  CheckCheck,
  Gift,
  Megaphone,
  Store,
  X,
} from 'lucide-react';
import {
  getBrowserPermission,
  getClassReminderLead,
  hasFiredToday,
  isBrowserAlertsEnabled,
  loadReadNotifIds,
  markFiredToday,
  requestBrowserAlertPermission,
  saveReadNotifIds,
  setBrowserAlertsEnabled,
  setClassReminderLead,
  showBrowserNotification,
  type ReminderLeadMinutes,
} from '../services/browserNotify';
import {
  fetchPushServerConfig,
  getCurrentDevicePushSubscription,
  sendTestWebPush,
  subscribeDeviceForWebPush,
  supportsWebPush,
  unsubscribeDeviceFromWebPush,
} from '../services/pushStorage';
import {
  loadAllCampusPostsAdmin,
  loadMyCampusPosts,
} from '../services/campusBoardStorage';
import {
  loadAllPartnerRequests,
} from '../services/partnerStorage';
import {
  formatTime12h,
  getNextClassSummary,
  loadTimetableEntries,
  type TimetableEntry,
} from '../services/timetableStorage';
import type { MapNavigationRequest } from '../types';

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category: 'class' | 'admin' | 'board' | 'greeting';
  urgent?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

interface NotificationCenterProps {
  userUid: string;
  displayName: string;
  birthday?: string;
  isAdmin: boolean;
  adminExpiryCounts: {
    expired: number;
    expiring: number;
    names: string[];
  };
  onNavigatePath: (path: string) => void;
  onOpenMapRoute: (req: MapNavigationRequest) => void;
  compact?: boolean;
}

function getTodayMmDdLagos(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Lagos',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  return `${month}-${day}`;
}

export default function NotificationCenter({
  userUid,
  displayName,
  birthday,
  isAdmin,
  adminExpiryCounts,
  onNavigatePath,
  onOpenMapRoute,
  compact = false,
}: NotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserPermission(),
  );
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(() => isBrowserAlertsEnabled());
  const [leadMins, setLeadMins] = useState<ReminderLeadMinutes>(() => getClassReminderLead());
  const [readIds, setReadIds] = useState<Set<string>>(() => loadReadNotifIds());
  const [timetable, setTimetable] = useState<TimetableEntry[]>([]);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [pendingPostsAdminCount, setPendingPostsAdminCount] = useState(0);
  const [myBoardUpdates, setMyBoardUpdates] = useState<
    Array<{ id: string; title: string; status: 'pending' | 'approved' | 'rejected' }>
  >([]);
  const [tick, setTick] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pushReady, setPushReady] = useState(false);
  const [pushPublicKey, setPushPublicKey] = useState<string | null>(null);
  const [isPushSubscribed, setIsPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isIOS =
    typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true);

  const syncPushStatus = useCallback(async () => {
    const [cfg, existingSub] = await Promise.all([
      fetchPushServerConfig(),
      getCurrentDevicePushSubscription(),
    ]);
    setPushReady(cfg.pushReady);
    setPushPublicKey(cfg.publicKey);
    setIsPushSubscribed(Boolean(existingSub));
  }, []);

  const loadSources = useCallback(async () => {
    if (!userUid) return;
    try {
      const [tt, myPosts] = await Promise.all([
        loadTimetableEntries(userUid).catch(() => [] as TimetableEntry[]),
        loadMyCampusPosts(userUid).catch(() => []),
      ]);
      setTimetable(tt);
      setMyBoardUpdates(
        myPosts.slice(0, 6).map((p) => ({
          id: p.id,
          title: p.title,
          status: p.status,
        })),
      );
      if (isAdmin) {
        const [reqs, allPosts] = await Promise.all([
          loadAllPartnerRequests().catch(() => []),
          loadAllCampusPostsAdmin().catch(() => []),
        ]);
        setPendingRequestsCount(reqs.filter((r) => r.status === 'pending').length);
        setPendingPostsAdminCount(allPosts.filter((p) => p.status === 'pending').length);
      }
    } catch {
      // Keep bell non-intrusive on transient errors
    }
  }, [isAdmin, userUid]);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  // Refresh time-sensitive class reminders every 30s and reload cloud sources every 5m
  useEffect(() => {
    const fast = window.setInterval(() => setTick((t) => t + 1), 30_000);
    const slow = window.setInterval(() => void loadSources(), 5 * 60_000);
    return () => {
      window.clearInterval(fast);
      window.clearInterval(slow);
    };
  }, [loadSources]);

  // Refresh immediately when opening the bell panel
  useEffect(() => {
    if (open) {
      setPermission(getBrowserPermission());
      setAlertsEnabled(isBrowserAlertsEnabled());
      void loadSources();
      void syncPushStatus();
    }
  }, [loadSources, open, syncPushStatus]);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const items = useMemo<NotificationItem[]>(() => {
    void tick;
    const list: NotificationItem[] = [];
    const todayKey = getTodayMmDdLagos();

    // 1. Admin alerts (highest priority)
    if (isAdmin) {
      const expiryTotal = adminExpiryCounts.expired + adminExpiryCounts.expiring;
      if (expiryTotal > 0) {
        list.push({
          id: `admin-expiry-${todayKey}-${adminExpiryCounts.expired}-${adminExpiryCounts.expiring}`,
          title:
            adminExpiryCounts.expired > 0
              ? `${adminExpiryCounts.expired} expired · ${adminExpiryCounts.expiring} ending soon`
              : `${adminExpiryCounts.expiring} partner ${adminExpiryCounts.expiring === 1 ? 'deal' : 'deals'} ending soon`,
          body:
            adminExpiryCounts.names.length > 0
              ? `Check: ${adminExpiryCounts.names.slice(0, 3).join(', ')}${adminExpiryCounts.names.length > 3 ? '…' : ''}`
              : 'Review renewals or cancel expired listings in Directory.',
          category: 'admin',
          urgent: adminExpiryCounts.expired > 0,
          actionLabel: 'Review Deals',
          onAction: () => {
            setOpen(false);
            onNavigatePath('/directory?panel=expiring');
          },
        });
      }
      if (pendingRequestsCount > 0) {
        list.push({
          id: `admin-partner-reqs-${todayKey}-${pendingRequestsCount}`,
          title: `${pendingRequestsCount} new business listing ${pendingRequestsCount === 1 ? 'request' : 'requests'}`,
          body: 'Waiting for your review and approval in the Directory admin panel.',
          category: 'admin',
          urgent: true,
          actionLabel: 'Open Requests',
          onAction: () => {
            setOpen(false);
            onNavigatePath('/directory?panel=admin');
          },
        });
      }
      if (pendingPostsAdminCount > 0) {
        list.push({
          id: `admin-board-posts-${todayKey}-${pendingPostsAdminCount}`,
          title: `${pendingPostsAdminCount} campus board ${pendingPostsAdminCount === 1 ? 'post' : 'posts'} waiting`,
          body: 'Approve or decline submitted Lost & Found / Roommate notices.',
          category: 'admin',
          urgent: false,
          actionLabel: 'Moderate Board',
          onAction: () => {
            setOpen(false);
            onNavigatePath('/directory#campus-board');
          },
        });
      }
    }

    // 2. Class timetable reminders (ongoing or upcoming today)
    if (timetable.length > 0) {
      const summary = getNextClassSummary(timetable);
      if (summary.ongoing) {
        const cls = summary.ongoing;
        list.push({
          id: `class-live-${todayKey}-${cls.id}`,
          title: `${cls.courseCode} is happening now`,
          body: `${formatTime12h(cls.startTime)}–${formatTime12h(cls.endTime)} · ${cls.venue}`,
          category: 'class',
          urgent: true,
          actionLabel: cls.campusLocationId ? 'Directions' : 'Timetable',
          onAction: () => {
            setOpen(false);
            if (cls.campusLocationId) {
              onOpenMapRoute({ toId: cls.campusLocationId, useGpsOrigin: true });
            } else {
              onNavigatePath('/academics');
            }
          },
        });
      } else if (summary.upcoming && summary.isToday && summary.minutesUntil !== null) {
        const cls = summary.upcoming;
        const mins = summary.minutesUntil;
        const soon = mins <= leadMins;
        list.push({
          id: `class-upcoming-${todayKey}-${cls.id}-${soon ? 'soon' : 'today'}`,
          title: soon
            ? `${cls.courseCode} starts in ${Math.max(1, mins)} min`
            : `Next class today: ${cls.courseCode}`,
          body: `${formatTime12h(cls.startTime)} · ${cls.venue}`,
          category: 'class',
          urgent: soon,
          actionLabel: cls.campusLocationId ? 'Directions' : 'View',
          onAction: () => {
            setOpen(false);
            if (cls.campusLocationId) {
              onOpenMapRoute({ toId: cls.campusLocationId, useGpsOrigin: true });
            } else {
              onNavigatePath('/academics');
            }
          },
        });
      }
    }

    // 3. My Lost & Found / Roommate Board status updates
    for (const post of myBoardUpdates) {
      if (post.status === 'approved') {
        list.push({
          id: `board-approved-${post.id}`,
          title: 'Your campus notice is live',
          body: `"${post.title}" has been approved and is visible to students.`,
          category: 'board',
          actionLabel: 'View Board',
          onAction: () => {
            setOpen(false);
            onNavigatePath('/directory');
          },
        });
      } else if (post.status === 'rejected') {
        list.push({
          id: `board-rejected-${post.id}`,
          title: 'Campus notice not published',
          body: `"${post.title}" was declined during review.`,
          category: 'board',
          actionLabel: 'Check Board',
          onAction: () => {
            setOpen(false);
            onNavigatePath('/directory');
          },
        });
      } else if (post.status === 'pending') {
        list.push({
          id: `board-pending-${post.id}`,
          title: 'Campus notice awaiting review',
          body: `"${post.title}" will appear in the Directory once approved.`,
          category: 'board',
        });
      }
    }

    // 4. Birthday greeting notification
    if (birthday && birthday === todayKey) {
      list.push({
        id: `bday-${todayKey}`,
        title: `Happy Birthday, ${displayName}!`,
        body: 'Wishing you a joyful new year and great success at Great Ife.',
        category: 'greeting',
      });
    }

    return list;
  }, [
    adminExpiryCounts.expired,
    adminExpiryCounts.expiring,
    adminExpiryCounts.names,
    birthday,
    displayName,
    isAdmin,
    leadMins,
    myBoardUpdates,
    onNavigatePath,
    onOpenMapRoute,
    pendingPostsAdminCount,
    pendingRequestsCount,
    tick,
    timetable,
  ]);

  // Trigger real browser pop-up notifications when alerts are enabled (deduped per day)
  useEffect(() => {
    if (!alertsEnabled || getBrowserPermission() !== 'granted') return;

    // 1. Class starting within lead window
    if (timetable.length > 0) {
      const summary = getNextClassSummary(timetable);
      if (summary.upcoming && summary.isToday && summary.minutesUntil !== null) {
        const cls = summary.upcoming;
        if (summary.minutesUntil > 0 && summary.minutesUntil <= leadMins) {
          const dedupe = `class-${cls.id}-${cls.startTime}`;
          if (!hasFiredToday(dedupe)) {
            markFiredToday(dedupe);
            void showBrowserNotification({
              title: `${cls.courseCode} in ${summary.minutesUntil} min`,
              body: `${formatTime12h(cls.startTime)} · ${cls.venue}`,
              tag: dedupe,
            });
          }
        }
      }
    }

    // 2. Admin daily summary alerts
    if (isAdmin) {
      if (adminExpiryCounts.expired > 0 && !hasFiredToday('admin-expired-deals')) {
        markFiredToday('admin-expired-deals');
        void showBrowserNotification({
          title: `${adminExpiryCounts.expired} expired ChatOAU partner deal${adminExpiryCounts.expired === 1 ? '' : 's'}`,
          body: 'Open Directory to remind them to renew or cancel the listing.',
          tag: 'admin-expired-deals',
        });
      }
      if (pendingRequestsCount > 0 && !hasFiredToday(`admin-req-${pendingRequestsCount}`)) {
        markFiredToday(`admin-req-${pendingRequestsCount}`);
        void showBrowserNotification({
          title: `${pendingRequestsCount} pending business listing request${pendingRequestsCount === 1 ? '' : 's'}`,
          body: 'Review and approve new Campus Partner requests in Directory.',
          tag: 'admin-partner-reqs',
        });
      }
      if (pendingPostsAdminCount > 0 && !hasFiredToday(`admin-posts-${pendingPostsAdminCount}`)) {
        markFiredToday(`admin-posts-${pendingPostsAdminCount}`);
        void showBrowserNotification({
          title: `${pendingPostsAdminCount} campus board post${pendingPostsAdminCount === 1 ? '' : 's'} awaiting review`,
          body: 'Moderate Lost & Found and Roommate notices in Directory.',
          tag: 'admin-board-posts',
        });
      }
    }
  }, [
    adminExpiryCounts.expired,
    alertsEnabled,
    isAdmin,
    leadMins,
    pendingPostsAdminCount,
    pendingRequestsCount,
    tick,
    timetable,
  ]);

  const unreadCount = useMemo(
    () => items.filter((item) => !readIds.has(item.id)).length,
    [items, readIds],
  );
  const hasUrgentUnread = useMemo(
    () => items.some((item) => item.urgent && !readIds.has(item.id)),
    [items, readIds],
  );

  const markAllRead = () => {
    const next = new Set(readIds);
    for (const item of items) next.add(item.id);
    setReadIds(next);
    saveReadNotifIds(next);
  };

  const handleToggleBrowserAlerts = async () => {
    setFeedback(null);
    if (permission === 'unsupported') {
      setFeedback('This browser does not support pop-up notifications.');
      return;
    }
    if (permission === 'granted' && alertsEnabled) {
      setBrowserAlertsEnabled(false);
      setAlertsEnabled(false);
      if (isPushSubscribed) {
        setPushBusy(true);
        await unsubscribeDeviceFromWebPush(userUid);
        setIsPushSubscribed(false);
        setPushBusy(false);
      }
      setFeedback('Alerts turned off on this device.');
      return;
    }
    if (permission === 'denied') {
      setFeedback('Notifications are blocked in your browser site settings. Allow them there to turn alerts on.');
      return;
    }
    const result = await requestBrowserAlertPermission();
    setPermission(result);
    if (result === 'granted') {
      setBrowserAlertsEnabled(true);
      setAlertsEnabled(true);
      if (pushReady && pushPublicKey && supportsWebPush()) {
        setPushBusy(true);
        try {
          await subscribeDeviceForWebPush({
            uid: userUid,
            publicKey: pushPublicKey,
            leadMins,
            isAdminDevice: isAdmin,
          });
          setIsPushSubscribed(true);
          setFeedback('Phone Push is ON! This device can receive alerts even when ChatOAU is closed.');
        } catch {
          setFeedback('Open-app alerts are ON. Closed-app push could not register on this browser yet.');
        } finally {
          setPushBusy(false);
        }
      } else {
        setFeedback('Alerts turned on! Reminders pop up live while ChatOAU is open.');
        void showBrowserNotification({
          title: 'ChatOAU alerts are on',
          body: `We will remind you ${leadMins} min before classes and flag urgent updates.`,
          tag: 'chatoau-alerts-enabled',
        });
      }
    } else if (result === 'denied') {
      setFeedback('Permission was blocked. You can change it anytime in your browser settings.');
    }
  };

  const handleSendTest = async () => {
    setFeedback(null);
    if (isPushSubscribed && pushReady) {
      setPushBusy(true);
      try {
        const sub = await getCurrentDevicePushSubscription();
        if (sub) {
          const res = await sendTestWebPush(sub);
          if (res.ok) {
            setFeedback('Phone push test sent! It should pop up even if you lock or leave the app.');
            return;
          }
          if (res.expired) {
            await unsubscribeDeviceFromWebPush(userUid);
            setIsPushSubscribed(false);
          }
          setFeedback(res.error || 'Could not send phone push test.');
          return;
        }
      } finally {
        setPushBusy(false);
      }
    }
    const ok = await showBrowserNotification({
      title: 'ChatOAU Test Notification',
      body: `Looks good! Class reminders are set to ${leadMins} minutes before lecture.`,
      tag: 'chatoau-test',
    });
    setFeedback(
      ok
        ? 'Test notification sent!'
        : 'Could not display notification. Check that alerts are allowed in your browser.',
    );
  };

  const renderIcon = (cat: NotificationItem['category'], urgent?: boolean) => {
    if (cat === 'admin') {
      return urgent ? (
        <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
      ) : (
        <Store className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
      );
    }
    if (cat === 'class') {
      return <CalendarDays className="w-4 h-4 text-[#008751] dark:text-emerald-400 shrink-0 mt-0.5" />;
    }
    if (cat === 'greeting') {
      return <Gift className="w-4 h-4 text-[#C89B2B] dark:text-amber-400 shrink-0 mt-0.5" />;
    }
    return <Megaphone className="w-4 h-4 text-[#0F2942] dark:text-sky-400 shrink-0 mt-0.5" />;
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        title="Notifications & Reminders"
        className={`relative rounded-xl border border-[#0F2942]/15 dark:border-slate-700 text-[#0F2942] dark:text-slate-200 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 transition-colors flex items-center justify-center cursor-pointer ${
          compact ? 'min-h-[34px] min-w-[34px]' : 'min-h-[40px] min-w-[40px]'
        }`}
      >
        <Bell className={compact ? 'w-4 h-4' : 'w-[18px] h-[18px]'} />
        {unreadCount > 0 && (
          <span
            className={`absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-bold text-white inline-flex items-center justify-center tabular-nums shadow-xs ${
              hasUrgentUnread ? 'bg-red-600' : 'bg-[#C89B2B] text-[#0F2942]'
            }`}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications panel"
          className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-full sm:mt-2 w-[calc(100vw-24px)] sm:w-[360px] max-h-[80vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/15 dark:border-slate-700 shadow-2xl z-50 overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[#0F2942]/10 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0F2942] dark:text-white">
                Notifications
              </h3>
              <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
                Classes, board updates{isAdmin ? ' & admin alerts' : ''}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="min-h-[30px] px-2 rounded-lg text-[11px] font-semibold text-[#0F2942] dark:text-amber-300 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark read
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="min-h-[30px] min-w-[30px] rounded-lg text-[#6B7280] hover:bg-[#F8F8F6] dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Browser Alert Controls */}
          <div className="px-4 py-3 bg-[#F8F8F6] dark:bg-slate-950/60 border-b border-[#0F2942]/10 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0F2942] dark:text-white flex items-center gap-1.5">
                  {alertsEnabled ? (
                    <Bell className="w-3.5 h-3.5 text-[#008751] dark:text-emerald-400" />
                  ) : (
                    <BellOff className="w-3.5 h-3.5 text-[#6B7280]" />
                  )}
                  {isPushSubscribed ? 'Phone Push: On' : `Browser Alerts: ${alertsEnabled ? 'On' : permission === 'denied' ? 'Blocked' : 'Off'}`}
                </p>
                <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
                  {isPushSubscribed
                    ? 'Active even when ChatOAU is closed.'
                    : pushReady
                      ? 'Turn on to receive alerts even when ChatOAU is closed.'
                      : 'Pops up reminders while ChatOAU is open.'}
                </p>
              </div>
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => void handleToggleBrowserAlerts()}
                className={`min-h-[32px] px-3 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
                  alertsEnabled
                    ? 'border border-[#0F2942]/20 dark:border-slate-700 text-[#0F2942] dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800'
                    : 'bg-[#0F2942] text-white hover:bg-[#193B5E]'
                }`}
              >
                {pushBusy ? 'Saving...' : alertsEnabled ? 'Turn Off' : 'Turn On'}
              </button>
            </div>
            {isIOS && !isStandalone && (
              <p className="text-[10px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 rounded-lg px-2.5 py-1.5">
                On iPhone/iPad, tap <strong>Share → Add to Home Screen</strong> first so phone push alerts can arrive.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[11px] text-[#4B5563] dark:text-slate-300 flex items-center gap-1.5">
                <span>Remind before class:</span>
                <select
                  value={leadMins}
                  onChange={(e) => {
                    const next = Number(e.target.value) as ReminderLeadMinutes;
                    setLeadMins(next);
                    setClassReminderLead(next);
                  }}
                  className="rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-semibold text-[#0F2942] dark:text-slate-100"
                >
                  <option value={10}>10 min</option>
                  <option value={15}>15 min</option>
                  <option value={30}>30 min</option>
                </select>
              </label>
              {alertsEnabled && (
                <button
                  type="button"
                  onClick={() => void handleSendTest()}
                  className="text-[11px] font-semibold text-[#1E605A] dark:text-teal-300 hover:underline cursor-pointer"
                >
                  Send test
                </button>
              )}
            </div>

            {feedback && (
              <p className="text-[11px] text-[#0F2942] dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-lg px-2.5 py-1.5">
                {feedback}
              </p>
            )}
          </div>

          {/* Notification Items */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#0F2942]/8 dark:divide-slate-800">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center space-y-1.5">
                <Bell className="w-6 h-6 text-[#9CA3AF] mx-auto" />
                <p className="text-xs font-semibold text-[#0F2942] dark:text-slate-200">
                  You&apos;re all caught up
                </p>
                <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
                  Add classes in Academics to get live lecture reminders here.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const isRead = readIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    className={`px-4 py-3 flex items-start gap-2.5 ${
                      !isRead ? 'bg-amber-50/40 dark:bg-amber-950/15' : ''
                    }`}
                  >
                    {renderIcon(item.category, item.urgent)}
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-semibold text-[#0F2942] dark:text-white flex items-center gap-1.5">
                        {!isRead && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#C89B2B] shrink-0" />
                        )}
                        <span className="truncate">{item.title}</span>
                      </p>
                      <p className="text-[11px] text-[#4B5563] dark:text-slate-300 leading-snug">
                        {item.body}
                      </p>
                      {item.actionLabel && item.onAction && (
                        <button
                          type="button"
                          onClick={item.onAction}
                          className="text-[11px] font-semibold text-[#0F2942] dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          {item.actionLabel} →
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="px-4 py-2 border-t border-[#0F2942]/8 dark:border-slate-800 bg-[#F8F8F6] dark:bg-slate-950/60">
            <p className="text-[10px] text-[#6B7280] dark:text-slate-400 leading-snug">
              {isPushSubscribed
                ? 'Closed-app phone push is enabled for announcements & tests; automatic class timers still run while ChatOAU is open.'
                : pushReady
                  ? 'Turn On above to register this device for closed-app phone push notifications.'
                  : 'Reminders run live while ChatOAU is open. Add VAPID keys in hosting settings to enable closed-app phone push.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
