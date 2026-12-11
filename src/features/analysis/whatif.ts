import type { LeagueSnapshot, Totals } from '../../data/fantasy/types'
import { categoryValue, compareCategory, fantasyPoints } from './stats'

export interface Record3 {
  wins: number
  losses: number
  ties: number
}

export interface HeadToHead {
  /** Categories won, lost and tied by the first team (points leagues: one decision). */
  score: Record3
  /** 1 win, 0 loss, 0.5 tie for the first team. */
  result: number
  points?: [number, number]
}

const empty = (): Record3 => ({ wins: 0, losses: 0, ties: 0 })

function add(into: Record3, r: Record3): Record3 {
  into.wins += r.wins
  into.losses += r.losses
  into.ties += r.ties
  return into
}

const decision = (result: number): Record3 =>
  result === 1 ? { wins: 1, losses: 0, ties: 0 } : result === 0 ? { wins: 0, losses: 1, ties: 0 } : { wins: 0, losses: 0, ties: 1 }

export function headToHead(snap: LeagueSnapshot, a: Totals, b: Totals): HeadToHead {
  if (snap.pointWeights) {
    const points: [number, number] = [fantasyPoints(a, snap.pointWeights), fantasyPoints(b, snap.pointWeights)]
    const result = Math.abs(points[0] - points[1]) < 1e-6 ? 0.5 : points[0] > points[1] ? 1 : 0
    return { score: decision(result), result, points }
  }
  const score = empty()
  for (const cat of snap.categories) {
    const r = compareCategory(cat, categoryValue(cat, a), categoryValue(cat, b))
    if (r === 1) score.wins++
    else if (r === 0) score.losses++
    else score.ties++
  }
  const result = score.wins === score.losses ? 0.5 : score.wins > score.losses ? 1 : 0
  return { score, result }
}

export const winPct = (r: Record3) => {
  const n = r.wins + r.losses + r.ties
  return n ? (r.wins + r.ties / 2) / n : 0
}

export const formatRecord = (r: Record3, ties = r.ties > 0) => `${r.wins}-${r.losses}${ties ? `-${r.ties}` : ''}`

/** The standings record Yahoo shows: categories for H2H categories, matchups for H2H points. */
export function standingsRecord(snap: LeagueSnapshot, teamKey: string): Record3 {
  const out = empty()
  for (const week of snap.history) {
    const pair = week.matchups.find((m) => m.includes(teamKey))
    if (!pair) continue
    const opp = pair[0] === teamKey ? pair[1] : pair[0]
    add(out, headToHead(snap, week.totals[teamKey], week.totals[opp]).score)
  }
  return out
}

export interface WhatIfRow {
  opponent: string
  /** The opponent actually faced that week. */
  actual: boolean
  h2h: HeadToHead
}

/** One week: how a team would have done against every other team. */
export function whatIfWeek(snap: LeagueSnapshot, teamKey: string, week: number): WhatIfRow[] {
  const result = snap.history.find((w) => w.week === week)
  if (!result) return []
  const pair = result.matchups.find((m) => m.includes(teamKey))
  const actualOpp = pair && (pair[0] === teamKey ? pair[1] : pair[0])
  return snap.teams
    .filter((t) => t.key !== teamKey)
    .map((t) => ({
      opponent: t.key,
      actual: t.key === actualOpp,
      h2h: headToHead(snap, result.totals[teamKey], result.totals[t.key]),
    }))
}

export interface AllPlay {
  team: string
  /** Matchups won had the team played every other team every week. */
  allPlay: Record3
  /** Matchups actually won. */
  actual: Record3
  /** Per opponent, summed over all weeks. */
  byOpponent: Map<string, { matchups: Record3; categories: Record3 }>
}

export function allPlay(snap: LeagueSnapshot): AllPlay[] {
  return snap.teams.map((t) => {
    const row: AllPlay = { team: t.key, allPlay: empty(), actual: empty(), byOpponent: new Map() }
    for (const week of snap.history) {
      for (const r of whatIfWeek(snap, t.key, week.week)) {
        const m = decision(r.h2h.result)
        add(row.allPlay, m)
        if (r.actual) add(row.actual, m)
        const entry = row.byOpponent.get(r.opponent) ?? { matchups: empty(), categories: empty() }
        add(entry.matchups, m)
        add(entry.categories, r.h2h.score)
        row.byOpponent.set(r.opponent, entry)
      }
    }
    return row
  })
}
