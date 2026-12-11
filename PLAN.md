# nbaFantasyCompanion — Plan

## 1. Goal

A Yahoo Fantasy Basketball companion that reproduces the features of **FantasyWizard: Basketball Tool** (Alpi sports, `com.fantasywizard.app`) and adds:

- **Starter tags** for my team, opponents, free agents and all 30 NBA teams.
- **Richer stats** than Yahoo shows by default.

Constraints: no database or app backend of our own. **The Android app is the primary target**; the same codebase also runs as a web app (localhost now, `nbafantasycompanion.minilab.cyou` for deployment later) and can become an iOS app later. Personal use. Both H2H Categories and H2H Points formats are supported from the start.

User flow: open the app → **Sign in with Yahoo** (the user types his Yahoo credentials on Yahoo's own page) → the app discovers his NBA leagues → pick a league → everything else.

## 2. Verified constraints (probed on 2026-12-11)

| Finding | Evidence | Consequence |
|---|---|---|
| Yahoo token endpoint needs `client_secret` for Confidential apps; the registration form also offers **Public Client** (mobile/native/SPA) but Yahoo documents no PKCE for it | developer.yahoo.com/oauth2/guide/flows_authcode; the "Create Application" form | The app supports both: Confidential = Basic auth with the secret (kept out of browser bundles); Public = no secret, PKCE (S256) code exchange. Whether Yahoo honours PKCE for Public clients is verified in M0b |
| Yahoo API and token endpoints send **no CORS headers** | `OPTIONS` probes returned 401/403 with no `Access-Control-Allow-*` | Browser can't call Yahoo directly; native apps can |
| Yahoo Fantasy API now needs **application + approval**, read-only; personal/single-league use is explicitly allowed | sports.yahoo.com/developer/access | Apply on day 1; approval is the critical path |
| Yahoo requires attribution: "Fantasy data provided by Yahoo Fantasy" + unmodified official logo, linking back; no separating/redistributing data | sports.yahoo.com/developer | Footer/attribution component; local cache only |
| ESPN public JSON is CORS-open (`access-control-allow-origin: *`) | scoreboard, roster, `athletes/{id}/stats`, `gamelog`, `statistics/byathlete` (all 492 players in one call) | Direct from browser and native, no proxy |
| ESPN box score has `starter: true/false` per player, but only once a game is live/final | `summary?event=…` | "Confirmed" tag is live-only from ESPN |
| ESPN athlete stats include `GP` and `GS` | `athletes/{id}/stats` | "Usual starter" = GS/GP, no scraping |
| `cdn.nba.com` returned 403 to a scripted request; `stats.nba.com` hung | probes | Not used |
| Rotowire lineups page is reachable but has no CORS headers | probe | Optional pre-game source: direct on Android (native HTTP), via the gateway on web |
| Yahoo has no password/credential login for APIs; the user must sign in on Yahoo's page (OAuth authorization code) | Yahoo OAuth docs list only code/refresh flows | The app never sees or stores the Yahoo password |
| `redirect_uri=oob` is documented: Yahoo shows a code page and the user hands the code back to the app | developer.yahoo.com/oauth2/guide/flows_authcode; old Yahoo demo wiki | Only documented redirect that needs no domain; used for the first Android and localhost builds |
| With the real Public Client app: `request_auth` **requires PKCE**, accepts the registered domain callback, `https://localhost/auth/callback` and `oob`, and rejects unregistered redirects. `get_token` accepts the Client ID without a secret | probes on 2026-12-11 | Public Client + PKCE + `https://nbafantasycompanion.minilab.cyou/auth/callback` is the default; full sign-in still needs a real login |
| Toolchain installed on this machine: Node 24 (`~/.local/opt/node24`, system Node 22 untouched), JDK 21, Android SDK 37 + emulator (`~/Android/Sdk`). Capacitor 9 needs Node 24+ | `node -v`, Gradle build | Prepend `~/.local/opt/node24/bin` to `PATH`; set `JAVA_HOME` and `ANDROID_HOME` for Android builds |

## 3. Decisions

**Stack:** React 19 + TypeScript + Vite (same stack as `secqdevops-dashboard`), React Router, TanStack Query, zod (validate external payloads), Tailwind CSS, Vitest + Playwright. Recharts and cache persistence arrive with the features that need them.

**Cross-platform:** Android first. Capacitor wraps the same web build as an Android app (iOS later), and `CapacitorHttp` makes native HTTP calls that bypass CORS, so the Android app talks to Yahoo and ESPN directly and **needs no server**. The web build doubles as the fast development loop and as a PWA (iOS fallback via Add to Home Screen, no Apple account).

**Why not Expo or Flutter:** this app is table-, grid- and chart-heavy. The DOM suits that better than react-native-web or Flutter's canvas renderer, and it keeps the web build (localhost now, a server later) from the same code.

**"No backend" resolution:** one `HttpAdapter` interface with two implementations, picked by platform.

| Platform | Yahoo calls | Yahoo OAuth secret |
|---|---|---|
| **Android (primary, standalone)** | Direct via `CapacitorHttp` (no CORS on native) | The public Client ID is bundled at build time from `.env`; no secret is bundled. Users only sign in to Yahoo. Tokens and pending PKCE/state are stored in the Android Keystore. |
| **Web: localhost now, domain later** | Same-origin `/api/yahoo/*` through a pass-through | Held server-side. Dev: Vite proxy reading git-ignored `.env`. Container: stateless nginx reading env vars. No secret configured = Public Client with PKCE. |

The web pass-through is config only (no code, no DB, no stored data) and does two things:

1. `POST /api/oauth/token` → Yahoo `get_token`, injecting `Authorization: Basic base64(key:secret)` only when a secret is configured.
2. `/api/yahoo/*` → `fantasysports.yahooapis.com/fantasy/v2/*`, forwarding the user's bearer token.

```
Android app ──► Yahoo OAuth + Fantasy API (direct, CapacitorHttp) ; ESPN (direct)
Browser / PWA ──► gateway (Vite proxy now, nginx container later) ──┬─ static dist/
                                                                    ├─ /api/oauth/token ─► api.login.yahoo.com  (secret injected)
                                                                    ├─ /api/yahoo/*     ─► fantasysports.yahooapis.com
                                                                    └─ /api/rotowire/*  ─► rotowire.com         (optional, M7)
Browser / PWA ──► ESPN public JSON (direct, CORS-open)
```

Gateway hardening (when it is exposed beyond localhost): allow-list paths and methods, `limit_req`, auth or Cloudflare Access in front, trusted TLS.

### Login & league discovery

1. **Sign in with Yahoo** opens Yahoo's own login page (Chrome Custom Tab on Android via `@capacitor/browser`, a normal tab on web) with `response_type=code`, a random `state`, and the redirect below. The user types his credentials on Yahoo; the app only ever receives an authorization code.
2. **Redirect strategy:** `https://nbafantasycompanion.minilab.cyou/auth/callback` is registered with Yahoo.
   - Android declares a verified App Link and handles both warm and cold callbacks, checking the address and persisted state before the PKCE exchange. Duplicate deliveries share one exchange.
   - Automatic Android routing requires the static `public/.well-known/assetlinks.json` at the domain over valid HTTPS. It contains the current debug certificate; release builds need their own signing fingerprint. Hosting remains pending approval; no web app deployment is needed for this file.
   - Manual code/full-URL paste remains a fallback, including for localhost web development. Web automatic callback handling is a later step.
3. **Token exchange:** `POST /oauth2/get_token` (`authorization_code`; Public Client adds the PKCE `code_verifier`, kept in storage until the exchange succeeds), then rotating `refresh_token` handling: persist the new token before using it, serialize refreshes, retry a 401 once with a forced refresh, and send the user back to sign-in only on `invalid_grant`. Tokens live in the Keystore on Android and in local storage on web.
4. **Find the leagues** (`?format=json`, normalized by zod schemas): `users;use_login=1/games;game_codes=nba/leagues` for the NBA leagues (current season first, past seasons collapsed), then per league `league/{key};out=settings,standings` and the user's team (`is_owned_by_current_login`). The picker shows name, season, format, team count, my team and current week. Roto and other unsupported formats are listed greyed out. Exact query shapes and `scoring_type` values (`head` = categories, `headpoint` = points, to be confirmed) are verified in M0b against the real account.
5. The selected league is remembered; the app opens straight into it next time.

### Running on localhost (for now)

| Target | Command | Notes |
|---|---|---|
| Web dev | `npm run dev` → http://localhost:5180 | Vite proxy plays the gateway; Client ID/secret from `.env` |
| Web container | `docker compose up --build` → http://localhost:8080 | nginx gateway; avoids 80/443, which the `secqdevops` Caddy container uses |
| Android | `npm run android:run` (emulator/USB device) or `npm run android:apk` | Needs JDK 21, Android SDK and Node 24+. The phone's "localhost" is the phone itself, which is why Android talks to Yahoo directly instead of to this machine |

The Yahoo app is registered once. Android uses the bundled public Client ID and the registered domain callback; no per-user developer registration is needed.

## 4. Features

### Parity with FantasyWizard (from its Play Store listing)

1. **Matchup predictions**: weekly H2H forecast with predicted category outcomes, live in-week updates, lineup and add/drop guidance.
2. **Category analysis**: compare my categories against any opponent, weekly category rankings, strengths and weaknesses. For **Points** leagues, a **What If** view simulates my week against every team.
3. **League insights**: live standings (rank and record), activity feed (adds, drops, trades), roster explorer for any team with full player stats.
4. **NBA schedule grid**: games per week for each team, aligned with the league's matchup weeks and playoff weeks.
5. Feedback link (a GitHub issues or `mailto:` link).

Not copied: FantasyWizard's name, branding, assets and wording. Only the functionality is replicated.

### New features

1. **Starter tags** (badge shown everywhere a player appears):
   - **Confirmed**: ESPN box score `starter: true` once a game is live/final. Pre-game confirmed comes from Rotowire in M7.
   - **Projected**: Rotowire expected lineup (M7, optional).
   - **Usual**: GS/GP ≥ 50% from ESPN season stats (computed, no scraping).
   - A **Today's lineups** page shows all 30 teams, with my players and opponent players highlighted.
2. **Extended stats**:
   - Per-game, last 7/14/30 days, per-36, GS%, minutes trend.
   - TS%, eFG%, AST/TO, 3PM/game.
   - **Category z-scores** computed over the league's own stat categories (read from Yahoo league settings), plus a rank among all players.
   - Games remaining in the week, back-to-backs, and a streaming score for free agents.
   - USG% as a stretch goal (needs team totals from box scores).
3. Player drawer with game-log trend chart, injury status overlay, and a demo mode that runs on recorded fixtures.

### Projection model (v1)

Expected weekly stat = blended per-game rate (season and last 14 days) × games left in the matchup week (from the NBA schedule) × availability factor (injury status).

- **Percentage categories** are computed from projected makes and attempts.
- **Category win probability** uses a normal approximation, with variance from the team's past weekly results (Yahoo scoreboards).
- **Points leagues** use the league's stat modifiers.
- **Live weeks** use actual-to-date plus the projection for games remaining.

## 5. Data model & sources

| Need | Source |
|---|---|
| Leagues, settings, stat categories, rosters, standings, scoreboards, transactions, player stats (`season`, `average_season`, `lastweek`, `lastmonth`) | Yahoo Fantasy API via gateway, `?format=json` plus normalizers (Yahoo's JSON is index-keyed) |
| NBA schedule, teams, all-player season stats, game logs, GS/GP, live box scores | ESPN public JSON |
| Pre-game projected/confirmed starters | Rotowire (optional, fragile, personal use): direct on Android, via gateway on web |
| Yahoo ↔ ESPN player identity | Normalised name + team + position match, with a hand-maintained `overrides.json` and an "unmapped players" debug view |

Local storage: tokens in Keychain/Keystore on native, IndexedDB on web. Caches use TTLs, with a last-snapshot offline view. Yahoo calls are batched with sub-resources and `;out=`, throttled and cached to stay inside Yahoo's usage limits.

## 6. Layout

```
nbaFantasyCompanion/
  PLAN.md, README.md            (README: what it is + how to run)
  package.json, vite.config.ts, capacitor.config.ts, playwright.config.ts
  Dockerfile, compose.yaml, .env.example
  src/
    app/                        routes, layout, attribution footer
    auth/                       Yahoo OAuth (PKCE/secret), token manager, token store, session
    config/                     Yahoo app config (web: /config.json, Android: Keystore)
    storage/                    Keystore / localStorage key-value store
    features/                   auth (sign-in, code paste, settings), leagues (picker, league page);
                                later: matchup, categories, standings, activity, rosters,
                                schedule, lineups, stats
    data/                       yahoo/ (client, json normaliser, leagues), demo data;
                                later: espn/, mapping/, cache/
    domain/                     (later) pure functions: projections, z-scores, starter
                                classification, schedule math
  gateway/                      nginx.conf.template, 15-gateway-env.envsh
  e2e/                          Playwright specs (Yahoo mocked)
  android/ (ios/ later)         generated by Capacitor
```

## 7. Milestones

| # | Milestone | Done when |
|---|---|---|
| **M0** ✅ | Scaffold: Vite/React/TS, lint, Vitest, Playwright, Capacitor Android shell, Vite proxy, Docker + nginx gateway; Node 24 and Android SDK installed | Done: `npm run dev` (5180) and `docker compose up` (8080) serve the app; the gateway reaches both Yahoo hosts and returns Yahoo's own errors; the debug APK installs and launches on a headless emulator; build, lint, 21 unit tests and 3 e2e tests pass |
| **M0b** | **Yahoo access spike**: confirm access approval and league query shapes. Public Client, PKCE and domain redirect acceptance are verified | Real OAuth completes; `users;use_login=1/games;game_codes=nba/leagues` returns my leagues; recorded as fixtures |
| **M1** 🟡 | **Login and league discovery** on web and Android: bundled public Android config, validated App Link callbacks, manual paste fallback, token exchange, rotating refresh handling, Keystore storage, league picker, remembered league | Unit and browser tests and APK build pass. Emulator confirms fresh install needs no developer inputs, Yahoo login opens, warm callbacks exchange once (mocked tokens), and cold callbacks reach real Yahoo. Static domain verification hosting and real-account sign-in/league fixtures remain outstanding |
| **M2** | Data layer: Yahoo and ESPN clients with zod schemas, ID mapping, query cache and persistence, concurrency limiter, fixture/demo mode | Normalisers covered by unit tests on recorded payloads; unmapped-player rate reported |
| **M3** | League insights: standings, activity feed, roster explorer, my-team page | Matches Yahoo's own pages for my league |
| **M4** | NBA schedule grid plus starter tagging v1 (Usual + live Confirmed) and Today's lineups | Grid aligns with matchup/playoff weeks; tags appear on all player lists |
| **M5** | Category analysis, matchup predictions, Points-league What If | Forecast for current week with live updates; back-test against past weeks |
| **M6** | Extended stats explorer: windows, per-36, advanced, z-scores, trend charts | Sortable, filterable, league-category-aware |
| **M7** | Pre-game starters from Rotowire (optional), injury overlay | Projected/Confirmed tags pre-tip; graceful fallback if the parser breaks |
| **M8** | Packaging: release-signed Android APK/AAB, app icon and attribution, PWA manifest and service worker; release certificate in Android App Links verification; iOS build later | APK installs on my phone and works offline from cache; iOS only when wanted |

## 8. Risks & open items

1. **Yahoo approval** may be slow or denied. Mitigation: apply on day 1 and build against fixtures so nothing blocks.
2. **Unofficial ESPN endpoints** can change. Mitigation: adapter layer, zod validation, and a live smoke-test script that flags drift.
3. **Player ID mapping errors**. Mitigation: override file and a visible unmapped list.
4. **Rotowire scraping** is fragile and may conflict with its terms. It is optional, personal-use only, and the app works without it.
5. **Domain verification hosting**: the real callback is registered, but HTTPS currently fails for the domain. Serving the static `assetlinks.json` requires hosting permission; it does not require an app backend or web app deployment.
6. **Shared Yahoo approval**: Android uses one public Client ID with PKCE and direct token exchange. Other users need only their Yahoo login, not their own developer registration; approval for the intended user population still needs confirmation.
7. **Callback fallback**: until Android verifies the domain, users must paste the callback URL. The goal of credentials-only sign-in therefore remains gated on public HTTPS verification and a real-account test.
8. **iOS** later needs macOS + Xcode and an Apple Developer account for TestFlight. The PWA is the no-account fallback.
9. **Pre-game starters** are not in any free official feed. The "Confirmed" tag is live-only until M7, and "Usual" is the always-available baseline.

## 9. Needed from me

- A Yahoo account and the league(s) to test with, plus the Yahoo developer app registration (Public Client, Fantasy Sports Read) and the access application (M0b); I can draft the application text.
- Permission to host only the Android verification file at `https://nbafantasycompanion.minilab.cyou/.well-known/assetlinks.json`. Web app deployment remains deferred.
