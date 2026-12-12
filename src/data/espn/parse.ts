import { z } from 'zod'
import { COURT_POSITIONS, isCourtPosition, type CourtPosition } from '../fantasy/nba'
import type { Injury, Player, StatLine } from '../fantasy/types'

const category = z.object({ name: z.string(), names: z.array(z.string()).optional(), values: z.array(z.number()) })
const athleteRow = z.object({
  athlete: z.object({
    id: z.coerce.string(),
    displayName: z.string(),
    teamShortName: z.string().optional(),
    position: z.object({ abbreviation: z.string() }).partial().optional(),
  }),
  categories: z.array(category),
})
const byAthlete = z.object({
  categories: z.array(z.object({ name: z.string(), names: z.array(z.string()) })),
  athletes: z.array(z.unknown()),
})

/** ESPN Fantasy numbers primary positions from 1, but eligible lineup slots from 0. */
export function parseFantasyPositions(json: unknown): Map<string, CourtPosition[]> {
  const rows = z.array(z.object({
    id: z.number(), defaultPositionId: z.number().int(), eligibleSlots: z.array(z.number().int()).nullish(),
  })).parse(json)
  const result = new Map<string, CourtPosition[]>()
  for (const row of rows) {
    const positions = [COURT_POSITIONS[row.defaultPositionId - 1], ...(row.eligibleSlots ?? []).map((s) => COURT_POSITIONS[s])]
    const specific = [...new Set(positions.filter(isCourtPosition))]
    if (specific.length) result.set(`espn:${row.id}`, specific)
  }
  if (!result.size) throw new Error('ESPN Fantasy did not return player positions.')
  return result
}

/** Season per-game lines for every NBA player who has played (statistics/byathlete). */
export function parsePlayers(json: unknown): Player[] {
  const doc = byAthlete.parse(json)
  const names = new Map(doc.categories.map((c) => [c.name, c.names]))
  const players: Player[] = []
  for (const raw of doc.athletes) {
    const row = athleteRow.safeParse(raw)
    if (!row.success || !row.data.athlete.teamShortName) continue
    const stat: Record<string, number> = {}
    for (const c of row.data.categories) {
      const keys = c.names ?? names.get(c.name) ?? []
      keys.forEach((k, i) => { stat[k] ??= c.values[i] ?? 0 })
    }
    const gp = stat.gamesPlayed ?? 0
    if (gp <= 0) continue
    const season: StatLine = {
      gp,
      gs: 0,
      min: stat.avgMinutes ?? 0,
      pts: stat.avgPoints ?? 0,
      reb: stat.avgRebounds ?? 0,
      ast: stat.avgAssists ?? 0,
      stl: stat.avgSteals ?? 0,
      blk: stat.avgBlocks ?? 0,
      tov: stat.avgTurnovers ?? 0,
      fgm: stat.avgFieldGoalsMade ?? 0,
      fga: stat.avgFieldGoalsAttempted ?? 0,
      fg3m: stat.avgThreePointFieldGoalsMade ?? 0,
      fg3a: stat.avgThreePointFieldGoalsAttempted ?? 0,
      ftm: stat.avgFreeThrowsMade ?? 0,
      fta: stat.avgFreeThrowsAttempted ?? 0,
    }
    const pos = row.data.athlete.position?.abbreviation
    players.push({
      id: `espn:${row.data.athlete.id}`,
      name: row.data.athlete.displayName,
      nbaTeam: row.data.athlete.teamShortName,
      positions: pos ? [pos] : [],
      season,
      last14: season,
      owner: null,
    })
  }
  return players
}

export interface EspnGame {
  id: string
  date: string
  final: boolean
  home: { abbr: string; id: string }
  away: { abbr: string; id: string }
}

const competitor = z.object({
  homeAway: z.enum(['home', 'away']),
  team: z.object({ id: z.coerce.string(), abbreviation: z.string() }),
})
const event = z.object({
  id: z.coerce.string(),
  date: z.union([z.iso.datetime({ offset: true, precision: -1 }), z.iso.datetime({ offset: true })]),
  status: z.object({ type: z.object({ completed: z.boolean().optional(), name: z.string().optional() }) }),
  competitions: z.array(z.object({ competitors: z.array(competitor) })).min(1),
})

/** Games from one day's scoreboard. */
export function parseScoreboard(json: unknown): EspnGame[] {
  const events = z.object({ events: z.array(z.unknown()).default([]) }).parse(json).events
  const games: EspnGame[] = []
  for (const raw of events) {
    const e = event.safeParse(raw)
    if (!e.success) continue
    if (['STATUS_POSTPONED', 'STATUS_CANCELED', 'STATUS_CANCELLED'].includes(e.data.status.type.name ?? '')) continue
    const side = (s: 'home' | 'away') => e.data.competitions[0].competitors.find((c) => c.homeAway === s)?.team
    const home = side('home')
    const away = side('away')
    if (!home || !away) continue
    games.push({
      id: e.data.id,
      date: e.data.date,
      final: e.data.status.type.completed ?? e.data.status.type.name === 'STATUS_FINAL',
      home: { abbr: home.abbreviation, id: home.id },
      away: { abbr: away.abbreviation, id: away.id },
    })
  }
  return games
}

// The core NBA position IDs are distinct from ESPN Fantasy's lineup slot IDs.
const gamePositions: Partial<Record<string, CourtPosition>> = { '1': 'PG', '2': 'SG', '5': 'SF', '6': 'PF', '9': 'C' }

/** Who started one team's game and at which position (core API competitor roster). */
export function parseRoster(json: unknown) {
  const doc = z.object({
    entries: z.array(z.object({
      playerId: z.coerce.string(),
      starter: z.boolean().default(false),
      didNotPlay: z.boolean().default(false),
      position: z.object({ $ref: z.string().optional(), abbreviation: z.string().optional() }).nullish(),
    }).transform(({ playerId, starter, didNotPlay, position }) => ({
      playerId, starter, played: starter || !didNotPlay,
      position: isCourtPosition(position?.abbreviation) ? position.abbreviation
        : gamePositions[position?.$ref?.match(/\/positions\/(\d+)(?:[/?#]|$)/)?.[1] ?? ''],
    }))).default([]),
  }).parse(json)
  return doc.entries
}

const injuryDoc = z.object({
  injuries: z.array(z.object({
    injuries: z.array(z.object({
      status: z.string().optional(),
      athlete: z.object({
        displayName: z.string(),
        team: z.object({ abbreviation: z.string() }).partial().optional(),
      }),
    })).default([]),
  })).default([]),
})

export const injuryKey = (team: string, name: string) => `${team}|${name.toLowerCase()}`

export function injuryStatus(status: string): Injury | undefined {
  switch (status.toLowerCase()) {
    case 'out': case 'suspension': case 'suspended': case 'injured reserve': return 'O'
    case 'active': case 'healthy': case 'available': return undefined
    default: return 'GTD'
  }
}

/** Injury report keyed by team and player name (the report has no athlete ids). */
export function parseInjuries(json: unknown): Map<string, Injury> {
  const out = new Map<string, Injury>()
  for (const team of injuryDoc.parse(json).injuries) {
    for (const i of team.injuries) {
      const abbr = i.athlete.team?.abbreviation
      if (!abbr || !i.status) continue
      const status = injuryStatus(i.status)
      if (status) out.set(injuryKey(abbr, i.athlete.displayName), status)
    }
  }
  return out
}
