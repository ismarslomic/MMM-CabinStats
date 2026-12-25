import { describe, expect, it } from 'vitest'
import { adjacentSeason, buildSkiGuestOverlayModel, SkiGuestViewState } from '../../src/frontend/skiGuestView'
import { SkiRideStats } from '../../src/types/SkiRideStats'
import current from '../fixtures/ski-rides.json'
import previous from '../fixtures/ski-rides-2025.json'

const today = new Date('2026-12-15T18:34:00')
const history = { 2026: current as unknown as SkiRideStats, 2025: previous as unknown as SkiRideStats }

const state = (overrides: Partial<SkiGuestViewState> = {}): SkiGuestViewState => ({
  guestId: 'guest-1',
  firstName: 'Anna',
  lastName: 'Testesen',
  avatarUrl: null,
  status: 'loaded',
  year: 2026,
  history,
  ...overrides,
})

const profile = (overrides: Partial<SkiGuestViewState> = {}, now = today) =>
  buildSkiGuestOverlayModel(state(overrides), now).profile!

/** The current season with these ski days for guest-1. */
const withDays = (days: [string, number][]): SkiGuestViewState['history'] => ({
  2026: {
    ...history[2026],
    days: days.map(([date, dropHeight]) => ({
      date,
      entries: [{ guestId: 'guest-1', firstName: 'Anna', lastName: 'Testesen', dropHeight, position: 1 }],
    })),
  },
})

describe('buildSkiGuestOverlayModel', () => {
  it('has no profile while loading or after an error', () => {
    for (const status of ['loading', 'error'] as const) {
      expect(buildSkiGuestOverlayModel(state({ status, history: undefined }), today).profile).toBeUndefined()
    }
  })

  it('shows the totals of the season and which seasons can be browsed to', () => {
    expect(profile()).toMatchObject({
      seasonName: '2026/2027',
      canGoPrevious: true,
      canGoNext: false,
      summary: { position: 1, dropHeight: '5\u00a0225', skiDays: 2, bestDay: '3\u00a0682' },
    })
    expect(adjacentSeason(state(), -1)).toBe(2025)
    expect(adjacentSeason(state(), 1)).toBeUndefined()
  })

  it('draws every ski day, seven in view, with the latest marked', () => {
    const days: [string, number][] = Array.from({ length: 10 }, (_, i) => [
      `2026-12-${String(i + 1).padStart(2, '0')}`,
      1000,
    ])
    const chart = profile({ history: withDays(days) }).chart!
    expect(chart).toMatchObject({ scrollable: true, width: 1286 })
    expect(chart.points).toHaveLength(10)
    expect(chart.points.map((point) => point.isLatest).indexOf(true)).toBe(9)
  })

  it('does not scroll with seven ski days or fewer', () => {
    const days: [string, number][] = Array.from({ length: 7 }, (_, i) => [`2026-12-0${i + 1}`, 1000])
    expect(profile({ history: withDays(days) }).chart).toMatchObject({ scrollable: false, widthPercent: 100 })
  })

  it('centres a single ski day', () => {
    const chart = profile({ history: withDays([['2026-12-01', 1000]]) }).chart!
    expect(chart.points).toHaveLength(1)
    expect(chart.points[0].x).toBe(450)
  })

  it('sums the drop per month, marks future months and hides an empty November', () => {
    const { months } = profile({
      history: withDays([
        ['2026-12-01', 1000],
        ['2026-12-02', 500],
      ]),
    })
    expect(months.numbers).toEqual([12, 1, 2, 3, 4, 5])
    expect(months.rows).toHaveLength(1)
    expect(months.rows[0].cells[0]).toEqual({ dropHeight: '1\u00a0500', level: 4 })
    expect(months.rows[0].cells[1]).toEqual({ dropHeight: null, level: 0 })
  })

  it('shows November when there was skiing', () => {
    expect(profile({ history: withDays([['2026-11-20', 1000]]) }).months.numbers[0]).toBe(11)
  })

  it('lists every season newest first, with the drop relative to the best one', () => {
    expect(profile().seasons).toMatchObject([
      { label: '26/27', share: 12, isShown: true },
      { label: '25/26', share: 100, isShown: false },
    ])
  })

  it('shows no position or chart for a season the guest did not ski', () => {
    const result = profile({ guestId: 'nobody' })
    expect(result.summary).toMatchObject({ position: null, dropHeight: '0', skiDays: 0 })
    expect(result.chart).toBeNull()
    expect(result.seasons).toEqual([])
  })

  it('computes the average and the best day when the backend leaves them out', () => {
    const season = history[2026].seasons[0]
    const entries = season.entries.map(({ guestId, firstName, lastName, dropHeight, position, skiDays }) => ({
      ...{ guestId, firstName, lastName, dropHeight, position, skiDays },
    }))
    const stats = { ...history[2026], seasons: [{ ...season, entries }] }
    expect(profile({ history: { 2026: stats } }).summary).toMatchObject({
      averagePerDay: '2\u00a0613',
      bestDay: '3\u00a0682',
    })
    expect(profile({ history: { 2026: { ...stats, days: [] } } }).summary.bestDay).toBeNull()
  })

  it('shows the November column in November, also before anyone has skied', () => {
    const now = new Date('2026-11-10T12:00:00')
    expect(profile({ history: withDays([]) }, now).months.numbers[0]).toBe(11)
  })

  it('shows an empty season for a year that is not stored', () => {
    const result = profile({ year: 2030 }, new Date('2030-11-10T12:00:00'))
    expect(result.chart).toBeNull()
    expect(result.months.rows).toEqual([])
  })
})
