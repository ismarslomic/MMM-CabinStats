/*! *****************************************************************************
  mmm-cabinstats
  Version 1.0.0

  MagicMirror module showing live cabin visit stats and fun facts
  Please submit bugs at https://github.com/ismarslomic/MMM-CabinStats/issues

  (c) ismar@slomic.no
  Licence: MIT

  This file is auto-generated. Do not edit.
***************************************************************************** */
'use strict';

var NodeHelper = require('node_helper');
var Log = require('logger');

function _interopNamespaceDefault(e) {
    var n = Object.create(null);
    if (e) {
        Object.keys(e).forEach(function (k) {
            if (k !== 'default') {
                var d = Object.getOwnPropertyDescriptor(e, k);
                Object.defineProperty(n, k, d.get ? d : {
                    enumerable: true,
                    get: function () { return e[k]; }
                });
            }
        });
    }
    n.default = e;
    return Object.freeze(n);
}

var Log__namespace = /*#__PURE__*/_interopNamespaceDefault(Log);

var SocketNotification;
(function (SocketNotification) {
    SocketNotification["LIVE_STATS_REQUEST"] = "LIVE_STATS_REQUEST";
    SocketNotification["LIVE_STATS_RESPONSE"] = "LIVE_STATS_RESPONSE";
    SocketNotification["LIVE_STATS_ERROR"] = "LIVE_STATS_ERROR";
    SocketNotification["GUEST_PROFILE_REQUEST"] = "GUEST_PROFILE_REQUEST";
    SocketNotification["GUEST_PROFILE_RESPONSE"] = "GUEST_PROFILE_RESPONSE";
    SocketNotification["GUEST_PROFILE_ERROR"] = "GUEST_PROFILE_ERROR";
    SocketNotification["SKI_RIDES_REQUEST"] = "SKI_RIDES_REQUEST";
    SocketNotification["SKI_RIDES_RESPONSE"] = "SKI_RIDES_RESPONSE";
    SocketNotification["SKI_RIDES_ERROR"] = "SKI_RIDES_ERROR";
    SocketNotification["SKI_HISTORY_REQUEST"] = "SKI_HISTORY_REQUEST";
    SocketNotification["SKI_HISTORY_RESPONSE"] = "SKI_HISTORY_RESPONSE";
    SocketNotification["SKI_HISTORY_ERROR"] = "SKI_HISTORY_ERROR";
    SocketNotification["SKISTAR_WEBCAMS_REQUEST"] = "SKISTAR_WEBCAMS_REQUEST";
    SocketNotification["SKISTAR_WEBCAMS_RESPONSE"] = "SKISTAR_WEBCAMS_RESPONSE";
})(SocketNotification || (SocketNotification = {}));

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
function isRecord$1(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
}
function isString(value) {
    return typeof value === 'string';
}
/** `YYYY-MM-DD` that is also a real calendar date (rejects `2026-02-31`). */
function isIsoDate(value) {
    if (!isString(value) || !ISO_DATE.test(value))
        return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}
/** The backend sends explicit `null` for absent values, but the spec leaves them out of `required`. */
function isOptional(value, isValid) {
    return value === undefined || value === null || isValid(value);
}
function isArrayOf(value, isValid) {
    return Array.isArray(value) && value.every(isValid);
}

/** SkiStar Hemsedal webcams shown by default, in the order they rotate. */
const hemsedalSkistarWebcams = [
    { id: 129, name: 'Toppstasjon Totten 2' },
    { id: 22, name: 'Baseområdet' },
    { id: 140, name: 'Lodge Express (F)' },
    { id: 21, name: 'SkiStar Lodge' },
    { id: 16, name: 'Tindenheisen (I)' },
];
/** `true` for a non-empty list of webcams with unique, positive ids and a name. */
function isSkistarWebcamList(value) {
    if (!Array.isArray(value) || value.length === 0)
        return false;
    const valid = value.every((webcam) => isRecord$1(webcam) &&
        Number.isInteger(webcam.id) &&
        webcam.id > 0 &&
        isString(webcam.name) &&
        webcam.name.trim() !== '');
    return valid && new Set(value.map((webcam) => webcam.id)).size === value.length;
}

