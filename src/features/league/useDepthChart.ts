import { useQuery } from '@tanstack/react-query'
import { fetchDepthChart } from '../../data/espn/nbaData'

/** ESPN's current depth chart for one NBA team, shared by the Starters cards and the depth chart sheet. */
export function useDepthChart(team: string, enabled: boolean) {
  return useQuery({
    queryKey: ['nba-depth', team],
    queryFn: () => fetchDepthChart(team),
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
  })
}
