import { afterEach, beforeEach, describe, expect, test, vi, type MockedFunction } from 'vitest'
import Helper from '../../src/backend/Backend'
import { fetchGuestAvatars } from '../../src/backend/resolveAvatars'
import { NodeHelperModule } from 'node_helper'
import { SocketNotification } from '../../src/constants/SocketNotifications'
import skiRides from '../fixtures/ski-rides.json'

const config = { apiBaseUrl: 'http://backend.example:8080/', requestTimeout: 5000, apiToken: 'secret' }
const request = { identifier: 'module_1', config, from: '2026-11-01', to: '2026-12-16' }
const avatarDataUrl = 'data:image/jpeg;base64,AQID'

const jpeg = () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/jpeg' } })

/** Answers the avatar of guest-1 and guest-2 with an image, the other avatars with 404 and the stats with JSON. */
function routeFetch(url: string): Promise<Response> {
  if (url.endsWith('/guest-1/avatar') || url.endsWith('/guest-2/avatar')) return Promise.resolve(jpeg())
  if (url.endsWith('/avatar')) return Promise.resolve(new Response('', { status: 404 }))
  return Promise.resolve(new Response(JSON.stringify(skiRides), { status: 200 }))
}

/** Lets the helper's un-awaited async work finish. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('Backend ski rides', () => {
  let helper: NodeHelperModule
  let send: MockedFunction<typeof helper.sendSocketNotification>
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    helper = new Helper()
    Object.assign(helper, { name: 'MMM-CabinStats' })
    send = helper.sendSocketNotification as MockedFunction<typeof helper.sendSocketNotification>
    fetchMock = vi.fn().mockImplementation(routeFetch)
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
  })

  test('replies with the ski stats and the avatars of the guests, with null for a guest without avatar', async () => {
    helper.socketNotificationReceived(SocketNotification.SKI_RIDES_REQUEST, request)
    await flush()

    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://backend.example:8080/api/stats/ski-rides?from=2026-11-01&to=2026-12-16'
    )
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Accept: 'application/json', 'X-Api-Key': 'secret' })
    expect(fetchMock.mock.calls.slice(1).map(([url]) => url)).toEqual([
      'http://backend.example:8080/api/guests/guest-1/avatar',
      'http://backend.example:8080/api/guests/guest-2/avatar',
      'http://backend.example:8080/api/guests/guest-3/avatar',
      'http://backend.example:8080/api/guests/guest-4/avatar',
    ])
    expect(send).toHaveBeenCalledExactlyOnceWith(SocketNotification.SKI_RIDES_RESPONSE, {
      identifier: 'module_1',
      skiRideStats: skiRides,
      avatars: { 'guest-1': avatarDataUrl, 'guest-2': avatarDataUrl, 'guest-3': null, 'guest-4': null },
      fetchedAt: expect.any(Number),
    })
  })

  test('passes the season the window was asked for back, so the frontend knows what arrived', async () => {
    helper.socketNotificationReceived(SocketNotification.SKI_RIDES_REQUEST, {
      ...request,
      from: '2025-11-01',
      to: '2026-06-01',
      seasonStartYear: 2025,
    })
    await flush()
    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://backend.example:8080/api/stats/ski-rides?from=2025-11-01&to=2026-06-01'
    )
    expect(send).toHaveBeenCalledExactlyOnceWith(
      SocketNotification.SKI_RIDES_RESPONSE,
      expect.objectContaining({ seasonStartYear: 2025 })
    )
  })

  test.each([
    null,
    {},
    { identifier: 'module_1', config },
    { identifier: 'module_1', config, from: '2026-11-01' },
    { identifier: 'module_1', config, from: '2026-11-01', to: 'tomorrow' },
    { identifier: 'module_1', config, from: '2026-11-31', to: '2026-12-16' },
  ])('ignores malformed requests: %p', async (payload) => {
    helper.socketNotificationReceived(SocketNotification.SKI_RIDES_REQUEST, payload)
    await flush()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  test('replies with an error and never fetches without a valid apiBaseUrl', async () => {
    helper.socketNotificationReceived(SocketNotification.SKI_RIDES_REQUEST, { ...request, config: {} })
    await flush()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(send).toHaveBeenCalledExactlyOnceWith(SocketNotification.SKI_RIDES_ERROR, {
      identifier: 'module_1',
      message: expect.stringContaining('apiBaseUrl'),
    })
  })

  test.each([
    ['the backend is down', () => fetchMock.mockRejectedValue(new TypeError('fetch failed')), 'failed'],
    ['the user may not read it', () => fetchMock.mockResolvedValue(new Response('', { status: 403 })), 'status 403'],
    ['the payload is invalid', () => fetchMock.mockResolvedValue(new Response('[]')), 'contract'],
  ])('replies with an error when %s', async (_name, arrange, expectedMessage) => {
    arrange()
    helper.socketNotificationReceived(SocketNotification.SKI_RIDES_REQUEST, request)
    await flush()
    expect(send).toHaveBeenCalledExactlyOnceWith(SocketNotification.SKI_RIDES_ERROR, {
      identifier: 'module_1',
      message: expect.stringContaining(expectedMessage),
    })
  })
})

describe('Backend ski history', () => {
  let helper: NodeHelperModule
  let send: MockedFunction<typeof helper.sendSocketNotification>
  let fetchMock: ReturnType<typeof vi.fn>
  const historyRequest = { identifier: 'module_1', config, startYear: 2025 }

  beforeEach(() => {
    helper = new Helper()
    Object.assign(helper, { name: 'MMM-CabinStats' })
    send = helper.sendSocketNotification as MockedFunction<typeof helper.sendSocketNotification>
    // No seasons at all, so there is no earlier one to go to.
    fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...skiRides, seasons: [] })))
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
  })

  test('replies with the seasons by the year they start in', async () => {
    helper.socketNotificationReceived(SocketNotification.SKI_HISTORY_REQUEST, historyRequest)
    await flush()
    expect(send).toHaveBeenCalledExactlyOnceWith(SocketNotification.SKI_HISTORY_RESPONSE, {
      identifier: 'module_1',
      history: { 2025: { ...skiRides, seasons: [] } },
    })
  })

  test.each([null, { identifier: 'module_1', config }, { identifier: 'module_1', config, startYear: '2025' }])(
    'ignores malformed requests: %p',
    async (payload) => {
      helper.socketNotificationReceived(SocketNotification.SKI_HISTORY_REQUEST, payload)
      await flush()
      expect(fetchMock).not.toHaveBeenCalled()
      expect(send).not.toHaveBeenCalled()
    }
  )

  test('replies with an error without a valid apiBaseUrl or when the backend is down', async () => {
    helper.socketNotificationReceived(SocketNotification.SKI_HISTORY_REQUEST, { ...historyRequest, config: {} })
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    helper.socketNotificationReceived(SocketNotification.SKI_HISTORY_REQUEST, historyRequest)
    await flush()
    expect(send.mock.calls).toEqual([
      [
        SocketNotification.SKI_HISTORY_ERROR,
        { identifier: 'module_1', message: expect.stringContaining('apiBaseUrl') },
      ],
      [SocketNotification.SKI_HISTORY_ERROR, { identifier: 'module_1', message: expect.stringContaining('failed') }],
    ])
  })
})

describe('fetchGuestAvatars', () => {
  const options = { apiBaseUrl: 'http://backend.example:8080', requestTimeout: 5000 }

  test('fetches every guest once and encodes the id', async () => {
    const fetchFn = vi.fn().mockImplementation(() => Promise.resolve(jpeg()))
    const result = await fetchGuestAvatars(['a b', 'a b', 'c'], options, fetchFn)
    expect(result).toEqual({ 'a b': avatarDataUrl, c: avatarDataUrl })
    expect(fetchFn.mock.calls.map(([url]) => url)).toEqual([
      'http://backend.example:8080/api/guests/a%20b/avatar',
      'http://backend.example:8080/api/guests/c/avatar',
    ])
  })

  test('gives null for a guest whose avatar cannot be loaded', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError('fetch failed'))
    await expect(fetchGuestAvatars(['a'], options, fetchFn)).resolves.toEqual({ a: null })
  })
})
