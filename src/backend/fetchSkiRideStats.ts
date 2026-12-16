import { isSkiRideStats, SkiRideStats } from '../types/SkiRideStats'
import { fetchJson } from './fetchJson'
import { FetchLiveStatsOptions } from './fetchLiveStats'

/**
 * Fetches `GET /api/stats/ski-rides` for the window `from` (inclusive) to `to` (exclusive), both `yyyy-MM-dd`, and
 * validates the response.
 *
 * @throws Error with a short description on network failure, timeout, non-2xx status, invalid JSON or a payload
 * that does not match the contract.
 */
export async function fetchSkiRideStats(
  from: string,
  to: string,
  { apiBaseUrl, requestTimeout, apiToken }: FetchLiveStatsOptions,
  fetchFn: typeof fetch = fetch
): Promise<SkiRideStats> {
  const url = `${apiBaseUrl}/api/stats/ski-rides?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
  const body = await fetchJson(url, { requestTimeout, apiToken }, fetchFn)

  if (!isSkiRideStats(body)) {
    throw new Error(`Response from ${url} does not match the expected ski ride stats contract`)
  }
  return body
}
