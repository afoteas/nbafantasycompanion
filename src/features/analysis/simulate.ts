import type { Category, LeagueSnapshot, Player, StatLine, Totals } from '../../data/fantasy/types'
import {
  addTotals,
  categoryValue,
  compareCategory,
  emptyTotals,
  fantasyPoints,
  gameFor,
  isPlayable,
  playerValues,
} from './stats'

export type Rng = () => number

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function poisson(lambda: number, rng: Rng): number {
  if (lambda <= 0) return 0
  if (lambda > 40) {
    const z = Math.sqrt(-2 * Math.log(rng() || 1e-12)) * Math.cos(2 * Math.PI * rng())
    return Math.max(0, Math.round(lambda + z * Math.sqrt(lambda)))
  }
  const limit = Math.exp(-lambda)
  let k = 0
  let p = rng()
  while (p > limit) {
    k++
    p *= rng()
  }
  return k
}

export function binomial(n: number, p: number, rng: Rng): number {
  let k = 0
  for (let i = 0; i < n; i++) if (rng() < p) k++
  return k
}

/** One plausible box score for a player with these per-game averages. */
export function sampleGame(s: StatLine, rng: Rng): Totals {
  const fga = poisson(s.fga, rng)
  const fgm = binomial(fga, s.fga > 0 ? s.fgm / s.fga : 0, rng)
  const fg3a = Math.min(fga, poisson(s.fg3a, rng))
  const fg3m = Math.min(fgm, binomial(fg3a, s.fg3a > 0 ? s.fg3m / s.fg3a : 0, rng))
  const fta = poisson(s.fta, rng)
  const ftm = binomial(fta, s.fta > 0 ? s.ftm / s.fta : 0, rng)
  return {
    fga, fgm, fg3a, fg3m, fta, ftm,
    pts: 2 * fgm + fg3m + ftm,
    reb: poisson(s.reb, rng),
    ast: poisson(s.ast, rng),
    stl: poisson(s.stl, rng),
    blk: poisson(s.blk, rng),
    tov: poisson(s.tov, rng),
  }
}

/** Expected box score for a game (no randomness). */
export const expectedGame = (s: StatLine): Totals => addTotals(emptyTotals(), s)

export type Ranking = (p: Player) => number

export function defaultRanking(snap: LeagueSnapshot): Ranking {
  if (snap.pointWeights) {
    const w = snap.pointWeights
    return (p) => fantasyPoints(p.season, w)
  }
  const values = playerValues(snap.players, snap.categories)
  return (p) => values.get(p.id)?.total ?? 0
}

/** Players a manager would start on a day: healthy, scheduled, best first, capped by active slots. */
export function activeOnDay(snap: LeagueSnapshot, teamKey: string, day: number, rank: Ranking): Player[] {
  const games = snap.schedule.games[day] ?? []
  return snap.players
    .filter((p) => p.owner === teamKey && isPlayable(p) && gameFor(p.nbaTeam, games))
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, snap.activeSlots)
}

export function remainingDays(snap: LeagueSnapshot): number[] {
  return snap.schedule.days.map((_, i) => i).filter((i) => i >= snap.todayIndex)
}

export function gamesLeft(snap: LeagueSnapshot, teamKey: string, rank: Ranking): number {
  return remainingDays(snap).reduce((n, d) => n + activeOnDay(snap, teamKey, d, rank).length, 0)
}

export function playDays(
  snap: LeagueSnapshot,
  teamKey: string,
  days: number[],
  rank: Ranking,
  rng?: Rng,
): Totals {
  const out = emptyTotals()
  for (const d of days) {
    for (const p of activeOnDay(snap, teamKey, d, rank)) {
      addTotals(out, rng ? sampleGame(p.season, rng) : expectedGame(p.season))
    }
  }
  return out
}

export interface CategoryForecast {
  cat: Category
  current: [number, number]
  projected: [number, number]
  /** Probability the first team wins the category (ties count half). */
  winProb: number
}

