export const COURT_POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'] as const
export type CourtPosition = typeof COURT_POSITIONS[number]
export const isCourtPosition = (value: unknown): value is CourtPosition => COURT_POSITIONS.some((p) => p === value)

export const NBA_TEAMS = [
  'ATL', 'BOS', 'BKN', 'CHA', 'CHI', 'CLE', 'DAL', 'DEN', 'DET', 'GSW', 'HOU', 'IND', 'LAC', 'LAL', 'MEM',
  'MIA', 'MIL', 'MIN', 'NOP', 'NYK', 'OKC', 'ORL', 'PHI', 'PHX', 'POR', 'SAC', 'SAS', 'TOR', 'UTA', 'WAS',
]
