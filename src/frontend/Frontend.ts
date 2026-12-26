import { FrontendModule } from '../types/FrontendModule'
import * as Log from 'logger'
import { defaultConfig, hasApiBaseUrl, ResolvedConfig, resolveConfig } from '../types/Config'
import { SocketNotification } from '../constants/SocketNotifications'
import {
  GuestProfileRequest,
  isGuestProfileError,
  isGuestProfileResponse,
  isLiveStatsError,
  isLiveStatsResponse,
  isSkiHistoryError,
  isSkiHistoryResponse,
  isSkiRidesError,
  isSkiRidesResponse,
  isSkistarWebcamsResponse,
  LiveStatsRequest,
  SkiHistoryRequest,
  SkiRidesRequest,
} from '../types/Messages'
import { buildViewModel } from './viewModel'
import { TemplateData, toTemplateData } from './display'
import { clampIndex, nextIndex, rotatingGuestFacts } from './rotation'
import { buildGuestOverlayModel, findGuest } from './guestView'
import { toFactView } from './factView'
import { createGuestOverlay, GuestOverlayHandlers, scrollToLatest, updateGuestOverlayFact } from './guestOverlay'
import { yearMonthOf } from './guestProfile'
import { GuestProfileStats } from '../types/GuestProfileStats'
import { seasonWindow, skiSeasonWindow } from './skiSeason'
import { adjacentSeason, buildSkiGuestOverlayModel } from './skiGuestView'
import { seasonNavigation } from './skiRides'
import { ageSince } from './age'
import { SkiRideStats } from '../types/SkiRideStats'
import { preloadImage, SkistarWebcamController } from './skistarWebcams'

/**
 * How often a ski rides instance checks whether the age of its data ("for 4 minutter siden") has changed, in
 * milliseconds. The age is not counted from the start of the module but from the last fetch, so the check is frequent
 * and the instance is only rendered again when the text changes.
 */
const ageCheckInterval = 10_000

/** How long a `ski-rides` instance stays on an older season without a touch before it returns to the current one, in milliseconds. */
const seasonResetDelay = 60_000

const frontendModule: Omit<
  FrontendModule,
  'name' | 'identifier' | 'config' | 'file' | 'nunjucksEnvironment' | 'updateDom' | 'sendSocketNotification'
