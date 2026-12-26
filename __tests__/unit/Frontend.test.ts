import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FrontendModule } from '../../src/types/FrontendModule'
import { defaultConfig } from '../../src/types/Config'
import { hemsedalSkistarWebcams } from '../../src/types/SkistarWebcams'
import { toFactView } from '../../src/frontend/factView'
import { MM2ModuleHelper } from './mocks/module'
import occupiedMixed from '../fixtures/occupied-mixed.json'
import notOccupiedNext from '../fixtures/not-occupied-next.json'
import guestProfile from '../fixtures/guest-profile-regular.json'

vi.mock('../../src/frontend/guestOverlay', () => ({
  createGuestOverlay: vi.fn(),
  scrollToLatest: vi.fn(),
  updateGuestOverlayFact: vi.fn(),
}))

type RenderCallback = (error: Error | null, html: string | null) => void
/** The nunjucks environment of the module: renders at once, so the guest view appears synchronously in the tests. */
const renderMock = vi.fn((_template: string, _context: object, callback: RenderCallback) =>
  callback(null, '<div class="cabin-overlay"></div>')
)

const mockModuleRegister = vi.fn()
const moduleMock: MM2ModuleHelper = { register: mockModuleRegister }
global.Module = moduleMock
const sendSocketNotificationMock = vi.fn()

const apiBaseUrl = 'http://backend.example:8080'

const response = (liveStats: unknown, identifier = 'module_1') => ({ identifier, liveStats, fetchedAt: 1_000 })