const displays = ['full', 'stats', 'facts', 'ski-rides', 'skistar-webcams'];
/** JavaScript timers use a signed 32-bit delay; larger values overflow. */
const maximumTimerDelay = 2 ** 31 - 1;
/** Defaults of every option except `apiBaseUrl`, which is required and has no default. `apiToken` is optional. */
const defaultConfig = {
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
};
/**
 * Normalises `apiBaseUrl`: trims whitespace and trailing slashes. Returns `undefined` when the value is missing,
 * not a string, or not an absolute `http` or `https` url.
 */
function normaliseApiBaseUrl(value) {
    if (typeof value !== 'string')
        return undefined;
    const trimmed = value.trim().replace(/\/+$/, '');
    try {
        const { protocol } = new URL(trimmed);
        return protocol === 'http:' || protocol === 'https:' ? trimmed : undefined;
    }
    catch {
        return undefined;
    }
}
function nonEmptyString(value) {
    if (typeof value !== 'string')
        return undefined;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
}
function positiveTimerDelay(value, fallback) {
    return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= maximumTimerDelay
        ? value
        : fallback;
}
function nonNegativeInteger(value, fallback) {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : fallback;
}
function oneOf(value, allowed, fallback) {
    return allowed.find((option) => option === value) ?? fallback;
}
function boolean(value, fallback) {
    return typeof value === 'boolean' ? value : fallback;
}
/**
 * Validates and normalises the config of a module instance. Invalid values fall back to {@link defaultConfig}; an
 * invalid or missing `apiBaseUrl` stays `undefined` so callers can show the config error and skip fetching.
 */
function resolveConfig(raw) {
    const config = typeof raw === 'object' && raw !== null ? { ...raw } : {};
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
        skistarWebcamRefreshInterval: positiveTimerDelay(config.skistarWebcamRefreshInterval, defaultConfig.skistarWebcamRefreshInterval),
        skistarWebcamBaseUrl: normaliseApiBaseUrl(config.skistarWebcamBaseUrl) ?? defaultConfig.skistarWebcamBaseUrl,
    };
}
/** Type guard for a config that has a usable `apiBaseUrl`. */
function hasApiBaseUrl(config) {
    return config.apiBaseUrl !== undefined;
}

function isGuestPeriodStats(value) {
    return (isRecord$1(value) &&
        isNumber(value.totalVisits) &&
        isNumber(value.totalDays) &&
        isNumber(value.totalNights) &&
        isOptional(value.visitsRank, isNumber) &&
        isOptional(value.daysRank, isNumber) &&
        isOptional(value.visitsRankAmongGuests, isNumber) &&
        isOptional(value.daysRankAmongGuests, isNumber));
}
/** Type guard for {@link GuestStats}. */
function isGuestStats(value) {
    return (isRecord$1(value) &&
        isString(value.guestId) &&
        isString(value.firstName) &&
        isString(value.lastName) &&
        isNumber(value.age) &&
        typeof value.isFamily === 'boolean' &&
        isOptional(value.avatarUrl, isString) &&
        typeof value.isFirstVisit === 'boolean' &&
        isOptional(value.firstVisitDate, isIsoDate) &&
        isOptional(value.lastVisitDate, isIsoDate) &&
        isArrayOf(value.yearsVisited, isNumber) &&
        isGuestPeriodStats(value.currentYear) &&
        isGuestPeriodStats(value.allTime));
}
/** Type guard for {@link LiveGuestStats}. */
function isLiveGuestStats(value) {
    if (!isRecord$1(value))
        return false;
    return isIsoDate(value.stayStartDate) && isIsoDate(value.stayEndDate) && isGuestStats(value);
}
function isCurrentReservation(value) {
    return (isRecord$1(value) &&
        isIsoDate(value.startDate) &&
        isIsoDate(value.endDate) &&
        isArrayOf(value.guests, isLiveGuestStats) &&
        isNumber(value.remainingNights) &&
        isNumber(value.reservationOrderInYear));
}
function isNextReservation(value) {
    return (isRecord$1(value) &&
        isIsoDate(value.startDate) &&
        isIsoDate(value.endDate) &&
        isArrayOf(value.guests, isLiveGuestStats) &&
        isNumber(value.daysUntil) &&
        isNumber(value.reservationOrderInYear));
}
/** Type guard for {@link FactSegment}. Any string is accepted as `kind`: the backend may add kinds later. */
function isFactSegment(value) {
    return isRecord$1(value) && isString(value.text) && isOptional(value.kind, isString);
}
/** Type guard for {@link FunFact}. */
function isFunFact(value) {
    return (isRecord$1(value) &&
        isOptional(value.guestId, isString) &&
        isString(value.text) &&
        isNumber(value.priority) &&
        isOptional(value.segments, (segments) => isArrayOf(segments, isFactSegment)));
}
/**
 * Type guard for {@link LiveStats}. The payload crosses a runtime boundary (backend response), which TypeScript
 * cannot validate. Every field the module reads is checked. Nullable fields accept `null` and a missing key.
 */
