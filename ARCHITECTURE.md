# nbaFantasyCompanion: architecture and data flow

**Yahoo answers “which leagues and teams are mine?” ESPN answers “what is happening in the NBA?” The current app does not yet join ESPN players to a signed-in user's Yahoo roster.** The five analysis tabs work in **demo mode**, where NBA data is real when available, but fantasy ownership, opponents and weekly results are simulated. This document describes the current source tree.

```mermaid
flowchart LR
    Y[Yahoo Fantasy: signed-in user] --> L[League list and my-team metadata]
    L --> D[Live league details]
    E[Public ESPN feeds] --> N[NBA players, stats and schedule]
    N --> S[Demo league snapshot]
    F[Demo league and simulated draft] --> S
    S --> A[Matchup, League, Schedule and Players]
    S -->|Schedule and demo ownership| T[Starters tab]
    B[ESPN depth charts and box scores] -->|On demand| T
```

## Where requests run

Android and web share the React/TypeScript app. There is no application server storing accounts, running simulations or syncing data in the background. **Android** calls Yahoo and ESPN using [Capacitor native HTTP](./capacitor.config.ts), without depending on the Docker gateway. **Web** calls most ESPN feeds directly; ESPN depth charts and Yahoo token and fantasy requests pass through a same-origin gateway because of browser cross-origin restrictions. That gateway is the [Vite proxy](./vite.config.ts) on localhost or [nginx](./gateway/nginx.conf.template) in Docker. Nginx caches public depth charts for five minutes; it does not cache Yahoo requests or store your league.

