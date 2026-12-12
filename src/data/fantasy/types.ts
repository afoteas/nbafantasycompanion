import type { League } from '../yahoo/leagues'

/** Counting stats that make up a box score line. */
export const COUNT_KEYS = ['pts', 'reb', 'ast', 'stl', 'blk', 'tov', 'fg3m', 'fg3a', 'fgm', 'fga', 'ftm', 'fta'] as const
export type CountKey = (typeof COUNT_KEYS)[number]
export type Totals = Record<CountKey, number>

/** Per-game averages plus games played, games started and minutes. */
export type StatLine = Totals & { gp: number; gs: number; min: number }

export type CategoryId = 'fgp' | 'ftp' | 'fg3m' | 'pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'tov'

export interface Category {
  id: CategoryId
  label: string
  /** Percentage categories are made / attempted. */
  ratio?: [CountKey, CountKey]
  stat?: CountKey
  lowerIsBetter?: boolean
}

export type Injury = 'GTD' | 'O' | 'INJ'

export interface Player {
  id: string
  name: string
  nbaTeam: string
  positions: string[]
  injury?: Injury
  season: StatLine
  last14: StatLine
  /** Fantasy team key, or null for free agents. */
  owner: string | null
  /** Starts in the team's most recent games, when box scores are available. */
  recentStarts?: { started: number; games: number; estimated?: boolean }
}

export interface FantasyTeam {
  key: string
  name: string
  manager: string
  wins: number
  losses: number
  ties: number
  color: string
}

export interface NbaGame {
  home: string
  away: string
  /** ESPN's scheduled start instant; fictional games have no tipoff time. */
  tipoff?: string
  /** Completed ESPN game; its box score records the actual starters. */
  boxScoreId?: string
}

export interface WeekSchedule {
  /** ISO dates, Monday to Sunday. */
  days: string[]
  games: NbaGame[][]
}

export interface WeekResult {
  week: number
  matchups: [string, string][]
  /** Final totals per fantasy team. */
  totals: Record<string, Totals>
}

export interface LeagueSnapshot {
  league: League
  week: number
  categories: Category[]
  /** Points leagues only. */
  pointWeights?: Partial<Record<CountKey, number>>
  teams: FantasyTeam[]
  myTeamKey: string
  players: Player[]
  matchups: [string, string][]
  /** Week-to-date totals per fantasy team. */
  current: Record<string, Totals>
  schedule: WeekSchedule
  /** Index into schedule.days; games on this day are not played yet. */
  todayIndex: number
  /** Daily active roster spots. */
  activeSlots: number
  /** Completed weeks, oldest first. */
  history: WeekResult[]
  nbaTeams: string[]
  /** Where player and schedule data came from. */
  source: 'espn' | 'generated'
  /** False when only season averages are known. */
  hasLast14: boolean
}