export interface MatchupForecast {
  teams: [string, string]
  categories: CategoryForecast[]
  winProb: number
  /** Expected categories won by each side at the end of the week. */
  projectedScore: [number, number]
  currentScore: [number, number]
  gamesLeft: [number, number]
  points?: { current: [number, number]; projected: [number, number] }
}

export function forecastMatchup(
  snap: LeagueSnapshot,
  a: string,
  b: string,
  sims = 600,
  seed = 7,
): MatchupForecast {
  const rank = defaultRanking(snap)
  const days = remainingDays(snap)
  const rng = mulberry32(seed)
  const base: [Totals, Totals] = [snap.current[a] ?? emptyTotals(), snap.current[b] ?? emptyTotals()]
  const cats = snap.categories
  const catWins = cats.map(() => 0)
  const sums: [Totals, Totals] = [emptyTotals(), emptyTotals()]
  let matchWins = 0

  // Lineups do not depend on the dice, so pick them once.
  const lineups = [a, b].map((key) => days.flatMap((d) => activeOnDay(snap, key, d, rank)))
  for (let i = 0; i < sims; i++) {
    const finals = lineups.map((games, side) => {
      const t = addTotals(emptyTotals(), base[side])
      for (const p of games) addTotals(t, sampleGame(p.season, rng))
      return t
    }) as [Totals, Totals]
    addTotals(sums[0], finals[0])
    addTotals(sums[1], finals[1])
    if (snap.pointWeights) {
      const diff = fantasyPoints(finals[0], snap.pointWeights) - fantasyPoints(finals[1], snap.pointWeights)
      matchWins += diff > 0 ? 1 : diff === 0 ? 0.5 : 0
      continue
    }
    let score = 0
    cats.forEach((cat, c) => {
      const r = compareCategory(cat, categoryValue(cat, finals[0]), categoryValue(cat, finals[1]))
      catWins[c] += r
      score += r - 0.5
    })
    matchWins += score > 0 ? 1 : score === 0 ? 0.5 : 0
  }

  const categories = cats.map((cat, c) => ({
    cat,
    current: [categoryValue(cat, base[0]), categoryValue(cat, base[1])] as [number, number],
    projected: [categoryValue(cat, sums[0]) / (cat.ratio ? 1 : sims), categoryValue(cat, sums[1]) / (cat.ratio ? 1 : sims)] as [number, number],
    winProb: catWins[c] / sims,
  }))
  const currentScore: [number, number] = [0, 0]
  for (const f of categories) {
    const r = compareCategory(f.cat, f.current[0], f.current[1])
    if (r === 1) currentScore[0]++
    else if (r === 0) currentScore[1]++
  }
  const won = categories.reduce((n, f) => n + f.winProb, 0)
  const forecast: MatchupForecast = {
    teams: [a, b],
    categories,
    winProb: matchWins / sims,
    projectedScore: [won, cats.length - won],
    currentScore,
    gamesLeft: [gamesLeft(snap, a, rank), gamesLeft(snap, b, rank)],
  }
  if (snap.pointWeights) {
    const w = snap.pointWeights
    forecast.points = {
      current: [fantasyPoints(base[0], w), fantasyPoints(base[1], w)],
      projected: [fantasyPoints(sums[0], w) / sims, fantasyPoints(sums[1], w) / sims],
    }
  }
  return forecast
}

const scoreboards = new WeakMap<LeagueSnapshot, MatchupForecast[]>()

/** Quick forecasts for every matchup in the league, cached per snapshot. */
export function scoreboard(snap: LeagueSnapshot): MatchupForecast[] {
  let out = scoreboards.get(snap)
  if (!out) {
    out = snap.matchups.map(([a, b]) => forecastMatchup(snap, a, b, 200, 11))
    scoreboards.set(snap, out)
  }
  return out
}
