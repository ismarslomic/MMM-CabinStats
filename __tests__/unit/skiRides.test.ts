import { describe, expect, test } from 'vitest'
import { buildSkiRidesView, formatDropHeight, seasonNavigation } from '../../src/frontend/skiRides'
import { buildViewModel } from '../../src/frontend/viewModel'
import { defaultConfig } from '../../src/types/Config'
import { isSkiRideStats, SkiRideSeasonEntry, SkiRideStats } from '../../src/types/SkiRideStats'
import fixture from '../fixtures/ski-rides.json'
import previousSeason from '../fixtures/ski-rides-2025.json'

const stats = fixture as unknown as SkiRideStats
const avatars = { 'guest-1': 'data:image/jpeg;base64,AQID' }
const winter = new Date('2026-12-15T18:34:00')

describe('formatDropHeight', () => {
  test.each([
    [0, '0'],
    [950, '950'],
    [1523, '1\u00a0523'],
    [1234567, '1\u00a0234\u00a0567'],
    [1522.6, '1\u00a0523'],
  ])('%j gives %j', (metres, expected) => {
    expect(formatDropHeight(metres)).toBe(expected)
  })
})

describe('isSkiRideStats', () => {
  test('accepts the response', () => {
    expect(isSkiRideStats(fixture)).toBe(true)
  })

  test.each([
    ['null', null],
    ['no days', { ...fixture, days: undefined }],
    ['a day without a date', { ...fixture, days: [{ entries: [] }] }],
    ['an entry without dropHeight', { ...fixture, days: [{ date: '2026-12-05', entries: [{ guestId: 'g' }] }] }],
    [
      'a season without skiDays',
      { ...fixture, seasons: [{ seasonId: 31, name: 'x', entries: [fixture.days[0].entries[0]] }] },
    ],
    ['weeks that are not a list', { ...fixture, weeks: {} }],
  ])('rejects %s', (_, payload) => {
    expect(isSkiRideStats(payload)).toBe(false)
  })

  test('accepts season figures without previous season and difference', () => {
    const entry = { ...fixture.seasons[0].entries[0], skiDays: { current: 2, previous: null } }
    expect(isSkiRideStats({ ...fixture, seasons: [{ ...fixture.seasons[0], entries: [entry] }] })).toBe(true)
  })
})

