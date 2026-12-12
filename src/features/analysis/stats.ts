import type { DepthRow } from '../../data/espn/lineups'
import { COURT_POSITIONS, isCourtPosition } from '../../data/fantasy/nba'
import {
  COUNT_KEYS,
  type Category,
  type CountKey,
  type LeagueSnapshot,
  type NbaGame,
  type Player,
  type StatLine,
  type Totals,
} from '../../data/fantasy/types'

export const NINE_CATS: Category[] = [
  { id: 'fgp', label: 'FG%', ratio: ['fgm', 'fga'] },
  { id: 'ftp', label: 'FT%', ratio: ['ftm', 'fta'] },
  { id: 'fg3m', label: '3PM', stat: 'fg3m' },
  { id: 'pts', label: 'PTS', stat: 'pts' },
  { id: 'reb', label: 'REB', stat: 'reb' },
  { id: 'ast', label: 'AST', stat: 'ast' },
  { id: 'stl', label: 'STL', stat: 'stl' },
  { id: 'blk', label: 'BLK', stat: 'blk' },
  { id: 'tov', label: 'TO', stat: 'tov', lowerIsBetter: true },
]

/** Yahoo's default head-to-head points scoring. */
export const DEFAULT_POINT_WEIGHTS: Partial<Record<CountKey, number>> = {
  pts: 1, reb: 1.2, ast: 1.5, stl: 3, blk: 3, tov: -1,
}

export const emptyTotals = (): Totals =>
  Object.fromEntries(COUNT_KEYS.map((k) => [k, 0])) as Totals

export function addTotals(into: Totals, line: Totals, times = 1): Totals {
  for (const k of COUNT_KEYS) into[k] += line[k] * times
  return into
}

export function categoryValue(cat: Category, t: Totals): number {
  if (cat.ratio) {
    const [made, att] = cat.ratio
    return t[att] > 0 ? t[made] / t[att] : 0
  }
  return t[cat.stat!]
}

export function formatCategory(cat: Category, value: number): string {
  if (cat.ratio) return value.toFixed(3).replace(/^0/, '')
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

/** 1 when a wins, 0 when b wins, 0.5 on a tie. */
export function compareCategory(cat: Category, a: number, b: number): number {
  const eps = cat.ratio ? 1e-9 : 1e-6
  if (Math.abs(a - b) < eps) return 0.5
  return (a > b) !== Boolean(cat.lowerIsBetter) ? 1 : 0
}

export function fantasyPoints(t: Totals, weights: Partial<Record<CountKey, number>>): number {
  let sum = 0
  for (const [k, w] of Object.entries(weights)) sum += t[k as CountKey] * (w ?? 0)
  return sum
}

export const isPlayable = (p: Player) => p.injury !== 'O' && p.injury !== 'INJ'

/** Share of games started: recent box scores when known, otherwise the season. */
export function startShare(p: Player): number {
  if (p.recentStarts) return p.recentStarts.games > 0 ? p.recentStarts.started / p.recentStarts.games : 0
  return p.season.gp > 0 ? p.season.gs / p.season.gp : 0
}

export const isUsualStarter = (p: Player) => startShare(p) >= 0.5

export function startsLabel(p: Player): string {
  if (p.recentStarts?.estimated) return `No recent games; estimated from ${p.season.min.toFixed(1)} minutes a game`
  if (p.recentStarts) return `Started ${p.recentStarts.started} of his last ${p.recentStarts.games} games played`
  return `Started ${p.season.gs} of ${p.season.gp} games`
}

export function gameFor(team: string, games: NbaGame[]): NbaGame | undefined {
  return games.find((g) => g.home === team || g.away === team)
}

export function opponentLabel(team: string, game: NbaGame): string {
  return game.home === team ? `v${game.away}` : `@${game.home}`
}

export interface Derived {
  tsPct: number
  efgPct: number
  astTo: number
  stocks: number
  usage36: number
  threeRate: number
  ftRate: number
}

export function derivedStats(s: StatLine): Derived {
  const tsa = s.fga + 0.44 * s.fta
  return {
    tsPct: tsa > 0 ? s.pts / (2 * tsa) : 0,
    efgPct: s.fga > 0 ? (s.fgm + 0.5 * s.fg3m) / s.fga : 0,
    astTo: s.tov > 0 ? s.ast / s.tov : s.ast,
    stocks: s.stl + s.blk,
    usage36: s.min > 0 ? ((s.fga + 0.44 * s.fta + s.tov) * 36) / s.min : 0,
    threeRate: s.fga > 0 ? s.fg3a / s.fga : 0,
    ftRate: s.fga > 0 ? s.fta / s.fga : 0,
  }
}

export function per36(s: StatLine): StatLine {
  const f = s.min > 0 ? 36 / s.min : 0
  const out = { ...s, min: 36 }
  for (const k of COUNT_KEYS) out[k] = s[k] * f
  return out
}

/** Season totals of every player combined, so ratios from derivedStats() are league-wide averages. */
export function leagueTotals(players: Player[]): StatLine {
  const out: StatLine = { ...emptyTotals(), gp: 0, gs: 0, min: 0 }
  for (const { season: s } of players) {
    for (const k of COUNT_KEYS) out[k] += s[k] * s.gp
    out.min += s.min * s.gp
    out.gp += s.gp
  }
  return out
}

export type PlayerValues = Map<string, { total: number; byCat: Partial<Record<string, number>> }>

/**
 * Category z-scores against the fantasy-relevant player pool. Percentages are weighted by
 * attempts, so a 90% shooter on two attempts counts less than on eight.
 */
export function playerValues(
  players: Player[],
  categories: Category[],
  window: 'season' | 'last14' = 'season',
  poolSize = 156,
): PlayerValues {
  const pool = [...players].sort((a, b) => b[window].min - a[window].min).slice(0, poolSize)
  const impact = (cat: Category, s: StatLine, avgPct: number) => {
    if (!cat.ratio) return s[cat.stat!]
    const [made, att] = cat.ratio
    return s[made] - avgPct * s[att]
  }
  const stats = categories.map((cat) => {
    const made = cat.ratio ? pool.reduce((n, p) => n + p[window][cat.ratio![0]], 0) : 0
    const att = cat.ratio ? pool.reduce((n, p) => n + p[window][cat.ratio![1]], 0) : 0
    const avgPct = att > 0 ? made / att : 0
    const values = pool.map((p) => impact(cat, p[window], avgPct))
    const mean = values.reduce((a, b) => a + b, 0) / values.length
    const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length) || 1
    return { cat, avgPct, mean, sd }
  })
  const out: PlayerValues = new Map()
  for (const p of players) {
    const byCat: Record<string, number> = {}
    let total = 0
    for (const { cat, avgPct, mean, sd } of stats) {
      const z = ((impact(cat, p[window], avgPct) - mean) / sd) * (cat.lowerIsBetter ? -1 : 1)
      byCat[cat.id] = z
      total += z
    }
    out.set(p.id, { total, byCat })
  }
  return out
}

