import { hemsedalSkistarWebcams, isSkistarWebcamList, SkistarWebcam } from './SkistarWebcams'

/** Which parts of the module an instance renders. */
export type Display = 'full' | 'stats' | 'facts' | 'ski-rides' | 'skistar-webcams'

export const displays: readonly Display[] = ['full', 'stats', 'facts', 'ski-rides', 'skistar-webcams']

/** Module configuration, set per instance in the `config` section of `config.js`. */
export type Config = {
  /**
   * Base url of the cabin stats backend, e.g. `http://backend.example:8080`. A trailing slash is tolerated.
   * Required: there is no default, and without a valid value the module shows a config error and never fetches.
   */
  apiBaseUrl: string | undefined
  /** Optional API token, sent to the backend as the `X-Api-Key` header. Without it no header is sent. */
  apiToken: string | undefined
  /** Poll interval in milliseconds (the backend data changes slowly). Invalid values fall back to the default. */
  updateInterval: number
  /** Timeout of a single backend request in milliseconds. */
  requestTimeout: number
  /** Rotation interval of the guest fun facts in milliseconds (15–20 s recommended). */
  guestFactInterval: number
  /** Rotation interval of the cabin fun facts in milliseconds (30–60 s recommended). */
  cabinFactInterval: number
  /**
   * What this instance renders: `full` everything, `stats` everything except the guest and cabin facts, `facts` only
   * the guest and cabin facts, `ski-rides` only the ski stats of the family (winter season, from `GET /api/stats/ski-rides`).
   * `skistar-webcams` shows the SkiStar Hemsedal webcams and needs no `apiBaseUrl`.
   * Use two instances to place the facts or the ski stats elsewhere, or below the cabin stats.
   */
  display: Display
  /** Open a full-screen stats view for a guest when the avatar is tapped. */
  guestView: boolean
  /** Close the guest view after this many milliseconds without touch, so it never stays open on the mirror. */
  guestViewTimeout: number
  /** Rotation interval of the fun facts in the guest view in milliseconds (6–8 s recommended). */
  guestViewFactInterval: number
  /** Show the block with the upcoming reservation. */
  showNextVisit: boolean
  /** Show the cabin fun facts strip. */
  showCabinFacts: boolean
  /** Stop polling and rotation in `suspend()` and fetch fresh data in `resume()`. */
  pauseWhenHidden: boolean
  /** Fade duration in milliseconds passed to `updateDom` when the content changes. */
  animationSpeed: number
  /** The webcams of a `skistar-webcams` instance, in the order they rotate. */
  skistarWebcams: readonly SkistarWebcam[]
  /** How long the SkiStar webcam card shows one webcam, in milliseconds. */
  skistarWebcamInterval: number
  /** How often the latest SkiStar webcam images are looked up, in milliseconds. */
  skistarWebcamRefreshInterval: number
  /** Where the SkiStar webcams are fetched from. Only changed by the tests. */
  skistarWebcamBaseUrl: string
}

/** JavaScript timers use a signed 32-bit delay; larger values overflow. */
const maximumTimerDelay = 2 ** 31 - 1

/** Defaults of every option except `apiBaseUrl`, which is required and has no default. `apiToken` is optional. */
export const defaultConfig: Config = {
  apiBaseUrl: undefined,
  apiToken: undefined,
  updateInterval: 600_000,
  requestTimeout: 10_000,
  guestFactInterval: 18_000,
  cabinFactInterval: 45_000,
  display: 'full',
  guestView: true,
  guestViewTimeout: 60_000,
  guestViewFactInterval: 7_000,
  showNextVisit: true,
  showCabinFacts: true,
  pauseWhenHidden: false,
  animationSpeed: 1_000,
  skistarWebcams: hemsedalSkistarWebcams,
  skistarWebcamInterval: 15_000,
  skistarWebcamRefreshInterval: 300_000,
  skistarWebcamBaseUrl: 'https://www.skistar.com',
}

/** The parts of the config needed to look up SkiStar webcam images. */
export type ResolvedSkistarWebcamConfig = Pick<Config, 'skistarWebcams' | 'skistarWebcamBaseUrl' | 'requestTimeout'>

/** Config where `apiBaseUrl` is known to be a valid, normalised http(s) url without trailing slash. */
export type ResolvedConfig = Config & { apiBaseUrl: string }

/**
 * Normalises `apiBaseUrl`: trims whitespace and trailing slashes. Returns `undefined` when the value is missing,
 * not a string, or not an absolute `http` or `https` url.
 */
export function normaliseApiBaseUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim().replace(/\/+$/, '')
  try {
    const { protocol } = new URL(trimmed)
    return protocol === 'http:' || protocol === 'https:' ? trimmed : undefined
  } catch {
    return undefined
  }
}

function nonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

function positiveTimerDelay(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= maximumTimerDelay
    ? value
    : fallback
}

function nonNegativeInteger(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : fallback
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find((option) => option === value) ?? fallback
}

function boolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

/**
 * Validates and normalises the config of a module instance. Invalid values fall back to {@link defaultConfig}; an
 * invalid or missing `apiBaseUrl` stays `undefined` so callers can show the config error and skip fetching.
 */
export function resolveConfig(raw: unknown): Config {
  const config: Record<string, unknown> = typeof raw === 'object' && raw !== null ? { ...raw } : {}
  return {
    apiBaseUrl: normaliseApiBaseUrl(config.apiBaseUrl),
    apiToken: nonEmptyString(config.apiToken),
    updateInterval: positiveTimerDelay(config.updateInterval, defaultConfig.updateInterval),
    requestTimeout: positiveTimerDelay(config.requestTimeout, defaultConfig.requestTimeout),
    guestFactInterval: positiveTimerDelay(config.guestFactInterval, defaultConfig.guestFactInterval),
    cabinFactInterval: positiveTimerDelay(config.cabinFactInterval, defaultConfig.cabinFactInterval),
    display: oneOf(config.display, displays, defaultConfig.display),
    guestView: boolean(config.guestView, defaultConfig.guestView),
    guestViewTimeout: positiveTimerDelay(config.guestViewTimeout, defaultConfig.guestViewTimeout),
    guestViewFactInterval: positiveTimerDelay(config.guestViewFactInterval, defaultConfig.guestViewFactInterval),
    showNextVisit: boolean(config.showNextVisit, defaultConfig.showNextVisit),
    showCabinFacts: boolean(config.showCabinFacts, defaultConfig.showCabinFacts),
    pauseWhenHidden: boolean(config.pauseWhenHidden, defaultConfig.pauseWhenHidden),
    animationSpeed: nonNegativeInteger(config.animationSpeed, defaultConfig.animationSpeed),
    skistarWebcams: isSkistarWebcamList(config.skistarWebcams) ? config.skistarWebcams : defaultConfig.skistarWebcams,
    skistarWebcamInterval: positiveTimerDelay(config.skistarWebcamInterval, defaultConfig.skistarWebcamInterval),
    skistarWebcamRefreshInterval: positiveTimerDelay(
      config.skistarWebcamRefreshInterval,
      defaultConfig.skistarWebcamRefreshInterval
    ),
    skistarWebcamBaseUrl: normaliseApiBaseUrl(config.skistarWebcamBaseUrl) ?? defaultConfig.skistarWebcamBaseUrl,
  }
}

/** Type guard for a config that has a usable `apiBaseUrl`. */
export function hasApiBaseUrl(config: Config): config is ResolvedConfig {
  return config.apiBaseUrl !== undefined
}
