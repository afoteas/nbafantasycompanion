import { z } from 'zod'
import { COURT_POSITIONS } from '../fantasy/nba'
import type { Injury } from '../fantasy/types'
import { injuryStatus } from './parse'

interface LineupPlayer {
  id: string
  name: string
  injury?: Injury
}

export interface LineupSlot {
  position: string
  player?: LineupPlayer
  out?: string
}

const athlete = z.object({ id: z.coerce.string(), displayName: z.string() })
const chartAthlete = athlete.extend({ injuries: z.array(z.object({ status: z.string() })) })
const depthChart = z.object({
  depthchart: z.array(z.object({ positions: z.record(z.string(), z.object({ athletes: z.array(chartAthlete) })) })).min(1),
})

export function parseDepthChart(json: unknown): LineupSlot[] {
  const { positions } = depthChart.parse(json).depthchart[0]
  const slots = COURT_POSITIONS.map((position) => ({
    position,
    ranked: (positions[position.toLowerCase()]?.athletes ?? []).map((p) => {
      const injuries = p.injuries.map((i) => injuryStatus(i.status))
      return { id: `espn:${p.id}`, name: p.displayName, injury: injuries.find((i) => i === 'O') ?? injuries.find(Boolean) }
    }),
  }))
  if (!slots.some((s) => s.ranked.length)) throw new Error('ESPN depth chart has no ranked players.')

  // Fill each depth rank across all positions before promoting a lower-ranked backup.
  const selected = new Map<string, LineupPlayer>()
  const used = new Set<string>()
  for (let rank = 0; slots.some((s) => rank < s.ranked.length); rank++) {
    for (const { position, ranked } of slots) {
      const p = ranked[rank]
      if (!p || p.injury === 'O' || selected.has(position) || used.has(p.id)) continue
      selected.set(position, p)
      used.add(p.id)
    }
  }
  return slots.map(({ position, ranked }) => ({
    position, player: selected.get(position),
    out: ranked[0]?.injury === 'O' ? ranked[0].name : undefined,
  }))
}

const boxScore = z.object({ boxscore: z.object({ players: z.array(z.object({
  team: z.object({ abbreviation: z.string(), id: z.coerce.string().optional() }),
  statistics: z.array(z.object({ athletes: z.array(z.object({
    starter: z.boolean().optional(),
    athlete: athlete.extend({ position: z.object({ abbreviation: z.string() }).optional() }),
  })) })),
})) }) })

export function parseBoxScoreStarters(json: unknown) {
  const teams = boxScore.parse(json).boxscore.players
  return teams.flatMap(({ team, statistics }) => {
    const starters = statistics[0]?.athletes.filter((p) => p.starter)
    if (starters?.length !== 5) return []
    const slots: LineupSlot[] = starters.map(({ athlete: p }) => ({
      position: p.position?.abbreviation ?? '', player: { id: `espn:${p.id}`, name: p.displayName },
    }))
    return [{ team, slots }]
  })
}
