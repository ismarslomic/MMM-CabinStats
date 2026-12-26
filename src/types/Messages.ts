import { Config } from './Config'
import { GuestProfileStats, isGuestProfileStats } from './GuestProfileStats'
import { isLiveStats, LiveStats } from './LiveStats'
import { isSkiRideStats, SkiRideStats } from './SkiRideStats'
import { isIsoDate } from './guards'
import { isSkistarWebcamImage, SkistarWebcamImage } from './SkistarWebcams'

/** Socket payload sent from the frontend to the node helper to request fresh live stats. */
export type LiveStatsRequest = {
  /** Identifier of the requesting module instance, echoed back so the instance can recognise the reply. */
  identifier: string
  /** Configuration of the requesting module instance. The helper validates it again with `resolveConfig`. */
  config: Config
}

/** Socket payload sent from the node helper to the frontend with the validated backend response. */
export type LiveStatsResponse = {
  /** Identifier of the module instance that made the request. */
  identifier: string
  /** The validated response of `GET /api/stats`. */
  liveStats: LiveStats
  /** When the stats were fetched, as a Unix timestamp in milliseconds. */
  fetchedAt: number
}

/** Socket payload sent from the node helper to the frontend when the stats could not be fetched. */
export type LiveStatsError = {
  /** Identifier of the module instance that made the request. */
  identifier: string
  /** Short description of what went wrong, for logging. Never shown on the mirror. */
  message: string
}

/** Socket payload sent from the frontend to the node helper to request the stats of one guest. */
export type GuestProfileRequest = LiveStatsRequest & {
  /** The guest to fetch stats for. */
  guestId: string
}

/** Socket payload sent from the node helper to the frontend with the validated guest profile. */
export type GuestProfileResponse = {
  /** Identifier of the module instance that made the request. */
  identifier: string
  /** The guest the stats belong to, echoed back so the instance can recognise the reply. */
  guestId: string
  /** The validated response of `GET /api/stats/guests/{guestId}`. */
  profile: GuestProfileStats
}

/** Socket payload sent from the node helper to the frontend when the guest profile could not be fetched. */
export type GuestProfileError = {
  /** Identifier of the module instance that made the request. */
  identifier: string
  /** The guest the request was for. */
  guestId: string
  /** Short description of what went wrong, for logging. Never shown on the mirror. */
  message: string
}

/** Socket payload sent from the frontend to the node helper to request the ski stats of a window. */
export type SkiRidesRequest = LiveStatsRequest & {
  /** First day of the window (inclusive), `yyyy-MM-dd`. */
  from: string
  /** Day after the last day of the window (exclusive), `yyyy-MM-dd`. */
  to: string
  /** The year of the winter season the window is for, when the user browsed to a season. The response echoes it. */
  seasonStartYear?: number
}

/** Socket payload sent from the node helper to the frontend with the validated ski stats. */
export type SkiRidesResponse = {
  /** Identifier of the module instance that made the request. */
  identifier: string
  /** The validated response of `GET /api/stats/ski-rides`. */
  skiRideStats: SkiRideStats
  /** Avatar of each guest in the stats as a `data:` url, `null` for a guest whose avatar could not be loaded. */
  avatars: Record<string, string | null>
  /** When the stats were fetched, as a Unix timestamp in milliseconds. */
  fetchedAt: number
  /** The `seasonStartYear` of the request, `undefined` for the poll of the current season. */
  seasonStartYear?: number
}

/** Socket payload sent from the node helper to the frontend when the ski stats could not be fetched. */
export type SkiRidesError = LiveStatsError

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * Type guard for {@link LiveStatsRequest}. Only `identifier` and the presence of a `config` object are checked;
 * the config content is validated by `resolveConfig`.
 */
export function isLiveStatsRequest(payload: unknown): payload is LiveStatsRequest {
  return isRecord(payload) && typeof payload.identifier === 'string' && isRecord(payload.config)
}

/** Type guard for {@link LiveStatsResponse}: string `identifier`, finite `fetchedAt` and a valid `liveStats`. */
export function isLiveStatsResponse(payload: unknown): payload is LiveStatsResponse {
  return (
    isRecord(payload) &&
    typeof payload.identifier === 'string' &&
    typeof payload.fetchedAt === 'number' &&
    Number.isFinite(payload.fetchedAt) &&
    isLiveStats(payload.liveStats)
  )
}

/** Type guard for {@link LiveStatsError}. */
export function isLiveStatsError(payload: unknown): payload is LiveStatsError {
  return isRecord(payload) && typeof payload.identifier === 'string' && typeof payload.message === 'string'
}

