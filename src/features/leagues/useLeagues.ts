import { useQuery } from '@tanstack/react-query'
import { useSession } from '../../auth/context'
import { DEMO_LEAGUES } from '../../data/demo'
import { fetchLeagues, type League } from '../../data/yahoo/leagues'

export function useLeagues() {
  const { status, client } = useSession()
  return useQuery<League[]>({
    queryKey: ['leagues', status],
    queryFn: async () => {
      if (status === 'demo') return DEMO_LEAGUES
      if (!client) return []
      return fetchLeagues(client)
    },
    retry: false,
    staleTime: 5 * 60_000,
  })
}
