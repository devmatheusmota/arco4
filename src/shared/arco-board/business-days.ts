// Calendar dates as `YYYY-MM-DD` in local time, business days that skip weekends and Brazil's
// national holidays, and when a task waiting on someone is due a chase.

export type DateKey = string

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/

/** Days a task may wait on someone before the board asks him to chase it. */
export const FOLLOW_UP_BUSINESS_DAYS = 3

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function keyOf(year: number, month: number, day: number): DateKey {
  return `${year}-${pad(month)}-${pad(day)}`
}

export function localDateKey(date: Date): DateKey {
  return keyOf(date.getFullYear(), date.getMonth() + 1, date.getDate())
}

/** Noon local time, so adding days never lands on the wrong date across a DST change. */
export function dateOfKey(key: DateKey): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day, 12)
}

/** A real calendar date written `YYYY-MM-DD`; null for anything else (`2026-02-30` included). */
export function parseDateKey(value: unknown): DateKey | null {
  const match = typeof value === 'string' ? DATE_KEY.exec(value.trim()) : null
  if (!match) {
    return null
  }
  const key = match[0]
  return localDateKey(dateOfKey(key)) === key ? key : null
}

function shift(key: DateKey, days: number): DateKey {
  const date = dateOfKey(key)
  date.setDate(date.getDate() + days)
  return localDateKey(date)
}

/** Gregorian Easter Sunday (anonymous algorithm). */
function easterSunday(year: number): DateKey {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return keyOf(year, month, day)
}

const FIXED_HOLIDAYS = [
  '01-01',
  '04-21',
  '05-01',
  '09-07',
  '10-12',
  '11-02',
  '11-15',
  '11-20',
  '12-25'
]

const holidayCache = new Map<number, ReadonlySet<DateKey>>()

/** National holidays: the fixed ones, then Carnival Monday and Tuesday, Good Friday, Corpus Christi. */
export function brazilNationalHolidays(year: number): ReadonlySet<DateKey> {
  const cached = holidayCache.get(year)
  if (cached) {
    return cached
  }
  const easter = easterSunday(year)
  const holidays = new Set<DateKey>([
    ...FIXED_HOLIDAYS.map((day) => `${year}-${day}`),
    shift(easter, -48),
    shift(easter, -47),
    shift(easter, -2),
    shift(easter, 60)
  ])
  holidayCache.set(year, holidays)
  return holidays
}

export function isBusinessDay(key: DateKey): boolean {
  const weekday = dateOfKey(key).getDay()
  if (weekday === 0 || weekday === 6) {
    return false
  }
  return !brazilNationalHolidays(Number(key.slice(0, 4))).has(key)
}

/** The `count`-th business day after `key`; the start day itself never counts. */
export function addBusinessDays(key: DateKey, count: number): DateKey {
  let current = key
  let left = count
  while (left > 0) {
    current = shift(current, 1)
    if (isBusinessDay(current)) {
      left -= 1
    }
  }
  return current
}

/**
 * The day a task waiting on someone shows under "chase today": the date someone gave, else the
 * third business day after it entered its stage.
 */
export function followUpDueDate(stageSince: number, followUpAt: string | undefined): DateKey {
  return (
    parseDateKey(followUpAt) ??
    addBusinessDays(localDateKey(new Date(stageSince)), FOLLOW_UP_BUSINESS_DAYS)
  )
}

export function isFollowUpDue(
  stageSince: number,
  followUpAt: string | undefined,
  today: DateKey
): boolean {
  return followUpDueDate(stageSince, followUpAt) <= today
}
