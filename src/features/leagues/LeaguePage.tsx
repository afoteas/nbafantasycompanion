import { useEffect } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { isSupportedScoring, scoringLabel } from '../../data/yahoo/leagues'
import { rememberLeague } from './selectedLeague'
import { useLeagues } from './useLeagues'

export function LeaguePage() {
  const { leagueKey = '' } = useParams()
  const { data, isPending } = useLeagues()
  const league = data?.find((l) => l.key === leagueKey)

  useEffect(() => {
    if (league) void rememberLeague(league.key)
  }, [league])

  if (isPending) return <p className="p-6 text-slate-400">Loading…</p>
  if (!league) return <Navigate to="/leagues" replace state={{ pick: true }} />

  return (
    <section className="mx-auto max-w-2xl space-y-4 p-6">
      <Link to="/leagues" state={{ pick: true }} className="text-sm text-slate-400 underline">
        Switch league
      </Link>
      <h1 className="text-2xl font-semibold">{league.name}</h1>
      <dl className="grid grid-cols-2 gap-3 rounded-lg bg-slate-900 p-4 text-sm">
        <Item label="Season" value={league.season} />
        <Item label="Scoring" value={scoringLabel(league.scoringType)} />
        <Item label="Teams" value={league.numTeams} />
        <Item label="Current week" value={league.currentWeek} />
        <Item label="My team" value={league.myTeam?.name} />
        <Item label="Status" value={league.isFinished ? 'Finished' : 'In progress'} />
      </dl>
      {!isSupportedScoring(league.scoringType) && (
        <p className="rounded-lg bg-amber-950 p-3 text-sm text-amber-300">
          Analysis tools for this scoring type are not available yet.
        </p>
      )}
    </section>
  )
}

function Item({ label, value }: { label: string; value?: string | number }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd>{value ?? '—'}</dd>
    </div>
  )
}
