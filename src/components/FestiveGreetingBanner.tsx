import { useMemo, useState, type FormEvent } from 'react';
import {
  Cake,
  CalendarHeart,
  Check,
  Flag,
  Gift,
  Heart,
  Moon,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  formatBirthdayLabel,
  getActiveGreeting,
  MONTH_OPTIONS,
  type FestiveTheme,
} from '../utils/greetings';

interface FestiveGreetingBannerProps {
  displayName: string;
  birthday?: string;
  onSaveBirthday?: (mmdd: string | null) => Promise<void>;
  compact?: boolean;
}

const THEME_STYLES: Record<
  FestiveTheme,
  {
    container: string;
    iconBox: string;
    label: string;
    headline: string;
    message: string;
    action: string;
    dotA: string;
    dotB: string;
  }
> = {
  birthday: {
    container:
      'bg-gradient-to-br from-[#0F2942] via-[#173B5E] to-[#0F2942] border-[#C89B2B]/60 text-white shadow-sm',
    iconBox: 'bg-[#C89B2B] text-[#0F2942]',
    label: 'text-[#F3D27A]',
    headline: 'text-white',
    message: 'text-slate-100/90',
    action: 'bg-white/12 hover:bg-white/20 text-white border-white/20',
    dotA: 'bg-[#C89B2B]/35',
    dotB: 'bg-emerald-400/25',
  },
  christmas: {
    container:
      'bg-gradient-to-br from-[#0B4631] via-[#115E42] to-[#7F1D1D] border-[#C89B2B]/55 text-white shadow-sm',
    iconBox: 'bg-[#C89B2B] text-[#0B3B28]',
    label: 'text-[#FDE68A]',
    headline: 'text-white',
    message: 'text-emerald-50/90',
    action: 'bg-white/12 hover:bg-white/20 text-white border-white/20',
    dotA: 'bg-[#FDE68A]/25',
    dotB: 'bg-red-300/20',
  },
  eid: {
    container:
      'bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#0F2942] border-[#C89B2B]/55 text-white shadow-sm',
    iconBox: 'bg-[#C89B2B] text-[#064E3B]',
    label: 'text-[#FDE68A]',
    headline: 'text-white',
    message: 'text-emerald-50/90',
    action: 'bg-white/12 hover:bg-white/20 text-white border-white/20',
    dotA: 'bg-[#FDE68A]/20',
    dotB: 'bg-emerald-300/20',
  },
  nigeria: {
    container:
      'bg-gradient-to-br from-[#006B3F] via-[#008751] to-[#0B4D33] border-white/30 text-white shadow-sm',
    iconBox: 'bg-white text-[#006B3F]',
    label: 'text-emerald-100',
    headline: 'text-white',
    message: 'text-white/90',
    action: 'bg-white/15 hover:bg-white/25 text-white border-white/25',
    dotA: 'bg-white/20',
    dotB: 'bg-emerald-200/20',
  },
  newyear: {
    container:
      'bg-gradient-to-br from-[#0F2942] via-[#1E3A5F] to-[#3B2F0B] border-[#C89B2B]/60 text-white shadow-sm',
    iconBox: 'bg-[#C89B2B] text-[#0F2942]',
    label: 'text-[#FDE68A]',
    headline: 'text-white',
    message: 'text-slate-100/90',
    action: 'bg-white/12 hover:bg-white/20 text-white border-white/20',
    dotA: 'bg-[#FDE68A]/25',
    dotB: 'bg-sky-300/20',
  },
  easter: {
    container:
      'bg-gradient-to-br from-[#2E2A5E] via-[#0F2942] to-[#0F4C5C] border-amber-300/45 text-white shadow-sm',
    iconBox: 'bg-[#FDE68A] text-[#0F2942]',
    label: 'text-[#FDE68A]',
    headline: 'text-white',
    message: 'text-slate-100/90',
    action: 'bg-white/12 hover:bg-white/20 text-white border-white/20',
    dotA: 'bg-amber-200/25',
    dotB: 'bg-indigo-300/20',
  },
  valentine: {
    container:
      'bg-gradient-to-br from-[#881337] via-[#9F1239] to-[#4C0519] border-rose-300/45 text-white shadow-sm',
    iconBox: 'bg-rose-100 text-[#881337]',
    label: 'text-rose-100',
    headline: 'text-white',
    message: 'text-rose-50/90',
    action: 'bg-white/15 hover:bg-white/25 text-white border-white/25',
    dotA: 'bg-rose-200/25',
    dotB: 'bg-amber-200/20',
  },
  womensday: {
    container:
      'bg-gradient-to-br from-[#4C1D95] via-[#5B21B6] to-[#0F2942] border-purple-300/45 text-white shadow-sm',
    iconBox: 'bg-[#FDE68A] text-[#4C1D95]',
    label: 'text-purple-100',
    headline: 'text-white',
    message: 'text-purple-50/90',
    action: 'bg-white/12 hover:bg-white/20 text-white border-white/20',
    dotA: 'bg-purple-200/25',
    dotB: 'bg-amber-200/20',
  },
  childrensday: {
    container:
      'bg-gradient-to-br from-[#0369A1] via-[#0284C7] to-[#0F2942] border-amber-300/45 text-white shadow-sm',
    iconBox: 'bg-[#FDE68A] text-[#0F2942]',
    label: 'text-sky-100',
    headline: 'text-white',
    message: 'text-sky-50/90',
    action: 'bg-white/15 hover:bg-white/25 text-white border-white/25',
    dotA: 'bg-amber-200/25',
    dotB: 'bg-sky-200/25',
  },
  workersday: {
    container:
      'bg-gradient-to-br from-[#0F2942] via-[#134E4A] to-[#0F2942] border-[#C89B2B]/45 text-white shadow-sm',
    iconBox: 'bg-[#C89B2B] text-[#0F2942]',
    label: 'text-amber-200',
    headline: 'text-white',
    message: 'text-slate-100/90',
    action: 'bg-white/12 hover:bg-white/20 text-white border-white/20',
    dotA: 'bg-amber-200/20',
    dotB: 'bg-teal-200/20',
  },
  newmonth: {
    container:
      'bg-gradient-to-br from-[#0F2942] via-[#173B5E] to-[#006B3F] border-[#C89B2B]/45 text-white shadow-sm',
    iconBox: 'bg-[#C89B2B] text-[#0F2942]',
    label: 'text-[#FDE68A]',
    headline: 'text-white',
    message: 'text-slate-100/90',
    action: 'bg-white/12 hover:bg-white/20 text-white border-white/20',
    dotA: 'bg-amber-200/20',
    dotB: 'bg-emerald-200/20',
  },
  default: {
    container:
      'bg-[#F8F8F6] dark:bg-slate-800/70 border-[#0F2942]/12 dark:border-slate-700 text-[#0F2942] dark:text-white',
    iconBox: 'bg-[#0F2942] text-[#C89B2B]',
    label: 'text-[#6B7280] dark:text-slate-400',
    headline: 'text-[#0F2942] dark:text-white',
    message: 'text-[#4B5563] dark:text-slate-300',
    action:
      'bg-white dark:bg-slate-900 hover:bg-[#EFECE6] dark:hover:bg-slate-700 text-[#0F2942] dark:text-slate-100 border-[#0F2942]/15 dark:border-slate-600',
    dotA: 'bg-[#C89B2B]/15',
    dotB: 'bg-[#008751]/10',
  },
};