describe('Frontend', () => {
  // resetModules gives the frontend its own logger mock instance, so import the one it uses.
  let Log: typeof import('logger')

  beforeEach(async () => {
    vi.resetModules()
    await import('../../src/frontend/Frontend')
    Log = await import('logger')
  })

  it('should register client implementation', () => {
    expect(mockModuleRegister).toHaveBeenCalled()

    const { name, implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall)
    expect(name).toBe('MMM-CabinStats')
    expect(implementation.defaults).toEqual({
      apiBaseUrl: undefined,
      updateInterval: 600_000,
      requestTimeout: 10_000,
      guestFactInterval: 18_000,
      cabinFactInterval: 45_000,
      display: 'full',
      guestView: true,
      guestViewTimeout: 60_000,
      guestViewFactInterval: 7_000,
      showNextVisit: true,
      showCabinFacts: true,
      pauseWhenHidden: false,
      animationSpeed: 1_000,
      skistarWebcams: hemsedalSkistarWebcams,
      skistarWebcamInterval: 15_000,
      skistarWebcamRefreshInterval: 300_000,
      skistarWebcamBaseUrl: 'https://www.skistar.com',
    })
    expect(typeof implementation.start).toBe('function')
    expect(typeof implementation.getStyles).toBe('function')
    expect(typeof implementation.getTemplate).toBe('function')
    expect(typeof implementation.getTemplateData).toBe('function')
    expect(typeof implementation.socketNotificationReceived).toBe('function')
  })

  describe('rendering', () => {
    it('renders nothing before the first socket response', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall)
      implementation.start()
      expect(implementation.getTemplateData().view).toBe('empty')
    })

    it('renders the config error without apiBaseUrl, never fetches and never starts timers', () => {
      vi.useFakeTimers()
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, {
        apiBaseUrl: undefined,
      })
      implementation.start()
      expect(implementation.getTemplateData().view).toBe('config-error')
      expect(sendSocketNotificationMock).not.toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0)
      expect(Log.error).toHaveBeenCalledWith(expect.stringContaining('apiBaseUrl'))
      vi.useRealTimers()
    })

    it('logs invalid options and uses the defaults', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, { updateInterval: -5 })
      implementation.start()
      expect(Log.error).toHaveBeenCalledWith(expect.stringContaining('invalid updateInterval'))
    })

    it('renders the occupied view after a socket response', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall)
      implementation.start()
      vi.mocked(implementation.updateDom).mockClear()
      implementation.socketNotificationReceived('LIVE_STATS_RESPONSE', response(occupiedMixed))
      const data = implementation.getTemplateData()
      expect(data.view).toBe('occupied')
      expect(data.guests.map((g) => g.firstName)).toEqual(['Anna', 'Bjørn', 'Carl'])
      expect(implementation.updateDom).toHaveBeenCalledExactlyOnceWith(1000)
    })

    it('renders the compact view when the cabin is not occupied', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall)
      implementation.socketNotificationReceived('LIVE_STATS_RESPONSE', response(notOccupiedNext))
      expect(implementation.getTemplateData().view).toBe('compact')
    })
  })

  describe('socket instance isolation', () => {
    it('includes the instance identifier with the request', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall)
      implementation.loadData()
      expect(sendSocketNotificationMock).toHaveBeenLastCalledWith('LIVE_STATS_REQUEST', {
        identifier: 'module_1',
        config: implementation.config,
      })
    })

    it('keeps independent data across interleaved responses', () => {
      const first = checkAndExtractRegistration(mockModuleRegister.mock.lastCall).implementation
      const second: FrontendModule = {
        ...checkAndExtractRegistration(mockModuleRegister.mock.lastCall).implementation,
        identifier: 'module_2',
      }
      for (const instance of [first, second]) {
        instance.socketNotificationReceived('LIVE_STATS_RESPONSE', response(occupiedMixed, 'module_1'))
        instance.socketNotificationReceived('LIVE_STATS_RESPONSE', response(notOccupiedNext, 'module_2'))
      }
      expect(first.getTemplateData().view).toBe('occupied')
      expect(second.getTemplateData().view).toBe('compact')
      expect(first.updateDom).toHaveBeenCalledTimes(1)
      expect(second.updateDom).toHaveBeenCalledTimes(1)
    })

    it('ignores errors for other instances', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall)
      implementation.socketNotificationReceived('LIVE_STATS_ERROR', { identifier: 'module_2', message: 'boom' })
      expect(Log.error).not.toHaveBeenCalled()
    })
  })

  it.each([
    null,
    {},
    { identifier: 'module_1', fetchedAt: 1, liveStats: { isOccupied: true } },
    { identifier: 'module_1', fetchedAt: NaN, liveStats: occupiedMixed },
    { identifier: 'module_1', fetchedAt: 1e30, liveStats: 'text' },
  ])('ignores malformed socket responses: %p', (payload) => {
    const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall)
    implementation.start()
    vi.mocked(implementation.updateDom).mockClear()
    implementation.socketNotificationReceived('LIVE_STATS_RESPONSE', payload)
    expect(implementation.getTemplateData().view).toBe('empty')
    expect(implementation.updateDom).not.toHaveBeenCalled()
  })

  it('keeps the last good data and does not re-render on an error', () => {
    const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall)
    implementation.socketNotificationReceived('LIVE_STATS_RESPONSE', response(occupiedMixed))
    vi.mocked(implementation.updateDom).mockClear()
    implementation.socketNotificationReceived('LIVE_STATS_ERROR', { identifier: 'module_1', message: 'boom' })
    expect(implementation.getTemplateData().view).toBe('occupied')
    expect(implementation.updateDom).not.toHaveBeenCalled()
    expect(Log.error).toHaveBeenCalledWith(expect.stringContaining('boom'))
  })

  it('logs malformed errors and unknown notifications', () => {
    const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall)
    implementation.socketNotificationReceived('LIVE_STATS_ERROR', {})
    implementation.socketNotificationReceived('SOMETHING_ELSE', {})
    expect(Log.error).toHaveBeenCalledTimes(2)
  })

  describe('polling lifecycle', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      sendSocketNotificationMock.mockClear()
    })

    afterEach(() => {
      vi.clearAllTimers()
      vi.useRealTimers()
    })

    it('uses the configured interval and keeps only one polling timer after repeated start', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, {
        updateInterval: 2000,
      })
      implementation.start()
      implementation.start()
      // One polling timer plus the two rotation timers.
      expect(vi.getTimerCount()).toBe(3)
      sendSocketNotificationMock.mockClear()
      vi.advanceTimersByTime(1999)
      expect(sendSocketNotificationMock).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1)
      expect(sendSocketNotificationMock).toHaveBeenCalledTimes(1)
    })

    it('pauses when opted in and refreshes once on resume', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, {
        pauseWhenHidden: true,
        updateInterval: 10_000,
      })
      implementation.start()
      implementation.suspend()
      sendSocketNotificationMock.mockClear()
      vi.advanceTimersByTime(60_000)
      expect(sendSocketNotificationMock).not.toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0)
      implementation.resume()
      implementation.resume()
      expect(sendSocketNotificationMock).toHaveBeenCalledTimes(1)
      expect(vi.getTimerCount()).toBe(3)
      vi.advanceTimersByTime(10_000)
      expect(sendSocketNotificationMock).toHaveBeenCalledTimes(2)
    })

    it('continues polling and rotating while hidden by default', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, {
        updateInterval: 10_000,
      })
      implementation.start()
      implementation.suspend()
      sendSocketNotificationMock.mockClear()
      vi.advanceTimersByTime(10_000)
      expect(sendSocketNotificationMock).toHaveBeenCalledTimes(1)
      implementation.resume()
      expect(vi.getTimerCount()).toBe(3)
      expect(sendSocketNotificationMock).toHaveBeenCalledTimes(1)
    })

    it.each([0, -1, NaN, Infinity, 2147483648, 1.5])(
      'falls back to the default for invalid intervals: %p',
      (updateInterval) => {
        const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, { updateInterval })
        implementation.startPolling()
        vi.advanceTimersByTime(defaultConfig.updateInterval - 1)
        expect(sendSocketNotificationMock).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(sendSocketNotificationMock).toHaveBeenCalledTimes(1)
      }
    )
  })

  describe('fact rotation', () => {
    const options = { guestFactInterval: 10_000, cabinFactInterval: 30_000, animationSpeed: 0 }

    beforeEach(() => {
      vi.useFakeTimers()
    })

    afterEach(() => {
      vi.clearAllTimers()
      vi.useRealTimers()
    })

    it('rotates the guest facts on their interval and wraps around', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, options)
      implementation.start()
      implementation.socketNotificationReceived('LIVE_STATS_RESPONSE', response(occupiedMixed))
      expect(implementation.getTemplateData().guestFact?.text).toBe('Anna har vært på hytta flest ganger.')
      vi.advanceTimersByTime(10_000)
      expect(implementation.getTemplateData().guestFact?.text).toBe('Dette er Carls første besøk!')
      vi.advanceTimersByTime(10_000)
      expect(implementation.getTemplateData().guestFact?.text).toBe('Gjengen har vært samlet 5 ganger.')
      vi.advanceTimersByTime(10_000)
      expect(implementation.getTemplateData().guestFact?.text).toBe('Anna har vært på hytta flest ganger.')
    })

    it('rotates the cabin facts independently on their own interval', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, options)
      implementation.start()
      implementation.socketNotificationReceived('LIVE_STATS_RESPONSE', response(occupiedMixed))
      expect(implementation.getTemplateData().cabinFact?.text).toBe('Hytta har vært besøkt 120 ganger.')
      vi.advanceTimersByTime(30_000)
      expect(implementation.getTemplateData().cabinFact?.text).toBe('Det er 300 netter totalt.')
      vi.advanceTimersByTime(30_000)
      expect(implementation.getTemplateData().cabinFact?.text).toBe('Hytta har vært besøkt 120 ganger.')
    })

    it('does not re-render when there is at most one fact', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, options)
      implementation.start()
      implementation.socketNotificationReceived(
        'LIVE_STATS_RESPONSE',
        response({
          ...occupiedMixed,
          guestFunFacts: occupiedMixed.guestFunFacts.slice(0, 1),
          cabinFunFacts: occupiedMixed.cabinFunFacts.slice(0, 1),
        })
      )
      vi.mocked(implementation.updateDom).mockClear()
      vi.advanceTimersByTime(60_000)
      expect(implementation.updateDom).not.toHaveBeenCalled()
    })

    it('does not rotate guest facts when the cabin is not occupied', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, options)
      implementation.start()
      implementation.socketNotificationReceived(
        'LIVE_STATS_RESPONSE',
        response({ ...notOccupiedNext, cabinFunFacts: [] })
      )
      vi.mocked(implementation.updateDom).mockClear()
      vi.advanceTimersByTime(60_000)
      expect(implementation.updateDom).not.toHaveBeenCalled()
    })

    it('does not rotate cabin facts when showCabinFacts is off', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, {
        ...options,
        showCabinFacts: false,
      })
      implementation.start()
      implementation.socketNotificationReceived('LIVE_STATS_RESPONSE', response({ ...notOccupiedNext }))
      vi.mocked(implementation.updateDom).mockClear()
      vi.advanceTimersByTime(60_000)
      expect(implementation.updateDom).not.toHaveBeenCalled()
    })

    it('keeps the index in range and restarts the timers when new data arrives', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, options)
      implementation.start()
      implementation.socketNotificationReceived('LIVE_STATS_RESPONSE', response(occupiedMixed))
      vi.advanceTimersByTime(20_000)
      expect(implementation.getTemplateData().guestFact?.text).toBe('Gjengen har vært samlet 5 ganger.')

      vi.advanceTimersByTime(5_000)
      implementation.socketNotificationReceived(
        'LIVE_STATS_RESPONSE',
        response({ ...occupiedMixed, guestFunFacts: occupiedMixed.guestFunFacts.slice(0, 2) })
      )
      expect(implementation.getTemplateData().guestFact?.text).toBe('Dette er Carls første besøk!')
      // The timers restarted with the new data: still 3 timers, and the next rotation is a full interval away.
      expect(vi.getTimerCount()).toBe(3)
      vi.advanceTimersByTime(9_999)
      expect(implementation.getTemplateData().guestFact?.text).toBe('Dette er Carls første besøk!')
      vi.advanceTimersByTime(1)
      expect(implementation.getTemplateData().guestFact?.text).toBe('Anna har vært på hytta flest ganger.')
    })

    it('stops rotating on suspend when pauseWhenHidden is set and resumes with one set of timers', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, {
        ...options,
        pauseWhenHidden: true,
      })
      implementation.start()
      implementation.socketNotificationReceived('LIVE_STATS_RESPONSE', response(occupiedMixed))
      implementation.suspend()
      // A response while hidden must not restart the timers.
      implementation.socketNotificationReceived('LIVE_STATS_RESPONSE', response(occupiedMixed))
      expect(vi.getTimerCount()).toBe(0)
      implementation.resume()
      implementation.resume()
      expect(vi.getTimerCount()).toBe(3)
    })
  })

  describe('guest view', () => {
    type OverlayHandlers = { onClose: () => void; onRetry: () => void; onActivity: () => void }
    type OverlayModel = {
      guestId: string
      status: string
      fullName: string
      profile?: { totalVisits: number; facts: string[] }
    }

    let createGuestOverlay: ReturnType<typeof vi.fn>
    let updateGuestOverlayFact: ReturnType<typeof vi.fn>
    let overlays: { remove: ReturnType<typeof vi.fn>; replaceWith: ReturnType<typeof vi.fn> }[]
    const documentMock = { body: { append: vi.fn() }, addEventListener: vi.fn(), removeEventListener: vi.fn() }

    const lastModel = () => renderMock.mock.lastCall![1] as OverlayModel
    const lastHandlers = () => createGuestOverlay.mock.lastCall![1] as OverlayHandlers

    const loaded = (configOverrides: Record<string, unknown> = {}) => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall, configOverrides)
      implementation.start()
      implementation.socketNotificationReceived('LIVE_STATS_RESPONSE', response(occupiedMixed))
      sendSocketNotificationMock.mockClear()
      return implementation
    }

    const guestResponse = (guestId = 'guest-1', identifier = 'module_1') => ({
      identifier,
      guestId,
      profile: guestProfile,
    })

    beforeEach(async () => {
      overlays = []
      ;({ createGuestOverlay, updateGuestOverlayFact } =
        (await import('../../src/frontend/guestOverlay')) as unknown as {
          createGuestOverlay: ReturnType<typeof vi.fn>
          updateGuestOverlayFact: ReturnType<typeof vi.fn>
        })
      createGuestOverlay.mockImplementation(() => {
        const overlay = {
          remove: vi.fn(),
          replaceWith: vi.fn(),
          querySelector: vi.fn(() => ({ focus: vi.fn() })),
        }
        overlays.push(overlay)
        return overlay
      })
      vi.stubGlobal('document', documentMock)
      vi.useFakeTimers()
    })

    afterEach(() => {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    })

    it('opens the view and requests the guest profile once', () => {
      const module = loaded()
      module.openGuestView('guest-1')

      expect(lastModel()).toMatchObject({ guestId: 'guest-1', fullName: 'Anna Testesen', status: 'loading' })
      expect(documentMock.body.append).toHaveBeenCalledWith(overlays[0])
      expect(sendSocketNotificationMock).toHaveBeenCalledExactlyOnceWith('GUEST_PROFILE_REQUEST', {
        identifier: 'module_1',
        guestId: 'guest-1',
        config: module.config,
      })
      expect(documentMock.addEventListener).toHaveBeenCalledWith('keydown', expect.any(Function))
    })

    it.each([
      ['an unknown guest', { guestId: 'nobody', config: {} }],
      ['the option guestView off', { guestId: 'guest-1', config: { guestView: false } }],
    ])('does not open the view for %s', (_name, { guestId, config }) => {
      const module = loaded(config)
      module.openGuestView(guestId)
      expect(renderMock).not.toHaveBeenCalled()
      expect(sendSocketNotificationMock).not.toHaveBeenCalled()
    })

    it('does not open the view before the first live stats response', () => {
      const { implementation } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall)
      implementation.start()
      implementation.openGuestView('guest-1')
      expect(renderMock).not.toHaveBeenCalled()
    })

    it('renders the stats and never polls while the view is open', () => {
      const module = loaded()
      module.openGuestView('guest-1')
      module.socketNotificationReceived('GUEST_PROFILE_RESPONSE', guestResponse())

      expect(lastModel().status).toBe('loaded')
      expect(overlays[0].replaceWith).toHaveBeenCalledWith(overlays[1])
      expect(sendSocketNotificationMock).toHaveBeenCalledTimes(1)
    })

    it('builds the profile model when the profile arrives', () => {
      const module = loaded()
      module.openGuestView('guest-1')
      module.socketNotificationReceived('GUEST_PROFILE_RESPONSE', guestResponse())
      expect(lastModel().profile).toMatchObject({ totalVisits: 125, facts: guestProfile.funFacts.map(toFactView) })
    })

    describe('fun fact rotation', () => {
      const open = (configOverrides: Record<string, unknown> = {}) => {
        const module = loaded({ guestViewFactInterval: 5_000, ...configOverrides })
        module.openGuestView('guest-1')
        module.socketNotificationReceived('GUEST_PROFILE_RESPONSE', guestResponse())
        return module
      }
      const facts = guestProfile.funFacts.map(toFactView)

      it('shows the next fact on every interval without re-rendering the view', () => {
        open()
        renderMock.mockClear()

        vi.advanceTimersByTime(5_000)
        expect(updateGuestOverlayFact).toHaveBeenLastCalledWith(overlays[1], facts[1])
        vi.advanceTimersByTime(5_000)
        expect(updateGuestOverlayFact).toHaveBeenLastCalledWith(overlays[1], facts[2])
        expect(renderMock).not.toHaveBeenCalled()
      })

      it('wraps around after the last fact', () => {
        open()
        vi.advanceTimersByTime(5_000 * facts.length)
        expect(updateGuestOverlayFact).toHaveBeenLastCalledWith(overlays[1], facts[0])
      })

      it('does not rotate while loading or on error, and stops on retry, close and hide', () => {
        const module = loaded({ guestViewFactInterval: 5_000 })
        module.openGuestView('guest-1')
        vi.advanceTimersByTime(20_000)
        module.socketNotificationReceived('GUEST_PROFILE_ERROR', {
          identifier: 'module_1',
          guestId: 'guest-1',
          message: 'x',
        })
        vi.advanceTimersByTime(20_000)
        expect(updateGuestOverlayFact).not.toHaveBeenCalled()

        module.socketNotificationReceived('GUEST_PROFILE_RESPONSE', guestResponse())
        lastHandlers().onRetry()
        vi.advanceTimersByTime(20_000)
        expect(updateGuestOverlayFact).not.toHaveBeenCalled()

        module.socketNotificationReceived('GUEST_PROFILE_RESPONSE', guestResponse())
        module.closeGuestView()
        vi.advanceTimersByTime(20_000)
        expect(updateGuestOverlayFact).not.toHaveBeenCalled()
      })

      it('does not start a timer for at most one fact', () => {
        const module = loaded({ guestViewFactInterval: 5_000 })
        module.openGuestView('guest-1')
        const single = { ...guestProfile, funFacts: guestProfile.funFacts.slice(0, 1) }
        const timersBefore = vi.getTimerCount()
        module.socketNotificationReceived('GUEST_PROFILE_RESPONSE', { ...guestResponse(), profile: single })
        expect(vi.getTimerCount()).toBe(timersBefore)
      })
    })

    it('renders the guest view template with the model and builds the overlay from the html', () => {
      const module = loaded()
      module.openGuestView('guest-1')

      expect(renderMock).toHaveBeenCalledWith('templates/guest-view.njk', expect.anything(), expect.any(Function))
      expect(createGuestOverlay).toHaveBeenCalledWith('<div class="cabin-overlay"></div>', expect.anything())
    })

    describe('asynchronous rendering', () => {
      let finish: RenderCallback[]

      beforeEach(() => {
        finish = []
        renderMock.mockImplementation((_template, _context, callback) => {
          finish.push(callback)
        })
      })

      afterEach(() => {
        renderMock.mockImplementation((_template, _context, callback) =>
          callback(null, '<div class="cabin-overlay"></div>')
        )
      })

      it('drops a render that finishes after the view was closed', () => {
        const module = loaded()
        module.openGuestView('guest-1')
        module.closeGuestView()
        finish[0](null, '<div></div>')

        expect(createGuestOverlay).not.toHaveBeenCalled()
        expect(documentMock.body.append).not.toHaveBeenCalled()
      })

      it('drops an older render that finishes after a newer one', () => {
        const module = loaded()
        module.openGuestView('guest-1')
        module.socketNotificationReceived('GUEST_PROFILE_RESPONSE', guestResponse())
        finish[1](null, '<div id="new"></div>')
        finish[0](null, '<div id="old"></div>')

        expect(createGuestOverlay).toHaveBeenCalledOnce()
        expect(createGuestOverlay).toHaveBeenCalledWith('<div id="new"></div>', expect.anything())
      })

      it('logs a template error and shows no view', async () => {
        const module = loaded()
        const Log = await import('logger')
        module.openGuestView('guest-1')
        finish[0](new Error('template not found'), null)

        expect(Log.error).toHaveBeenCalledWith(expect.stringContaining('template not found'))
        expect(documentMock.body.append).not.toHaveBeenCalled()
      })
    })

    it('shows an error, logs it and retries with a new request', async () => {
      const module = loaded()
      module.openGuestView('guest-1')
      module.socketNotificationReceived('GUEST_PROFILE_ERROR', {
        identifier: 'module_1',
        guestId: 'guest-1',
        message: 'boom',
      })
      const Log = await import('logger')

      expect(lastModel().status).toBe('error')
      expect(Log.error).toHaveBeenCalledWith(expect.stringContaining('boom'))

      lastHandlers().onRetry()
      expect(lastModel().status).toBe('loading')
      expect(sendSocketNotificationMock).toHaveBeenCalledTimes(2)
    })

    it('ignores replies for other instances, other guests and closed views', () => {
      const module = loaded()
      module.openGuestView('guest-1')
      renderMock.mockClear()

      module.socketNotificationReceived('GUEST_PROFILE_RESPONSE', guestResponse('guest-1', 'module_2'))
      module.socketNotificationReceived('GUEST_PROFILE_RESPONSE', guestResponse('guest-2'))
      expect(renderMock).not.toHaveBeenCalled()

      module.closeGuestView()
      module.socketNotificationReceived('GUEST_PROFILE_RESPONSE', guestResponse())
      expect(renderMock).not.toHaveBeenCalled()
    })

    it('logs malformed guest profile messages', async () => {
      const module = loaded()
      const Log = await import('logger')
      module.socketNotificationReceived('GUEST_PROFILE_RESPONSE', { identifier: 'module_1' })
      module.socketNotificationReceived('GUEST_PROFILE_ERROR', {})
      expect(Log.error).toHaveBeenCalledTimes(2)
    })

    it('closes the view and removes the listeners and the timer', () => {
      const module = loaded()
      module.openGuestView('guest-1')
      lastHandlers().onClose()

      expect(overlays[0].remove).toHaveBeenCalled()
      expect(documentMock.removeEventListener).toHaveBeenCalledWith('keydown', expect.any(Function))
      expect(vi.getTimerCount()).toBe(3) // only the polling and the two fact rotation timers remain
      module.closeGuestView() // safe to repeat
    })

    it('closes on Escape only', () => {
      const module = loaded()
      module.openGuestView('guest-1')
      const keyHandler = documentMock.addEventListener.mock.calls.find(([type]) => type === 'keydown')![1]

      keyHandler({ key: 'Enter' })
      expect(overlays[0].remove).not.toHaveBeenCalled()
      keyHandler({ key: 'Escape' })
      expect(overlays[0].remove).toHaveBeenCalled()
    })

    it('closes after the timeout without touch, and touching restarts the timeout', () => {
      const module = loaded({ guestViewTimeout: 10_000 })
      module.openGuestView('guest-1')

      vi.advanceTimersByTime(9_000)
      lastHandlers().onActivity()
      vi.advanceTimersByTime(9_000)
      expect(overlays[0].remove).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1_000)
      expect(overlays[0].remove).toHaveBeenCalled()
    })

    it('keeps an open view unchanged when live stats arrive', () => {
      const module = loaded()
      module.openGuestView('guest-1')
      renderMock.mockClear()

      module.socketNotificationReceived('LIVE_STATS_RESPONSE', response(notOccupiedNext))
      expect(renderMock).not.toHaveBeenCalled()
      expect(overlays[0].remove).not.toHaveBeenCalled()
    })

    it('closes when the module is hidden', () => {
      const module = loaded()
      module.openGuestView('guest-1')
      module.suspend()
      expect(overlays[0].remove).toHaveBeenCalled()
    })

    describe('avatar taps', () => {
      class FakeElement {
        constructor(
          readonly guestId: string | undefined,
          readonly moduleId: string
        ) {}
        get dataset() {
          return { cabinGuestId: this.guestId }
        }
        closest(selector: string) {
          if (selector === '[data-cabin-guest-id]') return this.guestId === undefined ? null : this
          // An avatar is not inside a season button.
          if (selector === '[data-cabin-season-step]') return null
          return { id: this.moduleId }
        }
      }

      const clickHandler = () =>
        documentMock.addEventListener.mock.calls.find(([type]) => type === 'click')![1] as (event: unknown) => void

      beforeEach(() => {
        vi.stubGlobal('Element', FakeElement)
      })

      it('listens once for clicks after the DOM is created and opens the tapped guest', () => {
        const module = loaded()
        module.notificationReceived('SOMETHING_ELSE')
        expect(documentMock.addEventListener).not.toHaveBeenCalledWith('click', expect.anything())

        module.notificationReceived('DOM_OBJECTS_CREATED')
        module.notificationReceived('DOM_OBJECTS_CREATED')
        expect(documentMock.addEventListener.mock.calls.filter(([type]) => type === 'click')).toHaveLength(1)

        clickHandler()({ target: new FakeElement('guest-2', 'module_1') })
        expect(lastModel().guestId).toBe('guest-2')
      })

      it.each([
        ['an avatar of another instance', new FakeElement('guest-1', 'module_2')],
        ['something that is not an avatar', new FakeElement(undefined, 'module_1')],
        ['something that is not an element', {}],
      ])('ignores a tap on %s', (_name, target) => {
        const module = loaded()
        module.notificationReceived('DOM_OBJECTS_CREATED')
        clickHandler()({ target })
        expect(renderMock).not.toHaveBeenCalled()
      })
    })
  })

  describe('getStyles overriden function', () => {
    it('should return correct styles', () => {
      const {
        implementation: { getStyles },
      } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall)

      expect(getStyles()).toEqual(['/file/css/MMM-CabinStats.css'])
    })
  })

  describe('getTemplate overriden function', () => {
    it('should return correct template', () => {
      const {
        implementation: { getTemplate },
      } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall)

      expect(getTemplate()).toEqual('templates/MMM-CabinStats.njk')
    })
  })

  describe('getTranslations', () => {
    it('offers Norwegian only, which is also the fallback', () => {
      const {
        implementation: { getTranslations },
      } = checkAndExtractRegistration(mockModuleRegister.mock.lastCall)

      expect(getTranslations()).toEqual({ nb: 'translations/nb.json' })
    })
  })
})

