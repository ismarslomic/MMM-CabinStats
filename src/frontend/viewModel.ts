import { Config, Display, normaliseApiBaseUrl } from '../types/Config'
import { FunFact, LiveGuestStats, LiveStats } from '../types/LiveStats'
import { FactView, toFactView } from './factView'
import { initials } from './initials'
import { clampIndex, rotatingGuestFacts } from './rotation'
import { buildSkiRidesView, SeasonBrowse, SkiRidesView } from './skiRides'
import { isSkiSeason } from './skiSeason'
import { SkiRideStats } from '../types/SkiRideStats'
import { Age, ageSince } from './age'
import { SkistarWebcamCard } from './skistarWebcams'

/**
 * Which view the template renders:
 * - `config-error`: `apiBaseUrl` is missing or invalid, nothing is fetched.
 * - `empty`: no data has been loaded yet (or the backend has never answered). Renders nothing.
 * - `occupied`: the cabin is occupied, guests of the current reservation are shown.
 * - `compact`: the cabin is not occupied, next visit and totals are shown.
 * - `ski-rides`: the ski stats of the family, for `display: 'ski-rides'`.
 * - `skistar-webcams`: the webcam card, for `display: 'skistar-webcams'`.
 */
export type ViewName = 'config-error' | 'empty' | 'occupied' | 'compact' | 'ski-rides' | 'skistar-webcams'

/** A guest as the template needs it. */
export type GuestView = {
  guestId: string
  firstName: string
  /** Absolute avatar url, `null` when the guest has no avatar (or no valid `apiBaseUrl`): show the initials. */
  avatarUrl: string | null
  initials: string
  isFirstVisit: boolean
  /** True when the guest has the most visits of all time (rank 1). */
  isTopVisitor: boolean
  /** Number of this visit counted over all time (`allTime.totalVisits`, includes the current reservation). */
  visitNumber: number
}

/** The ongoing stay, `null` unless the view is `occupied`. */
export type StayView = {
  startDate: string
  endDate: string
  remainingNights: number
  /** Number of the reservation over all time, starting at 1. */
  reservationOrderInYear: number
}

/** The upcoming reservation, `null` when there is none or `showNextVisit` is off. */
export type NextVisitView = {
  startDate: string
  endDate: string
  daysUntil: number
  /** Number of the reservation over all time, starting at 1. */
  reservationOrderInYear: number
  guests: GuestView[]
}

/** Everything the template renders, derived from the stats and the rotation state. Pure data, no formatting. */
export type ViewModel = {
  view: ViewName
  /** Which parts the template renders, from the `display` option. */
  display: Display
  /** True when the avatars are tappable and open the guest view, from the `guestView` option. */
  guestView: boolean
  stay: StayView | null
  guests: GuestView[]
  /** Current guest fact in the rotation, `null` when there is none. About the current guests, or the next visit's guests when not occupied. */
  guestFact: FactView | null
  /** Current cabin fact in the rotation, `null` when there is none or `showCabinFacts` is off. */
  cabinFact: FactView | null
  nextVisit: NextVisitView | null
  /** The ski stats of the family, `null` unless `display` is `ski-rides` and it is winter with data. */
  skiRides: SkiRidesView | null
  /** How long ago the ski stats were fetched, `null` without ski rides. Shown at the bottom of the section. */
  updated: Age | null
  totals: { visits: number; nights: number; uniqueGuests: number } | null
  /** The webcam card, `null` unless `display` is `skistar-webcams`. */
  skistarWebcams: SkistarWebcamCard | null
  /** Animation speed in milliseconds for `updateDom`. */
  animationSpeed: number
}

/** Input of {@link buildViewModel}. */
export type ViewModelInput = {
  config: Config
  /** `undefined` until the first successful response. */
  liveStats: LiveStats | undefined
  guestFactIndex: number
  cabinFactIndex: number
  /** Latest ski stats, `undefined` until the first response of an instance with `display: 'ski-rides'`. */
  skiRideStats?: SkiRideStats
  /** Avatars of the guests in the ski stats, as `data:` urls. */
  skiRideAvatars?: Readonly<Record<string, string | null>>
  /** The seasons the user browsed to in a `ski-rides` instance. */
  seasonBrowse?: SeasonBrowse
  /** When the stats were fetched, as a Unix timestamp in milliseconds. */
  fetchedAt?: number
  /** The current time. Passed in so the model does not read the clock itself. */
  today?: Date
  /** State of the webcam card of an instance with `display: 'skistar-webcams'`. */
  skistarWebcamCard?: SkistarWebcamCard
}