/** Type guard for {@link GuestProfileRequest}: a valid {@link LiveStatsRequest} plus a non-empty `guestId`. */
export function isGuestProfileRequest(payload: unknown): payload is GuestProfileRequest {
  return (
    isLiveStatsRequest(payload) && 'guestId' in payload && typeof payload.guestId === 'string' && payload.guestId !== ''
  )
}

/** Type guard for {@link GuestProfileResponse}. */
export function isGuestProfileResponse(payload: unknown): payload is GuestProfileResponse {
  return (
    isRecord(payload) &&
    typeof payload.identifier === 'string' &&
    typeof payload.guestId === 'string' &&
    isGuestProfileStats(payload.profile)
  )
}

/** Type guard for {@link GuestProfileError}. */
export function isGuestProfileError(payload: unknown): payload is GuestProfileError {
  return (
    isRecord(payload) &&
    typeof payload.identifier === 'string' &&
    typeof payload.guestId === 'string' &&
    typeof payload.message === 'string'
  )
}

/** Type guard for {@link SkiRidesRequest}: a valid {@link LiveStatsRequest} plus the `from` and `to` dates. */
export function isSkiRidesRequest(payload: unknown): payload is SkiRidesRequest {
  return (
    isLiveStatsRequest(payload) &&
    'from' in payload &&
    isIsoDate(payload.from) &&
    'to' in payload &&
    isIsoDate(payload.to) &&
    (!('seasonStartYear' in payload) ||
      payload.seasonStartYear === undefined ||
      Number.isInteger(payload.seasonStartYear))
  )
}

/** Type guard for {@link SkiRidesResponse}. */
export function isSkiRidesResponse(payload: unknown): payload is SkiRidesResponse {
  return (
    isRecord(payload) &&
    typeof payload.identifier === 'string' &&
    typeof payload.fetchedAt === 'number' &&
    Number.isFinite(payload.fetchedAt) &&
    isRecord(payload.avatars) &&
    Object.values(payload.avatars).every((avatar) => avatar === null || typeof avatar === 'string') &&
    (payload.seasonStartYear === undefined || Number.isInteger(payload.seasonStartYear)) &&
    isSkiRideStats(payload.skiRideStats)
  )
}

/** Type guard for {@link SkiRidesError}. */
export const isSkiRidesError = isLiveStatsError

/** Socket payload sent from the frontend to the node helper to request every stored ski season. */
export type SkiHistoryRequest = LiveStatsRequest & {
  /** The year the newest season to fetch starts in. */
  startYear: number
}

/** Socket payload sent from the node helper to the frontend with every stored ski season. */
export type SkiHistoryResponse = {
  /** Identifier of the module instance that made the request. */
  identifier: string
  /** The validated responses of `GET /api/stats/ski-rides`, by the year the season starts in. */
  history: Record<number, SkiRideStats>
}

/** Socket payload sent from the node helper to the frontend when the seasons could not be fetched. */
export type SkiHistoryError = LiveStatsError

/** Type guard for {@link SkiHistoryRequest}: a valid {@link LiveStatsRequest} plus the `startYear`. */
export function isSkiHistoryRequest(payload: unknown): payload is SkiHistoryRequest {
  return isLiveStatsRequest(payload) && 'startYear' in payload && Number.isInteger(payload.startYear)
}

/** Type guard for {@link SkiHistoryResponse}. */
export function isSkiHistoryResponse(payload: unknown): payload is SkiHistoryResponse {
  return (
    isRecord(payload) &&
    typeof payload.identifier === 'string' &&
    isRecord(payload.history) &&
    Object.values(payload.history).every(isSkiRideStats)
  )
}

/** Type guard for {@link SkiHistoryError}. */
export const isSkiHistoryError = isLiveStatsError

/** Socket payload sent from the node helper to the frontend with the latest image of every configured SkiStar webcam. */
export type SkistarWebcamsResponse = {
  /** Identifier of the module instance that made the request, a {@link LiveStatsRequest}. */
  identifier: string
  skistarWebcams: SkistarWebcamImage[]
}

/** Type guard for {@link SkistarWebcamsResponse}. */
export function isSkistarWebcamsResponse(payload: unknown): payload is SkistarWebcamsResponse {
  return (
    isRecord(payload) &&
    typeof payload.identifier === 'string' &&
    Array.isArray(payload.skistarWebcams) &&
    payload.skistarWebcams.every(isSkistarWebcamImage)
  )
}
