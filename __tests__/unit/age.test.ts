import { describe, expect, test } from 'vitest'
import { ageSince } from '../../src/frontend/age'

const now = new Date('2026-12-15T18:34:00Z').getTime()
const ago = (milliseconds: number) => ageSince(now - milliseconds, now)
const second = 1000
const minute = 60 * second
const hour = 60 * minute
const day = 24 * hour

describe('ageSince', () => {
  test.each([
    [0, 'now', 0],
    [59 * second, 'now', 0],
    [minute, 'minute', 1],
    [4 * minute + 30 * second, 'minute', 4],
    [59 * minute, 'minute', 59],
    [hour, 'hour', 1],
    [23 * hour + 59 * minute, 'hour', 23],
    [day, 'day', 1],
    [3 * day + 5 * hour, 'day', 3],
  ])('%j milliseconds ago gives %s %j', (elapsed, unit, count) => {
    expect(ago(elapsed)).toEqual({ unit, count })
  })

  test('treats a timestamp in the future as now', () => {
    expect(ageSince(now + 5 * minute, now)).toEqual({ unit: 'now', count: 0 })
  })
})
