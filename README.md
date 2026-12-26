# MMM-CabinStats

[![CodeQL](https://github.com/ismarslomic/MMM-CabinStats/actions/workflows/codeql.yml/badge.svg)](https://github.com/ismarslomic/MMM-CabinStats/actions/workflows/codeql.yml)
[![ESLint](https://github.com/ismarslomic/MMM-CabinStats/actions/workflows/eslint.yml/badge.svg)](https://github.com/ismarslomic/MMM-CabinStats/actions/workflows/eslint.yml)
[![ESLint](https://github.com/ismarslomic/MMM-CabinStats/actions/workflows/build.yml/badge.svg)](https://github.com/ismarslomic/MMM-CabinStats/actions/workflows/build.yml)
[![E2E tests](https://github.com/ismarslomic/MMM-CabinStats/actions/workflows/e2e-tests.yml/badge.svg)](https://github.com/ismarslomic/MMM-CabinStats/actions/workflows/e2e-tests.yml)
[![Unit tests](https://codecov.io/gh/ismarslomic/MMM-CabinStats/branch/main/graph/badge.svg)](https://codecov.io/gh/ismarslomic/MMM-CabinStats)

> [MagicMirror²](https://magicmirror.builders) module that shows live cabin stats and fun facts for the guests: who is
> at the cabin now, how many visits it is for each of them, who comes next, and rotating fun facts. Written in
> TypeScript.
>
> The module needs a compatible backend. It only fetches, selects, rotates and renders; all fact texts are computed
> by the backend. See [Backend API](#backend-api).

## What it shows

- **Occupied**: heading, stay dates and nights left, round guest avatars with first name and "besøk nr. X", a gold
  badge for the top visitor, a highlighted ring and label for first-time guests, one rotating guest fun fact, the
  next visit (dimmed, small avatars) and a rotating cabin fact.
- **Not occupied**: "Neste besøk om N dager" with dates, small avatars and a rotating guest fun fact, the all-time totals (visits,
  nights, guests) and a rotating cabin fact. Without a next reservation only the totals and cabin facts show.
- **Missing or invalid `apiBaseUrl`**: a short config error. Nothing is fetched.
- **Backend unreachable**: the last good data stays on screen; nothing shows if data was never loaded. Errors are
  logged and polling continues.

Each instance of the module keeps its own data, so you can show several cabins side by side.
UI labels are Norwegian (`translations/nb.json`, also the fallback for other languages); fun fact texts come from the
backend as-is. A fun fact can come with `segments`: its text split into parts, where a number or duration (`stat`) and a
guest name (`guest`) are highlighted. Style them with `.cabin-highlight-stat` and `.cabin-highlight-guest` (the colour
of `guest` is `--cabin-guest-highlight`). A fact without segments is shown as plain text.

## Installing the module

1. Navigate to the `MagicMirror/modules` directory and execute the following command

   ```sh
   git clone https://github.com/ismarslomic/MMM-CabinStats.git
   ```

2. Change into the `MMM-CabinStats` module folder and install runtime dependencies with
   ```sh
   cd MMM-CabinStats
   npm run install:dep
   ```

## Using the module

Add the following block to the modules array in `config/config.js`. Only `apiBaseUrl` is required (not for `display: 'skistar-webcams'`):

```js
var config = {
  modules: [
    {
      module: 'MMM-CabinStats',
      position: 'top_left',
      config: {
        apiBaseUrl: 'http://backend.example:8080',
      },
    },
  ],
}
```

### Options

| Option                         | Default  | Behavior                                                                                                                |
| ------------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------- |
| `apiBaseUrl`                   | none     | **Required** (except for `skistar-webcams`). Base url of the backend, `http` or `https`. A trailing slash is tolerated. |
| `apiToken`                     | none     | Optional. Sent to the backend as the `X-Api-Key` header on every request.                                               |
| `updateInterval`               | `600000` | Milliseconds between requests (the data changes slowly).                                                                |
| `requestTimeout`               | `10000`  | Milliseconds before a backend request is aborted.                                                                       |
| `guestFactInterval`            | `18000`  | Milliseconds between guest fun facts (15–20 s works well).                                                              |
| `cabinFactInterval`            | `45000`  | Milliseconds between cabin fun facts (30–60 s works well).                                                              |
| `display`                      | `full`   | `full`, `stats` (no facts), `facts` (only facts) or `ski-rides` (ski stats). See below.                                 |
| `guestView`                    | `true`   | Tapping a guest avatar opens a full-screen view for that guest. See below.                                              |
| `guestViewTimeout`             | `60000`  | Milliseconds without touch before the guest view closes by itself.                                                      |
| `guestViewFactInterval`        | `7000`   | Milliseconds between the fun facts in the guest view (6–8 s works well).                                                |
| `showNextVisit`                | `true`   | Show the upcoming reservation.                                                                                          |
| `showCabinFacts`               | `true`   | Show the cabin fun facts.                                                                                               |
| `pauseWhenHidden`              | `false`  | Stop polling and rotation in `suspend()` and fetch fresh data immediately in `resume()`.                                |
| `animationSpeed`               | `1000`   | Milliseconds of the fade when the content changes.                                                                      |
| `skistarWebcams`               | 5 cams   | `display: 'skistar-webcams'`: list of `{ id, name }`. Default: see [SkiStar webcams](#skistar-webcams).                 |
| `skistarWebcamInterval`        | `15000`  | Milliseconds the webcam card shows one camera.                                                                          |
| `skistarWebcamRefreshInterval` | `300000` | Milliseconds between lookups of the latest SkiStar webcam images.                                                       |
| `skistarWebcamBaseUrl`         | SkiStar  | Where the SkiStar webcams are fetched from. Only changed by the tests.                                                  |

To show the facts at another position than the rest, add the module twice, with the same `apiBaseUrl`:

```js
var config = {
  modules: [
    {
      module: 'MMM-CabinStats',
      position: 'top_left',
      config: { apiBaseUrl: 'http://backend.example:8080', display: 'stats' },
    },
    {
      module: 'MMM-CabinStats',
      position: 'lower_third',
      config: { apiBaseUrl: 'http://backend.example:8080', display: 'facts' },
    },
  ],
}
```

Each instance polls the backend and rotates the facts on its own.

### Ski rides

`display: 'ski-rides'` shows the ski stats of the family, from `GET /api/stats/ski-rides`. Add the module a second time
at the same position as the cabin stats, and the ski rides appear right below the next visit:

```js
{
  module: 'MMM-CabinStats',
  position: 'top_right',
  config: { apiBaseUrl: 'http://backend.example:8080', display: 'ski-rides' },
},
```

The card has two separate lists, because they show different metrics:

- **Siste skidag** (the last day with a ski ride, as "i dag", "i går" or the weekday and date like "søndag 6. des."): the skiers of that day, with avatar, first name, position and drop
  of that day. A skier who did not ski that day is not in this list;
- **Sesongen** (the current season): every skier of the season, with avatar, first name, position and drop of the
  season, and the ski days ("2 skidager"). Each of the three has a small change against the previous season: ▲ in green is
  better and ▼ in red is worse, and "=" is the same. For the ski days and the drop height more is better. For the
  position a lower number is better, so ▲ means the skier moved up and the number is how many positions. A change is
  left out when the backend has no previous season to compare with.

The ski stats are fetched when the module starts and then every `updateInterval` (10 minutes by default), the same
option as the cabin stats.

Below the lists a line like "for 4 minutter siden" says when the data was fetched, like the traffic module. The age is
counted with the clock of the browser from when the data arrived, and the text is updated as soon as it changes.

**Earlier seasons.** Two round glass buttons in the top-right corner of the season card (made for a touchscreen) step
to the previous and the next season. The backend allows a window of at most 366 days, so a season is fetched when it is
first opened (1 November up to 1 June) and kept, so going back to it needs no request. A button is hidden when there is
no season to go to: the previous season exists when the backend compares the shown season with it (`skiDays.previous`
is not `null`), and the next one exists as long as the shown season is not the current one. "Siste skidag" always stays
the latest ski day. After a minute without a tap the card returns to the current season.

The latest day is the last day in `days` by date, and the current season is the winter season (odd `seasonId`) with the
highest id.

The season runs from 1 November to 31 May. The module asks for the window from 1 November up to and including today,
and shows nothing, and fetches nothing, from 1 June to 31 October. It also shows nothing until someone has skied in the
season. The avatars are fetched from `/api/guests/{guestId}/avatar` with the `apiToken`, so the token must be allowed to
read them.

**Ski view of a skier.** With `guestView` on (the default), tapping an avatar in either list opens a full-screen view for
that skier, closed like the guest view (✕, Escape or `guestViewTimeout`). It opens on the season the card shows, and ‹
and › step between the seasons:

- position and drop of the season, with the number of ski days;
- a chart of the ski days with the drop and position of each day: the last 7 are shown, swipe (or drag) sideways for
  the earlier ones;
- drop per month compared with the previous season;
- position, drop and ski days of every stored season;
- ski days, average drop per ski day and the best day of the season.

The view uses `GET /api/stats/ski-rides` too, one request per season, fetched when it opens. It goes back one season at
a time for as long as the backend compares a season with the one before it.

### SkiStar webcams

`display: 'skistar-webcams'` shows the SkiStar Hemsedal webcams. It needs no `apiBaseUrl`. Add it after the ski rides instance
to place it below the ski stats:

```js
{
  module: 'MMM-CabinStats',
  position: 'top_right',
  config: { display: 'skistar-webcams' },
},
```

The card shows one camera at a time and crossfades to the next every `skistarWebcamInterval`. A tap on the picture or on
"Vis alle 5" opens a full-screen view with the shown camera on top and the others below; a tap on a picture enlarges it.
The rotation pauses while the view is open, and like the guest view it closes by itself after `guestViewTimeout`.

The default cameras are 129 (Toppstasjon Totten 2), 22 (Baseområdet), 140 (Lodge Express (F)), 21 (SkiStar Lodge) and
16 (Tindenheisen (I)). Image ids are never configured: every `skistarWebcamRefreshInterval` the MagicMirror server reads the
latest one from the page fragment SkiStar's own site uses. That is an undocumented endpoint; if it changes, the last
images stay on screen. The time in the full-screen view is that of the oldest image shown. The MagicMirror log says `could not load SkiStar webcam`.

### Guest view

On a touch screen, tapping a guest avatar opens a full-screen view that covers all other modules, with a close button
(✕). It also closes with Escape, and after `guestViewTimeout` without touch. Avatars of the ongoing and the next
reservation are tappable; set `guestView: false` to turn this off.

The view shows the guest's avatar and name, with the rank by visits in front of the name (`#3 Anna`, among guests only
for a guest, among all guests for family), then the guest's fun facts one at a time every `guestViewFactInterval`, and
below them:

- the number of visits since December 2019 and a heatmap of visits per month (one row per year, colour from 0 to 4+ visits).
  Future months and months before the data starts (before December 2019) are dashed, and a dot marks a month with a
  planned visit. A visit counts in the month it starts, upcoming visits are not counted;
- tiles with visits per year, most visits in one month, years with visits, days and nights at the cabin, nights in the
  longest stay and visits this year;
- the first and last visit.

The profile is fetched once when the view opens (`GET /api/stats/guests/{guestId}`) and is not refreshed while it is
open. The layout is drawn for a portrait 1440x2560 screen, and scales with the window.

Invalid values fall back to the defaults, except `apiBaseUrl`, which has no default. Repeated start or resume calls
never create duplicate timers. `apiToken` is optional: without it no `X-Api-Key` header is sent.

### Troubleshooting

- **"MMM-CabinStats: sett apiBaseUrl i config.js"**: `apiBaseUrl` is missing or not an absolute http (s) url.
- **Nothing shows**: the backend has never answered. Check the MagicMirror log for `could not load live stats`; it
  names the cause (network error, timeout, non-2xx status, invalid JSON, or a response that does not match the
  contract).
- **Initials instead of photos**: the avatar could not be loaded. The MagicMirror server fetches avatars from
  `apiBaseUrl` plus the guest's `avatarUrl`, with the `apiToken` as `X-Api-Key` header, and gives the browser the
  image. Check the MagicMirror log for `Could not load avatar`.

## Backend API

The module calls `GET {apiBaseUrl}/api/stats` and expects the live stats object: `isOccupied`, `currentReservation`
(with `guests`, `remainingNights` and `reservationOrderInYear`), `nextReservation` (with `guests`, `daysUntil` and `reservationOrderInYear`), `allTimeVisits`,
`allTimeNights`, `allTimeUniqueGuests`, and the fact lists `guestFunFacts`, `cabinFunFacts` and `nextVisitFunFacts`.
Dates are `YYYY-MM-DD` strings. Each guest has `guestId`, `firstName`, `lastName`, `avatarUrl` (nullable, fetched with
`GET {apiBaseUrl}{avatarUrl}`), `isFirstVisit` and `allTime.totalVisits` / `allTime.visitsRank`.

When a guest avatar is tapped, the module also calls `GET {apiBaseUrl}/api/stats/guests/{guestId}` once and expects a
guest profile: `guest` (the same guest object as in the live stats, with `allTime` and `currentYear` stats and ranks),
`visits` (`startDate`, `endDate`, `days`, `nights` and `status` of every visit) and `funFacts` (`text`, `priority` and the optional `segments`).

The full contract is the OpenAPI spec [`openapi/cabin-visits.json`](openapi/cabin-visits.json). The TypeScript types in
`src/types/api.generated.ts` are generated from it, and `src/types/LiveStats.ts` adds a runtime guard that rejects
responses that do not match.

To update the contract, copy the new spec from the backend to `openapi/cabin-visits.json`, run `npm run generate:api`,
fix any compile errors, and commit the generated file with the bundles. `npm run check:generated` fails if either is
stale.

## Development

1. Clone the repository and select Node.js 24 (`nvm use` reads `.nvmrc`)
2. Install the dependencies with `npm ci`
3. Automatically recompile the _TypeScript_ files when they are changed with `npm run dev:watch` or run
   explicitly with `npm run build`

The `pre-commit` hook only lints and formats staged files. It hides unstaged edits while rebuilding and staging the
JavaScript bundles for TypeScript changes. Hooks are skipped in CI and production installs without development
dependencies.

Note! `pre-commit` hook is configured to run _eslint_, _prettier_ and _build_ before committing the changes to git,
see [lint-staged](lint-staged.config.mjs) and [husky pre-commit](.husky/pre-commit) configuration files.

### Temporary dependency overrides

A scoped npm override keeps deprecated packages out of the development install while preserving SARIF reporting:

- `@microsoft/eslint-formatter-sarif` uses the project's ESLint version through `$eslint` instead of installing
  end-of-life ESLint 8. Remove this override when the formatter supports the project's ESLint version in its dependency
  or peer dependency range.

When changing the override, run `npm ci`, lint reporting, and unit tests with coverage. Check that the lockfile contains
no deprecated packages and that coverage still includes the same source files.
See [issue #792](https://github.com/ismarslomic/MMM-CabinStats/issues/792) for the investigation.

### Linting and formatting

```bash
npm run lint
npm run lint:css
npm run prettier
```

### Verify distributed JavaScript

The bundles and sourcemaps are checked in so users can install without development tools. Run `npm run build` and commit
the generated files with TypeScript changes. `npm run check:generated` rebuilds and fails if the checked-in output is
stale; CI runs the same check.

Rollup emits readable JavaScript without Terser minification so module authors can inspect the installed code and
runtime stack traces. The frontend remains a UMD bundle using MagicMirror's `Log` global, the helper remains CommonJS
with external `node_helper` and `logger` dependencies, and both keep sourcemaps.

### Run unit tests locally

```bash
npm run test:unit
npm run test:unit:coverage
```

Unit tests use Vitest with explicit imports, TypeScript module aliases for MagicMirror mocks, and V8 coverage. This
replaces Jest and ts-jest without a separate test compiler configuration. The built CommonJS helper is also executed
with mocked MagicMirror dependencies to catch bundler interop errors. Separate `npm run typecheck` remains required
because Vitest does not typecheck tests.

Coverage includes `src/**/*.ts` and produces `coverage/lcov.info` for Codecov. The built-in GitHub Actions reporter
annotates failures, and the JUnit report is uploaded as an Actions artifact. The Jest-specific coverage override is no
longer needed.

### Run e2e tests locally

E2E tests run the newly built module against MagicMirror 2.38.0 using Node.js 24 and Playwright Chromium. A small mock
backend (`__tests__/e2e/mock-backend.mjs`, port 8081) serves the fixtures in `__tests__/fixtures`: the first path
segment of `apiBaseUrl` selects the scenario, and `POST /{scenario}/control/down` or `/up` simulates an outage.
`__tests__/e2e/mm/config.js` runs five instances (occupied, compact, config error, guest without avatar, flaky
backend). Playwright starts both servers, waits for readiness and stops them after the tests; locally it can reuse
running servers. Specs locate elements with `getByRole`, so the template must keep semantic elements and accessible
names.

To run locally, place a MagicMirror 2.38.0 checkout in `MagicMirror/`, install its server dependencies with
`npm ci --omit=dev --omit=optional`, build and install this module in `MagicMirror/modules/MMM-CabinStats`, and copy
`__tests__/e2e/mm/config.js` to `MagicMirror/config/config.js`. Then install the test browser and run:

```bash
npx playwright install chromium
npm run test:e2e
```

Use `npx playwright show-report` to open the HTML results. CI uploads the report and retains traces and screenshots for
failed tests. This replaces the Cypress-specific CI action with the same npm command used locally.

### Codecov integration in Github actions

Add **Repository secret** in your Github repository with name `CODECOV_TOKEN` and a
secret value from your [codecov.io](https://app.codecov.io/gh) account.