> &
  ThisType<FrontendModule> = {
  defaults: defaultConfig,
  guestViewRenderCount: 0,

  start(): void {
    Log.debug(`${this.name} is starting`)
    this.state = { guestFactIndex: 0, cabinFactIndex: 0 }

    const config = resolveConfig(this.config)
    if (config.display !== 'skistar-webcams' && !hasApiBaseUrl(config)) {
      Log.error(`${this.name} has no valid apiBaseUrl; set it to e.g. http://backend.example:8080`)
    }
    for (const option of Object.keys(config) as (keyof typeof config)[]) {
      // Compared as JSON: the list of SkiStar webcams is an array.
      const isChanged = JSON.stringify(config[option]) !== JSON.stringify(this.config[option])
      if (option !== 'apiBaseUrl' && option !== 'apiToken' && isChanged) {
        // A list is not worth printing: it is the default list.
        const used = Array.isArray(config[option]) ? 'the default' : config[option]
        Log.error(`${this.name} has an invalid ${option}; using ${used}`)
      }
    }

    if (config.display === 'skistar-webcams') {
      this.startSkistarWebcams()
    } else {
      this.loadData()
      this.startPolling()
      this.startRotation()
    }
    this.updateDom()
  },

  startSkistarWebcams(): void {
    const config = resolveConfig(this.config)
    this.skistarWebcams ??= new SkistarWebcamController({
      skistarWebcams: config.skistarWebcams,
      baseUrl: config.skistarWebcamBaseUrl,
      rotationInterval: config.skistarWebcamInterval,
      refreshInterval: config.skistarWebcamRefreshInterval,
      viewTimeout: config.guestViewTimeout,
      request: () => {
        const request: LiveStatsRequest = { identifier: this.identifier, config: this.config }
        this.sendSocketNotification(SocketNotification.SKISTAR_WEBCAMS_REQUEST, request)
      },
      root: () => document.getElementById(this.identifier),
      renderTemplate: (model, callback) => {
        this.nunjucksEnvironment().render('templates/skistar-webcams.njk', model, (error, html) => {
          if (error || html === null) {
            Log.error(`${this.name} could not render the SkiStar webcam view: ${error?.message ?? 'no output'}`)
            return
          }
          callback(html)
        })
      },
      loadImage: preloadImage,
      onImageError: (message) => Log.error(`${this.name}: ${message}`),
    })
    this.skistarWebcams.start()
  },

  notificationReceived(notification: string): void {
    // The avatars are re-created on every render, so one delegated listener on the document serves them all.
    if (notification === 'DOM_OBJECTS_CREATED' && !this.documentClickHandler) {
      this.documentClickHandler = (event: MouseEvent) => {
        const target = event.target instanceof Element ? event.target : null
        // A `skistar-webcams` instance has nothing else to tap.
        if (this.skistarWebcams) {
          const opener = target?.closest<HTMLElement>('[data-cabin-skistar-webcam-open]')
          if (opener?.closest('.module')?.id === this.identifier) this.skistarWebcams.open()
          return
        }
        const avatar = target?.closest<HTMLElement>('[data-cabin-guest-id]') ?? null
        // Several instances share the page: only react to the avatars and buttons of this one.
        if (avatar?.closest('.module')?.id === this.identifier) {
          const guestId = avatar.dataset.cabinGuestId
          if (guestId) this.openGuestView(guestId)
          return
        }
        const button = target?.closest<HTMLElement>('[data-cabin-season-step]') ?? null
        if (button?.closest('.module')?.id === this.identifier) {
          this.stepSeason(button.dataset.cabinSeasonStep === '-1' ? -1 : 1)
        }
      }
      document.addEventListener('click', this.documentClickHandler)
    }
  },

  getStyles() {
    return [this.file('css/MMM-CabinStats.css')]
  },

  getTemplate(): string {
    return 'templates/MMM-CabinStats.njk'
  },

  getTemplateData(): TemplateData {
    const today = new Date()
    const viewModel = buildViewModel({
      config: resolveConfig(this.config),
      liveStats: this.state?.liveStats,
      guestFactIndex: this.state?.guestFactIndex ?? 0,
      cabinFactIndex: this.state?.cabinFactIndex ?? 0,
      skiRideStats: this.state?.skiRideStats,
      skiRideAvatars: this.state?.skiRideAvatars,
      seasonBrowse: {
        seasons: this.state?.skiSeasons ?? {},
        viewedYear: this.state?.viewedSeasonYear,
        loading: this.state?.skiSeasonLoading,
      },
      fetchedAt: this.state?.fetchedAt,
      today,
      skistarWebcamCard: this.skistarWebcams?.card(),
    })
    // Remember the age that is shown, so the age timer renders again only when the text would change.
    if (this.state) this.state.renderedAge = viewModel.updated ?? undefined
    return toTemplateData(viewModel, today)
  },

  getTranslations(): Record<string, string> {
    // Norwegian only: listing it as the single entry also makes it the fallback for every other language.
    return { nb: 'translations/nb.json' }
  },

  socketNotificationReceived(notificationIdentifier: string, payload: unknown): void {
    if (notificationIdentifier === SocketNotification.LIVE_STATS_RESPONSE) {
      if (!isLiveStatsResponse(payload)) {
        Log.error(`${this.name} received an invalid live stats response`)
        return
      }
      // The helper broadcasts to every instance of this module type.
      if (payload.identifier !== this.identifier) {
        return
      }
      Log.debug(`${this.name} received live stats fetched at ${payload.fetchedAt}`)
      const previous = this.state
      const guestFacts = rotatingGuestFacts(payload.liveStats, resolveConfig(this.config).showNextVisit)
      this.state = {
        liveStats: payload.liveStats,
        fetchedAt: payload.fetchedAt,
        guestFactIndex: clampIndex(previous?.guestFactIndex ?? 0, guestFacts.length),
        cabinFactIndex: clampIndex(previous?.cabinFactIndex ?? 0, payload.liveStats.cabinFunFacts.length),
      }
      this.startRotation()
      this.updateDom(resolveConfig(this.config).animationSpeed)
    } else if (notificationIdentifier === SocketNotification.LIVE_STATS_ERROR) {
      if (!isLiveStatsError(payload)) {
        Log.error(`${this.name} received an invalid live stats error`)
        return
      }
      if (payload.identifier !== this.identifier) {
        return
      }
      // Keep showing the last good data; the helper has already logged the details.
      Log.error(`${this.name} could not load live stats: ${payload.message}`)
    } else if (notificationIdentifier === SocketNotification.GUEST_PROFILE_RESPONSE) {
      if (!isGuestProfileResponse(payload)) {
        Log.error(`${this.name} received an invalid guest profile response`)
        return
      }
      this.finishGuestProfile(payload.identifier, payload.guestId, 'loaded', payload.profile)
    } else if (notificationIdentifier === SocketNotification.GUEST_PROFILE_ERROR) {
      if (!isGuestProfileError(payload)) {
        Log.error(`${this.name} received an invalid guest profile error`)
        return
      }
      if (payload.identifier === this.identifier) {
        Log.error(`${this.name} could not load guest profile: ${payload.message}`)
      }
      this.finishGuestProfile(payload.identifier, payload.guestId, 'error')
    } else if (notificationIdentifier === SocketNotification.SKI_RIDES_RESPONSE) {
      if (!isSkiRidesResponse(payload)) {
        Log.error(`${this.name} received an invalid ski rides response`)
        return
      }
      if (payload.identifier !== this.identifier) {
        return
      }
      Log.debug(`${this.name} received ski rides fetched at ${payload.fetchedAt}`)
      const previous = this.state
      // The avatars of the seasons the user browsed to are kept: other guests may have skied in them.
      const skiRideAvatars = { ...previous?.skiRideAvatars, ...payload.avatars }
      if (payload.seasonStartYear === undefined) {
        this.state = {
          guestFactIndex: 0,
          cabinFactIndex: 0,
          ...previous,
          skiRideStats: payload.skiRideStats,
          skiRideAvatars,
          // The age is counted with the clock of the browser, from when the data arrived. The helper may run on another
          // machine whose clock differs, and the data is only a few milliseconds old when it arrives.
          fetchedAt: Date.now(),
        }
      } else {
        // A season the user asked for: it is shown now, and kept so a second visit needs no request. It does not say
        // anything about how fresh the current season is, so the age line stays.
        this.state = {
          guestFactIndex: 0,
          cabinFactIndex: 0,
          ...previous,
          skiRideAvatars,
          skiSeasons: { ...previous?.skiSeasons, [payload.seasonStartYear]: payload.skiRideStats },
          viewedSeasonYear: payload.seasonStartYear,
          skiSeasonLoading: false,
        }
        this.startSeasonReset()
      }
      this.updateDom(payload.seasonStartYear === undefined ? resolveConfig(this.config).animationSpeed : 0)
    } else if (notificationIdentifier === SocketNotification.SKI_RIDES_ERROR) {
      if (!isSkiRidesError(payload)) {
        Log.error(`${this.name} received an invalid ski rides error`)
        return
      }
      if (payload.identifier === this.identifier) {
        // Keep showing the last good data; the helper has already logged the details.
        Log.error(`${this.name} could not load ski rides: ${payload.message}`)
        // A season the user asked for did not arrive: the buttons work again.
        if (this.state?.skiSeasonLoading) {
          this.state.skiSeasonLoading = false
          this.updateDom(0)
        }
      }
    } else if (notificationIdentifier === SocketNotification.SKI_HISTORY_RESPONSE) {
      if (!isSkiHistoryResponse(payload)) {
        Log.error(`${this.name} received an invalid ski history response`)
        return
      }
      this.finishSkiHistory(payload.identifier, payload.history)
    } else if (notificationIdentifier === SocketNotification.SKI_HISTORY_ERROR) {
      if (!isSkiHistoryError(payload)) {
        Log.error(`${this.name} received an invalid ski history error`)
        return
      }
      if (payload.identifier === this.identifier) {
        Log.error(`${this.name} could not load ski history: ${payload.message}`)
      }
      this.finishSkiHistory(payload.identifier)
    } else if (notificationIdentifier === SocketNotification.SKISTAR_WEBCAMS_RESPONSE) {
      if (!isSkistarWebcamsResponse(payload)) {
        Log.error(`${this.name} received an invalid skistarWebcams response`)
        return
      }
      if (payload.identifier === this.identifier) this.skistarWebcams?.receive(payload.skistarWebcams)
    } else {
      Log.error(`${this.name} received unknown socket notification: '${notificationIdentifier}'`)
    }
  },

  suspend(): void {
    this.closeGuestView()
    if (this.config.pauseWhenHidden) {
      this.isPollingSuspended = true
      this.stopPolling()
      this.stopRotation()
      this.skistarWebcams?.stop()
    } else {
      this.skistarWebcams?.close()
    }
  },

  resume(): void {
    // Repeated show calls must not create extra timers or requests.
    if (this.config.pauseWhenHidden && this.isPollingSuspended) {
      this.isPollingSuspended = false
      if (this.skistarWebcams) {
        this.skistarWebcams.start()
        return
      }
      this.loadData()
      this.startPolling()
      this.startRotation()
    }
  },

  startPolling(): void {
    this.stopPolling()
    const config = resolveConfig(this.config)
    if (this.isPollingSuspended || !hasApiBaseUrl(config)) {
      return
    }
    this.pollingTimer = setInterval(() => {
      this.loadData()
    }, config.updateInterval)
  },

  stopPolling(): void {
    if (this.pollingTimer !== undefined) {
      clearInterval(this.pollingTimer)
      this.pollingTimer = undefined
    }
  },

  startRotation(): void {
    this.stopRotation()
    const config = resolveConfig(this.config)
    if (this.isPollingSuspended || !hasApiBaseUrl(config)) {
      return
    }
    if (config.display === 'ski-rides') {
      // No facts here, but the age of the data ("for 4 minutter siden") changes, and the text must follow the fetch.
      this.ageTimer = setInterval(() => {
        this.refreshAge()
      }, ageCheckInterval)
      return
    }
    this.guestFactTimer = setInterval(() => {
      this.rotateGuestFact()
    }, config.guestFactInterval)
    this.cabinFactTimer = setInterval(() => {
      this.rotateCabinFact()
    }, config.cabinFactInterval)
  },

  stepSeason(step: -1 | 1): void {
    const state = this.state
    if (!state?.skiRideStats || state.skiSeasonLoading) return
    const navigation = seasonNavigation(state.skiRideStats, {
      seasons: state.skiSeasons ?? {},
      viewedYear: state.viewedSeasonYear,
    })
    if (!navigation || (step < 0 ? !navigation.canGoPrevious : !navigation.canGoNext)) return

    const year = navigation.shownYear + step
    if (year === navigation.currentYear) {
      // Back at the current season: nothing to reset.
      state.viewedSeasonYear = undefined
      clearTimeout(this.seasonResetTimer)
      this.seasonResetTimer = undefined
      this.updateDom(0)
    } else if (state.skiSeasons?.[year]) {
      state.viewedSeasonYear = year
      this.startSeasonReset()
      this.updateDom(0)
    } else {
      Log.debug(`${this.name} is loading the ski season ${year}`)
      state.skiSeasonLoading = true
      this.updateDom(0)
      const request: SkiRidesRequest = {
        identifier: this.identifier,
        config: this.config,
        ...seasonWindow(year),
        seasonStartYear: year,
      }
      this.sendSocketNotification(SocketNotification.SKI_RIDES_REQUEST, request)
    }
  },

  startSeasonReset(): void {
    clearTimeout(this.seasonResetTimer)
    this.seasonResetTimer = setTimeout(() => {
      this.seasonResetTimer = undefined
      if (this.state?.viewedSeasonYear === undefined) return
      this.state.viewedSeasonYear = undefined
      this.updateDom(resolveConfig(this.config).animationSpeed)
    }, seasonResetDelay)
  },

  refreshAge(): void {
    const state = this.state
    if (!state?.skiRideStats || state.fetchedAt === undefined) return
    const age = ageSince(state.fetchedAt, Date.now())
    if (age.unit === state.renderedAge?.unit && age.count === state.renderedAge.count) return
    this.updateDom(0)
  },

  stopRotation(): void {
    clearTimeout(this.seasonResetTimer)
    this.seasonResetTimer = undefined
    if (this.ageTimer !== undefined) {
      clearInterval(this.ageTimer)
      this.ageTimer = undefined
    }
    if (this.guestFactTimer !== undefined) {
      clearInterval(this.guestFactTimer)
      this.guestFactTimer = undefined
    }
    if (this.cabinFactTimer !== undefined) {
      clearInterval(this.cabinFactTimer)
      this.cabinFactTimer = undefined
    }
  },

  rotateGuestFact(): void {
    const state = this.state
    const config = resolveConfig(this.config)
    // A `stats` instance shows no facts.
    if (!state?.liveStats || config.display === 'stats') return
    const length = rotatingGuestFacts(state.liveStats, config.showNextVisit).length
    if (length <= 1) return
    state.guestFactIndex = nextIndex(state.guestFactIndex, length)
    this.updateDom(config.animationSpeed)
  },

  rotateCabinFact(): void {
    const state = this.state
    const config = resolveConfig(this.config)
    if (!state?.liveStats || !config.showCabinFacts || config.display === 'stats') return
    const length = state.liveStats.cabinFunFacts.length
    if (length <= 1) return
    state.cabinFactIndex = nextIndex(state.cabinFactIndex, length)
    this.updateDom(config.animationSpeed)
  },

  openGuestView(guestId: string): void {
    const config = resolveConfig(this.config)
    if (config.display === 'ski-rides') {
      this.openSkiGuestView(guestId)
      return
    }
    const guest = findGuest(this.state?.liveStats, guestId)
    if (!this.state || !config.guestView || !hasApiBaseUrl(config) || !guest) return

    this.state.guestView = { guest, status: 'loading', factIndex: 0 }
    this.listenForEscape()
    this.renderGuestView()
    this.startGuestViewTimeout()
    this.requestGuestProfile(guestId)
  },

  listenForEscape(): void {
    this.documentKeyHandler ??= (event: KeyboardEvent) => {
      if (event.key === 'Escape') this.closeGuestView()
    }
    document.addEventListener('keydown', this.documentKeyHandler)
  },

  openSkiGuestView(guestId: string): void {
    const config = resolveConfig(this.config)
    const state = this.state
    if (!state?.skiRideStats || !config.guestView || !hasApiBaseUrl(config)) return
    const navigation = seasonNavigation(state.skiRideStats, {
      seasons: state.skiSeasons ?? {},
      viewedYear: state.viewedSeasonYear,
    })
    // The latest day and the season list hold different guests, so look in both.
    const guest = [
      ...state.skiRideStats.days.flatMap((day) => day.entries),
      ...[state.skiRideStats, ...Object.values(state.skiSeasons ?? {})].flatMap((stats) =>
        stats.seasons.flatMap((season) => season.entries)
      ),
    ].find((entry) => entry.guestId === guestId)
    if (!navigation || !guest) return

    state.skiGuestView = {
      guestId,
      firstName: guest.firstName,
      lastName: guest.lastName,
      avatarUrl: state.skiRideAvatars?.[guestId] ?? null,
      status: 'loading',
      // The view opens on the season the card shows.
      year: navigation.shownYear,
    }
    this.listenForEscape()
    this.renderSkiGuestView()
    this.startGuestViewTimeout()
    this.requestSkiHistory(navigation.currentYear)
  },

  requestSkiHistory(startYear: number): void {
    const request: SkiHistoryRequest = { identifier: this.identifier, config: this.config, startYear }
    this.sendSocketNotification(SocketNotification.SKI_HISTORY_REQUEST, request)
  },

  finishSkiHistory(identifier: string, history?: Record<number, SkiRideStats>): void {
    // A reply for a view that was closed in the meantime is stale.
    const view = this.state?.skiGuestView
    if (identifier !== this.identifier || view?.status !== 'loading') return
    view.status = history ? 'loaded' : 'error'
    view.history = history
    this.renderSkiGuestView()
  },

  renderSkiGuestView(): void {
    const view = this.state?.skiGuestView
    if (!view) return
    this.renderOverlay('templates/ski-guest-view.njk', buildSkiGuestOverlayModel(view, new Date()), {
      onRetry: () => {
        const navigation = seasonNavigation(this.state?.skiRideStats)
        if (!navigation) return
        view.status = 'loading'
        this.renderSkiGuestView()
        this.requestSkiHistory(navigation.currentYear)
      },
      onSeasonStep: (step) => {
        const year = adjacentSeason(view, step)
        if (year === undefined) return
        view.year = year
        this.renderSkiGuestView()
      },
    })
  },

  /** Renders a full-screen view into `document.body`, replacing the open one. */
  renderOverlay(
    template: string,
    model: object,
    handlers: Pick<GuestOverlayHandlers, 'onRetry' | 'onSeasonStep'>
  ): void {
    const renderId = ++this.guestViewRenderCount
    this.nunjucksEnvironment().render(template, model, (error, html) => {
      // The view may have been closed, or rendered again, while the template was loading.
      if (renderId !== this.guestViewRenderCount) return
      if (error || html === null) {
        Log.error(`${this.name} could not render ${template}: ${error?.message ?? 'no output'}`)
        return
      }
      const overlay = createGuestOverlay(html, {
        ...handlers,
        onClose: () => this.closeGuestView(),
        onActivity: () => this.startGuestViewTimeout(),
      })
      if (this.guestOverlay) {
        this.guestOverlay.replaceWith(overlay)
      } else {
        document.body.append(overlay)
      }
      this.guestOverlay = overlay
      scrollToLatest(overlay)
      overlay.querySelector<HTMLElement>('.cabin-overlay-close')?.focus()
    })
  },

  closeGuestView(): void {
    clearTimeout(this.guestViewTimer)
    this.guestViewTimer = undefined
    this.stopGuestViewFactRotation()
    if (this.documentKeyHandler) {
      document.removeEventListener('keydown', this.documentKeyHandler)
      this.documentKeyHandler = undefined
    }
    this.guestViewRenderCount++
    this.guestOverlay?.remove()
    this.guestOverlay = undefined
    if (this.state) {
      this.state.guestView = undefined
      this.state.skiGuestView = undefined
    }
  },

  renderGuestView(): void {
    const guestView = this.state?.guestView
    if (!guestView) return
    const model = buildGuestOverlayModel(guestView, resolveConfig(this.config).apiBaseUrl, yearMonthOf(new Date()))
    this.renderOverlay('templates/guest-view.njk', model, {
      onRetry: () => {
        this.stopGuestViewFactRotation()
        guestView.status = 'loading'
        guestView.profile = undefined
        guestView.factIndex = 0
        this.renderGuestView()
        this.requestGuestProfile(guestView.guest.guestId)
      },
    })
  },

  startGuestViewTimeout(): void {
    clearTimeout(this.guestViewTimer)
    this.guestViewTimer = setTimeout(() => {
      this.closeGuestView()
    }, resolveConfig(this.config).guestViewTimeout)
  },

  requestGuestProfile(guestId: string): void {
    const request: GuestProfileRequest = { identifier: this.identifier, guestId, config: this.config }
    this.sendSocketNotification(SocketNotification.GUEST_PROFILE_REQUEST, request)
  },

  finishGuestProfile(
    identifier: string,
    guestId: string,
    status: 'loaded' | 'error',
    profile?: GuestProfileStats
  ): void {
    // The helper broadcasts to every instance of this module type. A reply for a view that was closed or switched
    // to another guest in the meantime is stale.
    const guestView = this.state?.guestView
    if (identifier !== this.identifier || guestView?.guest.guestId !== guestId || guestView.status !== 'loading') return
    guestView.status = status
    guestView.profile = profile
    guestView.factIndex = 0
    this.renderGuestView()
    if (status === 'loaded') this.startGuestViewFactRotation()
  },

  startGuestViewFactRotation(): void {
    this.stopGuestViewFactRotation()
    if ((this.state?.guestView?.profile?.funFacts.length ?? 0) <= 1) return
    this.guestViewFactTimer = setInterval(() => {
      this.rotateGuestViewFact()
    }, resolveConfig(this.config).guestViewFactInterval)
  },

  stopGuestViewFactRotation(): void {
    clearInterval(this.guestViewFactTimer)
    this.guestViewFactTimer = undefined
  },

  rotateGuestViewFact(): void {
    const guestView = this.state?.guestView
    const facts = guestView?.profile?.funFacts
    if (!guestView || !facts || facts.length <= 1 || !this.guestOverlay) return
    guestView.factIndex = nextIndex(guestView.factIndex, facts.length)
    updateGuestOverlayFact(this.guestOverlay, toFactView(facts[guestView.factIndex]))
  },

  loadSkiRides(config: ResolvedConfig): void {
    const window = skiSeasonWindow(new Date())
    if (!window) {
      // Summer season: nothing to show, so drop the stats of the winter before.
      if (this.state?.skiRideStats) {
        this.state.skiRideStats = undefined
        this.state.skiRideAvatars = undefined
        this.state.skiSeasons = undefined
        this.state.viewedSeasonYear = undefined
        this.state.skiSeasonLoading = false
        this.state.fetchedAt = undefined
        this.updateDom(config.animationSpeed)
      }
      return
    }
    Log.debug(`${this.name} is loading ski rides from ${window.from} to ${window.to}`)
    const request: SkiRidesRequest = { identifier: this.identifier, config: this.config, ...window }
    this.sendSocketNotification(SocketNotification.SKI_RIDES_REQUEST, request)
  },

  loadData(): void {
    const config = resolveConfig(this.config)
    if (!hasApiBaseUrl(config)) {
      return
    }
    if (config.display === 'ski-rides') {
      this.loadSkiRides(config)
      return
    }
    Log.debug(`${this.name} is loading data`)
    const request: LiveStatsRequest = { identifier: this.identifier, config: this.config }
    this.sendSocketNotification(SocketNotification.LIVE_STATS_REQUEST, request)
  },
}

Module.register('MMM-CabinStats', frontendModule)