const emptyViewModel = (view: ViewName, display: Display, animationSpeed: number): ViewModel => ({
  view,
  display,
  guestView: false,
  stay: null,
  guests: [],
  guestFact: null,
  cabinFact: null,
  nextVisit: null,
  skiRides: null,
  updated: null,
  totals: null,
  skistarWebcams: null,
  animationSpeed,
})

/**
 * Joins the base url with the relative avatar url from the backend. `null` when either is missing. A `data:` url,
 * which the node helper makes of an avatar it fetched with the API key, is used as is.
 */
export function avatarUrlFor(apiBaseUrl: string | undefined, avatarUrl: string | null | undefined): string | null {
  if (avatarUrl?.startsWith('data:')) return avatarUrl
  if (!apiBaseUrl || !avatarUrl) return null
  return `${apiBaseUrl}${avatarUrl.startsWith('/') ? '' : '/'}${avatarUrl}`
}

/** The fact at the index, which is clamped into the list. `null` when the list is empty. */
function factAt(facts: readonly FunFact[], index: number): FactView | null {
  const fact = facts[clampIndex(index, facts.length)]
  return fact ? toFactView(fact) : null
}

function toGuestView(guest: LiveGuestStats, apiBaseUrl: string | undefined): GuestView {
  return {
    guestId: guest.guestId,
    firstName: guest.firstName,
    avatarUrl: avatarUrlFor(apiBaseUrl, guest.avatarUrl),
    initials: initials(guest.firstName, guest.lastName),
    isFirstVisit: guest.isFirstVisit,
    isTopVisitor: guest.allTime.visitsRank === 1,
    visitNumber: guest.allTime.totalVisits,
  }
}

/** Builds the template data from the config, the latest stats and the rotation indices. */
export function buildViewModel({
  config,
  liveStats,
  guestFactIndex,
  cabinFactIndex,
  skiRideStats,
  skiRideAvatars = {},
  seasonBrowse,
  fetchedAt,
  today = new Date(),
  skistarWebcamCard,
}: ViewModelInput): ViewModel {
  const { animationSpeed, display } = config
  // The SkiStar webcams come from SkiStar, not from the backend.
  if (display === 'skistar-webcams') {
    return { ...emptyViewModel('skistar-webcams', display, animationSpeed), skistarWebcams: skistarWebcamCard ?? null }
  }
  const apiBaseUrl = normaliseApiBaseUrl(config.apiBaseUrl)
  if (apiBaseUrl === undefined) return emptyViewModel('config-error', display, animationSpeed)
  if (display === 'ski-rides') {
    // Not shown in the summer season, also when old stats are still in memory.
    const skiRides = isSkiSeason(today) ? buildSkiRidesView(skiRideStats, skiRideAvatars, seasonBrowse) : null
    const updated = skiRides && fetchedAt !== undefined ? ageSince(fetchedAt, today.getTime()) : null
    const empty = emptyViewModel(skiRides ? 'ski-rides' : 'empty', display, animationSpeed)
    return { ...empty, guestView: config.guestView, skiRides, updated }
  }
  if (liveStats === undefined) return emptyViewModel('empty', display, animationSpeed)

  const current = liveStats.isOccupied ? liveStats.currentReservation : null
  const next = config.showNextVisit ? liveStats.nextReservation : null
  const guestFacts = display !== 'stats' ? rotatingGuestFacts(liveStats, config.showNextVisit) : []
  const cabinFacts = config.showCabinFacts && display !== 'stats' ? liveStats.cabinFunFacts : []

  return {
    view: current ? 'occupied' : 'compact',
    display,
    guestView: config.guestView,
    stay: current
      ? {
          startDate: current.startDate,
          endDate: current.endDate,
          remainingNights: current.remainingNights,
          reservationOrderInYear: current.reservationOrderInYear,
        }
      : null,
    guests: current ? current.guests.map((guest) => toGuestView(guest, apiBaseUrl)) : [],
    guestFact: factAt(guestFacts, guestFactIndex),
    cabinFact: factAt(cabinFacts, cabinFactIndex),
    nextVisit: next
      ? {
          startDate: next.startDate,
          endDate: next.endDate,
          daysUntil: next.daysUntil,
          reservationOrderInYear: next.reservationOrderInYear,
          guests: next.guests.map((guest) => toGuestView(guest, apiBaseUrl)),
        }
      : null,
    skiRides: null,
    updated: null,
    skistarWebcams: null,
    totals: {
      visits: liveStats.allTimeVisits,
      nights: liveStats.allTimeNights,
      uniqueGuests: liveStats.allTimeUniqueGuests,
    },
    animationSpeed,
  }
}
