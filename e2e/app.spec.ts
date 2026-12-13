import { expect, test, type Page } from '@playwright/test'

const yahooLeagues = {
  fantasy_content: {
    users: {
      '0': {
        user: [
          { guid: 'G' },
          {
            games: {
              '0': {
                game: [
                  { game_key: '466', season: '2025', code: 'nba' },
                  {
                    leagues: {
                      '0': { league: [{ league_key: '466.l.77', name: 'E2E Categories', season: '2025', scoring_type: 'head', num_teams: '12', current_week: '9' }] },
                      count: 1,
                    },
                  },
                ],
              },
              count: 1,
            },
          },
        ],
      },
      count: 1,
    },
  },
}

async function mockYahoo(page: Page, tokenBodies: string[] = []) {
  await page.route('**/api/oauth/token', (route) => {
    tokenBodies.push(route.request().postData() ?? '')
    return route.fulfill({
      json: { access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 3600, token_type: 'bearer' },
    })
  })
  await page.route('**/api/yahoo/**', (route) => {
    const url = route.request().url()
    return route.fulfill({ json: url.includes('/teams') ? { fantasy_content: { users: [] } } : yahooLeagues })
  })
}

async function signIn(page: Page) {
  // Yahoo's own page is out of scope; stop the popup at the network edge.
  await page.context().route('https://api.login.yahoo.com/**', (route) => route.fulfill({ body: 'yahoo' }))
  await page.goto('/')
  const popupPromise = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Sign in with Yahoo' }).click()
  const popup = await popupPromise
  const authUrl = new URL(popup.url())
  const callback = new URL(authUrl.searchParams.get('redirect_uri')!)
  callback.searchParams.set('code', 'abc-123')
  callback.searchParams.set('state', authUrl.searchParams.get('state')!)
  await page.getByLabel(/paste the code/i).fill(callback.toString())
  await page.getByRole('button', { name: 'Continue' }).click()
  return authUrl
}

test('the Pages site shows the landing page and hands Yahoo callbacks to the app', async ({ page }) => {
  const site = 'https://afoteas.github.io/nbafantasycompanion/'
  await page.route(`${site}**`, (route) => {
    const file = new URL(route.request().url()).pathname.replace('/nbafantasycompanion/', '') || 'index.html'
    return route.fulfill({ path: `docs/${file}` })
  })
  const link = page.getByRole('link', { name: 'Open Android app' })
  await page.goto(site)
  await expect(link).toBeHidden()
  await expect(page.getByRole('link', { name: 'Download Android APK' })).toHaveAttribute('href', /releases\/latest\/download\/nbaFantasyCompanion\.apk$/)
  await expect(page.locator('#docker-cmd')).toContainText('ghcr.io/afoteas/nbafantasycompanion:latest')
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.locator('[data-copy="docker-update-cmd"]').click()
  expect(await page.evaluate('navigator.clipboard.readText()')).toBe(await page.locator('#docker-update-cmd').textContent())
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)

  await page.goto(`${site}?state=abc&code=a%2Bb%23c&next=unused`)
  await expect(page.getByRole('heading', { name: 'Win your fantasy week.' })).toBeHidden()
  await expect(link).toHaveAttribute('href',
    'intent://yahoo/callback?state=abc&code=a%2Bb%23c#Intent;scheme=com.nbafantasycompanion.app;package=com.nbafantasycompanion.app;end')
  await page.getByRole('button', { name: 'Copy this address' }).click()
  expect(await page.evaluate('navigator.clipboard.readText()')).toContain('code=a%2Bb%23c')
  await page.goto(`${site}?state=abc&error=access_denied`)
  await expect(link).toHaveAttribute('href', /state=abc&error=access_denied#Intent;/)
})

