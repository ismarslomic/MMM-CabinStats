/// <reference lib="dom" />
import { Config, ResolvedConfig } from './Config'
import { LiveStats } from './LiveStats'
import { TemplateData } from '../frontend/display'
import { GuestViewState } from '../frontend/guestView'
import { GuestProfileStats } from './GuestProfileStats'
import { SkiRideStats } from './SkiRideStats'
import { Age } from '../frontend/age'
import { SkiGuestViewState } from '../frontend/skiGuestView'
import { GuestOverlayHandlers } from '../frontend/guestOverlay'
import { SkistarWebcamController } from '../frontend/skistarWebcams'

/** What the frontend remembers between renders. */
export type FrontendState = {
  /** Latest valid stats, `undefined` until the first response. Kept when later requests fail. */
  liveStats?: LiveStats
  /** When `liveStats`, or the ski stats of a `ski-rides` instance, were fetched, as a Unix timestamp in milliseconds. */
  fetchedAt?: number
  /** Index into the interleaved guest facts of the current reservation. */
  guestFactIndex: number
  /** Index into the cabin facts. */
  cabinFactIndex: number
  /** The open guest view, `undefined` while it is closed. */
  guestView?: GuestViewState
  /** The open ski view of a guest in a `ski-rides` instance, `undefined` while it is closed. */
  skiGuestView?: SkiGuestViewState
  /** Latest valid ski stats of an instance with `display: 'ski-rides'`. Kept when later requests fail. */
  skiRideStats?: SkiRideStats
  /** Avatars of the guests in `skiRideStats` as `data:` urls, `null` when a guest has none. */
  skiRideAvatars?: Record<string, string | null>
  /** The stats of the seasons the user browsed to, by the year the season starts in. Loaded when first opened. */
  skiSeasons?: Record<number, SkiRideStats>
  /** The year of the season shown instead of the current one, `undefined` for the current season. */
  viewedSeasonYear?: number
  /** A season is being loaded after the user pressed a season button. */
  skiSeasonLoading?: boolean
  /** The age of the ski stats as last rendered, so a new render is only needed when it changes. */
  renderedAge?: Age
}

type MagicMirrorModule = Module.ModuleProperties<Config>

/**
 * Only the MagicMirror module properties and methods used by this example are required.
 * See https://docs.magicmirror.builders/module-development/core-module-file.html
 *
 * Every member is documented and tagged with its origin:
 * - `@official` - part of the MagicMirror module API (inherited, subclassable or provided by MagicMirror).
 * - `@custom` - added by this module, not known to MagicMirror.
 */
export interface FrontendModule {
  /**
   * @official
   * The name of the module, as registered with `Module.register()`.
   */
  name: MagicMirrorModule['name']

  /**
   * @official
   * Unique identifier of this module instance, e.g. `module_1_MMM-CabinStats`.
   * Distinguishes multiple instances of the same module.
   */
  identifier: MagicMirrorModule['identifier']

  /**
   * @official
   * The merged configuration of this instance: `defaults` overridden by the values in `config.js`.
   */
  config: MagicMirrorModule['config']

  /**
   * @official
   * Returns the absolute URL of a file inside the module folder, e.g. `this.file('styles.css')`.
   */
  file: MagicMirrorModule['file']

  /**
   * @official
   * Requests MagicMirror to re-render the module by calling `getDom()` (or the template) again.
   *
   * @param speed - Optional animation speed in milliseconds for the transition.
   */
  updateDom: MagicMirrorModule['updateDom']

  /**
   * @official
   * Sends a socket notification to the module's `node_helper`. The helper receives it in its own
   * `socketNotificationReceived()`.
   */
  sendSocketNotification: MagicMirrorModule['sendSocketNotification']

  /**
   * @official
   * The nunjucks environment of this module: renders the templates in the module folder, with the `translate` filter.
   * The callback gets the rendered html, or an error.
   */
  nunjucksEnvironment(): {
    render(name: string, context: object, callback: (error: Error | null, html: string | null) => void): void
  }

  /**
   * @official
   * Default configuration of the module. Values here are merged with (and overridden by) the `config`
   * defined for the module in `config.js`.
   */
  defaults: Config

  /**
   * @custom
   * The latest stats received from the node helper and the rotation indices. Used by `getTemplateData()`.
   */
  state?: FrontendState

  /**
   * @custom
   * Handle of the interval timer that checks every few seconds whether the age of the data of a `ski-rides` instance has
   * changed, so "4 minutes ago" stays right.
   */
  ageTimer?: ReturnType<typeof setInterval>

  /**
   * @custom
   * Handle of the timer that brings a `ski-rides` instance back to the current season after a while without touch.
   */
  seasonResetTimer?: ReturnType<typeof setTimeout>

