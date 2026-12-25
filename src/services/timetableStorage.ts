import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

export type WeekdayNumber = 1 | 2 | 3 | 4 | 5 | 6;

export const WEEKDAY_OPTIONS: ReadonlyArray<{ value: WeekdayNumber; short: string; label: string }> = [
  { value: 1, short: 'Mon', label: 'Monday' },
  { value: 2, short: 'Tue', label: 'Tuesday' },
  { value: 3, short: 'Wed', label: 'Wednesday' },
  { value: 4, short: 'Thu', label: 'Thursday' },
  { value: 5, short: 'Fri', label: 'Friday' },
  { value: 6, short: 'Sat', label: 'Saturday' },
];

export interface TimetableEntry {
  id: string;
  ownerId: string;
  courseCode: string;
  courseTitle?: string;
  dayOfWeek: WeekdayNumber;
  startTime: string;
  endTime: string;
  venue: string;
  campusLocationId?: string;
  lecturer?: string;
}

function makeEntryId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `tt_${rand}`;
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function formatTime12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  const h = Number.isFinite(hRaw) ? hRaw : 0;
  const m = Number.isFinite(mRaw) ? mRaw : 0;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function getWeekdayLabel(day: number, short = false): string {
  const match = WEEKDAY_OPTIONS.find((d) => d.value === day);
  if (!match) return '';
  return short ? match.short : match.label;
}

export function sortTimetableEntries(list: TimetableEntry[]): TimetableEntry[] {
  return [...list].sort((a, b) => {
    if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
    return parseMinutes(a.startTime) - parseMinutes(b.startTime);
  });
}

function getLagosNowParts(now: Date): { dayOfWeek: number; minutesOfDay: number } {
  const weekdayStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Lagos',
    weekday: 'short',
  }).format(now);
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  const dayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const dayOfWeek = dayMap[weekdayStr] ?? now.getDay();
  const [hh, mm] = hourStr.split(':').map(Number);
  const minutesOfDay = (Number.isFinite(hh) ? hh % 24 : now.getHours()) * 60 + (Number.isFinite(mm) ? mm : now.getMinutes());
  return { dayOfWeek, minutesOfDay };
}

export interface NextClassSummary {
  ongoing: TimetableEntry | null;
  upcoming: TimetableEntry | null;
  minutesUntil: number | null;
  isToday: boolean;
}

export function getNextClassSummary(entries: TimetableEntry[], now = new Date()): NextClassSummary {
  if (entries.length === 0) {
    return { ongoing: null, upcoming: null, minutesUntil: null, isToday: false };
  }
  const { dayOfWeek, minutesOfDay } = getLagosNowParts(now);

  let ongoing: TimetableEntry | null = null;
  let bestUpcoming: TimetableEntry | null = null;
  let bestDelta = Infinity;

  for (const entry of entries) {
    const startMin = parseMinutes(entry.startTime);
    const endMin = parseMinutes(entry.endTime);

    if (entry.dayOfWeek === dayOfWeek && minutesOfDay >= startMin && minutesOfDay < endMin) {
      ongoing = entry;
      continue;
    }

    let dayDiff = entry.dayOfWeek - dayOfWeek;
    if (dayDiff < 0 || (dayDiff === 0 && startMin <= minutesOfDay)) {
      dayDiff += 7;
    }
    const delta = dayDiff * 1440 + (startMin - minutesOfDay);
    if (delta > 0 && delta < bestDelta) {
      bestDelta = delta;
      bestUpcoming = entry;
    }
  }

  return {
    ongoing,
    upcoming: bestUpcoming,
    minutesUntil: bestUpcoming && Number.isFinite(bestDelta) ? bestDelta : null,
    isToday: bestUpcoming ? bestUpcoming.dayOfWeek === dayOfWeek : false,
  };
}

export async function loadTimetableEntries(uid: string): Promise<TimetableEntry[]> {
  const path = `users/${uid}/timetable`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'timetable'));
    const list: TimetableEntry[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        courseCode: String(data.courseCode ?? ''),
        courseTitle: typeof data.courseTitle === 'string' && data.courseTitle ? data.courseTitle : undefined,
        dayOfWeek: (Math.min(6, Math.max(1, Number(data.dayOfWeek) || 1)) as WeekdayNumber),
        startTime: String(data.startTime ?? '08:00'),
        endTime: String(data.endTime ?? '09:00'),
        venue: String(data.venue ?? ''),
        campusLocationId: typeof data.campusLocationId === 'string' && data.campusLocationId ? data.campusLocationId : undefined,
        lecturer: typeof data.lecturer === 'string' && data.lecturer ? data.lecturer : undefined,
      };
    });
    return sortTimetableEntries(list);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveTimetableEntry(
  uid: string,
  input: Omit<TimetableEntry, 'id' | 'ownerId'> & { id?: string },
): Promise<TimetableEntry> {
  const isUpdate = Boolean(input.id);
  const entryId = input.id ?? makeEntryId();
  const path = `users/${uid}/timetable/${entryId}`;
  const cleanCode = input.courseCode.trim().toUpperCase().slice(0, 20);
  const cleanTitle = (input.courseTitle ?? '').trim().slice(0, 80);
  const cleanVenue = input.venue.trim().slice(0, 80);
  const cleanLecturer = (input.lecturer ?? '').trim().slice(0, 60);
  const cleanLocId = (input.campusLocationId ?? '').trim().slice(0, 64);

  const payload: Record<string, unknown> = {
    id: entryId,
    ownerId: uid,
    courseCode: cleanCode,
    dayOfWeek: input.dayOfWeek,
    startTime: input.startTime,
    endTime: input.endTime,
    venue: cleanVenue,
    updatedAt: serverTimestamp(),
  };
  if (cleanTitle) payload.courseTitle = cleanTitle;
  if (cleanLecturer) payload.lecturer = cleanLecturer;
  if (cleanLocId) payload.campusLocationId = cleanLocId;

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'users', uid, 'timetable', entryId), payload);
    } else {
      await setDoc(doc(db, 'users', uid, 'timetable', entryId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return {
      id: entryId,
      ownerId: uid,
      courseCode: cleanCode,
      courseTitle: cleanTitle || undefined,
      dayOfWeek: input.dayOfWeek,
      startTime: input.startTime,
      endTime: input.endTime,
      venue: cleanVenue,
      campusLocationId: cleanLocId || undefined,
      lecturer: cleanLecturer || undefined,
    };
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteTimetableEntry(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/timetable/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'timetable', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