test('demo mode walks through matchup, league, what-if, schedule, players and starters', async ({ page }) => {
  // Offline: the demo falls back to fictional players so results are repeatable.
  await page.route(/espn\.com/, (route) => route.abort())
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore with demo data' }).click()
  await expect(page.getByRole('heading', { name: 'Your leagues' })).toBeVisible()
  await page.getByRole('link', { name: /Demo League · Categories/ }).click()
  await expect(page.getByRole('heading', { name: 'Demo League · Categories' })).toBeVisible()

  await expect(page.getByText('NBA data could not be loaded')).toBeVisible()
  await expect(page).toHaveURL(/\/matchup$/)
  await expect(page.getByTestId('matchup-score')).toHaveText(/\d+–\d+/)
  await expect(page.getByTestId('cat-tov')).toContainText('TO')
  await expect(page.getByRole('combobox', { name: 'Matchup' })).toContainText('★ Demo Dunkers vs')

  await page.getByRole('link', { name: 'League', exact: true }).click()
  await page.getByRole('radio', { name: 'Ranks' }).click()
  await expect(page.getByRole('columnheader', { name: 'FG%' })).toBeVisible()
  await page.getByRole('radio', { name: 'What if' }).click()
  await expect(page.getByTestId('whatif-week-record')).toHaveText(/^\d+-\d+(-\d+)?$/)
  await expect(page.getByText('Actual opponent')).toBeVisible()
  await page.getByRole('button', { name: 'Season' }).click()
  await expect(page.getByText('What-if standings')).toBeVisible()

  await page.getByRole('link', { name: 'Schedule', exact: true }).click()
  await expect(page.getByText('NBA teams this week')).toBeVisible()
  const fantasyTeam = page.getByRole('combobox', { name: 'Fantasy team' })
  const otherTeam = (await fantasyTeam.locator('option').nth(2).textContent())!.split(' · ')[0]
  await fantasyTeam.selectOption({ index: 2 })
  await expect(page.getByText(`${otherTeam} vs `)).toBeVisible()

  await page.getByRole('link', { name: 'Players', exact: true }).click()
  await page.getByRole('combobox', { name: 'Owner' }).selectOption('fa')
  await page.getByLabel('Search players').fill('BOS')
  const first = page.locator('tbody button').first()
  await expect(first).toContainText('BOS')
  await first.click()
  await expect(page.getByRole('dialog')).toContainText('Free agent')
  await page.getByRole('button', { name: 'What do these mean?' }).click()
  await expect(page.getByText('True shooting percentage')).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()

  await page.getByRole('link', { name: 'Starters', exact: true }).click()
  await expect(page.getByText('Usual starters').first()).toBeVisible()
  await page.getByRole('button', { name: /depth chart$/ }).first().click()
  const depthChart = page.getByRole('dialog', { name: /depth chart$/ })
  await expect(depthChart).toContainText('Simulated roster')
  await expect(depthChart.getByRole('rowheader', { name: 'PG' })).toBeVisible()
  await depthChart.locator('tbody button:enabled').first().click()
  await expect(page.getByRole('dialog')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(depthChart).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(depthChart).toBeHidden()
})

test('Yahoo sign-in with PKCE discovers leagues and the session survives a reload', async ({ page }) => {
  const tokenBodies: string[] = []
  await mockYahoo(page, tokenBodies)

  const authUrl = await signIn(page)
  expect(authUrl.searchParams.get('client_id')).toBe('e2e-client')
  expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256')

  await page.getByRole('link', { name: /E2E Categories/ }).click()
  await expect(page.getByRole('heading', { name: 'E2E Categories' })).toBeVisible()
  await expect(page.getByText('Head-to-head categories')).toBeVisible()

  const body = new URLSearchParams(tokenBodies[0])
  expect(body.get('code')).toBe('abc-123')
  expect(body.get('code_verifier')).toBeTruthy()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'E2E Categories' })).toBeVisible()

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('button', { name: 'Sign in with Yahoo' })).toBeVisible()
})

test.describe('NBA schedule on a device in Greece', () => {
  test.use({ timezoneId: 'Europe/Athens' })

  test('a Friday game stays on Friday across Greek midnight and today rolls over at Eastern midnight', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-11T21:59:00Z') })
    await page.route(/espn\.com/, (route) => {
      const url = new URL(route.request().url())
      if (url.searchParams.get('view') === 'players_wl') return route.fulfill({ json: [
        { id: 1, defaultPositionId: 5, eligibleSlots: [4, 11] },
      ] })
      if (url.pathname.endsWith('/byathlete')) return route.fulfill({ json: {
        categories: [{ name: 'general', names: ['gamesPlayed', 'avgMinutes'] }],
        athletes: Array.from({ length: 160 }, (_, i) => ({
          athlete: { id: i + 1, displayName: i ? `Fixture ${i}` : 'Victor Wembanyama', teamShortName: i ? 'BOS' : 'SA' },
          categories: [{ name: 'general', values: [20, 30] }],
        })),
      } })
      if (url.pathname.endsWith('/injuries')) return route.fulfill({ json: { injuries: [] } })
      return route.fulfill({ json: { events: url.searchParams.get('dates') === '20261211' ? [{
        id: '401909456', date: '2026-12-12T01:00Z', status: { type: { name: 'STATUS_SCHEDULED' } },
        competitions: [{ competitors: [
          { homeAway: 'home', team: { id: '2', abbreviation: 'BOS' } },
          { homeAway: 'away', team: { id: '24', abbreviation: 'SA' } },
        ] }],
      }] : [] } })
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'Explore with demo data' }).click()
    await page.getByRole('link', { name: /Demo League · Categories/ }).click()
    await page.getByRole('link', { name: 'Players', exact: true }).click()
    const friday = page.getByText('NBA today: Fri, Dec 11, 2026 · Eastern Time')
    await expect(friday).toBeVisible()
    await page.getByLabel('Search players').fill('Wembanyama')
    const player = page.getByRole('button', { name: /Victor Wembanyama/ })
    await page.getByRole('button', { name: 'Team plays today' }).click()
    await expect(player).toContainText('Today · @BOS · Sat 03:00 local')
    await page.clock.fastForward(60_000)
    await expect(friday).toBeVisible()
    await expect(player).toContainText('Today · @BOS · Sat 03:00 local')
    await page.clock.fastForward(7 * 60 * 60_000)
    await expect(page.getByText('NBA today: Sat, Dec 12, 2026 · Eastern Time')).toBeVisible()
    await expect(player).toHaveCount(0)
    await page.getByRole('button', { name: 'Team plays today' }).click()
    await player.click()
    await expect(page.getByRole('dialog')).toContainText('Fri 11@BOSSat 03:00 local')
    await expect(page.getByRole('dialog')).toContainText('Today 12—')
  })
})

test('a revoked refresh token asks the user to sign in again', async ({ page }) => {
  await page.route('**/api/oauth/token', (route) => {
    const body = route.request().postData() ?? ''
    return body.includes('refresh_token')
      ? route.fulfill({ status: 400, json: { error: 'invalid_grant', error_description: 'revoked' } })
      : route.fulfill({ json: { access_token: 'a', refresh_token: 'r', expires_in: 3600 } })
  })
  await page.route('**/api/yahoo/**', (route) => route.fulfill({ status: 401, body: 'token_expired' }))

  await signIn(page)

  await expect(page.getByRole('alert')).toContainText('session expired')
  await page.getByRole('button', { name: 'Sign in again' }).click()
  await expect(page.getByRole('button', { name: 'Sign in with Yahoo' })).toBeVisible()
})
