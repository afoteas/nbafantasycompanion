import type { League } from './yahoo/leagues'

export const DEMO_LEAGUES: League[] = [
  {
    key: '466.l.10001',
    name: 'Demo League · Categories',
    season: '2025',
    scoringType: 'head',
    numTeams: 12,
    currentWeek: 14,
    isFinished: false,
    myTeam: { key: '466.l.10001.t.3', name: 'Demo Dunkers' },
  },
  {
    key: '466.l.10002',
    name: 'Demo League · Points',
    season: '2025',
    scoringType: 'headpoint',
    numTeams: 10,
    currentWeek: 14,
    isFinished: false,
    myTeam: { key: '466.l.10002.t.7', name: 'Demo Splash Bros' },
  },
  {
    key: '466.l.10003',
    name: 'Demo League · Roto',
    season: '2025',
    scoringType: 'roto',
    numTeams: 14,
    currentWeek: 14,
    isFinished: false,
    myTeam: { key: '466.l.10003.t.1', name: 'Demo Rotators' },
  },
]
