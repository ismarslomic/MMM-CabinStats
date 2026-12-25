import { SkiRideSeasonEntry, SkiRideStats } from '../types/SkiRideStats'
import { initials } from './initials'
import { formatDropHeight } from './skiRides'
import { seasonStartYear } from './skiSeason'

/** Where the ski view of a guest is in loading the seasons. */
export type SkiGuestViewStatus = 'loading' | 'loaded' | 'error'

/** What the frontend remembers about the open ski view of a guest. */
export type SkiGuestViewState = {
  guestId: string
  firstName: string
  lastName: string
  /** `data:` url of the avatar, `null` to show the initials. */
  avatarUrl: string | null
  status: SkiGuestViewStatus
  /** The year the season shown starts in. */
  year: number
  /** The stats of every stored season, by the year the season starts in. Set when the status is `loaded`. */
  history?: Readonly<Record<number, SkiRideStats>>
}

/** One ski day in the chart, with coordinates in the view box of {@link chartSize}. */
export type SkiChartPoint = {
  x: number
  y: number
  /** `5.12` */
  date: string
  dropHeight: string
  /** Position among the family that day. */
  position: number
  isLatest: boolean
}

/** The chart of the ski days of the season. It shows {@link chartDays} at a time, the rest is reached by swiping. */
export type SkiChart = {
  width: number
  height: number
  /** `y` of the x axis. */
  axis: number
  points: SkiChartPoint[]
  /** The points as the `points` attribute of an SVG polyline. */
  line: string
  /** True when the season has more ski days than fit, so `width` is wider than the visible part. */
  scrollable: boolean
  /** `width` in percent of the visible part, 100 or more. */
  widthPercent: number
}

/** One month of one season in the season history. */
export type SkiMonthCell = {
  /** Drop height of the guest in the month, `null` for a month that has not started yet. */
  dropHeight: string | null
  /** 0 (no skiing) to 4 (close to the best month shown). */
  level: 0 | 1 | 2 | 3 | 4
}

/** One season in the table of all seasons. */
export type SkiSeasonRow = {
  /** `26/27` */
  label: string
  position: number
  dropHeight: string
  /** Drop height compared to the best season of the guest, 0 to 100. */
  share: number
  skiDays: number
  isShown: boolean
}

/** The season shown: the totals of the guest. `null` values when the guest did not ski in it. */
export type SkiSeasonSummary = {
  position: number | null
  dropHeight: string
  skiDays: number
  averagePerDay: string | null
  bestDay: string | null
}

/** What the ski view renders, set when the status is `loaded`. */
export type SkiGuestProfile = {
  /** `2026/2027` */
  seasonName: string
  canGoPrevious: boolean
  canGoNext: boolean
  summary: SkiSeasonSummary
  /** `null` when the guest did not ski in the season. */
  chart: SkiChart | null
  /** Drop height per month of the season shown, and of the season before when it is stored. */
  months: { numbers: number[]; rows: { label: string; isShown: boolean; cells: SkiMonthCell[] }[] }
  seasons: SkiSeasonRow[]
}

/** The open ski view as the overlay renders it. */
export type SkiGuestOverlayModel = {
  fullName: string
  initials: string
  avatarUrl: string | null
  status: SkiGuestViewStatus
  profile: SkiGuestProfile | undefined
}

/** The view box of the chart. */
export const chartSize = { width: 900, height: 270, axis: 232, top: 92, side: 50 }
/** How many ski days are visible in the chart at once. */
export const chartDays = 7

/** The months of the winter season in order. November is only shown when it has something to show. */
const seasonMonths = [11, 12, 1, 2, 3, 4, 5]

type History = Readonly<Record<number, SkiRideStats>>

function entryOf(history: History, year: number, guestId: string): SkiRideSeasonEntry | undefined {
  return history[year]?.seasons
    .find((season) => season.seasonId % 2 === 1 && seasonStartYear(season.name) === year)
    ?.entries.find((entry) => entry.guestId === guestId)
}

/** The ski days of the guest in the season, oldest first. */
function skiDaysOf(history: History, year: number, guestId: string) {
  return [...(history[year]?.days ?? [])]
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap(({ date, entries }) =>
      entries
        .filter((entry) => entry.guestId === guestId && entry.dropHeight > 0)
        .map(({ dropHeight, position }) => ({ date, dropHeight, position }))
    )
}

function buildChart(days: ReturnType<typeof skiDaysOf>): SkiChart | null {
  if (days.length === 0) return null
  const { height, axis, top, side } = chartSize
  const scrollable = days.length > chartDays
  // Every day gets the same room when swiping. Fewer days are spread evenly, so a single day is in the middle.
  const slot = chartSize.width / chartDays
  const width = scrollable ? Math.round(days.length * slot) : chartSize.width
  const first = scrollable ? slot / 2 : days.length === 1 ? width / 2 : side
  const step = scrollable ? slot : (width - 2 * side) / Math.max(days.length - 1, 1)
  // The highest day of the whole season, so the scale stays the same while swiping.
  const highest = Math.max(...days.map((day) => day.dropHeight))
  const points = days.map((day, index) => {
    const [, month, date] = day.date.split('-').map(Number)
    return {
      x: Math.round(first + index * step),
      // The axis is zero, so the heights of the points can be compared.
      y: Math.round(axis - 12 - (day.dropHeight / highest) * (axis - 12 - top)),
      date: `${date}.${month}`,
      dropHeight: formatDropHeight(day.dropHeight),
      position: day.position,
      isLatest: index === days.length - 1,
    }
  })
  return {
    width,
    height,
    axis,
    points,
    line: points.map(({ x, y }) => `${x},${y}`).join(' '),
    scrollable,
    widthPercent: (width / chartSize.width) * 100,
  }
}

