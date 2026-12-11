import { z } from 'zod'
import { collectionItems, resource, userGames } from './json'
import type { YahooClient } from './client'

export type ScoringType = 'head' | 'headpoint' | 'roto' | 'point' | (string & {})

export interface MyTeam {
  key: string
  name: string
  logoUrl?: string
}

export interface League {
  key: string
  name: string
  season: string
  scoringType: ScoringType
  numTeams?: number
  currentWeek?: number
  isFinished: boolean
  url?: string
  logoUrl?: string
  myTeam?: MyTeam
}

const optionalNumber = z.coerce.number().optional().catch(undefined)
const optionalText = z.string().optional().catch(undefined)

const leagueSchema = z.object({
  league_key: z.string().min(1),
  name: z.string().min(1),
  season: z.coerce.string().optional().catch(undefined),
  scoring_type: optionalText,
  num_teams: optionalNumber,
  current_week: optionalNumber,
  is_finished: optionalNumber,
  url: optionalText,
  logo_url: optionalText,
})

const teamSchema = z.object({
  team_key: z.string().min(1),
  name: z.string().min(1),
  team_logos: z.unknown().optional(),
})

const blankToUndefined = (value: string | undefined) => (value ? value : undefined)

function firstLogo(logos: unknown): string | undefined {
  const entry = Array.isArray(logos) ? logos[0] : undefined
  const url = resource(resource(entry).team_logo).url
  return typeof url === 'string' ? url : undefined
}

/** Head-to-head categories and points are the formats the app analyses; roto and season-points are listed but flagged. */
export const isSupportedScoring = (type: ScoringType) => type === 'head' || type === 'headpoint'

const SCORING_LABELS: Record<string, string> = {
  head: 'Head-to-head categories',
  headpoint: 'Head-to-head points',
  roto: 'Rotisserie',
  point: 'Season points',
}

export const scoringLabel = (type: ScoringType): string => SCORING_LABELS[type] ?? type

function parseMyTeams(teamsJson: unknown): Map<string, MyTeam> {
  const byLeague = new Map<string, MyTeam>()
  for (const game of userGames(teamsJson)) {
    for (const raw of collectionItems(game.teams, 'team')) {
      const parsed = teamSchema.safeParse(raw)
      if (!parsed.success) continue
      const team = parsed.data
      const leagueKey = team.team_key.split('.t.')[0]
      byLeague.set(leagueKey, {
        key: team.team_key,
        name: team.name,
        logoUrl: firstLogo(team.team_logos),
      })
    }
  }
  return byLeague
}

export function parseLeagues(leaguesJson: unknown, teamsJson?: unknown): League[] {
  const teams = teamsJson ? parseMyTeams(teamsJson) : new Map<string, MyTeam>()
  const leagues: League[] = []
  for (const game of userGames(leaguesJson)) {
    const gameSeason = typeof game.season === 'string' || typeof game.season === 'number' ? String(game.season) : ''
    for (const raw of collectionItems(game.leagues, 'league')) {
      const parsed = leagueSchema.safeParse(raw)
      if (!parsed.success) continue
      const l = parsed.data
      leagues.push({
        key: l.league_key,
        name: l.name,
        season: l.season ?? gameSeason,
        scoringType: l.scoring_type ?? 'head',
        numTeams: l.num_teams,
        currentWeek: l.current_week,
        isFinished: l.is_finished === 1,
        url: blankToUndefined(l.url),
        logoUrl: blankToUndefined(l.logo_url),
        myTeam: teams.get(l.league_key),
      })
    }
  }
  // Current season first, and inside a season the unfinished leagues first.
  return leagues.sort(
    (a, b) =>
      Number(b.season) - Number(a.season) || Number(a.isFinished) - Number(b.isFinished) || a.name.localeCompare(b.name),
  )
}

export async function fetchLeagues(client: YahooClient): Promise<League[]> {
  const [leagues, teams] = await Promise.allSettled([
    client.get('users;use_login=1/games;game_codes=nba/leagues'),
    client.get('users;use_login=1/games;game_codes=nba/teams'),
  ])
  if (leagues.status === 'rejected') throw leagues.reason
  // The team lookup only decorates leagues, so it may fail without hiding them.
  return parseLeagues(leagues.value, teams.status === 'fulfilled' ? teams.value : undefined)
}
