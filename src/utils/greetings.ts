export type FestiveTheme =
  | 'birthday'
  | 'christmas'
  | 'eid'
  | 'nigeria'
  | 'newyear'
  | 'easter'
  | 'valentine'
  | 'womensday'
  | 'childrensday'
  | 'workersday'
  | 'newmonth'
  | 'default';

export interface ActiveGreeting {
  id: string;
  theme: FestiveTheme;
  isFestive: boolean;
  label: string;
  headline: string;
  message: string;
  secondaryNote?: string;
}

export const BIRTHDAY_PATTERN = /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;

export const MONTH_OPTIONS = [
  { value: '01', label: 'January', days: 31 },
  { value: '02', label: 'February', days: 29 },
  { value: '03', label: 'March', days: 31 },
  { value: '04', label: 'April', days: 30 },
  { value: '05', label: 'May', days: 31 },
  { value: '06', label: 'June', days: 30 },
  { value: '07', label: 'July', days: 31 },
  { value: '08', label: 'August', days: 31 },
  { value: '09', label: 'September', days: 30 },
  { value: '10', label: 'October', days: 31 },
  { value: '11', label: 'November', days: 30 },
  { value: '12', label: 'December', days: 31 },
] as const;

export function isValidBirthday(value?: string | null): value is string {
  if (!value || !BIRTHDAY_PATTERN.test(value)) return false;
  const [mm, dd] = value.split('-');
  const month = MONTH_OPTIONS.find((m) => m.value === mm);
  if (!month) return false;
  return Number(dd) >= 1 && Number(dd) <= month.days;
}

export function formatBirthdayLabel(value?: string | null): string | null {
  if (!isValidBirthday(value)) return null;
  const [mm, dd] = value.split('-');
  const month = MONTH_OPTIONS.find((m) => m.value === mm);
  if (!month) return null;
  return `${month.label} ${Number(dd)}`;
}

function getLagosParts(now: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  isoDate: string;
  mmdd: string;
} {
  const isoDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    hour: '2-digit',
    hour12: false,
  }).format(now);
  const [year, month, day] = isoDate.split('-').map(Number);
  return {
    year,
    month,
    day,
    hour: Number(hourStr) % 24,
    isoDate,
    mmdd: isoDate.slice(5),
  };
}

