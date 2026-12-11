# nbaFantasyCompanion

Android-first companion app for Yahoo Fantasy Basketball. Sign in with Yahoo, pick your NBA league, and (planned) see matchup predictions, category analysis, standings, a schedule grid, starter tags for every NBA team, and extended player stats. No backend of its own: Android talks to Yahoo directly, and the same code also runs as a web app. See [PLAN.md](PLAN.md) for the roadmap.

## Run

Requires Node 24+ (`.nvmrc`). Install once with `npm install`.

Create a **Public Client** Yahoo app at https://developer.yahoo.com/apps/create/ with **Fantasy Sports: Read** and redirect `https://nbafantasycompanion.minilab.cyou/auth/callback`. Copy `.env.example` to `.env`, fill in `YAHOO_CLIENT_ID`, and leave `YAHOO_CLIENT_SECRET` empty.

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

For automatic return to Android, serve [assetlinks.json](public/.well-known/assetlinks.json) at `https://nbafantasycompanion.minilab.cyou/.well-known/assetlinks.json` over valid HTTPS with no redirects. This is only a static verification file, not an app backend; Yahoo requests and token storage remain on the phone. Hosting is not configured by this project.

The file currently matches this machine's debug signing certificate. Before distributing a release, replace its fingerprint with the release/Play App Signing certificate's SHA-256 fingerprint. Install the APK after the file is reachable so Android can verify the link. If verification is unavailable, the manual callback-paste fallback remains available.

**Tests**

```
npm test       # unit
npm run e2e    # Playwright (first time: npx playwright install chromium)
npm run lint
```
