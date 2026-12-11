import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useSession } from '../../auth/context'
import { SessionExpiredError } from '../../auth/tokenManager'
import { isSupportedScoring, scoringLabel } from '../../data/yahoo/leagues'
import { recallLeague } from './selectedLeague'
import { useLeagues } from './useLeagues'

export function LeaguesPage() {
  const { signOut } = useSession()
  const { data, error, isPending, refetch } = useLeagues()
  const forcePick = (useLocation().state as { pick?: boolean } | null)?.pick === true
  const [remembered, setRemembered] = useState<string | null | undefined>(forcePick ? null : undefined)

  useEffect(() => {
    if (!forcePick) void recallLeague().then(setRemembered)
  }, [forcePick])

  if (isPending || remembered === undefined) return <p className="p-6 text-slate-400">Finding your leagues…</p>

  if (error) {
    const expired = error instanceof SessionExpiredError
    return (
      <section className="mx-auto max-w-md space-y-4 p-6">
        <p role="alert" className="rounded-lg bg-red-950 p-3 text-sm text-red-300">
          {error.message}
        </p>
        <button
          type="button"
          onClick={() => (expired ? void signOut() : void refetch())}
          className="rounded-lg bg-slate-700 px-4 py-2 hover:bg-slate-600"
        >
          {expired ? 'Sign in again' : 'Try again'}
        </button>
      </section>
    )
  }

  if (remembered && data.some((l) => l.key === remembered)) {
    return <Navigate to={`/leagues/${remembered}`} replace />
  }

  if (data.length === 0) {
    return <p className="p-6 text-slate-400">No NBA fantasy leagues were found for this Yahoo account.</p>
  }

  return (
    <section className="mx-auto max-w-2xl space-y-4 p-6">
      <h1 className="text-2xl font-semibold">Your leagues</h1>
      <ul className="space-y-3">
        {data.map((league) => (
          <li key={league.key}>
            <Link
              to={`/leagues/${league.key}`}
              className={`block rounded-lg bg-slate-900 p-4 hover:bg-slate-800 ${isSupportedScoring(league.scoringType) ? '' : 'opacity-60'}`}
            >
              <span className="block font-medium">{league.name}</span>
              <span className="block text-sm text-slate-400">
                {league.season} · {scoringLabel(league.scoringType)}
                {league.numTeams ? ` · ${league.numTeams} teams` : ''}
                {league.isFinished ? ' · finished' : ''}
              </span>
              {league.myTeam && <span className="block text-sm text-slate-500">{league.myTeam.name}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