describe('buildSkiRidesView', () => {
  test('lists the skiers of the latest ski day with the drop and position of that day only', () => {
    const view = buildSkiRidesView(stats, avatars)
    expect(view?.latestDay).toBe('2026-12-06')
    expect(view?.dayGuests).toEqual([
      {
        guestId: 'guest-1',
        firstName: 'Anna',
        avatarUrl: 'data:image/jpeg;base64,AQID',
        initials: 'AT',
        dropHeight: '1\u00a0543',
        position: 1,
      },
      {
        guestId: 'guest-2',
        firstName: 'Bjørn',
        avatarUrl: null,
        initials: 'BT',
        dropHeight: '1\u00a0523',
        position: 2,
      },
    ])
  })

  test('lists the skiers of the current season with the drop, position, ski days and change of the season', () => {
    const view = buildSkiRidesView(stats, avatars)
    expect(view?.seasonName).toBe('2026/2027')
    expect(view?.seasonGuests.map((guest) => guest.firstName)).toEqual(['Anna', 'Bjørn', 'Carl', 'Dora'])
    expect(view?.seasonGuests[0]).toEqual({
      guestId: 'guest-1',
      firstName: 'Anna',
      avatarUrl: 'data:image/jpeg;base64,AQID',
      initials: 'AT',
      dropHeight: '5\u00a0225',
      position: 1,
      skiDays: 2,
      comparedToPreviousSeason: -25,
      // 9 000 m less than the season before, but one position up.
      dropHeightChange: { trend: -1, text: '9\u00a0000', previous: '14\u00a0225' },
      positionChange: { trend: 1, text: '1', previous: '2' },
    })
  })

  describe('changes of drop height and position against the previous season', () => {
    function changes(dropHeight: SkiRideSeasonEntry['dropHeight'], position: SkiRideSeasonEntry['position']) {
      const entry = { ...stats.seasons[0].entries[0], dropHeight, position }
      const view = buildSkiRidesView({ ...stats, seasons: [{ ...stats.seasons[0], entries: [entry] }] }, {})
      return { drop: view?.seasonGuests[0].dropHeightChange, position: view?.seasonGuests[0].positionChange }
    }

    test('more drop height is better, and a lower position number is better', () => {
      expect(changes({ current: 9000, previous: 7000, diff: 2000 }, { current: 1, previous: 3, diff: -2 })).toEqual({
        drop: { trend: 1, text: '2\u00a0000', previous: '7\u00a0000' },
        position: { trend: 1, text: '2', previous: '3' },
      })
    })

    test('less drop height is worse, and a higher position number is worse', () => {
      expect(changes({ current: 7000, previous: 9000, diff: -2000 }, { current: 3, previous: 1, diff: 2 })).toEqual({
        drop: { trend: -1, text: '2\u00a0000', previous: '9\u00a0000' },
        position: { trend: -1, text: '2', previous: '1' },
      })
    })

    test('no difference is neither better nor worse', () => {
      expect(changes({ current: 7000, previous: 7000, diff: 0 }, { current: 2, previous: 2, diff: 0 })).toEqual({
        drop: { trend: 0, text: '', previous: '7\u00a0000' },
        position: { trend: 0, text: '', previous: '2' },
      })
    })

    test('has no change without a previous season, or when the skier did not ski in it (position)', () => {
      expect(changes({ current: 7000 }, { current: 2, previous: null, diff: null })).toEqual({
        drop: null,
        position: null,
      })
    })
  })

  test('does not mix the two lists: skiers that did not ski on the latest day are only in the season list', () => {
    const view = buildSkiRidesView(stats, avatars)
    expect(view?.dayGuests.map((guest) => guest.firstName)).not.toContain('Carl')
    expect(view?.seasonGuests.map((guest) => guest.firstName)).toContain('Carl')
    // The same skier has a different drop and position in the two lists.
    expect(view?.dayGuests[1]).toMatchObject({ dropHeight: '1\u00a0523', position: 2 })
    expect(view?.seasonGuests[1]).toMatchObject({ dropHeight: '5\u00a0205', position: 2 })
  })

  test('sorts the day list by position and then first name', () => {
    const day = {
      date: '2026-12-07',
      entries: [stats.days[0].entries[3], stats.days[0].entries[1], stats.days[0].entries[0]],
    }
    const view = buildSkiRidesView({ ...stats, days: [day] }, avatars)
    // Anna and Bjørn share position 1, Dora is 4th.
    expect(view?.dayGuests.map((guest) => [guest.firstName, guest.position])).toEqual([
      ['Anna', 1],
      ['Bjørn', 1],
      ['Dora', 4],
    ])
  })

  test('uses the latest day also when the days are not sorted', () => {
    const reversed = { ...stats, days: [...stats.days].reverse() }
    expect(buildSkiRidesView(reversed, avatars)?.latestDay).toBe('2026-12-06')
  })

  test('uses the winter season with the highest id', () => {
    const season = stats.seasons[0]
    const older = { ...season, seasonId: 29, name: '2025/2026', entries: [{ ...season.entries[3] }] }
    const summer = { ...season, seasonId: 32, name: '2027', entries: [{ ...season.entries[2] }] }
    const view = buildSkiRidesView({ ...stats, seasons: [summer, season, older] }, avatars)
    expect(view?.seasonName).toBe('2026/2027')
    expect(view?.seasonGuests).toHaveLength(4)
  })

  test('has no day list without ski days in the window, and keeps a missing comparison as null', () => {
    const season = stats.seasons[0]
    const entry = { ...season.entries[0], skiDays: { current: 2 } }
    const view = buildSkiRidesView({ ...stats, days: [], seasons: [{ ...season, entries: [entry] }] }, {})
    expect(view).toMatchObject({ latestDay: null, dayGuests: [] })
    expect(view?.seasonGuests[0]).toMatchObject({ avatarUrl: null, comparedToPreviousSeason: null })
  })

  test.each([
    ['no stats', undefined],
    ['no seasons', { ...stats, seasons: [] }],
    ['a season without entries', { ...stats, seasons: [{ ...stats.seasons[0], entries: [] }] }],
    ['only a summer season', { ...stats, seasons: [{ ...stats.seasons[0], seasonId: 30 }] }],
  ])('is null for %s', (_, input) => {
    expect(buildSkiRidesView(input, avatars)).toBeNull()
  })
})

