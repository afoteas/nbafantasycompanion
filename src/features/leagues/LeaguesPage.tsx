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
    <section className="mx-auto max-w-3xl space-y-4 p-4">
      <h1 className="px-1 text-xl font-semibold">Your leagues</h1>
      <ul className="space-y-3">
        {data.map((league) => {
          const supported = isSupportedScoring(league.scoringType)
          return (
            <li key={league.key}>
              <Link
                to={`/leagues/${league.key}`}
                className={`flex items-center gap-3 rounded-2xl border border-white/5 bg-slate-900/80 p-4 hover:border-violet-500/40 ${supported ? '' : 'opacity-60'}`}
              >
                {league.logoUrl
                  ? <img src={league.logoUrl} alt="" className="h-11 w-11 rounded-xl object-cover" />
                  : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-orange-500 text-sm font-black">{league.numTeams ?? '?'}</span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{league.name}</span>
                  <span className="block truncate text-xs text-slate-400">
                    {league.season} · {scoringLabel(league.scoringType)}
                    {league.numTeams ? ` · ${league.numTeams} teams` : ''}
                    {league.isFinished ? ' · finished' : ''}
                  </span>
                  {league.myTeam && <span className="block truncate text-xs text-violet-300">{league.myTeam.name}</span>}
                </span>
                {league.currentWeek && !league.isFinished && (
                  <span className="rounded-full bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-300">WK {league.currentWeek}</span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
