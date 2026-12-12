import { describe, expect, it } from 'vitest'
import { demoSnapshot } from '../../data/demoSnapshot'
import { DEMO_LEAGUES } from '../../data/demo'
import type { LeagueSnapshot, StatLine } from '../../data/fantasy/types'
import { forecastMatchup, mulberry32, sampleGame } from './simulate'
import { NINE_CATS, emptyTotals, isUsualStarter, opponentOf, rosterDepth } from './stats'

const line = (over: Partial<StatLine> = {}): StatLine => ({
  gp: 40, gs: 40, min: 34, pts: 0, reb: 8, ast: 5, stl: 1, blk: 1, tov: 2,
  fg3m: 2, fg3a: 6, fgm: 8, fga: 17, ftm: 4, fta: 5, ...over,
})

function tinySnapshot(todayIndex: number): LeagueSnapshot {
  const week = { days: ['d0', 'd1'], games: [[{ home: 'AAA', away: 'BBB' }], [{ home: 'AAA', away: 'BBB' }]] }
  const strong = line({ reb: 12, ast: 9, tov: 5 })
  const weak = line({ fga: 8, fgm: 3, fg3a: 2, fg3m: 0.5, fta: 2, ftm: 1, reb: 3, ast: 1, stl: 0.2, blk: 0.1, tov: 3 })
  return {
    league: { key: 'l', name: 'L', season: '2025', scoringType: 'head', isFinished: false },
    week: 1,
    categories: NINE_CATS,
    teams: ['a', 'b'].map((key) => ({ key, name: key, manager: key, wins: 0, losses: 0, ties: 0, color: '#fff' })),
    myTeamKey: 'a',
    players: [
      { id: 's', name: 'S', nbaTeam: 'AAA', positions: ['C'], season: strong, last14: strong, owner: 'a' },
      { id: 'w', name: 'W', nbaTeam: 'BBB', positions: ['C'], season: weak, last14: weak, owner: 'b' },
    ],
    matchups: [['a', 'b']],
    current: { a: emptyTotals(), b: { ...emptyTotals(), pts: 50 } },
    schedule: week,
    todayIndex,
    activeSlots: 10,
    history: [],
    nbaTeams: ['AAA', 'BBB'],
    source: 'generated',
    hasLast14: true,
  }
}

describe('sampleGame', () => {
  it('produces internally consistent box scores', () => {
    const rng = mulberry32(1)
    for (let i = 0; i < 500; i++) {
      const g = sampleGame(line(), rng)
      expect(g.pts).toBe(2 * g.fgm + g.fg3m + g.ftm)
      expect(g.fgm).toBeLessThanOrEqual(g.fga)
      expect(g.fg3m).toBeLessThanOrEqual(Math.min(g.fg3a, g.fgm))
      expect(g.ftm).toBeLessThanOrEqual(g.fta)
    }
  })
})

describe('forecastMatchup', () => {
  it('favours the clearly stronger roster when games remain', () => {
    const f = forecastMatchup(tinySnapshot(0), 'a', 'b', 300)
    expect(f.winProb).toBeGreaterThan(0.9)
    expect(f.gamesLeft).toEqual([2, 2])
    expect(f.categories.find((c) => c.cat.id === 'tov')!.winProb).toBeLessThan(0.5)
  })

  it('locks in the current result once the week is over', () => {
    const f = forecastMatchup(tinySnapshot(2), 'a', 'b', 50)
    expect(f.gamesLeft).toEqual([0, 0])
    expect(f.categories.find((c) => c.cat.id === 'pts')!.winProb).toBe(0)
    expect(f.categories.find((c) => c.cat.id === 'reb')!.winProb).toBe(0.5)
    expect(f.currentScore).toEqual([0, 1])
  })
})

describe('rosterDepth', () => {
  it('lists each player once at his primary position, usual starters before higher-minute bench players', () => {
    const player = (name: string, positions: string[], min: number, starts: number, nbaTeam = 'AAA') => {
      const season = line({ min })
      return { id: name, name, nbaTeam, positions, season, last14: season, owner: null, recentStarts: { started: starts, games: 3 } }
    }
    const rows = rosterDepth([
      player('Sixth man', ['SG', 'PG'], 31, 0),
      player('Starter', ['PG', 'SG'], 28, 3),
      player('Backup', ['PG'], 14, 0),
      player('Broad', ['G'], 20, 0),
      player('Other team', ['PG'], 40, 3, 'BBB'),
    ], 'AAA')
    expect(rows.map((r) => [r.position, r.players.map((p) => p.name)])).toEqual([
      ['PG', ['Starter', 'Backup']], ['SG', ['Sixth man']], ['SF', []], ['PF', []], ['C', []], ['G', ['Broad']],
    ])
  })
})

describe('demoSnapshot', () => {
  const now = new Date(2026, 11, 10)
  it('builds a full, repeatable league around my team', () => {
    const snap = demoSnapshot(DEMO_LEAGUES[0], now)
    expect(snap.teams).toHaveLength(12)
    expect(snap.teams.find((t) => t.key === snap.myTeamKey)!.name).toBe('Demo Dunkers')
    for (const t of snap.teams) expect(snap.players.filter((p) => p.owner === t.key)).toHaveLength(13)
    expect(opponentOf(snap, snap.myTeamKey)).toBeTruthy()
    expect(snap.todayIndex).toBe(3)
    for (const team of ['BOS', 'LAL']) {
      expect(snap.players.filter((p) => p.nbaTeam === team && isUsualStarter(p)).length).toBeGreaterThanOrEqual(5)
    }
    for (const day of snap.schedule.games) {
      const playing = day.flatMap((g) => [g.home, g.away])
      expect(new Set(playing).size).toBe(playing.length)
    }
    expect(demoSnapshot({ ...DEMO_LEAGUES[0] }, now).players[0].season).toEqual(snap.players[0].season)
  })
})
