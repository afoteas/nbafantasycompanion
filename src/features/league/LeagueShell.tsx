import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { Link, Navigate, NavLink, Outlet, useParams } from 'react-router-dom'
import { useSession } from '../../auth/context'
import { calendarDay, isoDate, mondayOf } from '../../data/dates'
import { demoSnapshot } from '../../data/demoSnapshot'
import { loadNbaData } from '../../data/espn/nbaData'
import { isSupportedScoring, scoringLabel, type League } from '../../data/yahoo/leagues'
import { Card, Icon, type IconName } from '../../ui/kit'
import { fullDay } from '../../ui/format'
import { rememberLeague } from '../leagues/selectedLeague'
import { useLeagues } from '../leagues/useLeagues'
import { useScheduleDay } from './useScheduleDay'

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: 'matchup', label: 'Matchup', icon: 'matchup' },
  { to: 'league', label: 'League', icon: 'league' },
  { to: 'schedule', label: 'Schedule', icon: 'schedule' },
  { to: 'players', label: 'Players', icon: 'players' },
  { to: 'starters', label: 'Starters', icon: 'starters' },
]

export function LeagueShell() {
  const { leagueKey = '' } = useParams()
  const { status } = useSession()
  const { data, isPending } = useLeagues()
  const league = data?.find((l) => l.key === leagueKey)
  const demo = status === 'demo'
  const today = useScheduleDay()
  const weekStart = isoDate(mondayOf(calendarDay(today)))
  const nba = useQuery({
    queryKey: ['nba-data', weekStart],
    queryFn: () => loadNbaData(),
    enabled: demo,
    staleTime: 60 * 60_000,
    retry: 1,
  })
  const nbaSettled = !demo || nba.isSuccess || nba.isError
  const snapshot = useMemo(
    () => (league && demo && nbaSettled ? demoSnapshot(league, calendarDay(today), nba.data) : null),
    [league, demo, nbaSettled, nba.data, today],
  )

  useEffect(() => {
    if (league) void rememberLeague(league.key)
  }, [league])

  if (isPending) return <p className="p-6 text-slate-400">Loading…</p>
  if (!league) return <Navigate to="/leagues" replace state={{ pick: true }} />
  if (!nbaSettled) return <p className="p-6 text-slate-400">Loading NBA players, schedule and starters…</p>
  const week = snapshot?.week ?? league.currentWeek

  return (
    <div>
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 pt-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold">{league.name}</h1>
          <p className="truncate text-xs text-slate-400">
            {week ? `Week ${week} · ` : ''}{scoringLabel(league.scoringType)}
          </p>
          {snapshot && <p className="text-xs text-slate-300">NBA today: <time dateTime={today}>{fullDay(today)}</time> · Eastern Time</p>}
        </div>
        <Link to="/leagues" state={{ pick: true }} aria-label="Switch league" className="rounded-full bg-slate-900 p-2 text-slate-300">
          <Icon name="swap" />
        </Link>
      </div>

      <div className="mx-auto max-w-3xl space-y-4 p-4">
        {snapshot && (
          <p className={`rounded-xl px-3 py-2 text-xs ${snapshot.source === 'espn' ? 'bg-emerald-500/10 text-emerald-200' : 'bg-amber-500/10 text-amber-200'}`}>
            {snapshot.source === 'espn'
              ? 'Real NBA players, stats, schedule, injuries and starters (ESPN). Fantasy teams and results are simulated.'
              : 'NBA data could not be loaded. Players and schedules are fictional. Check your connection and reopen the league.'}
            {nba.data?.hasFantasyPositions === false && ' Detailed player positions are unavailable; showing ESPN roster positions.'}
          </p>
        )}
        {snapshot ? <Outlet context={snapshot} /> : <LivePending league={league} />}
      </div>

      {snapshot && (
        <nav aria-label="League sections" className="fixed inset-x-0 bottom-0 z-20 border-t border-white/5 bg-slate-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          <ul className="mx-auto flex max-w-3xl">
            {TABS.map((t) => (
              <li key={t.to} className="flex-1">
                <NavLink
                  to={t.to}
                  className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[11px] ${isActive ? 'text-violet-300' : 'text-slate-500'}`}
                >
                  <Icon name={t.icon} className="h-5 w-5" />
                  {t.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}

function LivePending({ league }: { league: League }) {
  const { enterDemo } = useSession()
  return (
    <>
      <Card className="p-4">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <Item label="Season" value={league.season} />
          <Item label="Teams" value={league.numTeams} />
          <Item label="My team" value={league.myTeam?.name} />
          <Item label="Status" value={league.isFinished ? 'Finished' : 'In progress'} />
        </dl>
      </Card>
      {isSupportedScoring(league.scoringType) ? (
        <Card className="space-y-2 p-4 text-sm text-slate-300">
          <p className="font-medium text-slate-100">Matchup, schedule, player and starter tools are coming for live leagues.</p>
          <p className="text-slate-400">They read rosters and stats from Yahoo once the Fantasy API access is approved. Until then you can explore every screen with demo data.</p>
          <button type="button" onClick={enterDemo} className="rounded-lg bg-violet-600 px-3 py-2 font-medium text-white">Explore demo league</button>
        </Card>
      ) : (
        <p className="rounded-lg bg-amber-950 p-3 text-sm text-amber-300">Analysis tools for this scoring type are not available yet.</p>
      )}
    </>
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
