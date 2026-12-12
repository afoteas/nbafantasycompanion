import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { LineupSlot } from '../../data/espn/lineups'
import { fetchBoxLineups, fetchDepthLineup } from '../../data/espn/nbaData'
import type { Player } from '../../data/fantasy/types'
import { gameFor, opponentOf, usualStarters } from '../analysis/stats'
import { Card, InjuryTag } from '../../ui/kit'
import { dayName, dayNumber, positionLabel } from '../../ui/format'
import { PlayerSheet } from './PlayerSheet'
import { useSnapshot } from './snapshot'

export function StartersPage() {
  const snap = useSnapshot()
  const [selectedDate, setSelectedDate] = useState<string>()
  const selectedIndex = selectedDate ? snap.schedule.days.indexOf(selectedDate) : -1
  const day = selectedIndex < 0 ? snap.todayIndex : selectedIndex
  const [selected, setSelected] = useState<Player | null>(null)
  const games = snap.schedule.games[day] ?? []
  const idle = snap.nbaTeams.filter((t) => !gameFor(t, games))

  return (
    <>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {snap.schedule.days.map((iso, i) => (
          <button
            key={iso}
            type="button"
            aria-pressed={day === i}
            onClick={() => setSelectedDate(i === snap.todayIndex ? undefined : iso)}
            className={`flex min-w-[3.2rem] flex-col items-center rounded-xl px-2 py-1.5 text-xs ${day === i ? 'bg-violet-600 text-white' : 'bg-slate-900 text-slate-400'}`}
          >
            <span>{i === snap.todayIndex ? 'Today' : dayName(iso)}</span>
            <span className="text-base font-semibold">{dayNumber(iso)}</span>
            <span className="text-[10px] opacity-75">{snap.schedule.games[i].length} games</span>
          </button>
        ))}
      </div>

      {games.length === 0 && <Card className="p-4 text-sm text-slate-400">No NBA games on this day.</Card>}
      {games.map((g) => (
        <Card key={`${g.away}-${g.home}`} className="p-3">
          <div className="mb-2 flex justify-between text-[11px] uppercase tracking-wider text-slate-500">
            <span>Away</span><span>{snap.source === 'generated' ? 'Usual starters' : g.boxScoreId ? 'Box score starters' : 'Projected starters'}</span><span>Home</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TeamLineup team={g.away} boxScoreId={g.boxScoreId} onSelect={setSelected} />
            <TeamLineup team={g.home} boxScoreId={g.boxScoreId} onSelect={setSelected} right />
          </div>
        </Card>
      ))}

      {idle.length > 0 && <p className="px-1 text-xs text-slate-500">No game: {idle.join(', ')}</p>}
      <p className="px-1 text-xs text-slate-500">
        {snap.source === 'espn'
          ? 'Projections use the current ESPN depth chart at each position. They are not confirmed starters. Completed games show who actually started.'
          : 'Usual starters are based on the simulated season. There is no injury replacement projection.'}
      </p>
      {selected && <PlayerSheet player={selected} onClose={() => setSelected(null)} />}
    </>
  )
}

function TeamLineup({ team, boxScoreId, right, onSelect }: {
  team: string; boxScoreId?: string; right?: boolean; onSelect: (p: Player) => void
}) {
  const snap = useSnapshot()
  const live = snap.source === 'espn'
  const query = useQuery({
    queryKey: boxScoreId ? ['nba-box-starters', boxScoreId] : ['nba-depth', team],
    queryFn: () => boxScoreId ? fetchBoxLineups(boxScoreId) : fetchDepthLineup(team),
    enabled: live,
    staleTime: boxScoreId ? Infinity : 5 * 60_000,
    retry: 1,
  })
  const lineup = query.data?.[team]
  const pending = live && query.isPending && query.fetchStatus === 'fetching'
  const slots: LineupSlot[] = lineup ?? (pending || boxScoreId ? [] : usualStarters(snap.players, team)
    .map((p) => ({ position: positionLabel(p.positions).split('/')[0], player: p })))
  const opponent = opponentOf(snap, snap.myTeamKey)
  const tag = (p: Player) => {
    if (p.owner === snap.myTeamKey) return <span className="rounded bg-violet-500/25 px-1 text-[10px] font-bold text-violet-200">MINE</span>
    if (opponent && p.owner === opponent) return <span className="rounded bg-orange-500/20 px-1 text-[10px] font-bold text-orange-200">OPP</span>
    if (!p.owner) return <span className="rounded bg-emerald-500/20 px-1 text-[10px] font-bold text-emerald-200">FA</span>
    return null
  }
  return (
    <div className={`min-w-0 space-y-1 ${right ? 'text-right' : ''}`}>
      <div className="text-sm font-bold">{team}</div>
      {pending && <p className="text-xs text-slate-500">Loading starters…</p>}
      {live && !pending && !lineup && <p className="text-xs text-amber-200">{boxScoreId ? 'Box score starters unavailable.' : `Depth chart unavailable. ${slots.length ? 'Showing recent starters only.' : 'No recent starters available.'}`}</p>}
      {lineup && query.isRefetchError && <p className="text-xs text-amber-200">Refresh failed. Showing the last loaded lineup.</p>}
      {slots.map(({ position, player, out }) => {
        const p = player && snap.players.find((athlete) => athlete.id === player.id)
        return (
          <div key={player?.id ?? position}>
            <button type="button" disabled={!p} onClick={() => p && onSelect(p)} className={`flex w-full items-center gap-1 text-xs ${right ? 'flex-row-reverse text-right' : 'text-left'}`}>
              <span className="w-7 shrink-0 text-[10px] text-slate-500">{position || '—'}</span>
              <span className="truncate">{player?.name ?? 'Unfilled'}</span>
              <InjuryTag injury={player?.injury} />
              {p && tag(p)}
            </button>
            {out && <p className="text-[10px] text-amber-200">{player ? 'For' : 'Out:'} {out}{player && ' (out)'}</p>}
          </div>
        )
      })}
    </div>
  )
}