  /**
   * @custom
   * Handle of the interval timer that periodically calls `loadData()`.
   * `undefined` when polling is not running.
   */
  pollingTimer?: ReturnType<typeof setInterval>

  /**
   * @custom
   * Handle of the interval timer that rotates the guest facts. `undefined` when not running.
   */
  guestFactTimer?: ReturnType<typeof setInterval>

  /**
   * @custom
   * Handle of the interval timer that rotates the cabin facts. `undefined` when not running.
   */
  cabinFactTimer?: ReturnType<typeof setInterval>

  /**
   * @custom
   * `true` while polling is paused because the module is hidden (only when `config.pauseWhenHidden` is set).
   * Prevents `startPolling()` from creating a timer and lets `resume()` know it must restart polling.
   */
  isPollingSuspended?: boolean

  /**
   * @custom
   * The full-screen guest view while it is open, `undefined` otherwise. It lives in `document.body`, outside the
   * module's own DOM, so re-rendering the module never touches it.
   */
  guestOverlay?: HTMLElement

  /**
   * @custom
   * State and timers of a `skistar-webcams` instance, `undefined` for every other display.
   */
  skistarWebcams?: SkistarWebcamController

  /**
   * @custom
   * Creates the webcam controller of a `skistar-webcams` instance and starts it.
   */
  startSkistarWebcams(): void

  /**
   * @custom
   * Counts the renders of the guest view. Rendering is asynchronous, so a render that is no longer the latest, or
   * that finishes after the view was closed, is dropped.
   */
  guestViewRenderCount: number

  /**
   * @custom
   * Handle of the timer that closes the guest view after `config.guestViewTimeout` ms without touch.
   */
  guestViewTimer?: ReturnType<typeof setTimeout>

  /**
   * @custom
   * Handle of the interval timer that rotates the fun facts in the guest view. `undefined` when not running.
   */
  guestViewFactTimer?: ReturnType<typeof setInterval>

  /**
   * @custom
   * Click listener on the document that opens the guest view for a tapped avatar of this instance.
   * `undefined` until MagicMirror has created the DOM.
   */
  documentClickHandler?: (event: MouseEvent) => void

  /**
   * @custom
   * Key listener on the document that closes the guest view on Escape. Only set while the view is open.
   */
  documentKeyHandler?: (event: KeyboardEvent) => void

  /**
   * @official
   * Called when all modules are loaded and the system is ready to boot up.
   * Use it to set up initial state, such as starting update timers or requesting data from the node helper.
   * Note: the DOM is not yet available, and notifications from other modules may not have arrived.
   */
  start(): void

  /**
   * @official
   * Returns an array of CSS file paths (relative to the module folder, see `this.file()`) that
   * MagicMirror loads for this module. Return an empty array if the module has no styles.
   */
  getStyles(): string[]

  /**
   * @official
   * Returns the path (relative to the module folder) of the Nunjucks template used to render the module.
   * The template is rendered with the data returned from `getTemplateData()`.
   * Used by the default `getDom()` implementation.
   */
  getTemplate(): string

  /**
   * @official
   * Returns the data object passed to the Nunjucks template returned by `getTemplate()`.
   * Used by the default `getDom()` implementation.
   */
  getTemplateData(): TemplateData

  /**
   * @official
   * Returns the translation files (relative to the module folder) per language. MagicMirror loads the one for the
   * configured language, or the first entry when there is none, and the `translate` filter in the template uses it.
   */
  getTranslations(): Record<string, string>

  /**
   * @official
   * Called when a notification arrives from MagicMirror or another module. Used to wait for
   * `DOM_OBJECTS_CREATED`, the first moment the avatars can be tapped.
   */
  notificationReceived(notification: string): void

  /**
   * @official
   * Called when a socket notification arrives from the module's `node_helper`
   * (sent with `sendSocketNotification()` on the node_helper side).
   *
   * @param notification - The identifier of the notification.
   * @param payload - Optional data sent along with the notification.
   */
  socketNotificationReceived(notification: string, payload: unknown): void

  /**
   * @official
   * When a module is hidden (using the `module.hide()` method), the `suspend()` method will be called.
   * By subclassing this method you can perform tasks like halting the update timers.
   */
  suspend(): void

  /**
   * @official
   * When a module is requested to be shown (using the `module.show()` method), the `resume()` method will be called.
   * By subclassing this method you can perform tasks restarting the update timers.
   */
  resume(): void

  /**
   * @custom
   * Starts the interval timer that calls `loadData()` every `config.updateInterval` ms.
   * Any running timer is stopped first, and nothing is started while polling is suspended or without a valid
   * `apiBaseUrl`. An invalid `updateInterval` is replaced by the default.
   */
  startPolling(): void

