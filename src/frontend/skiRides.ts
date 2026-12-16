import { SkiRideDay, SkiRideDayEntry, SkiRideSeason, SkiRideSeasonEntry, SkiRideStats } from '../types/SkiRideStats'
import { initials } from './initials'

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
}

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
 * with their ski days. `null` when the stats have no current season or nobody skied in it.
 */
export function buildSkiRidesView(stats: SkiRideStats | undefined, avatars: Avatars): SkiRidesView | null {
  if (!stats) return null
  const season = currentSeason(stats.seasons)
  if (!season || season.entries.length === 0) return null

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
  }
}
