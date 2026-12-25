import type { components } from './api.generated'
import { isArrayOf, isIsoDate, isNumber, isOptional, isRecord, isString } from './guards'

/** Response of the backend `GET /api/stats/ski-rides`, generated from the OpenAPI spec. */
export type SkiRideStats = components['schemas']['SkiRideStatsResponse']
/** The family members that skied on one day. */
export type SkiRideDay = components['schemas']['SkiRideStatsDayResponse']
/** One member on one day: drop height and position. */
export type SkiRideDayEntry = components['schemas']['SkiRideStatsEntryResponse']
/** The totals of every member in one season. */
export type SkiRideSeason = components['schemas']['SkiRideStatsSeasonResponse']
/** One member in one season: drop height, position and ski days, each with the change since the previous winter season. */
export type SkiRideSeasonEntry = components['schemas']['SkiRideStatsSeasonEntryResponse']

function isDayEntry(value: unknown): boolean {
  return (
    isRecord(value) &&
    isString(value.guestId) &&
    isString(value.firstName) &&
    isString(value.lastName) &&
    isNumber(value.dropHeight) &&
    isNumber(value.position)
  )
}

/** A season figure: the current value, and the previous season and the difference when there is a previous season. */
function isSeasonStat(value: unknown): boolean {
  return (
    isRecord(value) &&
    isNumber(value.current) &&
    isOptional(value.previous, isNumber) &&
    isOptional(value.diff, isNumber)
  )
}

function isBestDay(value: unknown): value is { dropHeight: number } {
  return isRecord(value) && isNumber(value.dropHeight)
}

function isSeasonEntry(value: unknown): boolean {
  return (
    isRecord(value) &&
    isString(value.guestId) &&
    isString(value.firstName) &&
    isString(value.lastName) &&
    isSeasonStat(value.dropHeight) &&
    isSeasonStat(value.position) &&
    isSeasonStat(value.skiDays) &&
    isOptional(value.avgDropHeightPerSkiDay, isNumber) &&
    isOptional(value.maxDropHeightInDay, isBestDay)
  )
}

function isDay(value: unknown): boolean {
  return isRecord(value) && isIsoDate(value.date) && isArrayOf(value.entries, isDayEntry)
}

function isSeason(value: unknown): boolean {
  return isRecord(value) && isNumber(value.seasonId) && isString(value.name) && isArrayOf(value.entries, isSeasonEntry)
}

/**
 * Type guard for {@link SkiRideStats}. The payload crosses a runtime boundary (backend response), so every field the
 * module reads is checked. The weeks are not read and only have to be a list.
 */
export function isSkiRideStats(payload: unknown): payload is SkiRideStats {
  return (
    isRecord(payload) &&
    isIsoDate(payload.from) &&
    isIsoDate(payload.to) &&
    isArrayOf(payload.days, isDay) &&
    Array.isArray(payload.weeks) &&
    isArrayOf(payload.seasons, isSeason)
  )
}