  /**
   * @custom
   * Stops the interval timer started by `startPolling()`. Safe to call when no timer is running.
   */
  stopPolling(): void

  /**
   * @custom
   * Requests fresh data by sending this instance's identifier and config to the node helper
   * as a socket notification. Does nothing without a valid `apiBaseUrl`. The response arrives in
   * `socketNotificationReceived()`.
   */
  loadData(): void

  /**
   * @custom
   * Requests the ski stats from the start of the current winter season up to today, for an instance with
   * `display: 'ski-rides'`. In the summer season nothing is requested and the stats in memory are dropped.
   */
  loadSkiRides(config: ResolvedConfig): void

  /**
   * @custom
   * Renders a `ski-rides` instance again when the age of its data ("for 4 minutter siden") is not the one last shown.
   * Called by the age timer.
   */
  refreshAge(): void

  /**
   * @custom
   * Shows the previous (-1) or next (1) season of a `ski-rides` instance, loading it first when it was not opened before.
   */
  stepSeason(step: -1 | 1): void

  /**
   * @custom
   * Starts the timer that brings a `ski-rides` instance back to the current season after a while without touch.
   */
  startSeasonReset(): void

  /**
   * @custom
   * Starts the timers that rotate the guest facts (`config.guestFactInterval`) and the cabin facts
   * (`config.cabinFactInterval`). Running timers are stopped first, and nothing is started while suspended or
   * without a valid `apiBaseUrl`.
   */
  startRotation(): void

  /**
   * @custom
   * Stops both fact rotation timers. Safe to call when they are not running.
   */
  stopRotation(): void

  /**
   * @custom
   * Moves to the next guest fact and re-renders. Does nothing when there is at most one fact to show.
   */
  rotateGuestFact(): void

  /**
   * @custom
   * Moves to the next cabin fact and re-renders. Does nothing when there is at most one fact to show.
   */
  rotateCabinFact(): void

  /**
   * @custom
   * Opens the full-screen guest view for a guest of the ongoing or next reservation and requests the guest profile
   * once from the node helper. Does nothing when `config.guestView` is off or the guest is unknown.
   */
  openGuestView(guestId: string): void

  /**
   * @custom
   * Closes the guest view and its timers and listeners. Safe to call when the view is closed.
   */
  closeGuestView(): void

  /**
   * @custom
   * Renders `templates/guest-view.njk` for the current state and replaces the guest view in `document.body` with it.
   */
  renderGuestView(): void

  /**
   * @custom
   * (Re)starts the timer that closes the guest view after `config.guestViewTimeout` ms.
   */
  startGuestViewTimeout(): void

  /**
   * @custom
   * Asks the node helper for the stats of the guest of the open view.
   */
  requestGuestProfile(guestId: string): void

  /**
   * @custom
   * Applies a guest profile reply to the open guest view and re-renders it, and starts the fun fact rotation when
   * loaded. Replies for other instances, closed views or another guest are ignored.
   */
  finishGuestProfile(identifier: string, guestId: string, status: 'loaded' | 'error', profile?: GuestProfileStats): void

  /**
   * @custom
   * Starts the timer that rotates the fun facts in the guest view every `config.guestViewFactInterval` ms. Does
   * nothing when the profile has at most one fact.
   */
  startGuestViewFactRotation(): void

  /**
   * @custom
   * Stops the fun fact rotation of the guest view. Safe to call when it is not running.
   */
  stopGuestViewFactRotation(): void

  /**
   * @custom
   * Shows the next fun fact in the guest view without re-rendering the rest of the view.
   */
  rotateGuestViewFact(): void

  /**
   * @custom
   * Listens for Escape on the document to close the open full-screen view.
   */
  listenForEscape(): void

  /**
   * @custom
   * Opens the full-screen ski view for a guest of the ski rides card and requests every stored season once.
   */
  openSkiGuestView(guestId: string): void

  /**
   * @custom
   * Asks the node helper for every stored season, from the one starting in `startYear` and back.
   */
  requestSkiHistory(startYear: number): void

  /**
   * @custom
   * Applies the seasons to the open ski view and re-renders it. Without `history` the view shows the error state.
   * Replies for other instances or closed views are ignored.
   */
  finishSkiHistory(identifier: string, history?: Record<number, SkiRideStats>): void

  /**
   * @custom
   * Renders `templates/ski-guest-view.njk` for the current state into the full-screen view.
   */
  renderSkiGuestView(): void

  /**
   * @custom
   * Renders a full-screen view template into `document.body`, replacing the open one.
   */
  renderOverlay(template: string, model: object, handlers: Pick<GuestOverlayHandlers, 'onRetry' | 'onSeasonStep'>): void
}
