import { SkiRideDay, SkiRideDayEntry, SkiRideSeason, SkiRideSeasonEntry, SkiRideStats } from '../types/SkiRideStats'
import { initials } from './initials'
import { seasonStartYear } from './skiSeason'

/** A skier as the template needs it, in both lists. */
export type SkiGuestView = {
  guestId: string
  firstName: string
  /** `data:` url of the avatar the node helper fetched, `null` to show the initials. */
  avatarUrl: string | null
  initials: string
  /** Ready to display without the unit, e.g. `1 523`. The template adds the unit `m` in a muted style. */
  dropHeight: string
  position: number
}

/** A skier in the list of the latest ski day: the drop and position of that day only. */
export type SkiDayGuestView = SkiGuestView

/** A skier in the list of the season: the drop and position of the season, with the ski days. */
export type SkiSeasonGuestView = SkiGuestView & {
  skiDays: number
  /** Ski days of this season minus the previous winter season, `null` when the backend has no previous season. */
  comparedToPreviousSeason: number | null
}

/** Everything the ski rides section renders. The latest day and the season are two separate lists. */
export type SkiRidesView = {
  /** The latest day with a ski ride, `yyyy-MM-dd`, `null` when there is none in the window. */
  latestDay: string | null
  /** The skiers of the latest day, best position first. Only skiers that skied that day. */
  dayGuests: SkiDayGuestView[]
  /** Name of the season, e.g. `2026/2027`. */
  seasonName: string
  /** The skiers of the season, best position first. */
  seasonGuests: SkiSeasonGuestView[]
  /** Which buttons the season card shows. */
  seasonNavigation: SeasonButtons
}

/** The buttons that step to the previous and the next season. A button that has no season to go to is hidden. */
export type SeasonButtons = {
  canGoPrevious: boolean
  canGoNext: boolean
  /** A season is being loaded: the buttons wait. */
  loading: boolean
}

/** The seasons the user browsed to, by the year they start in, and the one shown. */
export type SeasonBrowse = {
  /** The stats of every season the user has opened, by the year the season starts in. */
  seasons: Readonly<Record<number, SkiRideStats>>
  /** The year of the season shown, `undefined` for the current season. */
  viewedYear?: number
  loading?: boolean
}

/** Where the user is among the seasons. */
export type SeasonNavigation = { shownYear: number; currentYear: number; canGoPrevious: boolean; canGoNext: boolean }

/** A no-break space, so a number and its unit never wrap apart. */
const nbsp = String.fromCharCode(0xa0)

/** `5205` as `5 205` (no-break spaces as thousands separator). The unit is added by the template. */
export function formatDropHeight(metres: number): string {
  return Math.round(metres)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, nbsp)
}

/** The current season: the winter season (odd id) with the highest id. `undefined` when there is none. */
function currentSeason(seasons: readonly SkiRideSeason[]): SkiRideSeason | undefined {
  return [...seasons]
    .filter((season) => season.seasonId % 2 === 1)
    .sort((a, b) => a.seasonId - b.seasonId)
    .at(-1)
}

/** The winter season that starts in the year, `undefined` when the stats have none. */
function seasonOfYear(stats: SkiRideStats | undefined, year: number): SkiRideSeason | undefined {
  return stats?.seasons.find((season) => season.seasonId % 2 === 1 && seasonStartYear(season.name) === year)
}

/** The season to show: the one the user browsed to when its stats are loaded, otherwise the current season. */
function shownSeason(stats: SkiRideStats, browse: SeasonBrowse | undefined): SkiRideSeason | undefined {
  const current = currentSeason(stats.seasons)
  if (browse?.viewedYear === undefined) return current
  return seasonOfYear(browse.seasons[browse.viewedYear], browse.viewedYear) ?? current
}

/**
 * Where the shown season is among the seasons. The backend compares every season with the one before it, and leaves
 * that comparison out when no day of the previous season is stored: that is how we know whether there is one to go to.
 * `null` when the stats have no season with a name to place.
 */
export function seasonNavigation(stats: SkiRideStats | undefined, browse?: SeasonBrowse): SeasonNavigation | null {
  if (!stats) return null
  const current = currentSeason(stats.seasons)
  const shown = shownSeason(stats, browse)
  const currentYear = current ? seasonStartYear(current.name) : null
  const shownYear = shown ? seasonStartYear(shown.name) : null
  if (!shown || currentYear === null || shownYear === null) return null
  return {
    shownYear,
    currentYear,
    canGoPrevious: shown.entries.some((entry) => entry.skiDays.previous != null),
    canGoNext: shownYear < currentYear,
  }
}

/** The latest day with at least one ski ride, `undefined` when there is none. */
function latestDay(stats: SkiRideStats): SkiRideDay | undefined {
  return [...stats.days]
    .filter((candidate) => candidate.entries.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1)
}

/** Best position first, equal positions by first name. */
function byPosition<T extends { firstName: string }>(position: (entry: T) => number): (a: T, b: T) => number {
  return (a, b) => position(a) - position(b) || a.firstName.localeCompare(b.firstName, 'nb')
}

type Avatars = Readonly<Record<string, string | null>>

function toGuestView(
  entry: Pick<SkiRideDayEntry, 'guestId' | 'firstName' | 'lastName'>,
  dropHeight: number,
  position: number,
  avatars: Avatars
): SkiGuestView {
  return {
    guestId: entry.guestId,
    firstName: entry.firstName,
    avatarUrl: avatars[entry.guestId] ?? null,
    initials: initials(entry.firstName, entry.lastName),
    dropHeight: formatDropHeight(dropHeight),
    position,
  }
}

function toSeasonGuestView(entry: SkiRideSeasonEntry, avatars: Avatars): SkiSeasonGuestView {
  return {
    ...toGuestView(entry, entry.dropHeight.current, entry.position.current, avatars),
    skiDays: entry.skiDays.current,
    // Ski days of this season minus the previous season, null when there is no previous season to compare with.
    comparedToPreviousSeason: entry.skiDays.diff ?? null,
  }
}

/**
 * Builds what the ski rides section renders: the skiers of the latest ski day, and the skiers of the current season
 * with their ski days. The season is the one the user browsed to, if loaded. `null` when the stats have no current
 * season or nobody skied in it.
 */
export function buildSkiRidesView(
  stats: SkiRideStats | undefined,
  avatars: Avatars,
  browse?: SeasonBrowse
): SkiRidesView | null {
  if (!stats) return null
  // Nothing to show, and no buttons, when nobody skied in the current season.
  const current = currentSeason(stats.seasons)
  if (!current || current.entries.length === 0) return null
  const season = shownSeason(stats, browse) ?? current
  const navigation = seasonNavigation(stats, browse)

  const day = latestDay(stats)
  return {
    latestDay: day?.date ?? null,
    dayGuests: day
      ? [...day.entries]
          .sort(byPosition((entry) => entry.position))
          .map((entry) => toGuestView(entry, entry.dropHeight, entry.position, avatars))
      : [],
    seasonName: season.name,
    seasonGuests: [...season.entries]
      .sort(byPosition((entry) => entry.position.current))
      .map((entry) => toSeasonGuestView(entry, avatars)),
    seasonNavigation: {
      canGoPrevious: navigation?.canGoPrevious ?? false,
      canGoNext: navigation?.canGoNext ?? false,
      loading: browse?.loading ?? false,
    },
  }
}