describe('buildViewModel with display ski-rides', () => {
  const config = { ...defaultConfig, apiBaseUrl: 'http://backend.example:8080', display: 'ski-rides' as const }
  const build = (overrides = {}) =>
    buildViewModel({
      config,
      liveStats: undefined,
      guestFactIndex: 0,
      cabinFactIndex: 0,
      skiRideStats: stats,
      skiRideAvatars: avatars,
      today: winter,
      ...overrides,
    })

  test('shows the ski rides without live stats', () => {
    const model = build()
    expect(model.view).toBe('ski-rides')
    expect(model.skiRides?.seasonGuests).toHaveLength(4)
    expect(model.guests).toEqual([])
    expect(model.nextVisit).toBeNull()
  })

  test('is empty until the first response', () => {
    expect(build({ skiRideStats: undefined })).toMatchObject({ view: 'empty', skiRides: null })
  })

  test('says how long ago the stats were fetched, and nothing without ski rides', () => {
    const fetchedAt = winter.getTime() - 4 * 60_000
    expect(build({ fetchedAt }).updated).toEqual({ unit: 'minute', count: 4 })
    expect(build().updated).toBeNull()
    expect(build({ fetchedAt, skiRideStats: undefined }).updated).toBeNull()
  })

  test('shows nothing in the summer season, also with stats in memory', () => {
    expect(build({ today: new Date('2027-06-01T08:00:00') })).toMatchObject({ view: 'empty', skiRides: null })
  })

  test('shows the config error without apiBaseUrl', () => {
    expect(build({ config: { ...config, apiBaseUrl: undefined } }).view).toBe('config-error')
  })

  test('is not part of the other displays', () => {
    expect(build({ config: { ...config, display: 'full' } }).skiRides).toBeNull()
  })
})

describe('isSkiRideStats season figures', () => {
  test('rejects a season figure that is a plain number (the old shape)', () => {
    const entry = { ...fixture.seasons[0].entries[0], skiDays: 2 }
    expect(isSkiRideStats({ ...fixture, seasons: [{ ...fixture.seasons[0], entries: [entry] }] })).toBe(false)
  })
})

describe('browsing the seasons', () => {
  const older = previousSeason as unknown as SkiRideStats
  const browse = { seasons: { 2025: older }, viewedYear: 2025 }

  test('the current season has a previous season to go to, because the backend compares with it, and no next', () => {
    expect(seasonNavigation(stats)).toEqual({
      shownYear: 2026,
      currentYear: 2026,
      canGoPrevious: true,
      canGoNext: false,
    })
    expect(buildSkiRidesView(stats, avatars)?.seasonNavigation).toEqual({
      canGoPrevious: true,
      canGoNext: false,
      loading: false,
    })
  })

  test('has no previous season to go to when the backend leaves the comparison out', () => {
    const entries = stats.seasons[0].entries.map((entry) => ({ ...entry, skiDays: { current: 2, previous: null } }))
    const first = { ...stats, seasons: [{ ...stats.seasons[0], entries }] }
    expect(seasonNavigation(first)?.canGoPrevious).toBe(false)
  })

  test('shows the season that was browsed to, from its own stats, and can go next but not previous', () => {
    expect(seasonNavigation(stats, browse)).toEqual({
      shownYear: 2025,
      currentYear: 2026,
      canGoPrevious: false,
      canGoNext: true,
    })
    const view = buildSkiRidesView(stats, avatars, browse)
    expect(view?.seasonName).toBe('2025/2026')
    expect(view?.seasonGuests[0]).toMatchObject({ firstName: 'Anna', skiDays: 22, comparedToPreviousSeason: null })
    expect(view?.seasonNavigation).toMatchObject({ canGoPrevious: false, canGoNext: true })
  })

  test('keeps the latest ski day while browsing', () => {
    const current = buildSkiRidesView(stats, avatars)
    expect(buildSkiRidesView(stats, avatars, browse)).toMatchObject({
      latestDay: current?.latestDay,
      dayGuests: current?.dayGuests,
    })
  })

  test('shows the current season while the browsed season is not loaded, and passes on the loading flag', () => {
    const view = buildSkiRidesView(stats, avatars, { seasons: {}, viewedYear: 2025, loading: true })
    expect(view?.seasonName).toBe('2026/2027')
    expect(view?.seasonNavigation.loading).toBe(true)
  })
})
