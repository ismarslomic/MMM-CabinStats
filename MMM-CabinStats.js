/*! *****************************************************************************
  mmm-cabinstats
  Version 1.0.0

  MagicMirror module showing live cabin visit stats and fun facts
  Please submit bugs at https://github.com/ismarslomic/MMM-CabinStats/issues

  (c) ismar@slomic.no
  Licence: MIT

  This file is auto-generated. Do not edit.
***************************************************************************** */
(function (global, factory) {
    typeof exports === 'object' && typeof module !== 'undefined' ? factory(require('logger')) :
    typeof define === 'function' && define.amd ? define(['logger'], factory) :
    (global = typeof globalThis !== 'undefined' ? globalThis : global || self, factory(global.Log));
})(this, (function (Log) { 'use strict';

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
    /** SkiStar serves every image in two widths, in pixels: this one for the dashboard card. */
    const previewImageWidth = 330;
    /** The large image, for the fullscreen view. */
    const fullImageWidth = 1024;
    function skistarWebcamImageUrl(baseUrl, imageId, width) {
        return `${baseUrl}/LpvImageService/WebcamImage/${imageId}/${width}`;
    }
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
    function isSkistarWebcamImage(value) {
        return (isRecord$1(value) &&
            isNumber(value.id) &&
            (value.imageId === null || isString(value.imageId)) &&
            (value.fetchedAt === null || isNumber(value.fetchedAt)));
    }

    const displays = ['full', 'stats', 'facts', 'ski-rides', 'skistar-webcams'];
    /** JavaScript timers use a signed 32-bit delay; larger values overflow. */
    const maximumTimerDelay = 2 ** 31 - 1;
    /** Defaults of every option except `apiBaseUrl`, which is required and has no default. `apiToken` is optional. */
    const defaultConfig = {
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
    /** Type guard for {@link LiveStatsResponse}: string `identifier`, finite `fetchedAt` and a valid `liveStats`. */
    function isLiveStatsResponse(payload) {
        return (isRecord(payload) &&
            typeof payload.identifier === 'string' &&
            typeof payload.fetchedAt === 'number' &&
            Number.isFinite(payload.fetchedAt) &&
            isLiveStats(payload.liveStats));
    }
    /** Type guard for {@link LiveStatsError}. */
    function isLiveStatsError(payload) {
        return isRecord(payload) && typeof payload.identifier === 'string' && typeof payload.message === 'string';
    }
    /** Type guard for {@link GuestProfileResponse}. */
    function isGuestProfileResponse(payload) {
        return (isRecord(payload) &&
            typeof payload.identifier === 'string' &&
            typeof payload.guestId === 'string' &&
            isGuestProfileStats(payload.profile));
    }
    /** Type guard for {@link GuestProfileError}. */
    function isGuestProfileError(payload) {
        return (isRecord(payload) &&
            typeof payload.identifier === 'string' &&
            typeof payload.guestId === 'string' &&
            typeof payload.message === 'string');
    }
    /** Type guard for {@link SkiRidesResponse}. */
    function isSkiRidesResponse(payload) {
        return (isRecord(payload) &&
            typeof payload.identifier === 'string' &&
            typeof payload.fetchedAt === 'number' &&
            Number.isFinite(payload.fetchedAt) &&
            isRecord(payload.avatars) &&
            Object.values(payload.avatars).every((avatar) => avatar === null || typeof avatar === 'string') &&
            (payload.seasonStartYear === undefined || Number.isInteger(payload.seasonStartYear)) &&
            isSkiRideStats(payload.skiRideStats));
    }
    /** Type guard for {@link SkiRidesError}. */
    const isSkiRidesError = isLiveStatsError;
    /** Type guard for {@link SkiHistoryResponse}. */
    function isSkiHistoryResponse(payload) {
        return (isRecord(payload) &&
            typeof payload.identifier === 'string' &&
            isRecord(payload.history) &&
            Object.values(payload.history).every(isSkiRideStats));
    }
    /** Type guard for {@link SkiHistoryError}. */
    const isSkiHistoryError = isLiveStatsError;
    /** Type guard for {@link SkistarWebcamsResponse}. */
    function isSkistarWebcamsResponse(payload) {
        return (isRecord(payload) &&
            typeof payload.identifier === 'string' &&
            Array.isArray(payload.skistarWebcams) &&
            payload.skistarWebcams.every(isSkistarWebcamImage));
    }

    function kindOf(kind) {
        return kind === 'stat' || kind === 'guest' ? kind : 'text';
    }
    /**
     * The parts to highlight in a fact. The backend sends `segments` that joined together equal `text`. An older backend,
     * or a hand-built fact, has none: the whole text is then one plain part. A kind other than `stat` or `guest` is shown
     * as plain text, because the backend may add kinds later.
     */
    function toFactView(fact) {
        const segments = fact.segments?.length
            ? fact.segments.map(({ text, kind }) => ({ text, kind: kindOf(kind) }))
            : [{ text: fact.text, kind: 'text' }];
        return { text: fact.text, segments };
    }

    /**
     * Initials for the avatar fallback: first letter of the first and last name, upper-cased. Uses code points so
     * names starting with a non-BMP character are not split. Returns `?` when both names are blank.
     */
    function initials(firstName, lastName) {
        const letters = [firstName, lastName]
            .map((name) => Array.from(name.trim())[0])
            .filter((letter) => letter !== undefined)
            .map((letter) => letter.toLocaleUpperCase('nb'));
        return letters.length > 0 ? letters.join('') : '?';
    }

    /**
     * Orders guest facts for rotation: round-robin between the guests, so every guest gets a turn before anyone gets a
     * second one. Facts without a `guestId` (about the whole group) take part as one more "guest". The order the backend
     * sorted them in (priority, descending) is kept within each guest, and first appearance decides the order between
     * guests.
     */
    function interleaveGuestFacts(facts) {
        const queues = new Map();
        for (const fact of facts) {
            const key = fact.guestId ?? null;
            const queue = queues.get(key);
            if (queue)
                queue.push(fact);
            else
                queues.set(key, [fact]);
        }
        const result = [];
        const lists = [...queues.values()];
        for (let round = 0; result.length < facts.length; round++) {
            for (const list of lists) {
                if (round < list.length)
                    result.push(list[round]);
            }
        }
        return result;
    }
    /**
     * The guest facts that rotate right now: about the current guests while the cabin is occupied, otherwise about the next
     * visit (only when it is shown). Same order rules in both cases, see `interleaveGuestFacts`.
     */
    function rotatingGuestFacts(liveStats, showNextVisit) {
        if (liveStats.isOccupied && liveStats.currentReservation)
            return interleaveGuestFacts(liveStats.guestFunFacts);
        if (showNextVisit && liveStats.nextReservation)
            return interleaveGuestFacts(liveStats.nextVisitFunFacts);
        return [];
    }
    /** Index of the next fact, wrapping around. `0` for an empty list. */
    function nextIndex(index, length) {
        return length > 0 ? (index + 1) % length : 0;
    }
    /** Keeps `index` inside `[0, length - 1]`, e.g. after the list got shorter. `0` for an empty list. */
    function clampIndex(index, length) {
        return length > 0 ? Math.max(0, Math.min(index, length - 1)) : 0;
    }

    /**
     * Date formatting of the module, in Norwegian, in one place so every display type formats a date the same way. All
     * functions take dates as `yyyy-MM-dd` text and never convert time zones, except where a `Date` or a timestamp is passed:
     * those are read in the local time zone of the mirror.
     */
    const monthNames = [
        'jan.',
        'feb.',
        'mars',
        'apr.',
        'mai',
        'juni',
        'juli',
        'aug.',
        'sep.',
        'okt.',
        'nov.',
        'des.',
    ];
    /** Parses `YYYY-MM-DD` without time zone conversion. `undefined` when the text is not such a date. */
    function parseDayAndMonth(date) {
        const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(date);
        if (!match)
            return undefined;
        const month = Number(match[1]);
        const day = Number(match[2]);
        const isValid = month >= 1 && month <= 12 && day >= 1 && day <= 31;
        return isValid ? { day, month } : undefined;
    }
    /** Month abbreviation in Norwegian, e.g. `okt.` for month 10. */
    function monthName(month) {
        return monthNames[month - 1];
    }
    /** One day, e.g. `6. okt.`. */
    function formatSingleDay({ day, month }) {
        return `${day}. ${monthName(month)}`;
    }
    /** Days within one month, e.g. `6.–9. okt.`. Both dates must be in the same month. */
    function formatDaysInSameMonth(start, end) {
        return `${start.day}.–${end.day}. ${monthName(end.month)}`;
    }
    /** Days across two months, e.g. `30. sep.–2. okt.`. */
    function formatDaysAcrossMonths(start, end) {
        return `${formatSingleDay(start)}–${formatSingleDay(end)}`;
    }
    /**
     * Short Norwegian date range from two `YYYY-MM-DD` strings, without the year and without time zone conversion:
     * - same day: `6. okt.`
     * - same month: `6.–9. okt.`
     * - different months: `30. sep.–2. okt.`
     *
     * Falls back to the raw strings (`start–end`) when a date is not valid, so the template never shows nothing.
     */
    function formatDateRange(startDate, endDate) {
        const start = parseDayAndMonth(startDate);
        const end = parseDayAndMonth(endDate);
        if (!start || !end)
            return `${startDate}–${endDate}`;
        const isSameMonth = start.month === end.month;
        const isSameDay = isSameMonth && start.day === end.day;
        if (isSameDay)
            return formatSingleDay(start);
        if (isSameMonth)
            return formatDaysInSameMonth(start, end);
        return formatDaysAcrossMonths(start, end);
    }
    /** `2019-12-22` as `des. 2019`. `null` when the text is not a date. */
    function formatMonthYear(date) {
        const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(date);
        const month = match ? monthNames[Number(match[2]) - 1] : undefined;
        return match && month ? `${month} ${match[1]}` : null;
    }
    /** `2025-10-05` as `5. okt. 2025`. `null` when the text is not a date. */
    function formatFullDate(date) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
        const month = match ? monthNames[Number(match[2]) - 1] : undefined;
        return match && month ? `${Number(match[3])}. ${month} ${match[1]}` : null;
    }
    const weekdayNames = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
    /** `2026-12-06` as `søndag 6. des.`. `null` when the text is not a date. */
    function formatWeekdayDate(date) {
        const day = parseDayAndMonth(date);
        if (!day)
            return null;
        const [year] = date.split('-').map(Number);
        const weekday = weekdayNames[new Date(Date.UTC(year, day.month - 1, day.day)).getUTCDay()];
        return `${weekday} ${formatSingleDay(day)}`;
    }
    const millisecondsPerDay = 86_400_000;
    /** Whole calendar days from `date` (`yyyy-MM-dd`) to `today`, in the local time zone, never negative. */
    function daysUntilToday(date, today) {
        const [year, month, day] = date.split('-').map(Number);
        const from = Date.UTC(year, month - 1, day);
        const to = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
        return Math.max(0, Math.round((to - from) / millisecondsPerDay));
    }
    /**
     * A day relative to today: `i dag`, `i går`, and from the day before yesterday on the weekday and date, like
     * `søndag 6. des.`. Falls back to the raw text when the date is not valid.
     */
    function formatRelativeDay(date, today) {
        const formatted = formatWeekdayDate(date);
        if (formatted === null)
            return date;
        const daysAgo = daysUntilToday(date, today);
        if (daysAgo === 0)
            return 'i dag';
        if (daysAgo === 1)
            return 'i går';
        return formatted;
    }
    /** The date in the local time zone of the mirror as `yyyy-MM-dd`. */
    function toIsoDate(date) {
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${date.getFullYear()}-${month}-${day}`;
    }
    /**
     * The clock time of a Unix timestamp in milliseconds, as `kl. 12:28`. When it is not from today, the day comes first
     * as in {@link formatRelativeDay}: `i går kl. 09:10` or `søndag 6. des. kl. 09:10`.
     */
    function formatClockTime(timestamp, today) {
        const date = new Date(timestamp);
        const time = `kl. ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
        const day = toIsoDate(date);
        return day === toIsoDate(today) ? time : `${formatRelativeDay(day, today)} ${time}`;
    }

    /** First month of the winter season (November). */
    const seasonStartMonth = 11;
    /** Last month of the winter season (May). */
    const seasonEndMonth = 5;
    /** True from 1 November to 31 May. The ski stats are not shown or fetched in the summer season. */
    function isSkiSeason(today) {
        const month = today.getMonth() + 1;
        return month >= seasonStartMonth || month <= seasonEndMonth;
    }
    /**
     * The window from the start of the current winter season (1 November) up to and including today, `null` in the
     * summer. The totals of a season count the whole season, so this window is enough for the current season.
     */
    function skiSeasonWindow(today) {
        if (!isSkiSeason(today))
            return null;
        const startYear = today.getMonth() + 1 >= seasonStartMonth ? today.getFullYear() : today.getFullYear() - 1;
        const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
        return { from: `${startYear}-${String(seasonStartMonth).padStart(2, '0')}-01`, to: toIsoDate(tomorrow) };
    }
    /** The window of one whole winter season, 1 November up to 1 June (exclusive): well within the 366 days the backend allows. */
    function seasonWindow(startYear) {
        return { from: `${startYear}-11-01`, to: `${startYear + 1}-06-01` };
    }
    /** The year a winter season starts in, from its name (`2026/2027` is 2026). `null` for a name that is not a season. */
    function seasonStartYear(name) {
        const match = /^(\d{4})\/\d{4}$/.exec(name);
        return match ? Number(match[1]) : null;
    }

    /** A no-break space, so a number and its unit never wrap apart. */
    const nbsp = String.fromCharCode(0xa0);
    /** `5205` as `5 205` (no-break spaces as thousands separator). The unit is added by the template. */
    function formatDropHeight(metres) {
        return Math.round(metres)
            .toString()
            .replace(/\B(?=(\d{3})+(?!\d))/g, nbsp);
    }
    /** The current season: the winter season (odd id) with the highest id. `undefined` when there is none. */
    function currentSeason(seasons) {
        return [...seasons]
            .filter((season) => season.seasonId % 2 === 1)
            .sort((a, b) => a.seasonId - b.seasonId)
            .at(-1);
    }
    /** The winter season that starts in the year, `undefined` when the stats have none. */
    function seasonOfYear(stats, year) {
        return stats?.seasons.find((season) => season.seasonId % 2 === 1 && seasonStartYear(season.name) === year);
    }
    /** The season to show: the one the user browsed to when its stats are loaded, otherwise the current season. */
    function shownSeason(stats, browse) {
        const current = currentSeason(stats.seasons);
        if (browse?.viewedYear === undefined)
            return current;
        return seasonOfYear(browse.seasons[browse.viewedYear], browse.viewedYear) ?? current;
    }
    /**
     * Where the shown season is among the seasons. The backend compares every season with the one before it, and leaves
     * that comparison out when no day of the previous season is stored: that is how we know whether there is one to go to.
     * `null` when the stats have no season with a name to place.
     */
    function seasonNavigation(stats, browse) {
        if (!stats)
            return null;
        const current = currentSeason(stats.seasons);
        const shown = shownSeason(stats, browse);
        const currentYear = current ? seasonStartYear(current.name) : null;
        const shownYear = shown ? seasonStartYear(shown.name) : null;
        if (!shown || currentYear === null || shownYear === null)
            return null;
        return {
            shownYear,
            currentYear,
            canGoPrevious: shown.entries.some((entry) => entry.skiDays.previous != null),
            canGoNext: shownYear < currentYear,
        };
    }
    /** The latest day with at least one ski ride, `undefined` when there is none. */
    function latestDay(stats) {
        return [...stats.days]
            .filter((candidate) => candidate.entries.length > 0)
            .sort((a, b) => a.date.localeCompare(b.date))
            .at(-1);
    }
    /** Best position first, equal positions by first name. */
    function byPosition(position) {
        return (a, b) => position(a) - position(b) || a.firstName.localeCompare(b.firstName, 'nb');
    }
    function toGuestView$1(entry, dropHeight, position, avatars) {
        return {
            guestId: entry.guestId,
            firstName: entry.firstName,
            avatarUrl: avatars[entry.guestId] ?? null,
            initials: initials(entry.firstName, entry.lastName),
            dropHeight: formatDropHeight(dropHeight),
            position,
        };
    }
    /**
     * A change against the previous season. `betterWhen` is 1 when a higher number is better (drop height) and -1 when a
     * lower one is (position). `null` when the backend has no previous season to compare with.
     */
    function seasonChange(diff, betterWhen, previous, format) {
        if (diff === null || diff === undefined || previous === null || previous === undefined)
            return null;
        if (diff === 0)
            return { trend: 0, text: '', previous: format(previous) };
        return { trend: diff * betterWhen > 0 ? 1 : -1, text: format(Math.abs(diff)), previous: format(previous) };
    }
    function toSeasonGuestView(entry, avatars) {
        return {
            ...toGuestView$1(entry, entry.dropHeight.current, entry.position.current, avatars),
            skiDays: entry.skiDays.current,
            // Ski days of this season minus the previous season, null when there is no previous season to compare with.
            comparedToPreviousSeason: entry.skiDays.diff ?? null,
            // More drop height is better.
            dropHeightChange: seasonChange(entry.dropHeight.diff, 1, entry.dropHeight.previous, formatDropHeight),
            // A lower position is better, so a negative difference is a move up.
            positionChange: seasonChange(entry.position.diff, -1, entry.position.previous, String),
        };
    }
    /**
     * Builds what the ski rides section renders: the skiers of the latest ski day, and the skiers of the current season
     * with their ski days. The season is the one the user browsed to, if loaded. `null` when the stats have no current
     * season or nobody skied in it.
     */
    function buildSkiRidesView(stats, avatars, browse) {
        if (!stats)
            return null;
        // Nothing to show, and no buttons, when nobody skied in the current season.
        const current = currentSeason(stats.seasons);
        if (!current || current.entries.length === 0)
            return null;
        const season = shownSeason(stats, browse) ?? current;
        const navigation = seasonNavigation(stats, browse);
        const day = latestDay(stats);
        return {
            latestDay: day?.date ?? null,
            dayGuests: day
                ? [...day.entries]
                    .sort(byPosition((entry) => entry.position))
                    .map((entry) => toGuestView$1(entry, entry.dropHeight, entry.position, avatars))
                : [],
            seasonName: season.name,
            seasonGuests: [...season.entries]
                .sort(byPosition((entry) => entry.position.current))
                .map((entry) => toSeasonGuestView(entry, avatars)),
            seasonNavigation: {
                canGoPrevious: navigation?.canGoPrevious ?? false,
                canGoNext: navigation?.canGoNext ?? false,
                loading: browse?.loading ?? false,
            },
        };
    }

    const minute = 60_000;
    const hour = 60 * minute;
    const day = 24 * hour;
    /**
     * The age of a Unix timestamp in milliseconds at `now`, as the largest whole unit: `4 minutes`, `1 hour`, `3 days`.
     * Under a minute, and a timestamp in the future (a clock that is slightly off), is `now`.
     */
    function ageSince(timestamp, now) {
        const elapsed = now - timestamp;
        if (elapsed >= day)
            return { unit: 'day', count: Math.floor(elapsed / day) };
        if (elapsed >= hour)
            return { unit: 'hour', count: Math.floor(elapsed / hour) };
        if (elapsed >= minute)
            return { unit: 'minute', count: Math.floor(elapsed / minute) };
        return { unit: 'now', count: 0 };
    }

    const emptyViewModel = (view, display, animationSpeed) => ({
        view,
        display,
        guestView: false,
        stay: null,
        guests: [],
        guestFact: null,
        cabinFact: null,
        nextVisit: null,
        skiRides: null,
        updated: null,
        totals: null,
        skistarWebcams: null,
        animationSpeed,
    });
    /**
     * Joins the base url with the relative avatar url from the backend. `null` when either is missing. A `data:` url,
     * which the node helper makes of an avatar it fetched with the API key, is used as is.
     */
    function avatarUrlFor(apiBaseUrl, avatarUrl) {
        if (avatarUrl?.startsWith('data:'))
            return avatarUrl;
        if (!apiBaseUrl || !avatarUrl)
            return null;
        return `${apiBaseUrl}${avatarUrl.startsWith('/') ? '' : '/'}${avatarUrl}`;
    }
    /** The fact at the index, which is clamped into the list. `null` when the list is empty. */
    function factAt(facts, index) {
        const fact = facts[clampIndex(index, facts.length)];
        return fact ? toFactView(fact) : null;
    }
    function toGuestView(guest, apiBaseUrl) {
        return {
            guestId: guest.guestId,
            firstName: guest.firstName,
            avatarUrl: avatarUrlFor(apiBaseUrl, guest.avatarUrl),
            initials: initials(guest.firstName, guest.lastName),
            isFirstVisit: guest.isFirstVisit,
            isTopVisitor: guest.allTime.visitsRank === 1,
            visitNumber: guest.allTime.totalVisits,
        };
    }
    /** Builds the template data from the config, the latest stats and the rotation indices. */
    function buildViewModel({ config, liveStats, guestFactIndex, cabinFactIndex, skiRideStats, skiRideAvatars = {}, seasonBrowse, fetchedAt, today = new Date(), skistarWebcamCard, }) {
        const { animationSpeed, display } = config;
        // The SkiStar webcams come from SkiStar, not from the backend.
        if (display === 'skistar-webcams') {
            return { ...emptyViewModel('skistar-webcams', display, animationSpeed), skistarWebcams: skistarWebcamCard ?? null };
        }
        const apiBaseUrl = normaliseApiBaseUrl(config.apiBaseUrl);
        if (apiBaseUrl === undefined)
            return emptyViewModel('config-error', display, animationSpeed);
        if (display === 'ski-rides') {
            // Not shown in the summer season, also when old stats are still in memory.
            const skiRides = isSkiSeason(today) ? buildSkiRidesView(skiRideStats, skiRideAvatars, seasonBrowse) : null;
            const updated = skiRides && fetchedAt !== undefined ? ageSince(fetchedAt, today.getTime()) : null;
            const empty = emptyViewModel(skiRides ? 'ski-rides' : 'empty', display, animationSpeed);
            return { ...empty, guestView: config.guestView, skiRides, updated };
        }
        if (liveStats === undefined)
            return emptyViewModel('empty', display, animationSpeed);
        const current = liveStats.isOccupied ? liveStats.currentReservation : null;
        const next = config.showNextVisit ? liveStats.nextReservation : null;
        const guestFacts = display !== 'stats' ? rotatingGuestFacts(liveStats, config.showNextVisit) : [];
        const cabinFacts = config.showCabinFacts && display !== 'stats' ? liveStats.cabinFunFacts : [];
        return {
            view: current ? 'occupied' : 'compact',
            display,
            guestView: config.guestView,
            stay: current
                ? {
                    startDate: current.startDate,
                    endDate: current.endDate,
                    remainingNights: current.remainingNights,
                    reservationOrderInYear: current.reservationOrderInYear,
                }
                : null,
            guests: current ? current.guests.map((guest) => toGuestView(guest, apiBaseUrl)) : [],
            guestFact: factAt(guestFacts, guestFactIndex),
            cabinFact: factAt(cabinFacts, cabinFactIndex),
            nextVisit: next
                ? {
                    startDate: next.startDate,
                    endDate: next.endDate,
                    daysUntil: next.daysUntil,
                    reservationOrderInYear: next.reservationOrderInYear,
                    guests: next.guests.map((guest) => toGuestView(guest, apiBaseUrl)),
                }
                : null,
            skiRides: null,
            updated: null,
            skistarWebcams: null,
            totals: {
                visits: liveStats.allTimeVisits,
                nights: liveStats.allTimeNights,
                uniqueGuests: liveStats.allTimeUniqueGuests,
            },
            animationSpeed,
        };
    }

    /** Adds the formatted date range to the stay. `null` stays `null`. */
    function withStayDateRange(stay) {
        if (!stay)
            return null;
        return { ...stay, dateRange: formatDateRange(stay.startDate, stay.endDate) };
    }
    /** Adds the formatted date range to the next visit. `null` stays `null`. */
    function withNextVisitDateRange(nextVisit) {
        if (!nextVisit)
            return null;
        return { ...nextVisit, dateRange: formatDateRange(nextVisit.startDate, nextVisit.endDate) };
    }
    /** Adds the latest ski day relative to today: `i dag`, `i går` or `søndag 6. des.`. `null` stays `null`. */
    function withLatestDayLabel(skiRides, today) {
        if (!skiRides)
            return null;
        return { ...skiRides, latestDayLabel: skiRides.latestDay ? formatRelativeDay(skiRides.latestDay, today) : null };
    }
    /**
     * Adds the formatted dates to the view model. Everything else is passed through unchanged. `today` is the current
     * time, passed in so the dates relative to today can be tested.
     */
    function toTemplateData(viewModel, today = new Date()) {
        return {
            ...viewModel,
            stay: withStayDateRange(viewModel.stay),
            nextVisit: withNextVisitDateRange(viewModel.nextVisit),
            skiRides: withLatestDayLabel(viewModel.skiRides, today),
        };
    }

    /** First year of the heatmap. The backend data starts in December 2019, so every guest gets the same grid. */
    const heatmapStartYear = 2019;
    /** First month with data in {@link heatmapStartYear}. Earlier months are shown as "no data". */
    const dataStartMonth = 12;
    /** The year and month (1 to 12) of a date, in the local time zone of the mirror. */
    function yearMonthOf(date) {
        return { year: date.getFullYear(), month: date.getMonth() + 1 };
    }
    function levelOf(count) {
        return Math.min(count, 4);
    }
    function monthKey(date) {
        return date.slice(0, 7);
    }
    function stateOf(year, month, today) {
        if (year === heatmapStartYear && month < dataStartMonth)
            return 'nodata';
        if (year > today.year || (year === today.year && month > today.month))
            return 'future';
        return 'past';
    }
    /**
     * One row per year from 2020 to the current year, one cell per month. A visit counts in the month it started, like
     * the backend counts visits. Completed and ongoing visits colour the cell, upcoming visits only mark it.
     */
    function buildHeatmap(visits, today) {
        const started = new Map();
        const upcoming = new Set();
        for (const visit of visits) {
            const key = monthKey(visit.startDate);
            if (visit.status === 'UPCOMING')
                upcoming.add(key);
            else
                started.set(key, (started.get(key) ?? 0) + 1);
        }
        const lastYear = Math.max(today.year, heatmapStartYear);
        return Array.from({ length: lastYear - heatmapStartYear + 1 }, (_, index) => {
            const year = heatmapStartYear + index;
            const cells = Array.from({ length: 12 }, (_, monthIndex) => {
                const month = monthIndex + 1;
                const key = `${year}-${String(month).padStart(2, '0')}`;
                const state = stateOf(year, month, today);
                const count = state === 'past' ? (started.get(key) ?? 0) : 0;
                return { month, count, level: levelOf(count), state, hasUpcoming: upcoming.has(key) };
            });
            return { year, cells };
        });
    }
    /** One decimal with a Norwegian comma, e.g. `18,6`. */
    function formatDecimal(value) {
        return value.toFixed(1).replace('.', ',');
    }
    function primaryTiles(profile, heatmap, yearsInGrid) {
        const { totalVisits } = profile.guest.allTime;
        if (totalVisits === 0)
            return [];
        const maxPerMonth = Math.max(...heatmap.flatMap((row) => row.cells.map((cell) => cell.count)));
        const yearsWithVisits = profile.guest.yearsVisited.filter((year) => year >= heatmapStartYear).length;
        return [
            { id: 'visitsPerYear', value: formatDecimal(totalVisits / yearsInGrid) },
            { id: 'maxPerMonth', value: String(maxPerMonth) },
            { id: 'yearsWithVisits', value: String(yearsWithVisits), of: yearsInGrid },
        ];
    }
    function secondaryTiles(profile) {
        const { guest, visits } = profile;
        const tiles = [];
        if (guest.allTime.totalDays > 0)
            tiles.push({ id: 'days', value: String(guest.allTime.totalDays) });
        if (guest.allTime.totalNights > 0)
            tiles.push({ id: 'nights', value: String(guest.allTime.totalNights) });
        const longestStay = Math.max(0, ...visits.filter((visit) => visit.status !== 'UPCOMING').map((visit) => visit.nights));
        if (longestStay > 0)
            tiles.push({ id: 'longestStay', value: String(longestStay) });
        if (guest.currentYear.totalVisits > 0) {
            tiles.push({ id: 'visitsThisYear', value: String(guest.currentYear.totalVisits) });
        }
        return tiles;
    }
    function rankOf(profile) {
        const { guest } = profile;
        const rank = guest.isFamily ? guest.allTime.visitsRank : guest.allTime.visitsRankAmongGuests;
        return rank === null || rank === undefined ? null : { value: `#${rank}`, accent: rank === 1 };
    }
    /** Builds what the profile part of the guest view renders from the backend profile and the current month. */
    function buildProfileModel(profile, today) {
        const heatmap = buildHeatmap(profile.visits, today);
        const yearsInGrid = heatmap.length;
        const { firstVisitDate, lastVisitDate } = profile.guest;
        return {
            firstYear: heatmapStartYear,
            lastYear: heatmapStartYear + yearsInGrid - 1,
            rank: rankOf(profile),
            totalVisits: profile.guest.allTime.totalVisits,
            yearsInGrid,
            heatmap,
            primaryTiles: primaryTiles(profile, heatmap, yearsInGrid),
            secondaryTiles: secondaryTiles(profile),
            firstVisit: firstVisitDate ? formatMonthYear(firstVisitDate) : null,
            lastVisit: lastVisitDate ? formatFullDate(lastVisitDate) : null,
            facts: profile.funFacts.map(toFactView),
        };
    }

    /** Finds a guest of the ongoing or the next reservation. `undefined` when the guest is not in the live stats. */
    function findGuest(liveStats, guestId) {
        const guests = [...(liveStats?.currentReservation?.guests ?? []), ...(liveStats?.nextReservation?.guests ?? [])];
        return guests.find((guest) => guest.guestId === guestId);
    }
    /** Builds what the overlay renders from the state of the view and the current month. */
    function buildGuestOverlayModel({ guest, status, profile, factIndex }, apiBaseUrl, today) {
        return {
            guestId: guest.guestId,
            fullName: `${guest.firstName} ${guest.lastName}`.trim(),
            firstName: guest.firstName,
            initials: initials(guest.firstName, guest.lastName),
            avatarUrl: avatarUrlFor(apiBaseUrl, guest.avatarUrl),
            status,
            profile: status === 'loaded' && profile ? buildProfileModel(profile, today) : undefined,
            factIndex,
        };
    }

    /**
     * Turns the rendered `templates/guest-view.njk` into the full-screen guest view and connects the buttons. It is meant
     * to be appended to `document.body`, outside the module's own DOM, so that a re-render of the module (live stats
     * polling) never touches it.
     *
     * @throws Error when the html has no root element.
     */
    function createGuestOverlay(html, handlers) {
        const host = document.createElement('div');
        host.innerHTML = html;
        const overlay = host.firstElementChild;
        if (!(overlay instanceof HTMLElement))
            throw new Error('The guest view template rendered no element');
        overlay.addEventListener('pointerdown', handlers.onActivity);
        overlay.addEventListener('click', (event) => {
            const action = event.target instanceof Element ? event.target.closest('[data-cabin-action]') : null;
            if (action?.getAttribute('data-cabin-action') === 'close')
                handlers.onClose();
            if (action?.getAttribute('data-cabin-action') === 'retry')
                handlers.onRetry();
            if (action?.getAttribute('data-cabin-action') === 'previous-season')
                handlers.onSeasonStep?.(-1);
            if (action?.getAttribute('data-cabin-action') === 'next-season')
                handlers.onSeasonStep?.(1);
        });
        overlay.querySelectorAll('[data-cabin-scroll]').forEach(dragToScroll);
        return overlay;
    }
    /** Scrolls sideways when dragged with a mouse, which some touch screens report a finger as. Touch scrolls natively. */
    function dragToScroll(element) {
        let from;
        element.addEventListener('pointerdown', (event) => {
            if (event.pointerType !== 'mouse')
                return;
            from = event.clientX + element.scrollLeft;
            element.setPointerCapture(event.pointerId);
        });
        element.addEventListener('pointermove', (event) => {
            if (from !== undefined)
                element.scrollLeft = from - event.clientX;
        });
        for (const type of ['pointerup', 'pointercancel']) {
            element.addEventListener(type, () => {
                from = undefined;
            });
        }
    }
    /** Scrolls every sideways scrolling part to its end, where the latest is. Only works once it is in the document. */
    function scrollToLatest(overlay) {
        overlay.querySelectorAll('[data-cabin-scroll]').forEach((element) => {
            element.scrollLeft = element.scrollWidth;
        });
    }
    /** Shows another fun fact in an open guest view with a fade, without rebuilding anything else. */
    function updateGuestOverlayFact(overlay, fact) {
        const element = overlay.querySelector('.cabin-profile-fact');
        if (!element)
            return;
        element.classList.remove('cabin-fade-in');
        // Reading a layout property restarts the CSS animation.
        void element.offsetWidth;
        // Text nodes and `textContent` only: the texts come from the backend and must not be parsed as html.
        element.replaceChildren(...fact.segments.map(({ text, kind }) => {
            if (kind === 'text')
                return document.createTextNode(text);
            const span = document.createElement('span');
            span.className = `cabin-highlight cabin-highlight-${kind}`;
            span.textContent = text;
            return span;
        }));
        element.classList.add('cabin-fade-in');
    }

    /** The view box of the chart. */
    const chartSize = { width: 900, height: 270, axis: 232, top: 92, side: 50 };
    /** How many ski days are visible in the chart at once. */
    const chartDays = 7;
    /** The months of the winter season in order. November is only shown when it has something to show. */
    const seasonMonths = [11, 12, 1, 2, 3, 4, 5];
    function entryOf(history, year, guestId) {
        return history[year]?.seasons
            .find((season) => season.seasonId % 2 === 1 && seasonStartYear(season.name) === year)
            ?.entries.find((entry) => entry.guestId === guestId);
    }
    /** The ski days of the guest in the season, oldest first. */
    function skiDaysOf(history, year, guestId) {
        return [...(history[year]?.days ?? [])]
            .sort((a, b) => a.date.localeCompare(b.date))
            .flatMap(({ date, entries }) => entries
            .filter((entry) => entry.guestId === guestId && entry.dropHeight > 0)
            .map(({ dropHeight, position }) => ({ date, dropHeight, position })));
    }
    function buildChart(days) {
        if (days.length === 0)
            return null;
        const { height, axis, top, side } = chartSize;
        const scrollable = days.length > chartDays;
        // Every day gets the same room when swiping. Fewer days are spread evenly, so a single day is in the middle.
        const slot = chartSize.width / chartDays;
        const width = scrollable ? Math.round(days.length * slot) : chartSize.width;
        const first = scrollable ? slot / 2 : days.length === 1 ? width / 2 : side;
        const step = scrollable ? slot : (width - 2 * side) / Math.max(days.length - 1, 1);
        // The highest day of the whole season, so the scale stays the same while swiping.
        const highest = Math.max(...days.map((day) => day.dropHeight));
        const points = days.map((day, index) => {
            const [, month, date] = day.date.split('-').map(Number);
            return {
                x: Math.round(first + index * step),
                // The axis is zero, so the heights of the points can be compared.
                y: Math.round(axis - 12 - (day.dropHeight / highest) * (axis - 12 - top)),
                date: `${date}.${month}`,
                dropHeight: formatDropHeight(day.dropHeight),
                position: day.position,
                isLatest: index === days.length - 1,
            };
        });
        return {
            width,
            height,
            axis,
            points,
            line: points.map(({ x, y }) => `${x},${y}`).join(' '),
            scrollable,
            widthPercent: (width / chartSize.width) * 100,
        };
    }
    /** True when the month of the season starting in `year` has not started yet. */
    function isFutureMonth(year, month, today) {
        const calendarYear = month >= 11 ? year : year + 1;
        return new Date(calendarYear, month - 1, 1) > today;
    }
    const shortLabel = (year) => `${String(year % 100).padStart(2, '0')}/${String((year + 1) % 100).padStart(2, '0')}`;
    function buildMonths(history, year, guestId, today) {
        const totals = [year, year - 1]
            .filter((candidate) => history[candidate])
            .map((candidate) => {
            const byMonth = new Map();
            for (const { date, dropHeight } of skiDaysOf(history, candidate, guestId)) {
                const month = Number(date.slice(5, 7));
                byMonth.set(month, (byMonth.get(month) ?? 0) + dropHeight);
            }
            return { year: candidate, byMonth };
        });
        const best = Math.max(0, ...totals.flatMap(({ byMonth }) => [...byMonth.values()]));
        const showNovember = totals.some(({ byMonth }) => byMonth.has(11)) || (today.getMonth() === 10 && !!history[year]);
        const numbers = seasonMonths.filter((month) => month !== 11 || showNovember);
        return {
            numbers,
            rows: totals.map((total) => ({
                label: shortLabel(total.year),
                isShown: total.year === year,
                cells: numbers.map((month) => {
                    if (isFutureMonth(total.year, month, today))
                        return { dropHeight: null, level: 0 };
                    const dropHeight = total.byMonth.get(month) ?? 0;
                    const level = dropHeight === 0 ? 0 : Math.ceil((dropHeight / best) * 4);
                    return { dropHeight: formatDropHeight(dropHeight), level };
                }),
            })),
        };
    }
    function buildSeasonRows(history, shownYear, guestId) {
        const skied = Object.keys(history)
            .map(Number)
            .sort((a, b) => b - a)
            .flatMap((year) => {
            const entry = entryOf(history, year, guestId);
            return entry ? [{ year, entry }] : [];
        });
        const best = Math.max(1, ...skied.map(({ entry }) => entry.dropHeight.current));
        return skied.map(({ year, entry }) => ({
            label: shortLabel(year),
            position: entry.position.current,
            dropHeight: formatDropHeight(entry.dropHeight.current),
            share: Math.round((entry.dropHeight.current / best) * 100),
            skiDays: entry.skiDays.current,
            isShown: year === shownYear,
        }));
    }
    function buildSummary(history, year, guestId) {
        const entry = entryOf(history, year, guestId);
        if (!entry)
            return { position: null, dropHeight: '0', skiDays: 0, averagePerDay: null, bestDay: null };
        const total = entry.dropHeight.current;
        const skiDays = entry.skiDays.current;
        // The backend computes both, but they are optional in the contract.
        const average = entry.avgDropHeightPerSkiDay ?? (skiDays > 0 ? total / skiDays : null);
        const best = entry.maxDropHeightInDay?.dropHeight ??
            skiDaysOf(history, year, guestId).reduce((max, day) => Math.max(max ?? 0, day.dropHeight), null);
        return {
            position: entry.position.current,
            dropHeight: formatDropHeight(total),
            skiDays,
            averagePerDay: average === null ? null : formatDropHeight(average),
            bestDay: best === null ? null : formatDropHeight(best),
        };
    }
    /** The season `step` away from the one shown, `undefined` when it is not stored. */
    function adjacentSeason(state, step) {
        return state.history?.[state.year + step] ? state.year + step : undefined;
    }
    /** Builds what the ski view renders from the state of the view and the current date. */
    function buildSkiGuestOverlayModel(state, today) {
        const { guestId, firstName, lastName, avatarUrl, status, year, history } = state;
        return {
            fullName: `${firstName} ${lastName}`.trim(),
            initials: initials(firstName, lastName),
            avatarUrl,
            status,
            profile: status === 'loaded' && history
                ? {
                    seasonName: `${year}/${year + 1}`,
                    canGoPrevious: adjacentSeason(state, -1) !== undefined,
                    canGoNext: adjacentSeason(state, 1) !== undefined,
                    summary: buildSummary(history, year, guestId),
                    chart: buildChart(skiDaysOf(history, year, guestId)),
                    months: buildMonths(history, year, guestId, today),
                    seasons: buildSeasonRows(history, year, guestId),
                }
                : undefined,
        };
    }

    /** How soon an image that is still missing is asked for again, in milliseconds. */
    const retryDelay = 30_000;
    /** After this many retries only the normal refresh remains: five minutes, long enough for a slow boot. */
    const maximumRetries = 10;
    /** Downloads and decodes an image in the background. */
    async function preloadImage(url) {
        const image = new Image();
        image.src = url;
        await image.decode();
    }
    /**
     * State and behaviour of a `skistar-webcams` instance. Images are changed directly in the DOM, never with `updateDom`, so
     * nothing flickers or moves. An image is only shown once it has been downloaded, so the previous one stays until then,
     * and also when the download fails. The browser caches SkiStar images, so an unchanged image id costs nothing.
     */
    class SkistarWebcamController {
        options;
        latest = new Map();
        /** Image id of each webcam that is downloaded, by width. */
        loaded = {
            [previewImageWidth]: new Map(),
            [fullImageWidth]: new Map(),
        };
        pending = new Set();
        /** When the preview shown for each webcam was last confirmed to be the latest image. */
        confirmed = new Map();
        activeIndex = 0;
        /** Until the first rotation the card shows the first webcam in the list, whichever image arrives first. */
        hasRotated = false;
        retries = 0;
        retryTimer;
        rotationTimer;
        refreshTimer;
        viewTimer;
        overlay;
        isViewOpen = false;
        renderCount = 0;
        enlargedId;
        keyHandler;
        constructor(options) {
            this.options = options;
        }
        /** Fetches at once and starts refreshing and rotating. Safe to call again. */
        start() {
            this.stop();
            this.options.request();
            this.refreshTimer = setInterval(() => this.options.request(), this.options.refreshInterval);
            this.startRotation();
            this.retries = 0;
            this.scheduleRetry();
        }
        stop() {
            this.close();
            clearInterval(this.refreshTimer);
            clearInterval(this.rotationTimer);
            clearTimeout(this.retryTimer);
        }
        receive(images) {
            for (const { id, imageId, fetchedAt } of images) {
                if (imageId === null || fetchedAt === null)
                    continue;
                this.latest.set(id, { imageId, fetchedAt });
                if (this.loaded[previewImageWidth].get(id) === imageId)
                    this.confirmed.set(id, fetchedAt);
                this.preload(id, previewImageWidth);
                if (this.isViewOpen)
                    this.preload(id, fullImageWidth);
            }
            this.sync();
        }
        card() {
            const active = this.options.skistarWebcams[this.activeIndex];
            return {
                cameras: this.options.skistarWebcams.map((webcam) => ({
                    ...webcam,
                    src: this.source(webcam.id, previewImageWidth),
                })),
                activeId: active.id,
                activeName: active.name,
                hasImage: this.loaded[previewImageWidth].has(active.id),
            };
        }
        /**
         * Shows the next webcam that has an image. Its picture is decoded first: a slow device would otherwise change the
         * name at once and draw the picture when the crossfade is already over.
         */
        rotate() {
            const { length } = this.options.skistarWebcams;
            for (let step = 1; step < length; step++) {
                const index = (this.activeIndex + step) % length;
                const { id } = this.options.skistarWebcams[index];
                if (!this.loaded[previewImageWidth].has(id))
                    continue;
                const show = () => {
                    // The view may have been opened while decoding: its featured webcam must stay the one of the card.
                    if (this.isViewOpen)
                        return;
                    this.activeIndex = index;
                    this.hasRotated = true;
                    this.sync();
                };
                const slide = this.options.root()?.querySelector(`[data-cabin-skistar-webcam-slide="${id}"]`);
                if (slide?.decode)
                    void slide.decode().then(show, show);
                else
                    show();
                return;
            }
        }
        /** Opens the fullscreen view with the webcam of the card featured, and pauses the rotation. */
        open() {
            if (this.isViewOpen)
                return;
            this.isViewOpen = true;
            // The featured webcam must not change under the user.
            this.hasRotated = true;
            clearInterval(this.rotationTimer);
            const skistarWebcams = [...this.options.skistarWebcams];
            const [featured] = skistarWebcams.splice(this.activeIndex, 1);
            const cameras = [featured, ...skistarWebcams].map((webcam) => {
                // The preview stands in until the large image is there.
                this.preload(webcam.id, fullImageWidth);
                return { ...webcam, src: this.viewSource(webcam.id) };
            });
            this.keyHandler = (event) => {
                if (event.key !== 'Escape')
                    return;
                if (this.enlargedId === undefined)
                    this.close();
                else
                    this.shrink();
            };
            document.addEventListener('keydown', this.keyHandler);
            this.restartViewTimeout();
            const renderId = ++this.renderCount;
            this.options.renderTemplate({ cameras, fetchedAt: this.fetchedAt() }, (html) => {
                // The view may have been closed while the template was loading.
                if (renderId !== this.renderCount)
                    return;
                const overlay = createGuestOverlay(html, {
                    onClose: () => this.close(),
                    onActivity: () => this.restartViewTimeout(),
                    onRetry: () => { },
                });
                overlay.addEventListener('click', (event) => {
                    const target = event.target instanceof Element ? event.target : null;
                    const camera = target?.closest('[data-cabin-skistar-webcam-enlarge]');
                    if (camera)
                        this.enlarge(Number(camera.dataset.cabinSkistarWebcamEnlarge));
                    else if (target?.closest('[data-cabin-skistar-webcam-single]'))
                        this.shrink();
                });
                document.body.append(overlay);
                this.overlay = overlay;
                this.sync();
                overlay.querySelector('.cabin-overlay-close')?.focus();
            });
        }
        /** Closes the fullscreen view and resumes the rotation. */
        close() {
            if (!this.isViewOpen)
                return;
            this.isViewOpen = false;
            this.renderCount++;
            this.enlargedId = undefined;
            clearTimeout(this.viewTimer);
            if (this.keyHandler)
                document.removeEventListener('keydown', this.keyHandler);
            this.overlay?.remove();
            this.overlay = undefined;
            this.startRotation();
        }
        enlarge(id) {
            const single = this.overlay?.querySelector('[data-cabin-skistar-webcam-single]');
            const webcam = this.options.skistarWebcams.find((candidate) => candidate.id === id);
            const image = single?.querySelector('img');
            if (!single || !webcam || !image)
                return;
            this.enlargedId = id;
            image.removeAttribute('src');
            image.alt = webcam.name;
            single.querySelector('[data-cabin-skistar-webcam-single-name]').textContent = webcam.name;
            single.hidden = false;
            this.sync();
        }
        shrink() {
            this.enlargedId = undefined;
            const single = this.overlay?.querySelector('[data-cabin-skistar-webcam-single]');
            if (single)
                single.hidden = true;
        }
        startRotation() {
            clearInterval(this.rotationTimer);
            this.rotationTimer = setInterval(() => this.rotate(), this.options.rotationInterval);
        }
        restartViewTimeout() {
            clearTimeout(this.viewTimer);
            this.viewTimer = setTimeout(() => this.close(), this.options.viewTimeout);
        }
        source(id, width) {
            const imageId = this.loaded[width].get(id);
            return imageId === undefined ? null : skistarWebcamImageUrl(this.options.baseUrl, imageId, width);
        }
        /**
         * The image of the fullscreen view. Large images are only downloaded while the view is open, so one from earlier is
         * only used when it is still the latest, or the same as the preview. Otherwise the preview is newer.
         */
        viewSource(id) {
            const large = this.loaded[fullImageWidth].get(id);
            const isCurrent = large !== undefined &&
                (large === this.latest.get(id)?.imageId || large === this.loaded[previewImageWidth].get(id));
            return isCurrent ? this.source(id, fullImageWidth) : this.source(id, previewImageWidth);
        }
        /**
         * The clock time of the oldest image on screen, so a webcam that has stopped updating is not passed off as fresh.
         * `null` before the first image.
         */
        fetchedAt() {
            const times = [...this.confirmed.values()];
            return times.length ? formatClockTime(Math.min(...times), new Date()) : null;
        }
        /** Asks again soon while a webcam has no image, e.g. when the network is not up yet after a boot. */
        scheduleRetry() {
            this.retryTimer = setTimeout(() => {
                const isMissing = this.options.skistarWebcams.some((webcam) => !this.loaded[previewImageWidth].has(webcam.id));
                if (!isMissing || this.retries >= maximumRetries)
                    return;
                this.retries++;
                this.options.request();
                this.scheduleRetry();
            }, retryDelay);
        }
        preload(id, width) {
            const imageId = this.latest.get(id)?.imageId;
            const key = `${id} ${width}`;
            if (imageId === undefined || this.loaded[width].get(id) === imageId || this.pending.has(key))
                return;
            this.pending.add(key);
            const url = skistarWebcamImageUrl(this.options.baseUrl, imageId, width);
            void this.options
                .loadImage(url)
                .then(() => {
                this.loaded[width].set(id, imageId);
                const latest = this.latest.get(id);
                if (width === previewImageWidth && latest?.imageId === imageId)
                    this.confirmed.set(id, latest.fetchedAt);
                this.sync();
            })
                // The previous image stays; the next refresh tries again.
                .catch(() => this.options.onImageError(`Could not load webcam image ${url}`))
                .finally(() => this.pending.delete(key));
        }
        /** Brings the card and the open view up to date, touching only what changed. */
        sync() {
            const { skistarWebcams } = this.options;
            if (!this.hasRotated || !this.loaded[previewImageWidth].has(skistarWebcams[this.activeIndex].id)) {
                const first = skistarWebcams.findIndex((webcam) => this.loaded[previewImageWidth].has(webcam.id));
                if (first >= 0)
                    this.activeIndex = first;
            }
            const card = this.card();
            const root = this.options.root();
            for (const camera of card.cameras) {
                const slide = root?.querySelector(`[data-cabin-skistar-webcam-slide="${camera.id}"]`);
                if (!slide)
                    continue;
                setSource(slide, camera.src);
                slide.classList.toggle('cabin-skistar-webcam-slide-active', camera.id === card.activeId);
            }
            const name = root?.querySelector('[data-cabin-skistar-webcam-name]');
            if (name)
                name.textContent = card.activeName;
            const status = root?.querySelector('[data-cabin-skistar-webcam-status]');
            if (status)
                status.hidden = card.hasImage;
            if (!this.overlay)
                return;
            for (const { id } of skistarWebcams) {
                const tile = this.overlay.querySelector(`[data-cabin-skistar-webcam-enlarge="${id}"]`);
                const image = tile?.querySelector('img');
                const src = this.viewSource(id);
                if (image)
                    setSource(image, src);
                const missing = tile?.querySelector('[data-cabin-skistar-webcam-status]');
                if (missing)
                    missing.hidden = src !== null;
                if (id === this.enlargedId) {
                    const single = this.overlay.querySelector('[data-cabin-skistar-webcam-single] img');
                    if (single)
                        setSource(single, src);
                }
            }
            const time = this.fetchedAt();
            const fetched = this.overlay.querySelector('[data-cabin-skistar-webcam-fetched]');
            if (fetched && time)
                fetched.querySelector('time').textContent = time;
            if (fetched)
                fetched.hidden = time === null;
        }
    }
    function setSource(image, src) {
        if (src !== null && image.getAttribute('src') !== src)
            image.setAttribute('src', src);
    }

    /**
     * How often a ski rides instance checks whether the age of its data ("for 4 minutter siden") has changed, in
     * milliseconds. The age is not counted from the start of the module but from the last fetch, so the check is frequent
     * and the instance is only rendered again when the text changes.
     */
    const ageCheckInterval = 10_000;
    /** How long a `ski-rides` instance stays on an older season without a touch before it returns to the current one, in milliseconds. */
    const seasonResetDelay = 60_000;
    const frontendModule = {
        defaults: defaultConfig,
        guestViewRenderCount: 0,
        start() {
            Log__namespace.debug(`${this.name} is starting`);
            this.state = { guestFactIndex: 0, cabinFactIndex: 0 };
            const config = resolveConfig(this.config);
            if (config.display !== 'skistar-webcams' && !hasApiBaseUrl(config)) {
                Log__namespace.error(`${this.name} has no valid apiBaseUrl; set it to e.g. http://backend.example:8080`);
            }
            for (const option of Object.keys(config)) {
                // Compared as JSON: the list of SkiStar webcams is an array.
                const isChanged = JSON.stringify(config[option]) !== JSON.stringify(this.config[option]);
                if (option !== 'apiBaseUrl' && option !== 'apiToken' && isChanged) {
                    // A list is not worth printing: it is the default list.
                    const used = Array.isArray(config[option]) ? 'the default' : config[option];
                    Log__namespace.error(`${this.name} has an invalid ${option}; using ${used}`);
                }
            }
            if (config.display === 'skistar-webcams') {
                this.startSkistarWebcams();
            }
            else {
                this.loadData();
                this.startPolling();
                this.startRotation();
            }
            this.updateDom();
        },
        startSkistarWebcams() {
            const config = resolveConfig(this.config);
            this.skistarWebcams ??= new SkistarWebcamController({
                skistarWebcams: config.skistarWebcams,
                baseUrl: config.skistarWebcamBaseUrl,
                rotationInterval: config.skistarWebcamInterval,
                refreshInterval: config.skistarWebcamRefreshInterval,
                viewTimeout: config.guestViewTimeout,
                request: () => {
                    const request = { identifier: this.identifier, config: this.config };
                    this.sendSocketNotification(SocketNotification.SKISTAR_WEBCAMS_REQUEST, request);
                },
                root: () => document.getElementById(this.identifier),
                renderTemplate: (model, callback) => {
                    this.nunjucksEnvironment().render('templates/skistar-webcams.njk', model, (error, html) => {
                        if (error || html === null) {
                            Log__namespace.error(`${this.name} could not render the SkiStar webcam view: ${error?.message ?? 'no output'}`);
                            return;
                        }
                        callback(html);
                    });
                },
                loadImage: preloadImage,
                onImageError: (message) => Log__namespace.error(`${this.name}: ${message}`),
            });
            this.skistarWebcams.start();
        },
        notificationReceived(notification) {
            // The avatars are re-created on every render, so one delegated listener on the document serves them all.
            if (notification === 'DOM_OBJECTS_CREATED' && !this.documentClickHandler) {
                this.documentClickHandler = (event) => {
                    const target = event.target instanceof Element ? event.target : null;
                    // A `skistar-webcams` instance has nothing else to tap.
                    if (this.skistarWebcams) {
                        const opener = target?.closest('[data-cabin-skistar-webcam-open]');
                        if (opener?.closest('.module')?.id === this.identifier)
                            this.skistarWebcams.open();
                        return;
                    }
                    const avatar = target?.closest('[data-cabin-guest-id]') ?? null;
                    // Several instances share the page: only react to the avatars and buttons of this one.
                    if (avatar?.closest('.module')?.id === this.identifier) {
                        const guestId = avatar.dataset.cabinGuestId;
                        if (guestId)
                            this.openGuestView(guestId);
                        return;
                    }
                    const button = target?.closest('[data-cabin-season-step]') ?? null;
                    if (button?.closest('.module')?.id === this.identifier) {
                        this.stepSeason(button.dataset.cabinSeasonStep === '-1' ? -1 : 1);
                    }
                };
                document.addEventListener('click', this.documentClickHandler);
            }
        },
        getStyles() {
            return [this.file('css/MMM-CabinStats.css')];
        },
        getTemplate() {
            return 'templates/MMM-CabinStats.njk';
        },
        getTemplateData() {
            const today = new Date();
            const viewModel = buildViewModel({
                config: resolveConfig(this.config),
                liveStats: this.state?.liveStats,
                guestFactIndex: this.state?.guestFactIndex ?? 0,
                cabinFactIndex: this.state?.cabinFactIndex ?? 0,
                skiRideStats: this.state?.skiRideStats,
                skiRideAvatars: this.state?.skiRideAvatars,
                seasonBrowse: {
                    seasons: this.state?.skiSeasons ?? {},
                    viewedYear: this.state?.viewedSeasonYear,
                    loading: this.state?.skiSeasonLoading,
                },
                fetchedAt: this.state?.fetchedAt,
                today,
                skistarWebcamCard: this.skistarWebcams?.card(),
            });
            // Remember the age that is shown, so the age timer renders again only when the text would change.
            if (this.state)
                this.state.renderedAge = viewModel.updated ?? undefined;
            return toTemplateData(viewModel, today);
        },
        getTranslations() {
            // Norwegian only: listing it as the single entry also makes it the fallback for every other language.
            return { nb: 'translations/nb.json' };
        },
        socketNotificationReceived(notificationIdentifier, payload) {
            if (notificationIdentifier === SocketNotification.LIVE_STATS_RESPONSE) {
                if (!isLiveStatsResponse(payload)) {
                    Log__namespace.error(`${this.name} received an invalid live stats response`);
                    return;
                }
                // The helper broadcasts to every instance of this module type.
                if (payload.identifier !== this.identifier) {
                    return;
                }
                Log__namespace.debug(`${this.name} received live stats fetched at ${payload.fetchedAt}`);
                const previous = this.state;
                const guestFacts = rotatingGuestFacts(payload.liveStats, resolveConfig(this.config).showNextVisit);
                this.state = {
                    liveStats: payload.liveStats,
                    fetchedAt: payload.fetchedAt,
                    guestFactIndex: clampIndex(previous?.guestFactIndex ?? 0, guestFacts.length),
                    cabinFactIndex: clampIndex(previous?.cabinFactIndex ?? 0, payload.liveStats.cabinFunFacts.length),
                };
                this.startRotation();
                this.updateDom(resolveConfig(this.config).animationSpeed);
            }
            else if (notificationIdentifier === SocketNotification.LIVE_STATS_ERROR) {
                if (!isLiveStatsError(payload)) {
                    Log__namespace.error(`${this.name} received an invalid live stats error`);
                    return;
                }
                if (payload.identifier !== this.identifier) {
                    return;
                }
                // Keep showing the last good data; the helper has already logged the details.
                Log__namespace.error(`${this.name} could not load live stats: ${payload.message}`);
            }
            else if (notificationIdentifier === SocketNotification.GUEST_PROFILE_RESPONSE) {
                if (!isGuestProfileResponse(payload)) {
                    Log__namespace.error(`${this.name} received an invalid guest profile response`);
                    return;
                }
                this.finishGuestProfile(payload.identifier, payload.guestId, 'loaded', payload.profile);
            }
            else if (notificationIdentifier === SocketNotification.GUEST_PROFILE_ERROR) {
                if (!isGuestProfileError(payload)) {
                    Log__namespace.error(`${this.name} received an invalid guest profile error`);
                    return;
                }
                if (payload.identifier === this.identifier) {
                    Log__namespace.error(`${this.name} could not load guest profile: ${payload.message}`);
                }
                this.finishGuestProfile(payload.identifier, payload.guestId, 'error');
            }
            else if (notificationIdentifier === SocketNotification.SKI_RIDES_RESPONSE) {
                if (!isSkiRidesResponse(payload)) {
                    Log__namespace.error(`${this.name} received an invalid ski rides response`);
                    return;
                }
                if (payload.identifier !== this.identifier) {
                    return;
                }
                Log__namespace.debug(`${this.name} received ski rides fetched at ${payload.fetchedAt}`);
                const previous = this.state;
                // The avatars of the seasons the user browsed to are kept: other guests may have skied in them.
                const skiRideAvatars = { ...previous?.skiRideAvatars, ...payload.avatars };
                if (payload.seasonStartYear === undefined) {
                    this.state = {
                        guestFactIndex: 0,
                        cabinFactIndex: 0,
                        ...previous,
                        skiRideStats: payload.skiRideStats,
                        skiRideAvatars,
                        // The age is counted with the clock of the browser, from when the data arrived. The helper may run on another
                        // machine whose clock differs, and the data is only a few milliseconds old when it arrives.
                        fetchedAt: Date.now(),
                    };
                }
                else {
                    // A season the user asked for: it is shown now, and kept so a second visit needs no request. It does not say
                    // anything about how fresh the current season is, so the age line stays.
                    this.state = {
                        guestFactIndex: 0,
                        cabinFactIndex: 0,
                        ...previous,
                        skiRideAvatars,
                        skiSeasons: { ...previous?.skiSeasons, [payload.seasonStartYear]: payload.skiRideStats },
                        viewedSeasonYear: payload.seasonStartYear,
                        skiSeasonLoading: false,
                    };
                    this.startSeasonReset();
                }
                this.updateDom(payload.seasonStartYear === undefined ? resolveConfig(this.config).animationSpeed : 0);
            }
            else if (notificationIdentifier === SocketNotification.SKI_RIDES_ERROR) {
                if (!isSkiRidesError(payload)) {
                    Log__namespace.error(`${this.name} received an invalid ski rides error`);
                    return;
                }
                if (payload.identifier === this.identifier) {
                    // Keep showing the last good data; the helper has already logged the details.
                    Log__namespace.error(`${this.name} could not load ski rides: ${payload.message}`);
                    // A season the user asked for did not arrive: the buttons work again.
                    if (this.state?.skiSeasonLoading) {
                        this.state.skiSeasonLoading = false;
                        this.updateDom(0);
                    }
                }
            }
            else if (notificationIdentifier === SocketNotification.SKI_HISTORY_RESPONSE) {
                if (!isSkiHistoryResponse(payload)) {
                    Log__namespace.error(`${this.name} received an invalid ski history response`);
                    return;
                }
                this.finishSkiHistory(payload.identifier, payload.history);
            }
            else if (notificationIdentifier === SocketNotification.SKI_HISTORY_ERROR) {
                if (!isSkiHistoryError(payload)) {
                    Log__namespace.error(`${this.name} received an invalid ski history error`);
                    return;
                }
                if (payload.identifier === this.identifier) {
                    Log__namespace.error(`${this.name} could not load ski history: ${payload.message}`);
                }
                this.finishSkiHistory(payload.identifier);
            }
            else if (notificationIdentifier === SocketNotification.SKISTAR_WEBCAMS_RESPONSE) {
                if (!isSkistarWebcamsResponse(payload)) {
                    Log__namespace.error(`${this.name} received an invalid skistarWebcams response`);
                    return;
                }
                if (payload.identifier === this.identifier)
                    this.skistarWebcams?.receive(payload.skistarWebcams);
            }
            else {
                Log__namespace.error(`${this.name} received unknown socket notification: '${notificationIdentifier}'`);
            }
        },
        suspend() {
            this.closeGuestView();
            if (this.config.pauseWhenHidden) {
                this.isPollingSuspended = true;
                this.stopPolling();
                this.stopRotation();
                this.skistarWebcams?.stop();
            }
            else {
                this.skistarWebcams?.close();
            }
        },
        resume() {
            // Repeated show calls must not create extra timers or requests.
            if (this.config.pauseWhenHidden && this.isPollingSuspended) {
                this.isPollingSuspended = false;
                if (this.skistarWebcams) {
                    this.skistarWebcams.start();
                    return;
                }
                this.loadData();
                this.startPolling();
                this.startRotation();
            }
        },
        startPolling() {
            this.stopPolling();
            const config = resolveConfig(this.config);
            if (this.isPollingSuspended || !hasApiBaseUrl(config)) {
                return;
            }
            this.pollingTimer = setInterval(() => {
                this.loadData();
            }, config.updateInterval);
        },
        stopPolling() {
            if (this.pollingTimer !== undefined) {
                clearInterval(this.pollingTimer);
                this.pollingTimer = undefined;
            }
        },
        startRotation() {
            this.stopRotation();
            const config = resolveConfig(this.config);
            if (this.isPollingSuspended || !hasApiBaseUrl(config)) {
                return;
            }
            if (config.display === 'ski-rides') {
                // No facts here, but the age of the data ("for 4 minutter siden") changes, and the text must follow the fetch.
                this.ageTimer = setInterval(() => {
                    this.refreshAge();
                }, ageCheckInterval);
                return;
            }
            this.guestFactTimer = setInterval(() => {
                this.rotateGuestFact();
            }, config.guestFactInterval);
            this.cabinFactTimer = setInterval(() => {
                this.rotateCabinFact();
            }, config.cabinFactInterval);
        },
        stepSeason(step) {
            const state = this.state;
            if (!state?.skiRideStats || state.skiSeasonLoading)
                return;
            const navigation = seasonNavigation(state.skiRideStats, {
                seasons: state.skiSeasons ?? {},
                viewedYear: state.viewedSeasonYear,
            });
            if (!navigation || (step < 0 ? !navigation.canGoPrevious : !navigation.canGoNext))
                return;
            const year = navigation.shownYear + step;
            if (year === navigation.currentYear) {
                // Back at the current season: nothing to reset.
                state.viewedSeasonYear = undefined;
                clearTimeout(this.seasonResetTimer);
                this.seasonResetTimer = undefined;
                this.updateDom(0);
            }
            else if (state.skiSeasons?.[year]) {
                state.viewedSeasonYear = year;
                this.startSeasonReset();
                this.updateDom(0);
            }
            else {
                Log__namespace.debug(`${this.name} is loading the ski season ${year}`);
                state.skiSeasonLoading = true;
                this.updateDom(0);
                const request = {
                    identifier: this.identifier,
                    config: this.config,
                    ...seasonWindow(year),
                    seasonStartYear: year,
                };
                this.sendSocketNotification(SocketNotification.SKI_RIDES_REQUEST, request);
            }
        },
        startSeasonReset() {
            clearTimeout(this.seasonResetTimer);
            this.seasonResetTimer = setTimeout(() => {
                this.seasonResetTimer = undefined;
                if (this.state?.viewedSeasonYear === undefined)
                    return;
                this.state.viewedSeasonYear = undefined;
                this.updateDom(resolveConfig(this.config).animationSpeed);
            }, seasonResetDelay);
        },
        refreshAge() {
            const state = this.state;
            if (!state?.skiRideStats || state.fetchedAt === undefined)
                return;
            const age = ageSince(state.fetchedAt, Date.now());
            if (age.unit === state.renderedAge?.unit && age.count === state.renderedAge.count)
                return;
            this.updateDom(0);
        },
        stopRotation() {
            clearTimeout(this.seasonResetTimer);
            this.seasonResetTimer = undefined;
            if (this.ageTimer !== undefined) {
                clearInterval(this.ageTimer);
                this.ageTimer = undefined;
            }
            if (this.guestFactTimer !== undefined) {
                clearInterval(this.guestFactTimer);
                this.guestFactTimer = undefined;
            }
            if (this.cabinFactTimer !== undefined) {
                clearInterval(this.cabinFactTimer);
                this.cabinFactTimer = undefined;
            }
        },
        rotateGuestFact() {
            const state = this.state;
            const config = resolveConfig(this.config);
            // A `stats` instance shows no facts.
            if (!state?.liveStats || config.display === 'stats')
                return;
            const length = rotatingGuestFacts(state.liveStats, config.showNextVisit).length;
            if (length <= 1)
                return;
            state.guestFactIndex = nextIndex(state.guestFactIndex, length);
            this.updateDom(config.animationSpeed);
        },
        rotateCabinFact() {
            const state = this.state;
            const config = resolveConfig(this.config);
            if (!state?.liveStats || !config.showCabinFacts || config.display === 'stats')
                return;
            const length = state.liveStats.cabinFunFacts.length;
            if (length <= 1)
                return;
            state.cabinFactIndex = nextIndex(state.cabinFactIndex, length);
            this.updateDom(config.animationSpeed);
        },
        openGuestView(guestId) {
            const config = resolveConfig(this.config);
            if (config.display === 'ski-rides') {
                this.openSkiGuestView(guestId);
                return;
            }
            const guest = findGuest(this.state?.liveStats, guestId);
            if (!this.state || !config.guestView || !hasApiBaseUrl(config) || !guest)
                return;
            this.state.guestView = { guest, status: 'loading', factIndex: 0 };
            this.listenForEscape();
            this.renderGuestView();
            this.startGuestViewTimeout();
            this.requestGuestProfile(guestId);
        },
        listenForEscape() {
            this.documentKeyHandler ??= (event) => {
                if (event.key === 'Escape')
                    this.closeGuestView();
            };
            document.addEventListener('keydown', this.documentKeyHandler);
        },
        openSkiGuestView(guestId) {
            const config = resolveConfig(this.config);
            const state = this.state;
            if (!state?.skiRideStats || !config.guestView || !hasApiBaseUrl(config))
                return;
            const navigation = seasonNavigation(state.skiRideStats, {
                seasons: state.skiSeasons ?? {},
                viewedYear: state.viewedSeasonYear,
            });
            // The latest day and the season list hold different guests, so look in both.
            const guest = [
                ...state.skiRideStats.days.flatMap((day) => day.entries),
                ...[state.skiRideStats, ...Object.values(state.skiSeasons ?? {})].flatMap((stats) => stats.seasons.flatMap((season) => season.entries)),
            ].find((entry) => entry.guestId === guestId);
            if (!navigation || !guest)
                return;
            state.skiGuestView = {
                guestId,
                firstName: guest.firstName,
                lastName: guest.lastName,
                avatarUrl: state.skiRideAvatars?.[guestId] ?? null,
                status: 'loading',
                // The view opens on the season the card shows.
                year: navigation.shownYear,
            };
            this.listenForEscape();
            this.renderSkiGuestView();
            this.startGuestViewTimeout();
            this.requestSkiHistory(navigation.currentYear);
        },
        requestSkiHistory(startYear) {
            const request = { identifier: this.identifier, config: this.config, startYear };
            this.sendSocketNotification(SocketNotification.SKI_HISTORY_REQUEST, request);
        },
        finishSkiHistory(identifier, history) {
            // A reply for a view that was closed in the meantime is stale.
            const view = this.state?.skiGuestView;
            if (identifier !== this.identifier || view?.status !== 'loading')
                return;
            view.status = history ? 'loaded' : 'error';
            view.history = history;
            this.renderSkiGuestView();
        },
        renderSkiGuestView() {
            const view = this.state?.skiGuestView;
            if (!view)
                return;
            this.renderOverlay('templates/ski-guest-view.njk', buildSkiGuestOverlayModel(view, new Date()), {
                onRetry: () => {
                    const navigation = seasonNavigation(this.state?.skiRideStats);
                    if (!navigation)
                        return;
                    view.status = 'loading';
                    this.renderSkiGuestView();
                    this.requestSkiHistory(navigation.currentYear);
                },
                onSeasonStep: (step) => {
                    const year = adjacentSeason(view, step);
                    if (year === undefined)
                        return;
                    view.year = year;
                    this.renderSkiGuestView();
                },
            });
        },
        /** Renders a full-screen view into `document.body`, replacing the open one. */
        renderOverlay(template, model, handlers) {
            const renderId = ++this.guestViewRenderCount;
            this.nunjucksEnvironment().render(template, model, (error, html) => {
                // The view may have been closed, or rendered again, while the template was loading.
                if (renderId !== this.guestViewRenderCount)
                    return;
                if (error || html === null) {
                    Log__namespace.error(`${this.name} could not render ${template}: ${error?.message ?? 'no output'}`);
                    return;
                }
                const overlay = createGuestOverlay(html, {
                    ...handlers,
                    onClose: () => this.closeGuestView(),
                    onActivity: () => this.startGuestViewTimeout(),
                });
                if (this.guestOverlay) {
                    this.guestOverlay.replaceWith(overlay);
                }
                else {
                    document.body.append(overlay);
                }
                this.guestOverlay = overlay;
                scrollToLatest(overlay);
                overlay.querySelector('.cabin-overlay-close')?.focus();
            });
        },
        closeGuestView() {
            clearTimeout(this.guestViewTimer);
            this.guestViewTimer = undefined;
            this.stopGuestViewFactRotation();
            if (this.documentKeyHandler) {
                document.removeEventListener('keydown', this.documentKeyHandler);
                this.documentKeyHandler = undefined;
            }
            this.guestViewRenderCount++;
            this.guestOverlay?.remove();
            this.guestOverlay = undefined;
            if (this.state) {
                this.state.guestView = undefined;
                this.state.skiGuestView = undefined;
            }
        },
        renderGuestView() {
            const guestView = this.state?.guestView;
            if (!guestView)
                return;
            const model = buildGuestOverlayModel(guestView, resolveConfig(this.config).apiBaseUrl, yearMonthOf(new Date()));
            this.renderOverlay('templates/guest-view.njk', model, {
                onRetry: () => {
                    this.stopGuestViewFactRotation();
                    guestView.status = 'loading';
                    guestView.profile = undefined;
                    guestView.factIndex = 0;
                    this.renderGuestView();
                    this.requestGuestProfile(guestView.guest.guestId);
                },
            });
        },
        startGuestViewTimeout() {
            clearTimeout(this.guestViewTimer);
            this.guestViewTimer = setTimeout(() => {
                this.closeGuestView();
            }, resolveConfig(this.config).guestViewTimeout);
        },
        requestGuestProfile(guestId) {
            const request = { identifier: this.identifier, guestId, config: this.config };
            this.sendSocketNotification(SocketNotification.GUEST_PROFILE_REQUEST, request);
        },
        finishGuestProfile(identifier, guestId, status, profile) {
            // The helper broadcasts to every instance of this module type. A reply for a view that was closed or switched
            // to another guest in the meantime is stale.
            const guestView = this.state?.guestView;
            if (identifier !== this.identifier || guestView?.guest.guestId !== guestId || guestView.status !== 'loading')
                return;
            guestView.status = status;
            guestView.profile = profile;
            guestView.factIndex = 0;
            this.renderGuestView();
            if (status === 'loaded')
                this.startGuestViewFactRotation();
        },
        startGuestViewFactRotation() {
            this.stopGuestViewFactRotation();
            if ((this.state?.guestView?.profile?.funFacts.length ?? 0) <= 1)
                return;
            this.guestViewFactTimer = setInterval(() => {
                this.rotateGuestViewFact();
            }, resolveConfig(this.config).guestViewFactInterval);
        },
        stopGuestViewFactRotation() {
            clearInterval(this.guestViewFactTimer);
            this.guestViewFactTimer = undefined;
        },
        rotateGuestViewFact() {
            const guestView = this.state?.guestView;
            const facts = guestView?.profile?.funFacts;
            if (!guestView || !facts || facts.length <= 1 || !this.guestOverlay)
                return;
            guestView.factIndex = nextIndex(guestView.factIndex, facts.length);
            updateGuestOverlayFact(this.guestOverlay, toFactView(facts[guestView.factIndex]));
        },
        loadSkiRides(config) {
            const window = skiSeasonWindow(new Date());
            if (!window) {
                // Summer season: nothing to show, so drop the stats of the winter before.
                if (this.state?.skiRideStats) {
                    this.state.skiRideStats = undefined;
                    this.state.skiRideAvatars = undefined;
                    this.state.skiSeasons = undefined;
                    this.state.viewedSeasonYear = undefined;
                    this.state.skiSeasonLoading = false;
                    this.state.fetchedAt = undefined;
                    this.updateDom(config.animationSpeed);
                }
                return;
            }
            Log__namespace.debug(`${this.name} is loading ski rides from ${window.from} to ${window.to}`);
            const request = { identifier: this.identifier, config: this.config, ...window };
            this.sendSocketNotification(SocketNotification.SKI_RIDES_REQUEST, request);
        },
        loadData() {
            const config = resolveConfig(this.config);
            if (!hasApiBaseUrl(config)) {
                return;
            }
            if (config.display === 'ski-rides') {
                this.loadSkiRides(config);
                return;
            }
            Log__namespace.debug(`${this.name} is loading data`);
            const request = { identifier: this.identifier, config: this.config };
            this.sendSocketNotification(SocketNotification.LIVE_STATS_REQUEST, request);
        },
    };
    Module.register('MMM-CabinStats', frontendModule);

}));
//# sourceMappingURL=MMM-CabinStats.js.map
