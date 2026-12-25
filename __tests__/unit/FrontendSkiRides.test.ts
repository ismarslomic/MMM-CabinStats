import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { FrontendModule } from '../../src/types/FrontendModule'
import { defaultConfig } from '../../src/types/Config'
import { MM2ModuleHelper } from './mocks/module'
import skiRides from '../fixtures/ski-rides.json'
import previousSeason from '../fixtures/ski-rides-2025.json'

const mockModuleRegister = vi.fn()
const moduleMock: MM2ModuleHelper = { register: mockModuleRegister }
global.Module = moduleMock
const sendSocketNotificationMock = vi.fn()

const apiBaseUrl = 'http://backend.example:8080'
const response = (identifier = 'module_1') => ({
  identifier,
  skiRideStats: skiRides,
  avatars: { 'guest-1': 'data:image/jpeg;base64,AQID' },
  fetchedAt: 1_000,
})

function register(configOverrides: Record<string, unknown> = {}): FrontendModule {
  const call = mockModuleRegister.mock.lastCall as [string, FrontendModule]
  return {
    ...call[1],
    name: 'MMM-CabinStats',
    config: { ...defaultConfig, apiBaseUrl, display: 'ski-rides', ...configOverrides },
    identifier: 'module_1',
    updateDom: vi.fn(),
    file: (fileName: string) => `/file/${fileName}`,
    sendSocketNotification: sendSocketNotificationMock,
  }
}

