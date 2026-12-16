/** The window to ask `GET /api/stats/ski-rides` for: `from` is inclusive, `to` exclusive, both `yyyy-MM-dd`. */
export type SkiWindow = { from: string; to: string }

/** First month of the winter season (November). */
const seasonStartMonth = 11
/** Last month of the winter season (May). */
const seasonEndMonth = 5

/** The date in the local time zone of the mirror as `yyyy-MM-dd`. */
function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** True from 1 November to 31 May. The ski stats are not shown or fetched in the summer season. */
export function isSkiSeason(today: Date): boolean {
  const month = today.getMonth() + 1
  return month >= seasonStartMonth || month <= seasonEndMonth
}

/**
 * The window from the start of the current winter season (1 November) up to and including today, `null` in the
 * summer. The totals of a season count the whole season, so this window is enough for the current season.
 */
export function skiSeasonWindow(today: Date): SkiWindow | null {
  if (!isSkiSeason(today)) return null
  const startYear = today.getMonth() + 1 >= seasonStartMonth ? today.getFullYear() : today.getFullYear() - 1
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  return { from: `${startYear}-${String(seasonStartMonth).padStart(2, '0')}-01`, to: isoDate(tomorrow) }
}