const checkAndExtractRegistration = (call?: unknown, configOverrides: Record<string, unknown> = {}) => {
  if (!Array.isArray(call) || call.length !== 2) {
    throw new Error('Module registration call did not happen!')
  }
  const name = call[0] as string
  const implementation = call[1] as FrontendModule

  // Add MM2 inherited bits into implementation
  const enhancedImplementation: FrontendModule = {
    ...implementation,
    name: 'MMM-CabinStats',
    config: { ...defaultConfig, apiBaseUrl, ...configOverrides },
    identifier: 'module_1',
    updateDom: vi.fn(),
    file: (fileName: string) => `/file/${fileName}`,
    sendSocketNotification: sendSocketNotificationMock,
    nunjucksEnvironment: () => ({ render: renderMock }),
  }
  // Make use of this
  enhancedImplementation.getStyles = enhancedImplementation.getStyles.bind(enhancedImplementation)
  enhancedImplementation.start = enhancedImplementation.start.bind(enhancedImplementation)
  enhancedImplementation.startRotation = enhancedImplementation.startRotation.bind(enhancedImplementation)
  enhancedImplementation.stopRotation = enhancedImplementation.stopRotation.bind(enhancedImplementation)
  enhancedImplementation.rotateGuestFact = enhancedImplementation.rotateGuestFact.bind(enhancedImplementation)
  enhancedImplementation.rotateCabinFact = enhancedImplementation.rotateCabinFact.bind(enhancedImplementation)

  return {
    name,
    implementation: enhancedImplementation,
  }
}