describe('Frontend display ski-rides', () => {
  let Log: typeof import('logger')

  beforeEach(async () => {
    vi.resetModules()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date('2026-12-15T18:34:00'))
    await import('../../src/frontend/Frontend')
    Log = await import('logger')
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.useRealTimers()
  })

  it('requests the ski rides from the start of the season up to and including today, not the live stats', () => {
    const instance = register()
    instance.loadData()
    expect(sendSocketNotificationMock).toHaveBeenCalledExactlyOnceWith('SKI_RIDES_REQUEST', {
      identifier: 'module_1',
      config: instance.config,
      from: '2026-11-01',
      to: '2026-12-16',
    })
  })

  it('does not request anything in the summer season and starts no fact timers, only polling and the age refresh', () => {
    vi.setSystemTime(new Date('2027-06-01T08:00:00'))
    const instance = register()
    instance.start()
    expect(sendSocketNotificationMock).not.toHaveBeenCalled()
    // The polling timer and the age refresh, no fact rotation.
    expect(vi.getTimerCount()).toBe(2)
    expect(instance.getTemplateData()).toMatchObject({ view: 'empty', skiRides: null })
  })

  it('renders the ski rides after a socket response, with the formatted latest day', () => {
    const instance = register()
    instance.start()
    vi.mocked(instance.updateDom).mockClear()
    instance.socketNotificationReceived('SKI_RIDES_RESPONSE', response())

    const data = instance.getTemplateData()
    expect(data.view).toBe('ski-rides')
    expect(data.skiRides).toMatchObject({ seasonName: '2026/2027', latestDayLabel: 'søndag 6. des.' })
    expect(data.skiRides?.dayGuests).toHaveLength(2)
    expect(data.skiRides?.seasonGuests[0]).toMatchObject({
      firstName: 'Anna',
      avatarUrl: 'data:image/jpeg;base64,AQID',
    })
    expect(instance.updateDom).toHaveBeenCalledExactlyOnceWith(1000)
  })

  it('says how long ago the ski rides arrived, and renders again when the text changes', () => {
    const instance = register()
    instance.start()
    instance.socketNotificationReceived('SKI_RIDES_RESPONSE', response())
    expect(instance.getTemplateData().updated).toEqual({ unit: 'now', count: 0 })

    vi.advanceTimersByTime(4 * 60_000)
    expect(instance.getTemplateData().updated).toEqual({ unit: 'minute', count: 4 })

    vi.mocked(instance.updateDom).mockClear()
    vi.advanceTimersByTime(60_000)
    expect(instance.updateDom).toHaveBeenCalledExactlyOnceWith(0)
    expect(instance.getTemplateData().updated).toEqual({ unit: 'minute', count: 5 })
  })

  it('counts the age with the clock of the browser, not the clock of the helper', () => {
    const instance = register()
    instance.start()
    // The helper's clock is an hour behind or ahead: it does not matter.
    for (const fetchedAt of [Date.now() - 3_600_000, Date.now() + 3_600_000]) {
      instance.socketNotificationReceived('SKI_RIDES_RESPONSE', { ...response(), fetchedAt })
      expect(instance.getTemplateData().updated).toEqual({ unit: 'now', count: 0 })
    }
  })

  it('shows the new age within seconds of the minute, also when the data arrived after the module started', () => {
    const instance = register()
    instance.start()
    // The data arrives half a second after the start, like in real life.
    vi.advanceTimersByTime(500)
    instance.socketNotificationReceived('SKI_RIDES_RESPONSE', response())
    expect(instance.getTemplateData().updated).toEqual({ unit: 'now', count: 0 })

    // 59.5 seconds old: still under a minute, so nothing changes.
    vi.advanceTimersByTime(59_000)
    vi.mocked(instance.updateDom).mockClear()
    vi.advanceTimersByTime(500)
    expect(instance.updateDom).not.toHaveBeenCalled()

    // A few seconds later it is a minute old, and the line must change then, not a minute after that.
    vi.advanceTimersByTime(10_000)
    expect(instance.updateDom).toHaveBeenCalledExactlyOnceWith(0)
    expect(instance.getTemplateData().updated).toEqual({ unit: 'minute', count: 1 })
  })

  it('renders again only when the age shown changes', () => {
    const instance = register()
    instance.start()
    instance.socketNotificationReceived('SKI_RIDES_RESPONSE', response())
    instance.getTemplateData()
    vi.mocked(instance.updateDom).mockClear()

    // Six checks in the first minute: no change in the text, so no render.
    vi.advanceTimersByTime(50_000)
    expect(instance.updateDom).not.toHaveBeenCalled()
  })

  it('does not render again every minute before the first response, and stops the timer', () => {
    const instance = register()
    instance.start()
    vi.mocked(instance.updateDom).mockClear()
    vi.advanceTimersByTime(60_000)
    expect(instance.updateDom).not.toHaveBeenCalled()

    instance.stopRotation()
    expect(vi.getTimerCount()).toBe(1)
  })

  it('ignores a response for another instance and an invalid response', () => {
    const instance = register()
    instance.start()
    vi.mocked(instance.updateDom).mockClear()
    instance.socketNotificationReceived('SKI_RIDES_RESPONSE', response('module_2'))
    expect(instance.getTemplateData().view).toBe('empty')
    instance.socketNotificationReceived('SKI_RIDES_RESPONSE', { identifier: 'module_1', skiRideStats: {} })
    expect(instance.getTemplateData().view).toBe('empty')
    expect(Log.error).toHaveBeenCalledWith(expect.stringContaining('invalid ski rides response'))
    expect(instance.updateDom).not.toHaveBeenCalled()
  })

  it('keeps the last ski rides when a later request fails, and logs the error for this instance only', () => {
    const instance = register()
    instance.start()
    instance.socketNotificationReceived('SKI_RIDES_RESPONSE', response())
    instance.socketNotificationReceived('SKI_RIDES_ERROR', { identifier: 'module_2', message: 'other' })
    expect(Log.error).not.toHaveBeenCalledWith(expect.stringContaining('other'))
    instance.socketNotificationReceived('SKI_RIDES_ERROR', { identifier: 'module_1', message: 'status 500' })
    expect(Log.error).toHaveBeenCalledWith(expect.stringContaining('status 500'))
    expect(instance.getTemplateData().view).toBe('ski-rides')
  })

  it('drops the ski rides when the summer season begins', () => {
    const instance = register()
    instance.start()
    instance.socketNotificationReceived('SKI_RIDES_RESPONSE', response())
    vi.mocked(instance.updateDom).mockClear()
    sendSocketNotificationMock.mockClear()

    vi.setSystemTime(new Date('2027-06-01T08:00:00'))
    instance.loadData()

    expect(sendSocketNotificationMock).not.toHaveBeenCalledWith('SKI_RIDES_REQUEST', expect.anything())
    expect(instance.getTemplateData().view).toBe('empty')
    expect(instance.updateDom).toHaveBeenCalledExactlyOnceWith(1000)
  })

  describe('season buttons', () => {
    const olderResponse = () => ({
      ...response(),
      skiRideStats: previousSeason,
      avatars: { 'guest-1': 'data:image/jpeg;base64,AQID', 'guest-9': 'data:image/jpeg;base64,BAUG' },
      seasonStartYear: 2025,
    })

    function started() {
      const instance = register()
      instance.start()
      instance.socketNotificationReceived('SKI_RIDES_RESPONSE', response())
      vi.mocked(instance.updateDom).mockClear()
      sendSocketNotificationMock.mockClear()
      return instance
    }

    it('asks for the whole previous season, and waits with the buttons until it arrives', () => {
      const instance = started()
      instance.stepSeason(-1)

      expect(sendSocketNotificationMock).toHaveBeenCalledExactlyOnceWith('SKI_RIDES_REQUEST', {
        identifier: 'module_1',
        config: instance.config,
        from: '2025-11-01',
        to: '2026-06-01',
        seasonStartYear: 2025,
      })
      expect(instance.getTemplateData().skiRides?.seasonNavigation.loading).toBe(true)
      expect(instance.getTemplateData().skiRides?.seasonName).toBe('2026/2027')

      // A second tap while it loads does nothing.
      instance.stepSeason(-1)
      expect(sendSocketNotificationMock).toHaveBeenCalledTimes(1)
    })

    it('shows the season when it arrives, and keeps the age of the current season and the avatars', () => {
      const instance = started()
      instance.stepSeason(-1)
      instance.socketNotificationReceived('SKI_RIDES_RESPONSE', olderResponse())

      const data = instance.getTemplateData()
      expect(data.skiRides?.seasonName).toBe('2025/2026')
      expect(data.skiRides?.seasonNavigation).toEqual({ canGoPrevious: false, canGoNext: true, loading: false })
      // The latest ski day is still the one of the current season.
      expect(data.skiRides?.latestDay).toBe('2026-12-06')
      expect(instance.state?.skiRideAvatars).toMatchObject({
        'guest-1': expect.any(String),
        'guest-9': expect.any(String),
      })
      expect(instance.state?.skiRideStats).toBe(skiRides)
    })

    it('goes back to the current season without a request, and opens the older season again from memory', () => {
      const instance = started()
      instance.stepSeason(-1)
      instance.socketNotificationReceived('SKI_RIDES_RESPONSE', olderResponse())
      sendSocketNotificationMock.mockClear()

      instance.stepSeason(1)
      expect(instance.getTemplateData().skiRides?.seasonName).toBe('2026/2027')
      instance.stepSeason(-1)
      expect(instance.getTemplateData().skiRides?.seasonName).toBe('2025/2026')
      expect(sendSocketNotificationMock).not.toHaveBeenCalled()
    })

    it('does not step to a season that does not exist', () => {
      const instance = started()
      instance.stepSeason(1)
      expect(sendSocketNotificationMock).not.toHaveBeenCalled()
      expect(instance.updateDom).not.toHaveBeenCalled()

      instance.stepSeason(-1)
      instance.socketNotificationReceived('SKI_RIDES_RESPONSE', olderResponse())
      sendSocketNotificationMock.mockClear()
      instance.stepSeason(-1)
      expect(sendSocketNotificationMock).not.toHaveBeenCalled()
    })

    it('returns to the current season after a minute without a touch', () => {
      const instance = started()
      instance.stepSeason(-1)
      instance.socketNotificationReceived('SKI_RIDES_RESPONSE', olderResponse())
      vi.mocked(instance.updateDom).mockClear()

      vi.advanceTimersByTime(59_000)
      expect(instance.getTemplateData().skiRides?.seasonName).toBe('2025/2026')
      vi.advanceTimersByTime(1_000)
      expect(instance.getTemplateData().skiRides?.seasonName).toBe('2026/2027')
      // With the animation of the module, like any other change of season.
      expect(instance.updateDom).toHaveBeenCalledWith(1000)
    })

    it('does not touch the season shown when the current season is polled again', () => {
      const instance = started()
      instance.stepSeason(-1)
      instance.socketNotificationReceived('SKI_RIDES_RESPONSE', olderResponse())
      instance.socketNotificationReceived('SKI_RIDES_RESPONSE', response())
      expect(instance.getTemplateData().skiRides?.seasonName).toBe('2025/2026')
    })

    it('lets the buttons work again when the season could not be loaded', () => {
      const instance = started()
      instance.stepSeason(-1)
      instance.socketNotificationReceived('SKI_RIDES_ERROR', { identifier: 'module_1', message: 'status 500' })
      expect(instance.getTemplateData().skiRides?.seasonNavigation.loading).toBe(false)
      expect(instance.getTemplateData().skiRides?.seasonName).toBe('2026/2027')
    })

    it('forgets the browsed seasons when the summer season begins', () => {
      const instance = started()
      instance.stepSeason(-1)
      instance.socketNotificationReceived('SKI_RIDES_RESPONSE', olderResponse())
      vi.setSystemTime(new Date('2027-06-01T08:00:00'))
      instance.loadData()
      expect(instance.state?.skiSeasons).toBeUndefined()
      expect(instance.state?.viewedSeasonYear).toBeUndefined()
    })
  })
})