The [GitHub Pages site](https://afoteas.github.io/nbafantasycompanion/) links to the release APK and hosts the OAuth return page, **not** the running web app. Its [callback code](./docs/return-to-app.js) hands the result back to Android or lets a web user copy the callback address. It does not exchange or refresh tokens.

## Which APIs supply which data?

**Yahoo: private, read-only, authorized by the user.** Sign-in happens on Yahoo's page; the app does not collect the password. The default public-client flow uses OAuth authorization code + PKCE.

| Endpoint | Used for |
|---|---|
| `https://api.login.yahoo.com/oauth2/request_auth` and `/oauth2/get_token` on the same host | User authorization, code exchange and token renewal. The web gateway exposes the token endpoint as `/api/oauth/token`. |
| `https://fantasysports.yahooapis.com/fantasy/v2/users;use_login=1/games;game_codes=nba/leagues?format=json` | Discover the signed-in user's NBA leagues, including season, scoring type, team count and current week when supplied. |
| Same fantasy base and user/game path, ending in `/teams?format=json` | Discover the user's fantasy team keys, names and logos. This is a **team metadata** request, not a player-roster request. The web gateway exposes the fantasy base as `/api/yahoo`. |

**ESPN: public feeds, no user login or API key.** “Public” means the app can read these endpoints without credentials; it does not imply a guaranteed API contract. ESPN never needs the user's Yahoo token, team key or league ID.

| Host and path | Used for |
|---|---|
| `site.web.api.espn.com/apis/common/v3/sports/basketball/nba/statistics/byathlete` | Current regular-season per-game stats and the base player list. Players without a team or games played are skipped. These are season averages, so the app does not show them as a last-14-days split. |
| `lm-api-reads.fantasy.espn.com/apis/v3/games/fba/seasons/{season}/players?view=players_wl` | Primary and secondary fantasy positions. These are **ESPN**, not Yahoo, eligibility rules. |
| `site.web.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=YYYYMMDD` | Games, teams, tipoffs and final status. One scoreboard per U.S. game date; a Friday game stays on Friday even if tipoff is Saturday in Greece. |
| Same site API base, `/injuries` and `/teams/{abbreviation}/depthcharts` | Player injury tags and current depth order by position. The Starters tab uses the depth chart to project a replacement at the injured player's position, and its depth chart sheet shows the whole chart. Web requests depth charts through `/api/espn/teams/{abbreviation}/depthcharts` because ESPN's CORS headers are unreliable even with cache-busting parameters. The gateway forwards only depth-chart paths to a fixed ESPN host and strips browser credentials. Android requests ESPN directly. |
| Same site API base, `/summary?event={eventId}` | The five recorded starters per team for a completed game, rather than today's projected lineup. |
| `sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events/{eventId}/competitions/{eventId}/competitors/{teamId}/roster` | Starter and appearance flags in recent games; recorded game positions when a box score uses a broad label such as `G`. |

## How records are joined

1. **Yahoo team → Yahoo league.** The app requests leagues and teams in parallel and normalizes Yahoo's numbered JSON collections. For example, a team key `466.l.77.t.3` belongs to league `466.l.77`: the part before `.t.` matches `league_key`. The result is a `League` with an optional `myTeam`. If the team request fails, leagues can still be displayed; if the league request fails, the user sees an error. [Yahoo discovery and join](./src/data/yahoo/leagues.ts)
2. **ESPN feeds → one NBA dataset.** The stats feed creates records keyed as `espn:{athleteId}`. Fantasy positions and game-roster observations join by that athlete ID, not by player name. The injury report is the exception: the parser matches **NBA team abbreviation + lowercased display name**, so a name mismatch can leave a tag missing. The weekly schedule links a player to a game by NBA team abbreviation and deduplicates games by ESPN event ID. [Loader](./src/data/espn/nbaData.ts) · [Parsers](./src/data/espn/parse.ts)
3. **NBA dataset → demo league, on the device.** A demo league starts from a [fixture](./src/data/demo.ts). The app copies the NBA players, then runs a snake draft seeded by the demo league key. Each drafted player's `owner` becomes a **demo fantasy team key**; undrafted players have `owner: null`. This leaves the public NBA cache free of league ownership, so multiple demo leagues can reuse it. The resulting [league snapshot](./src/data/fantasy/types.ts) also contains simulated weekly totals and opponent pairings. [Snapshot builder](./src/data/demoSnapshot.ts)

**Example: why can a real NBA starter appear as “Mine” in demo?** Kel'el Ware's ESPN ID (`espn:5105623`) ties his stats, fantasy positions and box-score appearances together. If his team code in the feed is `MIL`, the schedule shows Milwaukee's games. Neither field says who owns him. **Mine** means the demo draft assigned him to your simulated team. [What if](./src/features/analysis/whatif.ts) likewise compares simulated weekly totals, not your Yahoo scores.

The starter labels answer three different questions. **Usual starter** means the player started at least half his sampled appearances in up to three recent completed team games. If he had no observed appearances, the app labels this as an estimate and uses a threshold of 26 season minutes per game. **Projected starter** uses today's depth chart and injury status. **Box score starter** means ESPN recorded him starting that particular game.

**What is missing for a live merge?** The [league screen](./src/features/league/LeagueShell.tsx) only builds this snapshot in demo mode. A live implementation would need Yahoo rosters, league scoring settings, matchups and weekly results, plus a verified mapping from Yahoo player keys to ESPN athlete IDs. The two providers' IDs are not interchangeable. Yahoo would remain the authority for ownership, eligibility and league results; ESPN could then enrich matched players with NBA stats, schedules and lineups. Yahoo access approval alone does not implement that mapping.

## When does data refresh?

“Fresh for 5 minutes” is **not** “download every 5 minutes.” [TanStack Query](./src/main.tsx) keeps results in memory. When a result is stale, mounting its screen, returning to the visible app or reconnecting can trigger a fetch. No periodic sports-data polling is configured.

| Data | Actual refresh behavior |
|---|---|
| [Yahoo league discovery](./src/features/leagues/useLeagues.ts) | Fresh for **5 minutes**, keyed by session mode. No automatic query retry on failure; the league screen offers **Try again** for a non-expired session. |
| [Weekly NBA dataset](./src/data/espn/nbaData.ts) | The in-memory query is fresh for **1 hour**, keyed by the Monday of the NBA week. When the loader runs, it first reuses a saved copy **under 6 hours old** for that same week. Otherwise it fetches ESPN. If that fetch fails, it can reuse an older copy from the **same week**, but never the previous week's schedule. If the load ultimately fails with no usable copy, the demo identifies its generated players and schedule as fictional. |
| [Starter detail](./src/features/league/StartersPage.tsx) | Fetched on demand. A team's current depth chart is fresh for **5 minutes** and is shared by the game cards and the [depth chart sheet](./src/features/league/DepthChartSheet.tsx). A completed game's box-score lineup is treated as fresh for as long as that query remains in memory. Neither is written to the weekly disk cache. If a depth chart fails, the UI labels the recent-starters fallback; it does not invent an injury replacement. |
| [NBA date](./src/features/league/useScheduleDay.ts) | The app checks the U.S. Eastern date at minute boundaries and on focus/visibility changes. This moves **Today** and changes the week key on Monday; it is **not** a minute-by-minute ESPN download. |

For example, load a demo league at **09:00**, then reopen it at **11:00** the same day. The in-memory query may be stale or gone, but the two-hour-old NBA dataset still qualifies for reuse without downloading the week's feeds. The on-demand depth chart has its own clock, so its injury projection may be newer than an injury tag in Players. If the weekly injury request fails, missing tags are not proof that everyone is healthy.

**OAuth refresh is separate.** Before a private Yahoo request, the [token manager](./src/auth/tokenManager.ts) checks Yahoo's expiry time. With more than 60 seconds remaining it uses the saved access token; otherwise it refreshes on demand. Concurrent refreshes in the same manager share one request, and the returned token set is saved before use. If Yahoo omits a new refresh token, the [OAuth client](./src/auth/yahooOAuth.ts) keeps the previous one. On HTTP `401`, the [Yahoo client](./src/data/yahoo/client.ts) forces one refresh and retries the request once. An `invalid_grant` clears the saved tokens and requires sign-in again.

## Is there a local database?

**No app-managed SQLite, IndexedDB or server database.** The app and web gateway use the following storage:

| Storage | Contents and lifetime |
|---|---|
| Browser/WebView `localStorage` | `nfc.nbaData.v5`: one JSON copy of the public NBA dataset, with week and fetch time. Survives reloads on that origin/device; a successful load overwrites it. If storage is unavailable or full, the fetched data still works in memory. |
| [Session key-value storage](./src/storage/kv.ts) | OAuth tokens and expiry, pending sign-in state/PKCE verifier, and the last selected league **key**. Android uses Keystore-backed secure storage; web uses origin-scoped `localStorage` with an `nfc.` prefix, **not** an encrypted vault. The selected key lets the app reopen a league from a newly fetched list; it is not a saved roster. |
| App memory | Query results (including private Yahoo league metadata), on-demand lineups and calculated demo snapshots. These are not a persistent league database and do not sync between devices. |
| Docker gateway cache | Shared public ESPN depth-chart responses in the container's nginx cache, fresh for five minutes and capped at 20 MB. No Yahoo data or credentials. Recreating the container discards this cache. |

[Sign-out](./src/auth/SessionProvider.tsx) removes the Yahoo tokens and pending sign-in and clears the query cache. It does not delete the reusable public NBA dataset or the last selected league key. Clearing the app's data or the browser's site storage also removes the persistent local copies.
