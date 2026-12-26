import { describe, expect, test } from 'vitest'
import {
  daysUntilToday,
  formatDateRange,
  formatFullDate,
  formatMonthYear,
  formatRelativeDay,
  formatWeekdayDate,
  formatClockTime,
  toIsoDate,
} from '../../src/frontend/date'

describe('formatDateRange', () => {
  test.each([
    ['2026-10-06', '2026-10-09', '6.–9. okt.'],
    ['2026-09-30', '2026-10-02', '30. sep.–2. okt.'],
    ['2026-03-05', '2026-03-05', '5. mars'],
    ['2026-12-28', '2027-01-03', '28. des.–3. jan.'],
    ['nonsense', '2026-10-09', 'nonsense–2026-10-09'],
    ['2026-13-01', '2026-10-09', '2026-13-01–2026-10-09'],
    ['2026-10-06', '2026-10-32', '2026-10-06–2026-10-32'],
  ])('%s to %s gives %s', (start, end, expected) => {
    expect(formatDateRange(start, end)).toBe(expected)
  })
})

describe('formatMonthYear', () => {
  test.each([
    ['2019-12-22', 'des. 2019'],
    ['2020-09-19', 'sep. 2020'],
    ['2026-03-05', 'mars 2026'],
    ['nonsense', null],
    ['2026-13-01', null],
  ])('%s gives %j', (date, expected) => {
    expect(formatMonthYear(date)).toBe(expected)
  })
})

describe('formatFullDate', () => {
  test.each([
    ['2025-10-05', '5. okt. 2025'],
    ['2019-12-22', '22. des. 2019'],
    ['nonsense', null],
    ['2026-13-01', null],
  ])('%s gives %j', (date, expected) => {
    expect(formatFullDate(date)).toBe(expected)
  })
})

describe('formatWeekdayDate', () => {
  test.each([
    ['2026-12-06', 'søndag 6. des.'],
    ['2026-12-07', 'mandag 7. des.'],
    ['2026-12-08', 'tirsdag 8. des.'],
    ['2026-12-09', 'onsdag 9. des.'],
    ['2026-12-10', 'torsdag 10. des.'],
    ['2026-12-11', 'fredag 11. des.'],
    ['2026-12-12', 'lørdag 12. des.'],
    ['2027-03-01', 'mandag 1. mars'],
    ['nonsense', null],
    ['2026-13-01', null],
  ])('%s gives %j', (date, expected) => {
    expect(formatWeekdayDate(date)).toBe(expected)
  })
})

describe('daysUntilToday', () => {
  test.each([
    ['2026-12-15', '2026-12-15T00:01:00', 0],
    ['2026-12-15', '2026-12-15T23:59:00', 0],
    ['2026-12-14', '2026-12-15T00:01:00', 1],
    ['2026-12-06', '2026-12-15T18:34:00', 9],
    ['2026-11-30', '2026-12-01T12:00:00', 1],
    ['2026-12-31', '2027-01-02T12:00:00', 2],
    // A date in the future (a clock that is off) is today, never negative.
    ['2026-12-20', '2026-12-15T12:00:00', 0],
  ])('%s at %s is %j days ago', (date, today, expected) => {
    expect(daysUntilToday(date, new Date(today))).toBe(expected)
  })

  test('counts calendar days over the change to winter time', () => {
    // Daylight saving time ended on 25 October 2026: that day has 25 hours.
    expect(daysUntilToday('2026-10-24', new Date('2026-10-26T00:30:00'))).toBe(2)
  })
})

describe('formatRelativeDay', () => {
  test.each([
    ['2026-12-15', '2026-12-15T18:34:00', 'i dag'],
    ['2026-12-14', '2026-12-15T00:01:00', 'i går'],
    ['2026-12-13', '2026-12-15T18:34:00', 'søndag 13. des.'],
    ['2026-12-06', '2026-12-15T18:34:00', 'søndag 6. des.'],
    ['2026-01-10', '2026-12-15T18:34:00', 'lørdag 10. jan.'],
    // Across a new year and with a date in the future.
    ['2026-12-31', '2027-01-01T09:00:00', 'i går'],
    ['2026-12-20', '2026-12-15T12:00:00', 'i dag'],
    ['nonsense', '2026-12-15T12:00:00', 'nonsense'],
  ])('%s at %s gives %s', (date, today, expected) => {
    expect(formatRelativeDay(date, new Date(today))).toBe(expected)
  })
})

describe('formatClockTime', () => {
  const today = new Date(2026, 11, 26, 12, 0)

  test.each([
    [new Date(2026, 11, 26, 9, 5), 'kl. 09:05'],
    [new Date(2026, 11, 25, 23, 59), 'i går kl. 23:59'],
    [new Date(2026, 11, 6, 9, 10), 'søndag 6. des. kl. 09:10'],
  ])('formats %s as %s', (date, expected) => {
    expect(formatClockTime(date.getTime(), today)).toBe(expected)
  })

  test('toIsoDate takes the local date', () => {
    expect(toIsoDate(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05')
  })
})