function addDaysUtc(isoDate: string, delta: number): string {
  const ms = Date.parse(`${isoDate}T00:00:00Z`) + delta * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function diffDaysUtc(fromIso: string, toIso: string): number {
  return Math.round(
    (Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000,
  );
}

/** Anonymous Gregorian Easter Sunday algorithm (valid for all Gregorian years). */
function getEasterSundayIso(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Official/projected Nigerian Federal Government lunar holiday start dates (YYYY-MM-DD). */
const ISLAMIC_HOLIDAYS: Record<
  number,
  { fitr: string[]; kabir: string[]; maulud: string[] }
> = {
  2026: {
    fitr: ['2026-03-19', '2026-03-20'],
    kabir: ['2026-05-27', '2026-05-28'],
    maulud: ['2026-08-25'],
  },
  2027: {
    fitr: ['2027-03-10', '2027-03-11'],
    kabir: ['2027-05-17', '2027-05-18'],
    maulud: ['2027-08-15'],
  },
  2028: {
    fitr: ['2028-02-28', '2028-02-29'],
    kabir: ['2028-05-06', '2028-05-07'],
    maulud: ['2028-08-03'],
  },
  2029: {
    fitr: ['2029-02-15', '2029-02-16'],
    kabir: ['2029-04-25', '2029-04-26'],
    maulud: ['2029-07-23'],
  },
  2030: {
    fitr: ['2030-02-05', '2030-02-06'],
    kabir: ['2030-04-14', '2030-04-15'],
    maulud: ['2030-07-12'],
  },
};

function detectIslamicHolidayFallback(now: Date): ActiveGreeting | null {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic', {
      timeZone: 'Africa/Lagos',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(now);
    const hijriMonth = Number(parts.find((p) => p.type === 'month')?.value);
    const hijriDay = Number(parts.find((p) => p.type === 'day')?.value);
    if (hijriMonth === 10 && (hijriDay === 1 || hijriDay === 2)) {
      return {
        id: 'eid-el-fitr',
        theme: 'eid',
        isFestive: true,
        label: 'Eid-el-Fitr',
        headline: 'Eid Mubarak from ChatOAU!',
        message: 'Wishing you peace, joy, and abundant blessings this Eid-el-Fitr.',
      };
    }
    if (hijriMonth === 12 && (hijriDay === 10 || hijriDay === 11)) {
      return {
        id: 'eid-el-kabir',
        theme: 'eid',
        isFestive: true,
        label: 'Eid-el-Kabir',
        headline: 'Eid-el-Kabir Mubarak from ChatOAU!',
        message: 'Barka de Sallah — wishing you peace, love, and a joyful celebration.',
      };
    }
    if (hijriMonth === 3 && hijriDay === 12) {
      return {
        id: 'eid-el-maulud',
        theme: 'eid',
        isFestive: true,
        label: 'Eid-el-Maulud',
        headline: 'Eid-el-Maulud Mubarak from ChatOAU!',
        message: 'Wishing you peace, reflection, and blessings today.',
      };
    }
  } catch {
    // Ignore if browser lacks Islamic calendar locale data
  }
  return null;
}

function getFestiveHoliday(now: Date): ActiveGreeting | null {
  const { year, month, day, isoDate, mmdd } = getLagosParts(now);
  const islamic = ISLAMIC_HOLIDAYS[year];

  // Islamic holidays (exact dates for 2026–2030, lunar calendar fallback beyond 2030)
  if (islamic) {
    if (islamic.fitr.includes(isoDate)) {
      return {
        id: 'eid-el-fitr',
        theme: 'eid',
        isFestive: true,
        label: 'Eid-el-Fitr',
        headline: 'Eid Mubarak from ChatOAU!',
        message: 'Wishing you peace, joy, and abundant blessings this Eid-el-Fitr.',
      };
    }
    if (islamic.kabir.includes(isoDate)) {
      return {
        id: 'eid-el-kabir',
        theme: 'eid',
        isFestive: true,
        label: 'Eid-el-Kabir',
        headline: 'Eid-el-Kabir Mubarak from ChatOAU!',
        message: 'Barka de Sallah — wishing you peace, love, and a joyful celebration.',
      };
    }
    if (islamic.maulud.includes(isoDate)) {
      return {
        id: 'eid-el-maulud',
        theme: 'eid',
        isFestive: true,
        label: 'Eid-el-Maulud',
        headline: 'Eid-el-Maulud Mubarak from ChatOAU!',
        message: 'Wishing you peace, reflection, and blessings today.',
      };
    }
  } else {
    const fallback = detectIslamicHolidayFallback(now);
    if (fallback) return fallback;
  }

  // Easter weekend (Good Friday – Easter Monday)
  const easterSunday = getEasterSundayIso(year);
  const goodFriday = addDaysUtc(easterSunday, -2);
  const easterMonday = addDaysUtc(easterSunday, 1);
  if (isoDate === goodFriday) {
    return {
      id: 'good-friday',
      theme: 'easter',
      isFestive: true,
      label: 'Good Friday',
      headline: 'Blessed Good Friday from ChatOAU',
      message: 'Wishing you and your loved ones peace, grace, and rest this Easter weekend.',
    };
  }
  if (isoDate >= addDaysUtc(easterSunday, -1) && isoDate <= easterMonday) {
    return {
      id: 'easter',
      theme: 'easter',
      isFestive: true,
      label: isoDate === easterMonday ? 'Easter Monday' : 'Easter',
      headline: 'Happy Easter from ChatOAU!',
      message: 'Wishing you renewed hope, joy, and bright days ahead.',
    };
  }

  // Christmas season
  if (mmdd === '12-24') {
    return {
      id: 'christmas-eve',
      theme: 'christmas',
      isFestive: true,
      label: 'Christmas Eve',
      headline: 'Merry Christmas Eve from ChatOAU!',
      message: 'Warm wishes to you and your loved ones as the celebration begins.',
    };
  }
  if (mmdd === '12-25') {
    return {
      id: 'christmas',
      theme: 'christmas',
      isFestive: true,
      label: 'Christmas Day',
      headline: 'Merry Christmas from ChatOAU!',
      message: 'Wishing you warmth, laughter, great food, and joyful memories this Christmas.',
    };
  }
  if (mmdd === '12-26') {
    return {
      id: 'boxing-day',
      theme: 'christmas',
      isFestive: true,
      label: 'Boxing Day',
      headline: 'Happy Boxing Day from ChatOAU!',
      message: 'Hope the holidays are treating you well — enjoy time with family and friends.',
    };
  }

  // New Year's Eve & New Year season
  if (mmdd === '12-31') {
    return {
      id: 'new-years-eve',
      theme: 'newyear',
      isFestive: true,
      label: "New Year's Eve",
      headline: `Happy New Year's Eve from ChatOAU!`,
      message: `Cheers to everything you achieved in ${year} — wishing you an amazing ${year + 1}.`,
    };
  }
  if (month === 1 && day <= 3) {
    return {
      id: 'new-year',
      theme: 'newyear',
      isFestive: true,
      label: `New Year ${year}`,
      headline: `Happy New Year ${year} from ChatOAU!`,
      message: 'Wishing you good health, top grades, and big wins all year long.',
    };
  }

  // Nigerian National & Global Celebrations
  if (mmdd === '06-12') {
    return {
      id: 'democracy-day',
      theme: 'nigeria',
      isFestive: true,
      label: 'Democracy Day',
      headline: 'Happy Democracy Day from ChatOAU!',
      message: 'Celebrating Nigeria’s unity, resilience, and future leaders across Great Ife.',
    };
  }
  if (mmdd === '10-01') {
    return {
      id: 'independence-day',
      theme: 'nigeria',
      isFestive: true,
      label: 'Independence Day',
      headline: 'Happy Independence Day, Nigeria!',
      message: 'Warm wishes from ChatOAU to every proud Nigerian and Great Ife student.',
    };
  }
  if (mmdd === '05-01') {
    return {
      id: 'workers-day',
      theme: 'workersday',
      isFestive: true,
      label: "Workers' Day",
      headline: `Happy Workers' Day from ChatOAU!`,
      message: 'Appreciating every lecturer, staff member, and hustling student keeping campus moving.',
    };
  }
  if (mmdd === '05-27') {
    return {
      id: 'childrens-day',
      theme: 'childrensday',
      isFestive: true,
      label: "Children's Day",
      headline: `Happy Children's Day from ChatOAU!`,
      message: 'Wishing every young mind joy, curiosity, and big dreams ahead.',
    };
  }
  if (mmdd === '02-14') {
    return {
      id: 'valentine',
      theme: 'valentine',
      isFestive: true,
      label: "Valentine's Day",
      headline: `Happy Valentine's Day from ChatOAU!`,
      message: 'Sending love, kindness, and good vibes to you and your favourite people today.',
    };
  }
  if (mmdd === '03-08') {
    return {
      id: 'womens-day',
      theme: 'womensday',
      isFestive: true,
      label: "Women's Day",
      headline: `Happy International Women's Day!`,
      message: 'Celebrating the brilliant women of Great Ife and beyond — from ChatOAU.',
    };
  }

  // Soft December festive season greeting before Christmas Eve
  if (month === 12 && day >= 1 && day <= 23) {
    const daysToChristmas = diffDaysUtc(isoDate, `${year}-12-25`);
    return {
      id: 'december-season',
      theme: 'christmas',
      isFestive: true,
      label: 'Season’s Greetings',
      headline: `Season's Greetings from ChatOAU!`,
      message: `${daysToChristmas} day${daysToChristmas === 1 ? '' : 's'} to Christmas — wishing you a bright and joyful December.`,
    };
  }

  // Happy New Month on the 1st of any month (after January)
  if (day === 1) {
    const monthName = new Intl.DateTimeFormat('en-NG', {
      timeZone: 'Africa/Lagos',
      month: 'long',
    }).format(now);
    return {
      id: 'new-month',
      theme: 'newmonth',
      isFestive: true,
      label: 'New Month',
      headline: `Happy New Month from ChatOAU!`,
      message: `Welcome to ${monthName} — may this month bring peace, clarity, and academic wins.`,
    };
  }

  return null;
}

export function getActiveGreeting(
  options?: {
    displayName?: string;
    birthday?: string | null;
    now?: Date;
  },
): ActiveGreeting {
  const now = options?.now ?? new Date();
  const displayName = options?.displayName?.trim();
  const { hour, mmdd } = getLagosParts(now);
  const holiday = getFestiveHoliday(now);
  const isBirthday = isValidBirthday(options?.birthday) && options?.birthday === mmdd;

  if (isBirthday) {
    return {
      id: 'birthday',
      theme: 'birthday',
      isFestive: true,
      label: 'Happy Birthday',
      headline: displayName
        ? `Happy Birthday, ${displayName}!`
        : 'Happy Birthday from ChatOAU!',
      message:
        'Wishing you an unforgettable day filled with joy, good health, great company, and success at Great Ife — from everyone at ChatOAU.',
      secondaryNote: holiday ? `Plus, ${holiday.headline}` : undefined,
    };
  }

  if (holiday) {
    return holiday;
  }

  const timeGreeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return {
    id: 'everyday',
    theme: 'default',
    isFestive: false,
    label: 'Great Ife Daily',
    headline: displayName ? `${timeGreeting}, ${displayName}` : `${timeGreeting} from ChatOAU`,
    message: 'Welcome back — hope your day is going smoothly.',
  };
}
