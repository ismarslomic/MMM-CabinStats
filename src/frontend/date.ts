/**
 * Date formatting of the module, in Norwegian, in one place so every display type formats a date the same way. All
 * functions take dates as `yyyy-MM-dd` text and never convert time zones, except where a `Date` for today is passed.
 */

export const monthNames = [
  'jan.',
  'feb.',
  'mars',
  'apr.',
  'mai',
  'juni',
  'juli',
  'aug.',
  'sep.',
  'okt.',
  'nov.',
  'des.',
]

/** Day of month (1 to 31) and month (1 to 12) of a date. The year is not needed for the short format. */
type DayAndMonth = { day: number; month: number }

/** Parses `YYYY-MM-DD` without time zone conversion. `undefined` when the text is not such a date. */
function parseDayAndMonth(date: string): DayAndMonth | undefined {
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return undefined
  const month = Number(match[1])
  const day = Number(match[2])
  const isValid = month >= 1 && month <= 12 && day >= 1 && day <= 31
  return isValid ? { day, month } : undefined
}

/** Month abbreviation in Norwegian, e.g. `okt.` for month 10. */
function monthName(month: number): string {
  return monthNames[month - 1]
}

/** One day, e.g. `6. okt.`. */
function formatSingleDay({ day, month }: DayAndMonth): string {
  return `${day}. ${monthName(month)}`
}

/** Days within one month, e.g. `6.–9. okt.`. Both dates must be in the same month. */
function formatDaysInSameMonth(start: DayAndMonth, end: DayAndMonth): string {
  return `${start.day}.–${end.day}. ${monthName(end.month)}`
}

/** Days across two months, e.g. `30. sep.–2. okt.`. */
function formatDaysAcrossMonths(start: DayAndMonth, end: DayAndMonth): string {
  return `${formatSingleDay(start)}–${formatSingleDay(end)}`
}

/**
 * Short Norwegian date range from two `YYYY-MM-DD` strings, without the year and without time zone conversion:
 * - same day: `6. okt.`
 * - same month: `6.–9. okt.`
 * - different months: `30. sep.–2. okt.`
 *
 * Falls back to the raw strings (`start–end`) when a date is not valid, so the template never shows nothing.
 */
export function formatDateRange(startDate: string, endDate: string): string {
  const start = parseDayAndMonth(startDate)
  const end = parseDayAndMonth(endDate)
  if (!start || !end) return `${startDate}–${endDate}`

  const isSameMonth = start.month === end.month
  const isSameDay = isSameMonth && start.day === end.day

  if (isSameDay) return formatSingleDay(start)
  if (isSameMonth) return formatDaysInSameMonth(start, end)
  return formatDaysAcrossMonths(start, end)
}

/** `2019-12-22` as `des. 2019`. `null` when the text is not a date. */
export function formatMonthYear(date: string): string | null {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(date)
  const month = match ? monthNames[Number(match[2]) - 1] : undefined
  return match && month ? `${month} ${match[1]}` : null
}

/** `2025-10-05` as `5. okt. 2025`. `null` when the text is not a date. */
export function formatFullDate(date: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const month = match ? monthNames[Number(match[2]) - 1] : undefined
  return match && month ? `${Number(match[3])}. ${month} ${match[1]}` : null
}

const weekdayNames = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag']

/** `2026-12-06` as `søndag 6. des.`. `null` when the text is not a date. */
export function formatWeekdayDate(date: string): string | null {
  const day = parseDayAndMonth(date)
  if (!day) return null
  const [year] = date.split('-').map(Number)
  const weekday = weekdayNames[new Date(Date.UTC(year, day.month - 1, day.day)).getUTCDay()]
  return `${weekday} ${formatSingleDay(day)}`
}

const millisecondsPerDay = 86_400_000

/** Whole calendar days from `date` (`yyyy-MM-dd`) to `today`, in the local time zone, never negative. */
export function daysUntilToday(date: string, today: Date): number {
  const [year, month, day] = date.split('-').map(Number)
  const from = Date.UTC(year, month - 1, day)
  const to = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.max(0, Math.round((to - from) / millisecondsPerDay))
}

/**
 * A day relative to today: `i dag`, `i går`, and from the day before yesterday on the weekday and date, like
 * `søndag 6. des.`. Falls back to the raw text when the date is not valid.
 */
export function formatRelativeDay(date: string, today: Date): string {
  const formatted = formatWeekdayDate(date)
  if (formatted === null) return date
  const daysAgo = daysUntilToday(date, today)
  if (daysAgo === 0) return 'i dag'
  if (daysAgo === 1) return 'i går'
  return formatted
}