/** Season per-game strength of each fantasy roster (healthy players only). */
export function teamStrength(snap: LeagueSnapshot): Map<string, Totals> {
  const out = new Map(snap.teams.map((t) => [t.key, emptyTotals()]))
  for (const p of snap.players) {
    if (p.owner && isPlayable(p)) addTotals(out.get(p.owner)!, p.season)
  }
  return out
}

export function rankTeams(snap: LeagueSnapshot): Map<string, Partial<Record<string, number>>> {
  const strength = teamStrength(snap)
  const ranks = new Map<string, Partial<Record<string, number>>>(snap.teams.map((t) => [t.key, {}]))
  for (const cat of snap.categories) {
    const sorted = [...strength.entries()].sort((a, b) => {
      const diff = categoryValue(cat, b[1]) - categoryValue(cat, a[1])
      return cat.lowerIsBetter ? -diff : diff
    })
    sorted.forEach(([key], i) => { ranks.get(key)![cat.id] = i + 1 })
  }
  return ranks
}

export function opponentOf(snap: LeagueSnapshot, teamKey: string): string | undefined {
  const pair = snap.matchups.find(([a, b]) => a === teamKey || b === teamKey)
  return pair && (pair[0] === teamKey ? pair[1] : pair[0])
}

/** The five players who start most often (minutes break ties). */
export function usualStarters(players: Player[], team: string): Player[] {
  return players
    .filter((p) => p.nbaTeam === team && (!p.recentStarts || (!p.recentStarts.estimated && p.recentStarts.started > 0)))
    .sort((a, b) => startShare(b) - startShare(a) || b.season.min - a.season.min)
    .slice(0, 5)
}

/**
 * A depth chart built from the roster when ESPN's is unavailable: each player is listed once, at his
 * primary position, usual starters first and then by minutes. Broad labels such as G stay separate.
 */
export function rosterDepth(players: Player[], team: string): DepthRow<Player>[] {
  const rows = new Map<string, Player[]>(COURT_POSITIONS.map((p) => [p, []]))
  const roster = players
    .filter((p) => p.nbaTeam === team)
    .sort((a, b) => Number(isUsualStarter(b)) - Number(isUsualStarter(a)) || b.season.min - a.season.min)
  for (const p of roster) {
    const position = p.positions.find(isCourtPosition) ?? p.positions[0] ?? '—'
    rows.set(position, [...(rows.get(position) ?? []), p])
  }
  return [...rows].map(([position, list]) => ({ position, players: list }))
}