describe('Frontend ski view of a guest', () => {
  beforeEach(async () => {
    vi.resetModules()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date('2026-12-15T18:34:00'))
    vi.stubGlobal('document', { addEventListener: vi.fn(), removeEventListener: vi.fn() })
    await import('../../src/frontend/Frontend')
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  /** An instance with ski rides, whose views are not rendered: there is no DOM here. */
  function loaded(configOverrides: Record<string, unknown> = {}) {
    const instance = register(configOverrides)
    instance.renderSkiGuestView = vi.fn()
    instance.start()
    instance.socketNotificationReceived('SKI_RIDES_RESPONSE', response())
    sendSocketNotificationMock.mockClear()
    return instance
  }

  it('opens the ski view from an avatar and requests the history once', () => {
    const instance = loaded()
    instance.openGuestView('guest-1')
    expect(instance.state?.skiGuestView).toMatchObject({ firstName: 'Anna', status: 'loading', year: 2026 })
    expect(sendSocketNotificationMock).toHaveBeenCalledExactlyOnceWith('SKI_HISTORY_REQUEST', {
      identifier: 'module_1',
      config: instance.config,
      startYear: 2026,
    })

    instance.socketNotificationReceived('SKI_HISTORY_RESPONSE', {
      identifier: 'module_1',
      history: { 2026: skiRides, 2025: previousSeason },
    })
    expect(instance.state?.skiGuestView?.status).toBe('loaded')
  })

  it('shows the error state, and ignores replies for other instances', () => {
    const instance = loaded()
    instance.openGuestView('guest-1')
    instance.socketNotificationReceived('SKI_HISTORY_ERROR', { identifier: 'module_2', message: 'nope' })
    expect(instance.state?.skiGuestView?.status).toBe('loading')
    instance.socketNotificationReceived('SKI_HISTORY_ERROR', { identifier: 'module_1', message: 'nope' })
    expect(instance.state?.skiGuestView?.status).toBe('error')
  })

  it('closes by itself after the timeout', () => {
    const instance = loaded()
    instance.openGuestView('guest-1')
    vi.advanceTimersByTime(60_000)
    expect(instance.state?.skiGuestView).toBeUndefined()
  })

  it('does not open with guestView off or for an unknown guest', () => {
    for (const [instance, guestId] of [
      [loaded({ guestView: false }), 'guest-1'],
      [loaded(), 'nobody'],
    ] as const) {
      instance.openGuestView(guestId)
      expect(instance.state?.skiGuestView).toBeUndefined()
    }
    expect(sendSocketNotificationMock).not.toHaveBeenCalled()
  })

  it('renders the view, steps between the seasons and retries', () => {
    const instance = register()
    instance.start()
    instance.socketNotificationReceived('SKI_RIDES_RESPONSE', response())
    instance.renderOverlay = vi.fn()
    const rendered = () => vi.mocked(instance.renderOverlay).mock.lastCall!
    instance.openGuestView('guest-1')
    expect(rendered()[0]).toBe('templates/ski-guest-view.njk')

    instance.socketNotificationReceived('SKI_HISTORY_RESPONSE', {
      identifier: 'module_1',
      history: { 2026: skiRides, 2025: previousSeason },
    })
    rendered()[2].onSeasonStep!(-1)
    expect(rendered()[1]).toMatchObject({ profile: { seasonName: '2025/2026' } })

    // There is no season before the oldest one, so nothing is rendered again.
    const renders = vi.mocked(instance.renderOverlay).mock.calls.length
    rendered()[2].onSeasonStep!(-1)
    expect(instance.renderOverlay).toHaveBeenCalledTimes(renders)

    sendSocketNotificationMock.mockClear()
    rendered()[2].onRetry()
    expect(instance.state?.skiGuestView?.status).toBe('loading')
    expect(sendSocketNotificationMock).toHaveBeenCalledExactlyOnceWith(
      'SKI_HISTORY_REQUEST',
      expect.objectContaining({ startYear: 2026 })
    )
  })

  it('logs an invalid history reply and keeps waiting', async () => {
    const Log = await import('logger')
    const instance = loaded()
    instance.openGuestView('guest-1')
    instance.socketNotificationReceived('SKI_HISTORY_RESPONSE', { identifier: 'module_1' })
    instance.socketNotificationReceived('SKI_HISTORY_ERROR', null)
    expect(Log.error).toHaveBeenCalledWith('MMM-CabinStats received an invalid ski history response')
    expect(Log.error).toHaveBeenCalledWith('MMM-CabinStats received an invalid ski history error')
    expect(instance.state?.skiGuestView?.status).toBe('loading')
  })

  it('logs a template that cannot be rendered', async () => {
    const Log = await import('logger')
    const instance = register()
    instance.nunjucksEnvironment = () => ({
      render: (_name, _context, callback) => callback(new Error('broken'), null),
    })
    instance.renderOverlay('templates/ski-guest-view.njk', {}, { onRetry: vi.fn() })
    expect(Log.error).toHaveBeenCalledWith('MMM-CabinStats could not render templates/ski-guest-view.njk: broken')
    expect(instance.guestOverlay).toBeUndefined()
  })

  it('does nothing when there is no view, state or season data left to work with', async () => {
    const Log = await import('logger')
    const instance = register()
    // Before the start there is no state at all.
    instance.closeGuestView()
    instance.renderOverlay = vi.fn()
    instance.renderSkiGuestView()
    instance.renderGuestView()
    expect(instance.renderOverlay).not.toHaveBeenCalled()

    instance.start()
    instance.socketNotificationReceived('SKI_RIDES_RESPONSE', response())
    instance.openGuestView('guest-1')
    // The summer came while the view was open, so there is no season to retry with.
    instance.state!.skiRideStats = undefined
    sendSocketNotificationMock.mockClear()
    vi.mocked(instance.renderOverlay).mock.lastCall![2].onRetry()
    expect(sendSocketNotificationMock).not.toHaveBeenCalled()
    expect(Log.error).not.toHaveBeenCalled()
  })

  it('logs a template that renders nothing', async () => {
    const Log = await import('logger')
    const instance = register()
    instance.nunjucksEnvironment = () => ({ render: (_name, _context, callback) => callback(null, null) })
    instance.renderOverlay('templates/ski-guest-view.njk', {}, { onRetry: vi.fn() })
    expect(Log.error).toHaveBeenCalledWith('MMM-CabinStats could not render templates/ski-guest-view.njk: no output')
  })
})
