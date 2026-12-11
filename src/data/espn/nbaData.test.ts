import { beforeEach, expect, it, vi } from 'vitest'
import { fetchNbaData, loadNbaData } from './nbaData'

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
const game = (id: string, final: boolean) => ({
  id, date: '2026-12-10T00:00Z', status: { type: { completed: final } },
  competitions: [{ competitors: [
    { homeAway: 'home', team: { id: '1', abbreviation: 'AAA' } },
    { homeAway: 'away', team: { id: '2', abbreviation: 'BBB' } },
  ] }],
})

function fakeEspn() {
  return vi.fn(async (url: string) => {
    if (url.includes('byathlete')) return players
    if (url.includes('/injuries')) return { injuries: [{ injuries: [{ status: 'Out', athlete: { displayName: 'P2', team: { abbreviation: 'AAA' } } }] }] }
    const date = url.match(/dates=(\d{8})/)?.[1]
    if (date) {
      // A game every day; today's (Thursday 10th) is still scheduled.
      return { events: [game(`g${date}`, date !== '20261210')] }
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

it('combines stats, schedule, injuries and recent starters', async () => {
  const fetchJson = fakeEspn()
  const data = await fetchNbaData(new Date(2026, 11, 10, 15), fetchJson)
  expect(data.teams).toEqual(['AAA', 'BBB'])
  expect(data.schedule.days[0]).toBe('2026-12-07')
  expect(data.schedule.games[3]).toEqual([{ home: 'AAA', away: 'BBB' }])
  const p1 = data.players.find((p) => p.id === 'espn:1')!
  const p2 = data.players.find((p) => p.id === 'espn:2')!
  expect(p1.recentStarts).toEqual({ started: 3, games: 3 })
  expect(p2.recentStarts).toEqual({ started: 1, games: 3 })
  expect(p2.injury).toBe('O')
  // 30 minutes a game but no recent appearances: estimated as a starter.
  expect(data.players.find((p) => p.id === 'espn:3')!.recentStarts).toEqual({ started: 1, games: 1, estimated: true })
  expect(fetchJson.mock.calls.filter(([u]) => u.includes('/roster'))).toHaveLength(6)
})

it('serves the cache within the same week and falls back to it when ESPN fails', async () => {
  const now = new Date(2026, 11, 10, 15)
  const first = await loadNbaData(now, fakeEspn())
  const broken = vi.fn().mockRejectedValue(new Error('offline'))
  expect(await loadNbaData(new Date(2026, 11, 10, 16), broken)).toEqual(first)
  expect(broken).not.toHaveBeenCalled()
  expect(await loadNbaData(new Date(2026, 11, 11, 3), broken)).toEqual(first)
  await expect(loadNbaData(new Date(2026, 11, 14), broken)).rejects.toThrow('offline')
})