function isLiveStats(payload) {
    return (isRecord$1(payload) &&
        typeof payload.isOccupied === 'boolean' &&
        isOptional(payload.currentReservation, isCurrentReservation) &&
        isOptional(payload.nextReservation, isNextReservation) &&
        isNumber(payload.allTimeVisits) &&
        isNumber(payload.allTimeNights) &&
        isNumber(payload.allTimeUniqueGuests) &&
        isArrayOf(payload.guestFunFacts, isFunFact) &&
        isArrayOf(payload.cabinFunFacts, isFunFact) &&
        isArrayOf(payload.nextVisitFunFacts, isFunFact));
}

const visitStatuses = ['COMPLETED', 'ONGOING', 'UPCOMING'];
function isGuestVisit(value) {
    return (isRecord$1(value) &&
        isIsoDate(value.startDate) &&
        isIsoDate(value.endDate) &&
        isNumber(value.days) &&
        isNumber(value.nights) &&
        isString(value.status) &&
        visitStatuses.some((status) => status === value.status));
}
/**
 * Type guard for {@link GuestProfileStats}. The payload crosses a runtime boundary (backend response), so every
 * field the module reads is checked.
 */
function isGuestProfileStats(value) {
    return (isRecord$1(value) &&
        isGuestStats(value.guest) &&
        isArrayOf(value.visits, isGuestVisit) &&
        isArrayOf(value.funFacts, isFunFact));
}

function isDayEntry(value) {
    return (isRecord$1(value) &&
        isString(value.guestId) &&
        isString(value.firstName) &&
        isString(value.lastName) &&
        isNumber(value.dropHeight) &&
        isNumber(value.position));
}
/** A season figure: the current value, and the previous season and the difference when there is a previous season. */
function isSeasonStat(value) {
    return (isRecord$1(value) &&
        isNumber(value.current) &&
        isOptional(value.previous, isNumber) &&
        isOptional(value.diff, isNumber));
}
function isBestDay(value) {
    return isRecord$1(value) && isNumber(value.dropHeight);
}
function isSeasonEntry(value) {
    return (isRecord$1(value) &&
        isString(value.guestId) &&
        isString(value.firstName) &&
        isString(value.lastName) &&
        isSeasonStat(value.dropHeight) &&
        isSeasonStat(value.position) &&
        isSeasonStat(value.skiDays) &&
        isOptional(value.avgDropHeightPerSkiDay, isNumber) &&
        isOptional(value.maxDropHeightInDay, isBestDay));
}
function isDay(value) {
    return isRecord$1(value) && isIsoDate(value.date) && isArrayOf(value.entries, isDayEntry);
}
function isSeason(value) {
    return isRecord$1(value) && isNumber(value.seasonId) && isString(value.name) && isArrayOf(value.entries, isSeasonEntry);
}
/**
 * Type guard for {@link SkiRideStats}. The payload crosses a runtime boundary (backend response), so every field the
 * module reads is checked. The weeks are not read and only have to be a list.
 */
