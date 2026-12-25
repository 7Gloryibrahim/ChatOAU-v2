import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, Clock, MapPin, Plus, Trash2 } from 'lucide-react';
import { CAMPUS_LOCATIONS } from '../data/oauCampusData';
import {
  deleteTimetableEntry,
  formatTime12h,
  getWeekdayLabel,
  loadTimetableEntries,
  saveTimetableEntry,
  sortTimetableEntries,
  WEEKDAY_OPTIONS,
  type TimetableEntry,
  type WeekdayNumber,
} from '../services/timetableStorage';
import type { MapNavigationRequest } from '../types';

interface ClassTimetableCardProps {
  userUid: string;
  onOpenMapRoute: (req: MapNavigationRequest) => void;
  onTimetableChanged?: () => void;
}

export default function ClassTimetableCard({
  userUid,
  onOpenMapRoute,
  onTimetableChanged,
}: ClassTimetableCardProps) {
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [courseCode, setCourseCode] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState<WeekdayNumber>(1);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('10:00');
  const [venue, setVenue] = useState('');
  const [campusLocationId, setCampusLocationId] = useState('');
  const [lecturer, setLecturer] = useState('');
  const [activeDayFilter, setActiveDayFilter] = useState<number>(0);

  useEffect(() => {
    if (!userUid) {
      setEntries([]);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    loadTimetableEntries(userUid)
      .then((list) => {
        if (alive) setEntries(list);
      })
      .catch(() => {
        if (alive) setError('Could not load your saved timetable right now.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [userUid]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!userUid) {
      setError('Please sign in to save your timetable.');
      return;
    }
    if (courseCode.trim().length < 2) {
      setError('Enter a course code (e.g., MTH 101).');
      return;
    }
    if (venue.trim().length < 2) {
      setError('Enter the lecture venue (e.g., White House, New LT).');
      return;
    }
    if (startTime >= endTime) {
      setError('End time must be after start time.');
      return;
    }

    setSaving(true);
    try {
      const saved = await saveTimetableEntry(userUid, {
        courseCode,
        courseTitle: courseTitle || undefined,
        dayOfWeek,
        startTime,
        endTime,
        venue,
        campusLocationId: campusLocationId || undefined,
        lecturer: lecturer || undefined,
      });
      setEntries((prev) => sortTimetableEntries([...prev, saved]));
      setCourseCode('');
      setCourseTitle('');
      setVenue('');
      setCampusLocationId('');
      setLecturer('');
      setShowForm(false);
      onTimetableChanged?.();
    } catch {
      setError('Could not save this class right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entryId: string) => {
    if (!userUid) return;
    setError(null);
    try {
      await deleteTimetableEntry(userUid, entryId);
      setEntries((prev) => prev.filter((item) => item.id !== entryId));
      onTimetableChanged?.();
    } catch {
      setError('Could not delete this class right now.');
    }
  };

  const visibleEntries =
    activeDayFilter === 0 ? entries : entries.filter((e) => e.dayOfWeek === activeDayFilter);

  return (
    <section
      id="personal-timetable"
      className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0F2942]/10 dark:border-slate-800 p-5 space-y-4 scroll-mt-20"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#0F2942]/10 dark:border-slate-800">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0F2942] dark:text-white flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[#B8860B] dark:text-amber-400" />
            My Class Timetable
          </h2>
          <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
            Saved privately to your account — powers your live &ldquo;Next Class&rdquo; reminder and Map directions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowForm((v) => !v);
            setError(null);
          }}
          className="min-h-[38px] px-3.5 rounded-xl bg-[#0F2942] text-white text-xs font-semibold hover:bg-[#193B5E] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          {showForm ? 'Close Form' : 'Add Class'}
        </button>
      </div>

      {error && (
        <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl px-3 py-2">
          {error}
        </p>
      )}

      {showForm && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="rounded-xl bg-[#FAF9F5] dark:bg-slate-800/60 border border-[#0F2942]/12 dark:border-slate-700 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#374151] dark:text-slate-300 mb-1">
                Course Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                maxLength={20}
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="e.g., CHM 101"
                className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#374151] dark:text-slate-300 mb-1">
                Course Title <span className="text-[#9CA3AF]">(optional)</span>
              </label>
              <input
                type="text"
                maxLength={80}
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                placeholder="e.g., General Chemistry I"
                className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#374151] dark:text-slate-300 mb-1">
                Day
              </label>
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(Number(e.target.value) as WeekdayNumber)}
                className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
              >
                {WEEKDAY_OPTIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#374151] dark:text-slate-300 mb-1">
                Start Time
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#374151] dark:text-slate-300 mb-1">
                End Time
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#374151] dark:text-slate-300 mb-1">
                Venue <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                maxLength={80}
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="e.g., New LT, White House, BOOC"
                className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#374151] dark:text-slate-300 mb-1">
                Map Landmark <span className="text-[#9CA3AF]">(optional)</span>
              </label>
              <select
                value={campusLocationId}
                onChange={(e) => {
                  const id = e.target.value;
                  setCampusLocationId(id);
                  if (id && !venue.trim()) {
                    const match = CAMPUS_LOCATIONS.find((l) => l.id === id);
                    if (match) setVenue(match.shortName);
                  }
                }}
                className="w-full min-h-[38px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
              >
                <option value="">Link to Campus Map...</option>
                {CAMPUS_LOCATIONS.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.shortName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <input
              type="text"
              maxLength={60}
              value={lecturer}
              onChange={(e) => setLecturer(e.target.value)}
              placeholder="Lecturer name (optional)"
              className="flex-1 min-w-[180px] min-h-[36px] rounded-lg border border-[#0F2942]/15 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-[#111827] dark:text-white"
            />
            <button
              type="submit"
              disabled={saving}
              className="min-h-[36px] px-4 rounded-lg bg-[#008751] hover:bg-[#007043] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Class'}
            </button>
          </div>
        </form>
      )}

      {entries.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setActiveDayFilter(0)}
            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
              activeDayFilter === 0
                ? 'bg-[#0F2942] text-white border-[#0F2942] dark:bg-amber-400 dark:text-[#0F2942] dark:border-amber-400'
                : 'border-[#0F2942]/12 dark:border-slate-700 text-[#4B5563] dark:text-slate-300'
            }`}
          >
            All ({entries.length})
          </button>
          {WEEKDAY_OPTIONS.map((d) => {
            const count = entries.filter((item) => item.dayOfWeek === d.value).length;
            if (count === 0) return null;
            return (
              <button
                key={d.value}
                type="button"
                onClick={() => setActiveDayFilter(d.value)}
                className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  activeDayFilter === d.value
                    ? 'bg-[#0F2942] text-white border-[#0F2942] dark:bg-amber-400 dark:text-[#0F2942] dark:border-amber-400'
                    : 'border-[#0F2942]/12 dark:border-slate-700 text-[#4B5563] dark:text-slate-300'
                }`}
              >
                {d.short} ({count})
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-[#6B7280] dark:text-slate-400 py-4 text-center">
          Loading your timetable...
        </p>
      ) : entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#0F2942]/20 dark:border-slate-700 bg-[#F8F8F6] dark:bg-slate-800/40 px-4 py-6 text-center space-y-1.5">
          <p className="text-xs font-semibold text-[#0F2942] dark:text-white">
            No classes added yet
          </p>
          <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
            Add your weekly lectures once so your home screen always shows your next class and venue directions.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {visibleEntries.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-[#0F2942]/10 dark:border-slate-700 bg-[#FAF9F5] dark:bg-slate-800/50 p-3 flex items-start justify-between gap-2.5"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-bold text-[#0F2942] dark:text-white flex items-center gap-1.5 flex-wrap">
                  <span className="px-1.5 py-0.5 rounded bg-[#0F2942] text-[#C89B2B] text-[10px] font-bold">
                    {getWeekdayLabel(item.dayOfWeek, true)}
                  </span>
                  <span>{item.courseCode}</span>
                  {item.courseTitle && (
                    <span className="font-normal text-[#6B7280] dark:text-slate-400 truncate">
                      · {item.courseTitle}
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-[#4B5563] dark:text-slate-300 flex items-center gap-1.5">
                  <Clock className="w-3 h-3 text-[#B8860B] shrink-0" />
                  <span className="tabular-nums">
                    {formatTime12h(item.startTime)} – {formatTime12h(item.endTime)}
                  </span>
                </p>
                <p className="text-[11px] text-[#4B5563] dark:text-slate-300 flex items-center gap-1.5">
                  <MapPin className="w-3 h-3 text-[#008751] shrink-0" />
                  <span className="truncate">
                    {item.venue}
                    {item.lecturer ? ` · ${item.lecturer}` : ''}
                  </span>
                </p>
              </div>
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                {item.campusLocationId && (
                  <button
                    type="button"
                    onClick={() => onOpenMapRoute({ toId: item.campusLocationId!, useGpsOrigin: true })}
                    className="min-h-[28px] px-2 rounded-lg border border-[#0F2942]/15 dark:border-slate-600 text-[10px] font-semibold text-[#0F2942] dark:text-amber-300 hover:bg-white dark:hover:bg-slate-900 cursor-pointer"
                  >
                    Map
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  aria-label={`Remove ${item.courseCode}`}
                  className="min-h-[28px] min-w-[28px] rounded-lg text-[#6B7280] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
