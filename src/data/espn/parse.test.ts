import { describe, expect, it } from 'vitest'
import { parseBoxScoreStarters, parseDepthChart, projectStarters } from './lineups'
import { parseInjuries, parsePlayers, parseRoster, parseScoreboard } from './parse'

const byAthleteFixture = {
  categories: [
    { name: 'general', names: ['gamesPlayed', 'avgMinutes', 'avgRebounds'] },
    { name: 'offensive', names: ['avgPoints', 'avgFieldGoalsMade', 'avgFieldGoalsAttempted', 'avgThreePointFieldGoalsMade', 'avgThreePointFieldGoalsAttempted', 'avgFreeThrowsMade', 'avgFreeThrowsAttempted', 'avgAssists', 'avgTurnovers'] },
    { name: 'defensive', names: ['avgSteals', 'avgBlocks'] },
  ],
  athletes: [
    {
      athlete: { id: 3112335, displayName: 'Nikola Jokic', teamShortName: 'DEN', position: { abbreviation: 'C' } },
      categories: [
        { name: 'general', values: [22, 36.6, 12.1] },
        { name: 'offensive', values: [29.5, 11, 19, 1.8, 4.6, 5.7, 7, 9.8, 3.1] },
        { name: 'defensive', values: [1.5, 0.8] },
      ],
    },
    { athlete: { id: 1, displayName: 'Did Not Play', teamShortName: 'BOS' }, categories: [{ name: 'general', values: [0, 0, 0] }] },
    { athlete: { id: 2, displayName: 'Free Agent' }, categories: [{ name: 'general', values: [3, 10, 1] }] },
  ],
}

describe('ESPN parsers', () => {
  const entry = (id: string, ...statuses: string[]) => ({ id, displayName: id, injuries: statuses.map((status) => ({ status })) })

  it('uses the ranked backups at each injured position, reserving starters and never selecting someone twice', () => {
    const positions = {
      pg: { athletes: [entry('Rollins', 'Day-To-Day'), entry('Burries')] },
      sg: { athletes: [entry('Herro')] },
      sf: { athletes: [entry('Jaquez')] },
      pf: { athletes: [entry('Kuzma', 'Out'), entry('Ware'), entry('Dieng')] },
      c: { athletes: [entry('Ware'), entry('Turner', 'Out')] },
    }
    const project = () => projectStarters(parseDepthChart({ depthchart: [{ positions }] }))
    expect(project().map((s) => [s.position, s.player?.name, s.out])).toEqual([
      ['PG', 'Rollins', undefined], ['SG', 'Herro', undefined], ['SF', 'Jaquez', undefined],
      ['PF', 'Dieng', 'Kuzma'], ['C', 'Ware', undefined],
    ])
    positions.c.athletes = [entry('Turner', 'Out'), entry('Ware'), entry('Dieng')]
    positions.pf.athletes = [entry('Kuzma', 'Out'), entry('Dieng')]
    expect(project()[4]).toMatchObject({ player: { name: 'Ware' }, out: 'Turner' })
    positions.c.athletes = [entry('Turner', 'Out'), entry('Sims', 'Suspension'), entry('Dieng')]
    expect(project()[4]).toEqual({ position: 'C', player: undefined, out: 'Turner' })
  })

  it('keeps every ranked player of the depth chart in ESPN order, including injured ones', () => {
    const chart = parseDepthChart({ depthchart: [{ positions: {
      pf: { athletes: [entry('Kuzma', 'Out'), entry('Ware'), entry('Dieng'), entry('Portis')] },
      c: { athletes: [entry('Ware'), entry('Turner', 'Day-To-Day')] },
    } }] })
    expect(chart.map((r) => [r.position, r.players.map((p) => `${p.name}${p.injury ? `:${p.injury}` : ''}`)])).toEqual([
      ['PG', []], ['SG', []], ['SF', []], ['PF', ['Kuzma:O', 'Ware', 'Dieng', 'Portis']], ['C', ['Ware', 'Turner:GTD']],
    ])
    expect(() => parseDepthChart({ depthchart: [{ positions: {} }] })).toThrow('no ranked players')
  })

  it('uses the five recorded starters for a finished game, not a bench player or an incomplete lineup', () => {
    const athletes = ['Ware', 'Kuzma', 'Herro', 'Jaquez', 'Rollins', 'Burries'].map((name, i) => ({
      athlete: entry(name), starter: i < 5,
    }))
    const result = parseBoxScoreStarters({ boxscore: { players: [
      { team: { abbreviation: 'MIL' }, statistics: [{ athletes }] },
      { team: { abbreviation: 'TOR' }, statistics: [{ athletes: [] }] },
    ] } })
    expect(result.map((t) => t.team.abbreviation)).toEqual(['MIL'])
    expect(result[0].slots.map((s) => s.player?.name)).toEqual(['Ware', 'Kuzma', 'Herro', 'Jaquez', 'Rollins'])
  })

  it('maps per-game season stats and skips players without games or team', () => {
    const [p, ...rest] = parsePlayers(byAthleteFixture)
    expect(rest).toHaveLength(0)
    expect(p).toMatchObject({ id: 'espn:3112335', name: 'Nikola Jokic', nbaTeam: 'DEN', positions: ['C'], owner: null })
    expect(p.season).toMatchObject({ gp: 22, min: 36.6, pts: 29.5, reb: 12.1, ast: 9.8, stl: 1.5, blk: 0.8, tov: 3.1, fgm: 11, fga: 19, fg3m: 1.8, ftm: 5.7, fta: 7 })
  })

  it('reads home, away and final status from a scoreboard', () => {
    const final = {
      id: '401', date: '2026-12-11T00:00Z', status: { type: { name: 'STATUS_FINAL', completed: true } },
      competitions: [{ competitors: [
        { homeAway: 'home', team: { id: '30', abbreviation: 'CHA' } },
        { homeAway: 'away', team: { id: '18', abbreviation: 'NY' } },
      ] }],
    }
    const games = parseScoreboard({ events: [final, { id: 'broken' }, { ...final, date: 'TBD' },
      ...['STATUS_POSTPONED', 'STATUS_CANCELED'].map((name) => ({ ...final, status: { type: { name } } })),
    ] })
    expect(games).toEqual([{ id: '401', date: '2026-12-11T00:00Z', final: true, home: { abbr: 'CHA', id: '30' }, away: { abbr: 'NY', id: '18' } }])
  })

  it('reads starters and injury statuses', () => {
    expect(parseRoster({ entries: [{ playerId: 4433249, starter: true }, { playerId: 7 }, { playerId: 8, didNotPlay: true }] }))
      .toEqual([
        { playerId: '4433249', starter: true, played: true },
        { playerId: '7', starter: false, played: true },
        { playerId: '8', starter: false, played: false },
      ])
    const injuries = parseInjuries({ injuries: [{ injuries: [
      { status: 'Out', athlete: { displayName: 'A B', team: { abbreviation: 'ATL' } } },
      { status: 'Day-To-Day', athlete: { displayName: 'C D', team: { abbreviation: 'ATL' } } },
    ] }] })
    expect([...injuries]).toEqual([['ATL|a b', 'O'], ['ATL|c d', 'GTD']])
  })
})
