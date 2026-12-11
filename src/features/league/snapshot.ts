import { useOutletContext } from 'react-router-dom'
import type { FantasyTeam, LeagueSnapshot } from '../../data/fantasy/types'

export const useSnapshot = () => useOutletContext<LeagueSnapshot>()

export function teamByKey(snap: LeagueSnapshot): Map<string, FantasyTeam> {
  return new Map(snap.teams.map((t) => [t.key, t]))
}
