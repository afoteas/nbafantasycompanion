# nbaFantasyCompanion

<img src="./docs/img/court-vision.png" width="64" height="64" alt="Court Vision: an orange basketball framed by violet court lines">

Android-first companion app for Yahoo Fantasy Basketball. Sign in with Yahoo, pick your NBA league, and see matchup win probabilities, category ranks, standings, a what-if record against every opponent, a weekly schedule grid, usual starters for every NBA team, and extended player stats. Fantasy data comes from Yahoo; NBA players, stats, schedule, injuries and starters come from ESPN's public API. Until Yahoo API access is approved, **Explore with demo data** shows a simulated fantasy league built on the real NBA data. No backend of its own: the app calls Yahoo and ESPN directly, and the same code also runs as a web app.

NBA schedules use the device's local date and time zone. **Team plays today** means the player's NBA team has a scheduled game on that date, not that the player is confirmed to appear. Open a player to see this week's opponents and local tipoff times.

## Run

Requires Node 24+ (`.nvmrc`). Install once with `npm install`.

In [Yahoo Developer Apps](https://developer.yahoo.com/apps/), set **Homepage URL** and **Redirect URI** to `https://afoteas.github.io/nbafantasycompanion/` (including the trailing slash). Use **Public Client** and **Fantasy Sports: Read**. Copy `.env.example` to `.env`, fill in `YAHOO_CLIENT_ID`, and leave `YAHOO_CLIENT_SECRET` empty. Do not commit `.env`.

**Web, localhost**

```
npm run dev
```

Open http://localhost:5180.

**Web, container (published image)**

```
docker run -d --name nbafantasycompanion -p 8080:80 --pull always --restart unless-stopped ghcr.io/afoteas/nbafantasycompanion:latest
```

Open http://localhost:8080. The image is rebuilt on every push to `main` and includes the public Yahoo Client ID (repository variable `YAHOO_CLIENT_ID`); override it with `-e YAHOO_CLIENT_ID=...`.

**Web, container (from source)**

```
docker compose up --build
```

Open http://localhost:8080.

**Android**

Needs JDK 21 and the Android SDK (`JAVA_HOME`, `ANDROID_HOME`).

```
npm run android:apk    # android/app/build/outputs/apk/debug/app-debug.apk
npm run android:run    # build and run on a connected device or emulator
```

The build includes the public Client ID from `.env` (never a client secret). Users tap **Sign in with Yahoo**, enter their credentials on Yahoo's page, and approve access. No developer-app settings are required. "Explore with demo data" works without Yahoo.

**Android return after Yahoo login (GitHub Pages)**

[The site](https://afoteas.github.io/nbafantasycompanion/) is served by GitHub Pages from [docs](docs) (**Settings → Pages → Deploy from a branch → main → /docs**). It is the download page and the Yahoo return page. Its APK button points to `releases/latest/download/nbaFantasyCompanion.apk`, so every release must attach the APK under that name.

Install the new APK, tap **Sign in with Yahoo**, approve access, then tap **Open Android app** on the return page in Chrome. This last tap replaces verified App Links: no custom domain, DNS, or `assetlinks.json` is needed. If the browser does not open the app, paste the full return-page address into the app instead. The page never exchanges tokens.

**Tests**

```
npm test       # unit
npm run e2e    # Playwright (first time: npx playwright install chromium)
npm run lint
```
