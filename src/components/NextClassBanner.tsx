import { useEffect, useState } from 'react';
import { CalendarDays, MapPin, Plus } from 'lucide-react';
import {
  formatTime12h,
  getNextClassSummary,
  getWeekdayLabel,
  loadTimetableEntries,
  type TimetableEntry,
} from '../services/timetableStorage';
import type { AppSection, MapNavigationRequest } from '../types';

interface NextClassBannerProps {
  userUid: string;
  onOpenMapRoute: (req: MapNavigationRequest) => void;
  onNavigateSection: (section: AppSection) => void;
}

function formatCountdown(minutes: number): string {
  if (minutes < 1) return 'starting now';
  if (minutes < 60) return `in ${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (hrs < 24) return rem > 0 ? `in ${hrs}h ${rem}m` : `in ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? 'tomorrow' : `in ${days} days`;
}

export default function NextClassBanner({
  userUid,
  onOpenMapRoute,
  onNavigateSection,
}: NextClassBannerProps) {
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!userUid) {
      setLoaded(true);
      return;
    }
    let alive = true;
    loadTimetableEntries(userUid)
      .then((list) => {
        if (alive) setEntries(list);
      })
      .catch(() => {
        // Keep home screen clean if read fails
      })
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [userUid]);

  if (!loaded) return null;

  if (entries.length === 0) {
    return (
      <div className="rounded-xl border border-[#0F2942]/10 dark:border-slate-800 bg-white dark:bg-slate-900/70 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarDays className="w-4 h-4 text-[#B8860B] dark:text-amber-400 shrink-0" />
          <p className="text-xs text-[#4B5563] dark:text-slate-300 truncate">
            Save your weekly lectures to see your next class &amp; directions here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateSection('academics')}
          className="min-h-[30px] px-2.5 rounded-lg border border-[#0F2942]/15 dark:border-slate-700 text-[11px] font-semibold text-[#0F2942] dark:text-amber-300 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          Timetable
        </button>
      </div>
    );
  }

  const summary = getNextClassSummary(entries);
  const focus = summary.ongoing ?? summary.upcoming;
  if (!focus) return null;

  const isOngoing = Boolean(summary.ongoing);
  const statusLabel = isOngoing
    ? 'Happening now'
    : summary.minutesUntil !== null && summary.isToday
      ? `Next class ${formatCountdown(summary.minutesUntil)}`
      : `Next class · ${getWeekdayLabel(focus.dayOfWeek)}`;

  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 ${
        isOngoing
          ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900'
          : 'bg-white dark:bg-slate-900/70 border-[#0F2942]/12 dark:border-slate-800'
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <CalendarDays
          className={`w-4 h-4 shrink-0 mt-0.5 ${
            isOngoing ? 'text-[#008751] dark:text-emerald-400' : 'text-[#B8860B] dark:text-amber-400'
          }`}
        />
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#008751] dark:text-emerald-400">
            {statusLabel}
          </p>
          <p className="text-xs font-bold text-[#0F2942] dark:text-white truncate">
            {focus.courseCode}
            <span className="font-normal text-[#4B5563] dark:text-slate-300">
              {' '}· {formatTime12h(focus.startTime)} · {focus.venue}
            </span>
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {focus.campusLocationId && (
          <button
            type="button"
            onClick={() => onOpenMapRoute({ toId: focus.campusLocationId!, useGpsOrigin: true })}
            className="min-h-[30px] px-2.5 rounded-lg bg-[#0F2942] text-white text-[11px] font-semibold hover:bg-[#193B5E] inline-flex items-center gap-1 cursor-pointer"
          >
            <MapPin className="w-3 h-3" />
            Directions
          </button>
        )}
        <button
          type="button"
          onClick={() => onNavigateSection('academics')}
          className="min-h-[30px] px-2 rounded-lg text-[11px] font-medium text-[#6B7280] dark:text-slate-300 hover:text-[#0F2942] dark:hover:text-white cursor-pointer"
        >
          View
        </button>
      </div>
    </div>
  );
}