function isSkiRideStats(payload) {
    return (isRecord$1(payload) &&
        isIsoDate(payload.from) &&
        isIsoDate(payload.to) &&
        isArrayOf(payload.days, isDay) &&
        Array.isArray(payload.weeks) &&
        isArrayOf(payload.seasons, isSeason));
}

function isRecord(value) {
    return typeof value === 'object' && value !== null;
}
/**
 * Type guard for {@link LiveStatsRequest}. Only `identifier` and the presence of a `config` object are checked;
 * the config content is validated by `resolveConfig`.
 */
function isLiveStatsRequest(payload) {
    return isRecord(payload) && typeof payload.identifier === 'string' && isRecord(payload.config);
}
/** Type guard for {@link GuestProfileRequest}: a valid {@link LiveStatsRequest} plus a non-empty `guestId`. */
function isGuestProfileRequest(payload) {
    return (isLiveStatsRequest(payload) && 'guestId' in payload && typeof payload.guestId === 'string' && payload.guestId !== '');
}
/** Type guard for {@link SkiRidesRequest}: a valid {@link LiveStatsRequest} plus the `from` and `to` dates. */
function isSkiRidesRequest(payload) {
    return (isLiveStatsRequest(payload) &&
        'from' in payload &&
        isIsoDate(payload.from) &&
        'to' in payload &&
        isIsoDate(payload.to) &&
        (!('seasonStartYear' in payload) ||
            payload.seasonStartYear === undefined ||
            Number.isInteger(payload.seasonStartYear)));
}
/** Type guard for {@link SkiHistoryRequest}: a valid {@link LiveStatsRequest} plus the `startYear`. */
function isSkiHistoryRequest(payload) {
    return isLiveStatsRequest(payload) && 'startYear' in payload && Number.isInteger(payload.startYear);
}

/**
 * Fetches a url and parses the JSON body. The caller validates the payload.
 *
 * @throws Error with a short description on network failure, timeout, non-2xx status or invalid JSON.
 */
async function fetchJson(url, { requestTimeout, apiToken }, fetchFn = fetch) {
    let response;
    try {
        response = await fetchFn(url, {
            headers: apiToken ? { Accept: 'application/json', 'X-Api-Key': apiToken } : { Accept: 'application/json' },
            signal: AbortSignal.timeout(requestTimeout),
        });
    }
    catch (error) {
        const isTimeout = error instanceof Error && error.name === 'TimeoutError';
        throw new Error(isTimeout ? `Request to ${url} timed out after ${requestTimeout} ms` : `Request to ${url} failed`, {
            cause: error,
        });
    }
    if (!response.ok) {
        throw new Error(`Request to ${url} failed with status ${response.status}`);
    }
    try {
        return await response.json();
    }
    catch (error) {
        throw new Error(`Response from ${url} is not valid JSON`, { cause: error });
    }
}

/**
 * Fetches `GET /api/stats/guests/{guestId}` from the backend and validates the response.
 *
 * @throws Error with a short description on network failure, timeout, non-2xx status, invalid JSON or a payload
 * that does not match the contract.
 */
async function fetchGuestProfile(guestId, { apiBaseUrl, requestTimeout, apiToken }, fetchFn = fetch) {
    const url = `${apiBaseUrl}/api/stats/guests/${encodeURIComponent(guestId)}`;
    const body = await fetchJson(url, { requestTimeout, apiToken }, fetchFn);
    if (!isGuestProfileStats(body)) {
        throw new Error(`Response from ${url} does not match the expected guest profile contract`);
    }
    return body;
}

/**
 * Fetches `GET /api/stats` from the backend and validates the response.
 *
 * @throws Error with a short description on network failure, timeout, non-2xx status, invalid JSON or a payload
 * that does not match the contract.
 */
async function fetchLiveStats({ apiBaseUrl, requestTimeout, apiToken }, fetchFn = fetch) {
    const url = `${apiBaseUrl}/api/stats`;
    const body = await fetchJson(url, { requestTimeout, apiToken }, fetchFn);
    if (!isLiveStats(body)) {
        throw new Error(`Response from ${url} does not match the expected live stats contract`);
    }
    return body;
}

