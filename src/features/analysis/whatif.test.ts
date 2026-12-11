import { describe, expect, it } from 'vitest'
import { DEMO_LEAGUES } from '../../data/demo'
import { demoSnapshot, roundRobin } from '../../data/demoSnapshot'
import type { LeagueSnapshot, Totals } from '../../data/fantasy/types'
import { DEFAULT_POINT_WEIGHTS, NINE_CATS, emptyTotals } from './stats'
import { allPlay, headToHead, standingsRecord, whatIfWeek } from './whatif'

const t = (over: Partial<Totals>): Totals => ({ ...emptyTotals(), fga: 10, fgm: 5, fta: 10, ftm: 8, ...over })

function league(totals: Record<string, Totals>, matchups: [string, string][], points = false): LeagueSnapshot {
  const keys = Object.keys(totals)
  return {
    league: { key: 'l', name: 'L', season: '2025', scoringType: points ? 'headpoint' : 'head', isFinished: false },
    week: 2,
    categories: NINE_CATS,
    pointWeights: points ? DEFAULT_POINT_WEIGHTS : undefined,
    teams: keys.map((key) => ({ key, name: key, manager: key, wins: 0, losses: 0, ties: 0, color: '#fff' })),
    myTeamKey: keys[0],
    players: [],
    matchups: [],
    current: {},
    schedule: { days: [], games: [] },
    todayIndex: 0,
    activeSlots: 10,
    history: [{ week: 1, matchups, totals }],
    nbaTeams: [],
    source: 'generated',
    hasLast14: true,
  }
}

describe('what-if', () => {
  // a beats b on PTS/REB/AST, loses STL/BLK, wins TO (fewer), ties the rest.
  const a = t({ pts: 100, reb: 40, ast: 20, stl: 5, blk: 2, tov: 10 })
  const b = t({ pts: 90, reb: 30, ast: 10, stl: 8, blk: 6, tov: 12 })
  const c = t({ pts: 120, reb: 50, ast: 30, stl: 9, blk: 7, tov: 5, fgm: 6, ftm: 9, fg3m: 5 })

  it('scores categories, with turnovers lowest-is-best', () => {
    const snap = league({ a, b, c }, [['a', 'b']])
    expect(headToHead(snap, a, b)).toMatchObject({ score: { wins: 4, losses: 2, ties: 3 }, result: 1 })
    expect(headToHead(snap, a, c).result).toBe(0)
  })

  it('shows every opponent for a week and marks the real one', () => {
    const snap = league({ a, b, c }, [['a', 'b']])
    const rows = whatIfWeek(snap, 'a', 1)
    expect(rows.map((r) => [r.opponent, r.actual, r.h2h.result])).toEqual([['b', true, 1], ['c', false, 0]])
    const [row] = allPlay(snap)
    expect(row.allPlay).toEqual({ wins: 1, losses: 1, ties: 0 })
    expect(row.actual).toEqual({ wins: 1, losses: 0, ties: 0 })
    expect(standingsRecord(snap, 'a')).toEqual({ wins: 4, losses: 2, ties: 3 })
  })

  it('uses fantasy points in points leagues', () => {
    const snap = league({ a, b }, [['a', 'b']], true)
    const h = headToHead(snap, a, b)
    expect(h.points![0]).toBeCloseTo(100 + 40 * 1.2 + 20 * 1.5 + 5 * 3 + 2 * 3 - 10)
    expect(h.result).toBe(1)
  })
})

describe('demo league history', () => {
  it('gives everyone a different opponent each week', () => {
    const keys = Array.from({ length: 12 }, (_, i) => `t${i}`)
    const seen = new Set<string>()
    for (let w = 1; w <= 11; w++) {
      const pairs = roundRobin(keys, w)
      expect(new Set(pairs.flat()).size).toBe(12)
      for (const [x, y] of pairs) seen.add([x, y].sort().join())
    }
    expect(seen.size).toBe(66)
  })

  it('derives standings from the simulated weeks', () => {
    const snap = demoSnapshot(DEMO_LEAGUES[0], new Date(2026, 11, 10))
    expect(snap.history).toHaveLength(snap.week - 1)
    for (const team of snap.teams) {
      expect(team.wins + team.losses + team.ties).toBe(snap.history.length * 9)
      expect({ wins: team.wins, losses: team.losses, ties: team.ties }).toEqual(standingsRecord(snap, team.key))
    }
  })
})
