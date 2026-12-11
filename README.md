# nbaFantasyCompanion

Android-first companion app for Yahoo Fantasy Basketball. Sign in with Yahoo, pick your NBA league, and see matchup win probabilities, category ranks, standings, a weekly schedule grid, usual starters for every NBA team, and extended player stats. Until Yahoo API access is approved, these screens run on **Explore with demo data**. No backend of its own: Android talks to Yahoo directly, and the same code also runs as a web app. See [PLAN.md](PLAN.md) for the roadmap.

## Run

Requires Node 24+ (`.nvmrc`). Install once with `npm install`.

In [Yahoo Developer Apps](https://developer.yahoo.com/apps/), set **Homepage URL** and **Redirect URI** to `https://afoteas.github.io/nbafantasycompanion/` (including the trailing slash). Use **Public Client** and **Fantasy Sports: Read**. Copy `.env.example` to `.env`, fill in `YAHOO_CLIENT_ID`, and leave `YAHOO_CLIENT_SECRET` empty. Do not commit `.env`.

**Web, localhost**

```
npm run dev
```

Open http://localhost:5180.

**Web, container (nginx)**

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

Push the [return page](docs/index.html) and its script to `main`. In **Settings → Pages**, choose **Deploy from a branch → main → /docs**, leave **Custom domain** empty, and save. Wait for [the site](https://afoteas.github.io/nbafantasycompanion/) to show “Start Yahoo Fantasy Basketball sign-in from the app.”

Install the new APK, tap **Sign in with Yahoo**, approve access, then tap **Open Android app** on the return page in Chrome. This last tap replaces verified App Links: no custom domain, DNS, or `assetlinks.json` is needed. If the browser does not open the app, paste the full return-page address into the app instead. The page never exchanges tokens.

**Tests**

```
npm test       # unit
npm run e2e    # Playwright (first time: npx playwright install chromium)
npm run lint
```
