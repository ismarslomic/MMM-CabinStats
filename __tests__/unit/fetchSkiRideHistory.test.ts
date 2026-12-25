import { describe, expect, it, vi } from 'vitest'
import { fetchSkiRideHistory, maximumSeasons } from '../../src/backend/fetchSkiRideHistory'
import current from '../fixtures/ski-rides.json'
import previous from '../fixtures/ski-rides-2025.json'

const options = { apiBaseUrl: 'http://backend.example:8080', requestTimeout: 1000, apiToken: undefined }
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

describe('fetchSkiRideHistory', () => {
  it('fetches season by season until there is no previous one', async () => {
    const fetchFn = vi.fn<typeof fetch>(async (url) => json(String(url).includes('from=2025') ? previous : current))
    const history = await fetchSkiRideHistory(2026, options, fetchFn)
    expect(Object.keys(history)).toEqual(['2025', '2026'])
    expect(fetchFn.mock.calls.map(([url]) => String(url).split('?')[1])).toEqual([
      'from=2026-11-01&to=2027-06-01',
      'from=2025-11-01&to=2026-06-01',
    ])
  })

  it('stops at the upper bound', async () => {
    const fetchFn = vi.fn<typeof fetch>(async (url) => {
      const year = Number(/from=(\d{4})/.exec(String(url))![1])
      return json({ ...current, seasons: [{ ...current.seasons[0], name: `${year}/${year + 1}` }] })
    })
    await fetchSkiRideHistory(2026, options, fetchFn)
    expect(fetchFn).toHaveBeenCalledTimes(maximumSeasons)
  })

  it('fails when one season fails', async () => {
    const fetchFn = vi.fn<typeof fetch>(async (url) =>
      String(url).includes('from=2025') ? new Response('', { status: 503 }) : json(current)
    )
    await expect(fetchSkiRideHistory(2026, options, fetchFn)).rejects.toThrow()
  })
})
