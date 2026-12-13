# nbaFantasyCompanion

<img src="./docs/img/court-vision.png" width="64" height="64" alt="Court Vision: an orange basketball framed by violet court lines">

Android-first companion app for Yahoo Fantasy Basketball, also available on the web. Yahoo sign-in discovers your NBA leagues and team metadata. **Explore with demo data** shows matchup forecasts, category ranks, standings, weekly what-if results, schedules, starters and player stats using ESPN data and simulated fantasy teams. These analysis screens are not yet connected to your personal Yahoo rosters or results.

[Architecture and data flow](./ARCHITECTURE.md): APIs, how records are matched, refresh timing and what is stored on your device.

NBA games are listed under their U.S. scoreboard date. **NBA today** and **Team plays today** use U.S. Eastern Time. Tipoff times are local to your device: a Friday NBA game starting at 03:00 Saturday in Greece stays under **Friday** and shows **Sat 03:00 local**. A scheduled team game does not confirm the player will appear.

**Starters** shows projections from ESPN's current depth chart by position. If the first choice is out, the app shows the next available player listed at that position, not the highest-minute player on the bench. Completed games show actual starters from the ESPN box score. Tap a team name to open its full **depth chart**, with every player ranked at each position, his fantasy owner and the team's games this week. The **S** badge on other screens describes a player's usual role, not a confirmed start.

**Schedule** and **Players** can show any fantasy team in the league, not only yours and your opponent's. In a player's profile, **What do these mean?** explains each advanced stat and compares it with the league average.

Player profiles and filters use **PG, SG, SF, PF and C** from ESPN Fantasy, including secondary eligible positions. These are not Yahoo league eligibility rules. Completed games show the position recorded for that game, which can differ from a player's fantasy positions. If ESPN only reports G or F, the app keeps that label rather than guessing.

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

The image includes the web gateway for Yahoo requests and ESPN depth charts; no separate backend setup is needed. Android calls ESPN directly and does not need this gateway.

To replace an existing container using the default settings above, run:

```bash
docker pull ghcr.io/afoteas/nbafantasycompanion:latest && docker rm -f nbafantasycompanion && docker run -d --name nbafantasycompanion -p 8080:80 --restart unless-stopped ghcr.io/afoteas/nbafantasycompanion:latest
```

This downloads the image before removing the old container. Keep any custom `docker run` options when replacing your container.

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
