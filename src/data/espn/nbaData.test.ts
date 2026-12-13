import { Capacitor } from '@capacitor/core'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fetchBoxLineups, fetchDepthChart, fetchNbaData, loadNbaData } from './nbaData'

const athlete = (id: number, team: string) => ({
  athlete: { id, displayName: `P${id}`, teamShortName: team, position: { abbreviation: 'G' } },
  categories: [{ name: 'general', values: [20, 30, 5] }, { name: 'offensive', values: [20, 7, 15, 2, 5, 4, 5, 5, 2] }, { name: 'defensive', values: [1, 1] }],
})
const players = {
  categories: [
    { name: 'general', names: ['gamesPlayed', 'avgMinutes', 'avgRebounds'] },
    { name: 'offensive', names: ['avgPoints', 'avgFieldGoalsMade', 'avgFieldGoalsAttempted', 'avgThreePointFieldGoalsMade', 'avgThreePointFieldGoalsAttempted', 'avgFreeThrowsMade', 'avgFreeThrowsAttempted', 'avgAssists', 'avgTurnovers'] },
    { name: 'defensive', names: ['avgSteals', 'avgBlocks'] },
  ],
  // 160 players split over two teams; ids 1-80 play for AAA.
  athletes: Array.from({ length: 160 }, (_, i) => athlete(i + 1, i < 80 ? 'AAA' : 'BBB')),
}
const game = (id: string, date: string, final: boolean) => ({
  id, date, status: { type: { completed: final } },
  competitions: [{ competitors: [
    { homeAway: 'home', team: { id: '1', abbreviation: 'AAA' } },
    { homeAway: 'away', team: { id: '2', abbreviation: 'BBB' } },
  ] }],
})

function fakeEspn() {
  return vi.fn(async (url: string) => {
    if (url.includes('byathlete')) return players
    if (url.includes('view=players_wl')) return [
      { id: 2, defaultPositionId: 5 },
      { id: 1, defaultPositionId: 2, eligibleSlots: [0, 1, 5, 8, 12] },
    ]
    if (url.includes('/injuries')) return { injuries: [{ injuries: [{ status: 'Out', athlete: { displayName: 'P2', team: { abbreviation: 'AAA' } } }] }] }
    const date = url.match(/dates=(\d{8})/)?.[1]
    if (date) {
      // A game every day; today's (Thursday 10th) is still scheduled.
      const noon = new Date(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6), 12)
      return { events: [game(`g${date}`, noon.toISOString(), date < '20261210')] }
    }
    const event = url.match(/events\/(\w+)\/.*competitors\/(\d)\/roster/)
    if (event) {
      // Player 1 always starts for AAA; player 2 only in the latest game; player 3 is sidelined.
      const entries = event[2] === '1'
        ? [{ playerId: 1, starter: true }, { playerId: 2, starter: event[1] === 'g20261209' }, { playerId: 3, didNotPlay: true }]
        : []
      return { entries }
    }
    throw new Error(`unexpected ${url}`)
  })
}

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v) },
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each([
  { platform: 'web', native: false, base: '/api/espn' },
  { platform: 'Android', native: true, base: 'https://site.web.api.espn.com/apis/site/v2/sports/basketball/nba' },
])('loads depth charts through the correct endpoint on $platform', async ({ native, base }) => {
  vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(native)
  const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
    depthchart: [{ positions: { pg: { athletes: [
      { id: '1', displayName: 'Starting Guard', injuries: [] },
      { id: '2', displayName: 'Backup Guard', injuries: [{ status: 'Out' }] },
    ] } } }],
  }))
  vi.stubGlobal('fetch', request)

  const chart = await fetchDepthChart('MIL')

  expect(request).toHaveBeenCalledWith(`${base}/teams/mil/depthcharts`, undefined)
  expect(chart[0]).toEqual({ position: 'PG', players: [
    { id: 'espn:1', name: 'Starting Guard', injury: undefined },
    { id: 'espn:2', name: 'Backup Guard', injury: 'O' },
  ] })
})

it('reports a gateway HTTP failure instead of failing to parse its relative URL', async () => {
  vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false)
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(new Response('Bad Gateway', { status: 502 })))

  await expect(fetchDepthChart('MIL')).rejects.toThrow('ESPN 502 for /api/espn/teams/mil/depthcharts')
})

