import { describe, expect, test, vi } from 'vitest'
import { fetchSkiRideStats } from '../../src/backend/fetchSkiRideStats'
import fixture from '../fixtures/ski-rides.json'

const options = { apiBaseUrl: 'http://backend.example:8080', requestTimeout: 5000 }

function jsonResponse(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), { status: 200, ...init })
}

describe('fetchSkiRideStats', () => {
  test('requests /api/stats/ski-rides with the window and returns the validated payload', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(fixture))

    await expect(fetchSkiRideStats('2026-11-01', '2026-12-16', options, fetchFn)).resolves.toEqual(fixture)

    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('http://backend.example:8080/api/stats/ski-rides?from=2026-11-01&to=2026-12-16')
    expect(init.headers).toEqual({ Accept: 'application/json' })
  })

  test('sends the apiToken as X-Api-Key header', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(fixture))
    await fetchSkiRideStats('2026-11-01', '2026-12-16', { ...options, apiToken: 'secret' }, fetchFn)
    expect(fetchFn.mock.calls[0][1].headers).toEqual({ Accept: 'application/json', 'X-Api-Key': 'secret' })
  })

  test.each([400, 403, 500])('rejects status %i', async (status) => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('nope', { status }))
    await expect(fetchSkiRideStats('2026-11-01', '2026-12-16', options, fetchFn)).rejects.toThrow(
      `failed with status ${status}`
    )
  })

  test.each([[[]], ['text'], [null], [{}], [{ ...fixture, seasons: 'x' }]])('rejects the payload %j', async (body) => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(body))
    await expect(fetchSkiRideStats('2026-11-01', '2026-12-16', options, fetchFn)).rejects.toThrow(
      'ski ride stats contract'
    )
  })
})