function GreetingIcon({ theme }: { theme: FestiveTheme }) {
  switch (theme) {
    case 'birthday':
      return <Cake className="w-5 h-5" />;
    case 'christmas':
      return <Gift className="w-5 h-5" />;
    case 'eid':
      return <Moon className="w-5 h-5" />;
    case 'nigeria':
      return <Flag className="w-5 h-5" />;
    case 'valentine':
      return <Heart className="w-5 h-5" />;
    case 'default':
      return <Sun className="w-4 h-4" />;
    default:
      return <Sparkles className="w-5 h-5" />;
  }
}

export default function FestiveGreetingBanner({
  displayName,
  birthday,
  onSaveBirthday,
  compact = false,
}: FestiveGreetingBannerProps) {
  const greeting = useMemo(
    () => getActiveGreeting({ displayName, birthday }),
    [displayName, birthday],
  );
  const styles = THEME_STYLES[greeting.theme];

  const [showEditor, setShowEditor] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(() =>
    birthday ? birthday.split('-')[0] : '01',
  );
  const [selectedDay, setSelectedDay] = useState(() =>
    birthday ? birthday.split('-')[1] : '01',
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const activeMonthMeta =
    MONTH_OPTIONS.find((m) => m.value === selectedMonth) ?? MONTH_OPTIONS[0];
  const dayOptions = Array.from({ length: activeMonthMeta.days }, (_, idx) =>
    String(idx + 1).padStart(2, '0'),
  );
  const formattedBirthday = formatBirthdayLabel(birthday);

  const openEditor = () => {
    setSaveError(null);
    if (birthday && birthday.includes('-')) {
      const [m, d] = birthday.split('-');
      setSelectedMonth(m);
      setSelectedDay(d);
    }
    setShowEditor(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onSaveBirthday) return;
    setSaving(true);
    setSaveError(null);
    try {
      const clampedDay = Math.min(Number(selectedDay), activeMonthMeta.days);
      const next = `${selectedMonth}-${String(clampedDay).padStart(2, '0')}`;
      await onSaveBirthday(next);
      setShowEditor(false);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2200);
    } catch {
      setSaveError('Could not save your birthday right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearBirthday = async () => {
    if (!onSaveBirthday) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSaveBirthday(null);
      setShowEditor(false);
    } catch {
      setSaveError('Could not remove your birthday right now.');
    } finally {
      setSaving(false);
    }
  };

  if (compact) {
    if (!greeting.isFestive) return null;
    return (
      <div
        className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-center gap-2 text-center ${styles.container}`}
      >
        <span className="shrink-0 opacity-95">
          <GreetingIcon theme={greeting.theme} />
        </span>
        <p className={`text-xs sm:text-sm font-semibold ${styles.headline}`}>
          {greeting.headline}
        </p>
      </div>
    );
  }

  return (
    <section
      aria-label="Seasonal greeting"
      className={`relative overflow-hidden rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 ${styles.container}`}
    >
      {/* Subtle decorative accents */}
      {greeting.isFestive && (
        <>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -top-6 -right-6 w-24 h-24 rounded-full blur-xl ${styles.dotA}`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -bottom-8 left-12 w-24 h-24 rounded-full blur-xl ${styles.dotB}`}
          />
        </>
      )}

      <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${styles.iconBox}`}
          >
            <GreetingIcon theme={greeting.theme} />
          </div>
          <div className="min-w-0">
            <p className={`text-[11px] font-semibold uppercase tracking-wide ${styles.label}`}>
              {greeting.label}
            </p>
            <h2
              className={`font-display text-lg sm:text-xl font-bold leading-tight mt-0.5 ${styles.headline}`}
            >
              {greeting.headline}
            </h2>
            <p className={`text-xs sm:text-sm mt-1 leading-relaxed ${styles.message}`}>
              {greeting.message}
            </p>
            {greeting.secondaryNote && (
              <p className={`text-xs font-semibold mt-1 ${styles.label}`}>
                {greeting.secondaryNote}
              </p>
            )}
          </div>
        </div>

        {onSaveBirthday && !showEditor && (
          <div className="shrink-0 flex items-center gap-2">
            {savedNotice ? (
              <span
                className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${styles.action}`}
              >
                <Check className="w-3.5 h-3.5" />
                Saved
              </span>
            ) : (
              <button
                type="button"
                onClick={openEditor}
                className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${styles.action}`}
                title={formattedBirthday ? `Birthday set to ${formattedBirthday}` : 'Add your birthday for a greeting'}
              >
                <CalendarHeart className="w-3.5 h-3.5" />
                {formattedBirthday ? `Birthday: ${formattedBirthday}` : 'Add Birthday'}
              </button>
            )}
          </div>
        )}
      </div>

      {onSaveBirthday && showEditor && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className={`relative mt-3 pt-3 border-t flex flex-wrap items-end gap-2.5 ${
            greeting.isFestive
              ? 'border-white/15'
              : 'border-[#0F2942]/10 dark:border-slate-700'
          }`}
        >
          <div className="flex flex-col gap-1">
            <label
              htmlFor="chatoau-bday-month"
              className={`text-[11px] font-medium ${styles.label}`}
            >
              Month
            </label>
            <select
              id="chatoau-bday-month"
              value={selectedMonth}
              onChange={(e) => {
                const nextMonth = e.target.value;
                setSelectedMonth(nextMonth);
                const maxDay =
                  MONTH_OPTIONS.find((m) => m.value === nextMonth)?.days ?? 31;
                if (Number(selectedDay) > maxDay) {
                  setSelectedDay(String(maxDay).padStart(2, '0'));
                }
              }}
              className="min-h-[36px] rounded-lg px-2.5 text-xs font-medium bg-white text-[#0F2942] border border-[#0F2942]/15 focus:outline-none focus:ring-2 focus:ring-[#C89B2B]"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="chatoau-bday-day"
              className={`text-[11px] font-medium ${styles.label}`}
            >
              Day
            </label>
            <select
              id="chatoau-bday-day"
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              className="min-h-[36px] rounded-lg px-2.5 text-xs font-medium bg-white text-[#0F2942] border border-[#0F2942]/15 focus:outline-none focus:ring-2 focus:ring-[#C89B2B] tabular-nums"
            >
              {dayOptions.map((d) => (
                <option key={d} value={d}>
                  {Number(d)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[36px] px-3.5 rounded-lg bg-[#C89B2B] hover:bg-[#B88D22] text-[#0F2942] text-xs font-bold disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>

          {birthday && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleClearBirthday()}
              className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${styles.action}`}
            >
              Remove
            </button>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={() => setShowEditor(false)}
            aria-label="Cancel birthday edit"
            className={`min-h-[36px] min-w-[36px] rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${styles.action}`}
          >
            <X className="w-3.5 h-3.5" />
          </button>

          {saveError && (
            <p
              className={`w-full text-[11px] font-medium ${
                greeting.isFestive ? 'text-amber-200' : 'text-red-600 dark:text-red-400'
              }`}
            >
              {saveError}
            </p>
          )}
          <p className={`w-full text-[10px] ${styles.message} opacity-85`}>
            Month &amp; day only (no birth year stored) — just so ChatOAU can celebrate you on your birthday.
          </p>
        </form>
      )}
    </section>
  );
}