/** True when the month of the season starting in `year` has not started yet. */
function isFutureMonth(year: number, month: number, today: Date): boolean {
  const calendarYear = month >= 11 ? year : year + 1
  return new Date(calendarYear, month - 1, 1) > today
}

const shortLabel = (year: number) =>
  `${String(year % 100).padStart(2, '0')}/${String((year + 1) % 100).padStart(2, '0')}`

function buildMonths(history: History, year: number, guestId: string, today: Date): SkiGuestProfile['months'] {
  const totals = [year, year - 1]
    .filter((candidate) => history[candidate])
    .map((candidate) => {
      const byMonth = new Map<number, number>()
      for (const { date, dropHeight } of skiDaysOf(history, candidate, guestId)) {
        const month = Number(date.slice(5, 7))
        byMonth.set(month, (byMonth.get(month) ?? 0) + dropHeight)
      }
      return { year: candidate, byMonth }
    })
  const best = Math.max(0, ...totals.flatMap(({ byMonth }) => [...byMonth.values()]))
  const showNovember = totals.some(({ byMonth }) => byMonth.has(11)) || (today.getMonth() === 10 && !!history[year])
  const numbers = seasonMonths.filter((month) => month !== 11 || showNovember)

  return {
    numbers,
    rows: totals.map((total) => ({
      label: shortLabel(total.year),
      isShown: total.year === year,
      cells: numbers.map((month): SkiMonthCell => {
        if (isFutureMonth(total.year, month, today)) return { dropHeight: null, level: 0 }
        const dropHeight = total.byMonth.get(month) ?? 0
        const level = dropHeight === 0 ? 0 : (Math.ceil((dropHeight / best) * 4) as 1 | 2 | 3 | 4)
        return { dropHeight: formatDropHeight(dropHeight), level }
      }),
    })),
  }
}

function buildSeasonRows(history: History, shownYear: number, guestId: string): SkiSeasonRow[] {
  const skied = Object.keys(history)
    .map(Number)
    .sort((a, b) => b - a)
    .flatMap((year) => {
      const entry = entryOf(history, year, guestId)
      return entry ? [{ year, entry }] : []
    })
  const best = Math.max(1, ...skied.map(({ entry }) => entry.dropHeight.current))
  return skied.map(({ year, entry }) => ({
    label: shortLabel(year),
    position: entry.position.current,
    dropHeight: formatDropHeight(entry.dropHeight.current),
    share: Math.round((entry.dropHeight.current / best) * 100),
    skiDays: entry.skiDays.current,
    isShown: year === shownYear,
  }))
}

function buildSummary(history: History, year: number, guestId: string): SkiSeasonSummary {
  const entry = entryOf(history, year, guestId)
  if (!entry) return { position: null, dropHeight: '0', skiDays: 0, averagePerDay: null, bestDay: null }
  const total = entry.dropHeight.current
  const skiDays = entry.skiDays.current
  // The backend computes both, but they are optional in the contract.
  const average = entry.avgDropHeightPerSkiDay ?? (skiDays > 0 ? total / skiDays : null)
  const best =
    entry.maxDropHeightInDay?.dropHeight ??
    skiDaysOf(history, year, guestId).reduce<number | null>((max, day) => Math.max(max ?? 0, day.dropHeight), null)
  return {
    position: entry.position.current,
    dropHeight: formatDropHeight(total),
    skiDays,
    averagePerDay: average === null ? null : formatDropHeight(average),
    bestDay: best === null ? null : formatDropHeight(best),
  }
}

/** The season `step` away from the one shown, `undefined` when it is not stored. */
export function adjacentSeason(state: SkiGuestViewState, step: -1 | 1): number | undefined {
  return state.history?.[state.year + step] ? state.year + step : undefined
}

/** Builds what the ski view renders from the state of the view and the current date. */
export function buildSkiGuestOverlayModel(state: SkiGuestViewState, today: Date): SkiGuestOverlayModel {
  const { guestId, firstName, lastName, avatarUrl, status, year, history } = state
  return {
    fullName: `${firstName} ${lastName}`.trim(),
    initials: initials(firstName, lastName),
    avatarUrl,
    status,
    profile:
      status === 'loaded' && history
        ? {
            seasonName: `${year}/${year + 1}`,
            canGoPrevious: adjacentSeason(state, -1) !== undefined,
            canGoNext: adjacentSeason(state, 1) !== undefined,
            summary: buildSummary(history, year, guestId),
            chart: buildChart(skiDaysOf(history, year, guestId)),
            months: buildMonths(history, year, guestId, today),
            seasons: buildSeasonRows(history, year, guestId),
          }
        : undefined,
  }
}
