// noinspection JSVoidFunctionReturnValueUsed,JSUnusedGlobalSymbols

// Default import preserves static methods on MagicMirror's CommonJS NodeHelper class.
import NodeHelper from 'node_helper'
import * as Log from 'logger'
import { SocketNotification } from '../constants/SocketNotifications'
import { hasApiBaseUrl, resolveConfig } from '../types/Config'
import {
  GuestProfileError,
  GuestProfileResponse,
  LiveStatsError,
  LiveStatsResponse,
  SkiHistoryError,
  SkiHistoryResponse,
  SkiRidesError,
  SkiRidesResponse,
  isGuestProfileRequest,
  isLiveStatsRequest,
  isSkiHistoryRequest,
  isSkiRidesRequest,
  SkistarWebcamsResponse,
} from '../types/Messages'
import { fetchGuestProfile } from './fetchGuestProfile'
import { fetchLiveStats } from './fetchLiveStats'
import { fetchSkiRideHistory } from './fetchSkiRideHistory'
import { fetchSkiRideStats } from './fetchSkiRideStats'
import { resolveSkistarWebcams } from './resolveSkistarWebcams'
import { fetchGuestAvatars, resolveLiveStatsAvatars, resolveProfileAvatars } from './resolveAvatars'

export default NodeHelper.create({
  start(): void {
    Log.debug(`${this.name} is started!`)
  },

  stop(): void {
    Log.debug(`${this.name} is stopped!`)
  },

  socketNotificationReceived(notification: string, request: unknown): void {
    if (notification === SocketNotification.LIVE_STATS_REQUEST) {
      if (!isLiveStatsRequest(request)) {
        Log.error(`${this.name} received an invalid live stats request`)
        return
      }
      void this.loadLiveStats(request.identifier, request.config)
    } else if (notification === SocketNotification.GUEST_PROFILE_REQUEST) {
      if (!isGuestProfileRequest(request)) {
        Log.error(`${this.name} received an invalid guest profile request`)
        return
      }
      void this.loadGuestProfile(request.identifier, request.guestId, request.config)
    } else if (notification === SocketNotification.SKI_RIDES_REQUEST) {
      if (!isSkiRidesRequest(request)) {
        Log.error(`${this.name} received an invalid ski rides request`)
        return
      }
      void this.loadSkiRides(request.identifier, request.from, request.to, request.config, request.seasonStartYear)
    } else if (notification === SocketNotification.SKI_HISTORY_REQUEST) {
      if (!isSkiHistoryRequest(request)) {
        Log.error(`${this.name} received an invalid ski history request`)
        return
      }
      void this.loadSkiHistory(request.identifier, request.startYear, request.config)
    } else if (notification === SocketNotification.SKISTAR_WEBCAMS_REQUEST) {
      if (!isLiveStatsRequest(request)) {
        Log.error(`${this.name} received an invalid skistarWebcams request`)
        return
      }
      void this.loadSkistarWebcams(request.identifier, request.config)
    } else {
      Log.error(`${this.name} received unknown socket notification: '${notification}'`)
    }
  },

  async loadSkistarWebcams(identifier: string, rawConfig: unknown): Promise<void> {
    const skistarWebcams = await resolveSkistarWebcams(resolveConfig(rawConfig), (message) =>
      Log.error(`${this.name} could not load SkiStar webcam: ${message}`)
    )
    const payload: SkistarWebcamsResponse = { identifier, skistarWebcams }
    this.sendSocketNotification(SocketNotification.SKISTAR_WEBCAMS_RESPONSE, payload)
  },

  async loadLiveStats(identifier: string, rawConfig: unknown): Promise<void> {
    const config = resolveConfig(rawConfig)
    if (!hasApiBaseUrl(config)) {
      this.sendError(identifier, 'apiBaseUrl is missing or not a valid http(s) url')
      return
    }
    try {
      const liveStats = await resolveLiveStatsAvatars(await fetchLiveStats(config), config)
      const payload: LiveStatsResponse = { identifier, liveStats, fetchedAt: Date.now() }
      this.sendSocketNotification(SocketNotification.LIVE_STATS_RESPONSE, payload)
    } catch (error) {
      this.sendError(identifier, error instanceof Error ? error.message : String(error))
    }
  },

  async loadGuestProfile(identifier: string, guestId: string, rawConfig: unknown): Promise<void> {
    const config = resolveConfig(rawConfig)
    if (!hasApiBaseUrl(config)) {
      this.sendGuestProfileError(identifier, guestId, 'apiBaseUrl is missing or not a valid http(s) url')
      return
    }
    try {
      const profile = await resolveProfileAvatars(await fetchGuestProfile(guestId, config), config)
      const payload: GuestProfileResponse = { identifier, guestId, profile }
      this.sendSocketNotification(SocketNotification.GUEST_PROFILE_RESPONSE, payload)
    } catch (error) {
      this.sendGuestProfileError(identifier, guestId, error instanceof Error ? error.message : String(error))
    }
  },

  async loadSkiRides(
    identifier: string,
    from: string,
    to: string,
    rawConfig: unknown,
    seasonStartYear?: number
  ): Promise<void> {
    const config = resolveConfig(rawConfig)
    if (!hasApiBaseUrl(config)) {
      this.sendSkiRidesError(identifier, 'apiBaseUrl is missing or not a valid http(s) url')
      return
    }
    try {
      const skiRideStats = await fetchSkiRideStats(from, to, config)
      const guestIds = skiRideStats.seasons.flatMap((season) => season.entries.map((entry) => entry.guestId))
      const avatars = await fetchGuestAvatars(guestIds, config)
      const payload: SkiRidesResponse = { identifier, skiRideStats, avatars, fetchedAt: Date.now(), seasonStartYear }
      this.sendSocketNotification(SocketNotification.SKI_RIDES_RESPONSE, payload)
    } catch (error) {
      this.sendSkiRidesError(identifier, error instanceof Error ? error.message : String(error))
    }
  },

  async loadSkiHistory(identifier: string, startYear: number, rawConfig: unknown): Promise<void> {
    const config = resolveConfig(rawConfig)
    if (!hasApiBaseUrl(config)) {
      this.sendSkiHistoryError(identifier, 'apiBaseUrl is missing or not a valid http(s) url')
      return
    }
    try {
      const history = await fetchSkiRideHistory(startYear, config)
      const payload: SkiHistoryResponse = { identifier, history }
      this.sendSocketNotification(SocketNotification.SKI_HISTORY_RESPONSE, payload)
    } catch (error) {
      this.sendSkiHistoryError(identifier, error instanceof Error ? error.message : String(error))
    }
  },

  sendSkiHistoryError(identifier: string, message: string): void {
    Log.error(`${this.name} could not load ski history: ${message}`)
    const payload: SkiHistoryError = { identifier, message }
    this.sendSocketNotification(SocketNotification.SKI_HISTORY_ERROR, payload)
  },

  sendSkiRidesError(identifier: string, message: string): void {
    Log.error(`${this.name} could not load ski rides: ${message}`)
    const payload: SkiRidesError = { identifier, message }
    this.sendSocketNotification(SocketNotification.SKI_RIDES_ERROR, payload)
  },

  sendError(identifier: string, message: string): void {
    Log.error(`${this.name} could not load live stats: ${message}`)
    const payload: LiveStatsError = { identifier, message }
    this.sendSocketNotification(SocketNotification.LIVE_STATS_ERROR, payload)
  },

  sendGuestProfileError(identifier: string, guestId: string, message: string): void {
    Log.error(`${this.name} could not load guest profile: ${message}`)
    const payload: GuestProfileError = { identifier, guestId, message }
    this.sendSocketNotification(SocketNotification.GUEST_PROFILE_ERROR, payload)
  },
})