it('combines stats, schedule, injuries and recent starters', async () => {
  const fetchJson = fakeEspn()
  const data = await fetchNbaData(new Date(2026, 11, 10, 15), fetchJson)
  expect(data.teams).toEqual(['AAA', 'BBB'])
  expect(data.schedule.days[0]).toBe('2026-12-07')
  expect(data.schedule.games[3]).toEqual([{ home: 'AAA', away: 'BBB', tipoff: new Date(2026, 11, 10, 12).toISOString() }])
  const p1 = data.players.find((p) => p.id === 'espn:1')!
  const p2 = data.players.find((p) => p.id === 'espn:2')!
  expect(data.hasFantasyPositions).toBe(true)
  expect(p1.positions).toEqual(['SG', 'PG'])
  expect(p2.positions).toEqual(['C'])
  expect(data.players.find((p) => p.id === 'espn:3')!.positions).toEqual(['G'])
  expect(p1.recentStarts).toEqual({ started: 3, games: 3 })
  expect(p2.recentStarts).toEqual({ started: 1, games: 3 })
  expect(p2.injury).toBe('O')
  // 30 minutes a game but no recent appearances: estimated as a starter.
  expect(data.players.find((p) => p.id === 'espn:3')!.recentStarts).toEqual({ started: 1, games: 1, estimated: true })
  expect(fetchJson.mock.calls.filter(([u]) => u.includes('/roster'))).toHaveLength(6)
})

it('keeps real stats and reports when detailed positions cannot load', async () => {
  const normal = fakeEspn()
  const data = await fetchNbaData(new Date('2026-12-10T18:00Z'), (url) => url.includes('view=players_wl')
    ? Promise.reject(new Error('positions unavailable')) : normal(url))
  expect(data.hasFantasyPositions).toBe(false)
  expect(data.players[0]).toMatchObject({ name: 'P1', positions: ['G'] })
})

it('labels actual starters by their game role and keeps the summary label when the roster has no detail', async () => {
  const athletes = ['F', 'F', 'C', 'G', 'G'].map((abbr, i) => ({
    athlete: { id: i + 1, displayName: `Starter ${i + 1}`, position: { abbreviation: abbr } }, starter: true,
  }))
  const fetchJson = async (url: string) => {
    if (url.endsWith('summary?event=42')) return { boxscore: { players: [
      { team: { id: 15, abbreviation: 'MIL' }, statistics: [{ athletes }] },
    ] } }
    if (!url.endsWith('/events/42/competitions/42/competitors/15/roster')) throw new Error(`unexpected ${url}`)
    return { entries: [1, 2, 3, 5].map((id, i) => ({
      playerId: id, starter: true, position: { $ref: `https://example.test/positions/${[6, 5, 9, 1][i]}?lang=en` },
    })).reverse() }
  }
  const lineup = await fetchBoxLineups('42', fetchJson)
  expect(lineup.MIL.map((s) => s.position)).toEqual(['PF', 'SF', 'C', 'G', 'PG'])
})

it('keeps late tipoffs on their US scoreboard day, including Sunday of the ending NBA week', async () => {
  const normal = fakeEspn()
  const friday = game('f', '2026-12-12T01:00Z', true)
  const sunday = game('s', '2026-12-14T03:00Z', false)
  const data = await fetchNbaData(new Date('2026-12-14T01:00Z'), (url) => {
    const date = new URL(url).searchParams.get('dates')
    if (!date) return normal(url)
    const events = date === '20261211' ? [friday, friday] : date === '20261213' ? [sunday] : []
    return Promise.resolve({ events })
  })
  expect(data.schedule.days[0]).toBe('2026-12-07')
  expect(data.schedule.games.map((day) => day.map((g) => g.tipoff))).toEqual([[], [], [], [], [friday.date], [], [sunday.date]])
})

it('serves the cache within the same week and falls back to it when ESPN fails', async () => {
  const now = new Date(2026, 11, 10, 15)
  const first = await loadNbaData(now, fakeEspn())
  const broken = vi.fn().mockRejectedValue(new Error('offline'))
  expect(await loadNbaData(new Date(2026, 11, 10, 16), broken)).toEqual(first)
  expect(broken).not.toHaveBeenCalled()
  expect(await loadNbaData(new Date(2026, 11, 11, 3), broken)).toEqual(first)
  expect(await loadNbaData(new Date('2026-12-14T04:59:59Z'), broken)).toEqual(first)
  await expect(loadNbaData(new Date('2026-12-14T05:00:00Z'), broken)).rejects.toThrow('offline')
})