/** First month of the winter season (November). */
/** The window of one whole winter season, 1 November up to 1 June (exclusive): well within the 366 days the backend allows. */
function seasonWindow(startYear) {
    return { from: `${startYear}-11-01`, to: `${startYear + 1}-06-01` };
}
/** The year a winter season starts in, from its name (`2026/2027` is 2026). `null` for a name that is not a season. */
function seasonStartYear(name) {
    const match = /^(\d{4})\/\d{4}$/.exec(name);
    return match ? Number(match[1]) : null;
}

/**
 * Fetches `GET /api/stats/ski-rides` for the window `from` (inclusive) to `to` (exclusive), both `yyyy-MM-dd`, and
 * validates the response.
 *
 * @throws Error with a short description on network failure, timeout, non-2xx status, invalid JSON or a payload
 * that does not match the contract.
 */
async function fetchSkiRideStats(from, to, { apiBaseUrl, requestTimeout, apiToken }, fetchFn = fetch) {
    const url = `${apiBaseUrl}/api/stats/ski-rides?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    const body = await fetchJson(url, { requestTimeout, apiToken }, fetchFn);
    if (!isSkiRideStats(body)) {
        throw new Error(`Response from ${url} does not match the expected ski ride stats contract`);
    }
    return body;
}

/** Upper bound on the seasons fetched, so a backend that always reports a previous season cannot loop forever. */
const maximumSeasons = 15;
/**
 * Fetches every stored winter season, newest first, starting with the season of `startYear`. The backend allows at most
 * 366 days per request, so each season is its own `GET /api/stats/ski-rides`. It goes on to the season before as long
 * as the backend compares the fetched season with it.
 *
 * @returns The stats by the year the season starts in.
 * @throws Error when one of the requests fails, so a history with holes is never shown.
 */
async function fetchSkiRideHistory(startYear, options, fetchFn = fetch) {
    const history = {};
    for (let year = startYear; year > startYear - maximumSeasons; year--) {
        const { from, to } = seasonWindow(year);
        const stats = await fetchSkiRideStats(from, to, options, fetchFn);
        history[year] = stats;
        const season = stats.seasons.find((s) => s.seasonId % 2 === 1 && seasonStartYear(s.name) === year);
        if (!season?.entries.some((entry) => entry.skiDays.previous != null))
            break;
    }
    return history;
}

/** Path of the SkiStar web page fragment with the latest and the historical images of a Hemsedal webcam. */
const webcamPath = '/no/vare-skisteder/hemsedal/vinter-i-hemsedal/var-og-bakker/webcams-hemsedal/WebCam/';
/** Class of the `<img>` that holds the latest image. */
const imageClass = 'fn-lpv-webcam__image';
/** An attribute value of a tag, `undefined` when the tag does not have the attribute. */
function attribute(tag, name) {
    const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag);
    return match?.[1] ?? match?.[2];
}
/**
 * The image id in the `src` of the first `img.fn-lpv-webcam__image`. A few tags and attributes are all that is needed,
 * so no HTML parser is a dependency. `undefined` when the page no longer looks like that.
 */
function parseSkistarWebcamImageId(html) {
    // Comments are matched as well, so an image that is commented out is skipped with its comment.
    const tags = html.match(/<!--[\s\S]*?-->|<img\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi) ?? [];
    const image = tags.find((tag) => !tag.startsWith('<!--') && attribute(tag, 'class')?.split(/\s+/).includes(imageClass));
    const src = image === undefined ? undefined : attribute(image, 'src');
    return src === undefined ? undefined : /\/LpvImageService\/WebcamImage\/(\d+)\/\d+(?:\?|$)/.exec(src)?.[1];
}
/**
 * Looks up the id of the latest image of a webcam.
 *
 * @throws Error with a short description on network failure, timeout, non-2xx status or unexpected HTML.
 */
async function fetchSkistarWebcamImageId(webcamId, { skistarWebcamBaseUrl, requestTimeout }, fetchFn = fetch) {
    const url = `${skistarWebcamBaseUrl}${webcamPath}?webcamId=${webcamId}&areaId=hemsedal`;
    let html;
    try {
        const response = await fetchFn(url, {
            headers: { Accept: 'text/html' },
            signal: AbortSignal.timeout(requestTimeout),
        });
        if (!response.ok)
            throw new Error(`status ${response.status}`);
        html = await response.text();
    }
    catch (error) {
        throw new Error(`Request to ${url} failed: ${error instanceof Error ? error.message : String(error)}`, {
            cause: error,
        });
    }
    const imageId = parseSkistarWebcamImageId(html);
    if (imageId === undefined)
        throw new Error(`No webcam image found in the response from ${url}`);
    return imageId;
}

/** The latest successful image of each webcam, so a failed request keeps the previous one. */
const cache$1 = new Map();
/**
 * Looks up every configured webcam concurrently. A webcam that fails is reported to `onError` and answered with its
 * last successful image, or without an image when it never had one. Never rejects because of one webcam.
 */
async function resolveSkistarWebcams(config, onError) {
    return Promise.all(config.skistarWebcams.map(async ({ id }) => {
        const key = `${config.skistarWebcamBaseUrl} ${id}`;
        try {
            const image = { id, imageId: await fetchSkistarWebcamImageId(id, config), fetchedAt: Date.now() };
            cache$1.set(key, image);
            return image;
        }
        catch (error) {
            onError(error instanceof Error ? error.message : String(error));
            return cache$1.get(key) ?? { id, imageId: null, fetchedAt: null };
        }
    }));
}

/**
 * Fetches a guest avatar and returns it as a `data:` url. The browser cannot send the `X-Api-Key` header from an
 * `<img>` tag, so the MagicMirror server fetches the image and hands the browser the bytes.
 *
 * @throws Error with a short description on network failure, timeout, non-2xx status or a response that is not an image.
 */
async function fetchAvatar(url, { requestTimeout, apiToken }, fetchFn = fetch) {
    let response;
    try {
        response = await fetchFn(url, {
            headers: apiToken ? { Accept: 'image/*', 'X-Api-Key': apiToken } : { Accept: 'image/*' },
            signal: AbortSignal.timeout(requestTimeout),
        });
    }
    catch (error) {
        const isTimeout = error instanceof Error && error.name === 'TimeoutError';
        throw new Error(isTimeout ? `Request to ${url} timed out after ${requestTimeout} ms` : `Request to ${url} failed`, {
            cause: error,
        });
    }
    if (!response.ok) {
        throw new Error(`Request to ${url} failed with status ${response.status}`);
    }
    const contentType = response.headers.get('Content-Type')?.split(';')[0].trim() ?? 'image/jpeg';
    if (!contentType.startsWith('image/')) {
        throw new Error(`Response from ${url} is not an image`);
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    return `data:${contentType};base64,${bytes.toString('base64')}`;
}

/** Avatars by absolute url. The backend changes `avatarUrl` when the image changes, so an entry never goes stale. */
const cache = new Map();
/** Upper bound on cached avatars, so a long-running mirror cannot grow without limit. */
const maximumCacheSize = 100;
async function dataUriFor(url, options, fetchFn) {
    const cached = cache.get(url);
    if (cached)
        return cached;
    try {
        const dataUri = await fetchAvatar(url, options, fetchFn);
        if (cache.size >= maximumCacheSize)
            cache.clear();
        cache.set(url, dataUri);
        return dataUri;
    }
    catch (error) {
        Log__namespace.warn(`Could not load avatar: ${error instanceof Error ? error.message : String(error)}`);
        return null;
    }
}
/**
 * Returns the guests with `avatarUrl` replaced by a `data:` url of the image, which the backend only serves with the
 * API key. A guest whose avatar cannot be loaded gets `null`, so the frontend shows the initials.
 */
async function resolveAvatars(guests, options, fetchFn = fetch) {
    return Promise.all(guests.map(async (guest) => {
        if (!guest.avatarUrl)
            return guest;
        const path = guest.avatarUrl.startsWith('/') ? guest.avatarUrl : `/${guest.avatarUrl}`;
        return { ...guest, avatarUrl: await dataUriFor(`${options.apiBaseUrl}${path}`, options, fetchFn) };
    }));
}
/**
 * The avatar of each guest as a `data:` url, `null` for a guest whose avatar could not be loaded (including a guest
 * without avatar). The ski stats carry no `avatarUrl`, so the url without the version parameter is used, and the
 * images are fetched again on every request instead of cached.
 */
async function fetchGuestAvatars(guestIds, options, fetchFn = fetch) {
    const entries = await Promise.all([...new Set(guestIds)].map(async (guestId) => {
        try {
            const url = `${options.apiBaseUrl}/api/guests/${encodeURIComponent(guestId)}/avatar`;
            return [guestId, await fetchAvatar(url, options, fetchFn)];
        }
        catch (error) {
            Log__namespace.debug(`No avatar for ${guestId}: ${error instanceof Error ? error.message : String(error)}`);
            return [guestId, null];
        }
    }));
    return Object.fromEntries(entries);
}
/** {@link resolveAvatars} for every guest of the current and next reservation. */
async function resolveLiveStatsAvatars(liveStats, options, fetchFn = fetch) {
    const { currentReservation, nextReservation } = liveStats;
    return {
        ...liveStats,
        currentReservation: currentReservation && {
            ...currentReservation,
            guests: await resolveAvatars(currentReservation.guests, options, fetchFn),
        },
        nextReservation: nextReservation && {
            ...nextReservation,
            guests: await resolveAvatars(nextReservation.guests, options, fetchFn),
        },
    };
}
/** {@link resolveAvatars} for the guest of a profile. */
async function resolveProfileAvatars(profile, options, fetchFn = fetch) {
    const [guest] = await resolveAvatars([profile.guest], options, fetchFn);
    return { ...profile, guest };
}

// noinspection JSVoidFunctionReturnValueUsed,JSUnusedGlobalSymbols
// Default import preserves static methods on MagicMirror's CommonJS NodeHelper class.
var Backend = NodeHelper.create({
    start() {
        Log__namespace.debug(`${this.name} is started!`);
    },
    stop() {
        Log__namespace.debug(`${this.name} is stopped!`);
    },
    socketNotificationReceived(notification, request) {
        if (notification === SocketNotification.LIVE_STATS_REQUEST) {
            if (!isLiveStatsRequest(request)) {
                Log__namespace.error(`${this.name} received an invalid live stats request`);
                return;
            }
            void this.loadLiveStats(request.identifier, request.config);
        }
        else if (notification === SocketNotification.GUEST_PROFILE_REQUEST) {
            if (!isGuestProfileRequest(request)) {
                Log__namespace.error(`${this.name} received an invalid guest profile request`);
                return;
            }
            void this.loadGuestProfile(request.identifier, request.guestId, request.config);
        }
        else if (notification === SocketNotification.SKI_RIDES_REQUEST) {
            if (!isSkiRidesRequest(request)) {
                Log__namespace.error(`${this.name} received an invalid ski rides request`);
                return;
            }
            void this.loadSkiRides(request.identifier, request.from, request.to, request.config, request.seasonStartYear);
        }
        else if (notification === SocketNotification.SKI_HISTORY_REQUEST) {
            if (!isSkiHistoryRequest(request)) {
                Log__namespace.error(`${this.name} received an invalid ski history request`);
                return;
            }
            void this.loadSkiHistory(request.identifier, request.startYear, request.config);
        }
        else if (notification === SocketNotification.SKISTAR_WEBCAMS_REQUEST) {
            if (!isLiveStatsRequest(request)) {
                Log__namespace.error(`${this.name} received an invalid skistarWebcams request`);
                return;
            }
            void this.loadSkistarWebcams(request.identifier, request.config);
        }
        else {
            Log__namespace.error(`${this.name} received unknown socket notification: '${notification}'`);
        }
    },
    async loadSkistarWebcams(identifier, rawConfig) {
        const skistarWebcams = await resolveSkistarWebcams(resolveConfig(rawConfig), (message) => Log__namespace.error(`${this.name} could not load SkiStar webcam: ${message}`));
        const payload = { identifier, skistarWebcams };
        this.sendSocketNotification(SocketNotification.SKISTAR_WEBCAMS_RESPONSE, payload);
    },
    async loadLiveStats(identifier, rawConfig) {
        const config = resolveConfig(rawConfig);
        if (!hasApiBaseUrl(config)) {
            this.sendError(identifier, 'apiBaseUrl is missing or not a valid http(s) url');
            return;
        }
        try {
            const liveStats = await resolveLiveStatsAvatars(await fetchLiveStats(config), config);
            const payload = { identifier, liveStats, fetchedAt: Date.now() };
            this.sendSocketNotification(SocketNotification.LIVE_STATS_RESPONSE, payload);
        }
        catch (error) {
            this.sendError(identifier, error instanceof Error ? error.message : String(error));
        }
    },
    async loadGuestProfile(identifier, guestId, rawConfig) {
        const config = resolveConfig(rawConfig);
        if (!hasApiBaseUrl(config)) {
            this.sendGuestProfileError(identifier, guestId, 'apiBaseUrl is missing or not a valid http(s) url');
            return;
        }
        try {
            const profile = await resolveProfileAvatars(await fetchGuestProfile(guestId, config), config);
            const payload = { identifier, guestId, profile };
            this.sendSocketNotification(SocketNotification.GUEST_PROFILE_RESPONSE, payload);
        }
        catch (error) {
            this.sendGuestProfileError(identifier, guestId, error instanceof Error ? error.message : String(error));
        }
    },
    async loadSkiRides(identifier, from, to, rawConfig, seasonStartYear) {
        const config = resolveConfig(rawConfig);
        if (!hasApiBaseUrl(config)) {
            this.sendSkiRidesError(identifier, 'apiBaseUrl is missing or not a valid http(s) url');
            return;
        }
        try {
            const skiRideStats = await fetchSkiRideStats(from, to, config);
            const guestIds = skiRideStats.seasons.flatMap((season) => season.entries.map((entry) => entry.guestId));
            const avatars = await fetchGuestAvatars(guestIds, config);
            const payload = { identifier, skiRideStats, avatars, fetchedAt: Date.now(), seasonStartYear };
            this.sendSocketNotification(SocketNotification.SKI_RIDES_RESPONSE, payload);
        }
        catch (error) {
            this.sendSkiRidesError(identifier, error instanceof Error ? error.message : String(error));
        }
    },
    async loadSkiHistory(identifier, startYear, rawConfig) {
        const config = resolveConfig(rawConfig);
        if (!hasApiBaseUrl(config)) {
            this.sendSkiHistoryError(identifier, 'apiBaseUrl is missing or not a valid http(s) url');
            return;
        }
        try {
            const history = await fetchSkiRideHistory(startYear, config);
            const payload = { identifier, history };
            this.sendSocketNotification(SocketNotification.SKI_HISTORY_RESPONSE, payload);
        }
        catch (error) {
            this.sendSkiHistoryError(identifier, error instanceof Error ? error.message : String(error));
        }
    },
    sendSkiHistoryError(identifier, message) {
        Log__namespace.error(`${this.name} could not load ski history: ${message}`);
        const payload = { identifier, message };
        this.sendSocketNotification(SocketNotification.SKI_HISTORY_ERROR, payload);
    },
    sendSkiRidesError(identifier, message) {
        Log__namespace.error(`${this.name} could not load ski rides: ${message}`);
        const payload = { identifier, message };
        this.sendSocketNotification(SocketNotification.SKI_RIDES_ERROR, payload);
    },
    sendError(identifier, message) {
        Log__namespace.error(`${this.name} could not load live stats: ${message}`);
        const payload = { identifier, message };
        this.sendSocketNotification(SocketNotification.LIVE_STATS_ERROR, payload);
    },
    sendGuestProfileError(identifier, guestId, message) {
        Log__namespace.error(`${this.name} could not load guest profile: ${message}`);
        const payload = { identifier, guestId, message };
        this.sendSocketNotification(SocketNotification.GUEST_PROFILE_ERROR, payload);
    },
});

module.exports = Backend;
//# sourceMappingURL=node_helper.js.map
