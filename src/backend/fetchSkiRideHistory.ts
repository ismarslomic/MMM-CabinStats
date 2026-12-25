import { seasonStartYear, seasonWindow } from '../frontend/skiSeason'
import { SkiRideStats } from '../types/SkiRideStats'
import { FetchLiveStatsOptions } from './fetchLiveStats'
import { fetchSkiRideStats } from './fetchSkiRideStats'

/** Upper bound on the seasons fetched, so a backend that always reports a previous season cannot loop forever. */
export const maximumSeasons = 15

/**
 * Fetches every stored winter season, newest first, starting with the season of `startYear`. The backend allows at most
 * 366 days per request, so each season is its own `GET /api/stats/ski-rides`. It goes on to the season before as long
 * as the backend compares the fetched season with it.
 *
 * @returns The stats by the year the season starts in.
 * @throws Error when one of the requests fails, so a history with holes is never shown.
 */
export async function fetchSkiRideHistory(
  startYear: number,
  options: FetchLiveStatsOptions,
  fetchFn: typeof fetch = fetch
): Promise<Record<number, SkiRideStats>> {
  const history: Record<number, SkiRideStats> = {}
  for (let year = startYear; year > startYear - maximumSeasons; year--) {
    const { from, to } = seasonWindow(year)
    const stats = await fetchSkiRideStats(from, to, options, fetchFn)
    history[year] = stats
    const season = stats.seasons.find((s) => s.seasonId % 2 === 1 && seasonStartYear(s.name) === year)
    if (!season?.entries.some((entry) => entry.skiDays.previous != null)) break
  }
  return history
}
