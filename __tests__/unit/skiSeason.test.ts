import { describe, expect, test } from 'vitest'
import { isSkiSeason, seasonStartYear, seasonWindow, skiSeasonWindow } from '../../src/frontend/skiSeason'

describe('isSkiSeason', () => {
  test.each([
    ['2026-11-01', true],
    ['2026-12-15', true],
    ['2027-01-01', true],
    ['2027-05-31', true],
    ['2027-06-01', false],
    ['2026-08-15', false],
    ['2026-10-31', false],
  ])('%s gives %j', (date, expected) => {
    expect(isSkiSeason(new Date(`${date}T12:00:00`))).toBe(expected)
  })
})

describe('skiSeasonWindow', () => {
  test('starts on 1 November of this year in the autumn and ends the day after today', () => {
    expect(skiSeasonWindow(new Date('2026-12-15T18:34:00'))).toEqual({ from: '2026-11-01', to: '2026-12-16' })
  })

  test('starts on 1 November of last year in the spring', () => {
    expect(skiSeasonWindow(new Date('2027-03-02T08:00:00'))).toEqual({ from: '2026-11-01', to: '2027-03-03' })
  })

  test('rolls over the end of a month and a year', () => {
    expect(skiSeasonWindow(new Date('2026-12-31T23:59:00'))).toEqual({ from: '2026-11-01', to: '2027-01-01' })
    expect(skiSeasonWindow(new Date('2027-05-31T10:00:00'))).toEqual({ from: '2026-11-01', to: '2027-06-01' })
  })

  test('is null in the summer season', () => {
    expect(skiSeasonWindow(new Date('2027-06-01T00:00:00'))).toBeNull()
    expect(skiSeasonWindow(new Date('2026-10-31T23:59:00'))).toBeNull()
  })
})

describe('seasonWindow', () => {
  test('is one whole winter season, within the 366 days the backend allows', () => {
    const window = seasonWindow(2025)
    expect(window).toEqual({ from: '2025-11-01', to: '2026-06-01' })
    const days = (Date.parse(window.to) - Date.parse(window.from)) / 86_400_000
    expect(days).toBeLessThanOrEqual(366)
  })
})

describe('seasonStartYear', () => {
  test.each([
    ['2026/2027', 2026],
    ['2025/2026', 2025],
    ['2027', null],
    ['Sommer 2027', null],
    ['', null],
  ])('%s starts in %s', (name, expected) => {
    expect(seasonStartYear(name)).toBe(expected)
  })
})
