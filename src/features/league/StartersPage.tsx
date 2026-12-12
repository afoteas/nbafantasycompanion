import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { projectStarters, type LineupSlot } from '../../data/espn/lineups'
import { fetchBoxLineups } from '../../data/espn/nbaData'
import type { Player } from '../../data/fantasy/types'
import { gameFor, usualStarters } from '../analysis/stats'
import { Card, InjuryTag } from '../../ui/kit'
import { dayName, dayNumber, positionLabel } from '../../ui/format'
import { DepthChartSheet } from './DepthChartSheet'
import { OwnerTag } from './fantasyTeams'
import { PlayerSheet } from './PlayerSheet'
import { useSnapshot } from './snapshot'
import { useDepthChart } from './useDepthChart'

export function StartersPage() {
  const snap = useSnapshot()
  const [selectedDate, setSelectedDate] = useState<string>()
  const selectedIndex = selectedDate ? snap.schedule.days.indexOf(selectedDate) : -1
  const day = selectedIndex < 0 ? snap.todayIndex : selectedIndex
  const [selected, setSelected] = useState<Player | null>(null)
  const [depthTeam, setDepthTeam] = useState<string | null>(null)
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
            <TeamLineup team={g.away} boxScoreId={g.boxScoreId} onSelect={setSelected} onDepth={setDepthTeam} />
            <TeamLineup team={g.home} boxScoreId={g.boxScoreId} onSelect={setSelected} onDepth={setDepthTeam} right />
          </div>
        </Card>
      ))}

      {idle.length > 0 && (
        <p className="px-1 text-xs text-slate-500">
          No game:{' '}
          {idle.map((t, i) => (
            <span key={t}>
              {i > 0 && ', '}
              <button type="button" onClick={() => setDepthTeam(t)} aria-label={`${t} depth chart`} className="underline decoration-slate-700 underline-offset-2">{t}</button>
            </span>
          ))}
        </p>
      )}
      <p className="px-1 text-xs text-slate-500">
        {snap.source === 'espn'
          ? 'Projections use the current ESPN depth chart at each position. They are not confirmed starters. Completed games show who actually started.'
          : 'Usual starters are based on the simulated season. There is no injury replacement projection.'}
        {' '}Tap a team for its full depth chart.
      </p>
      {selected && <PlayerSheet player={selected} onClose={() => setSelected(null)} />}
      {depthTeam && <DepthChartSheet key={depthTeam} team={depthTeam} onClose={() => setDepthTeam(null)} />}
    </>
  )
}

function TeamLineup({ team, boxScoreId, right, onSelect, onDepth }: {
  team: string; boxScoreId?: string; right?: boolean; onSelect: (p: Player) => void; onDepth: (team: string) => void
}) {
  const snap = useSnapshot()
  const live = snap.source === 'espn'
  const box = useQuery({
    queryKey: ['nba-box-starters', boxScoreId],
    queryFn: () => fetchBoxLineups(boxScoreId!),
    enabled: live && !!boxScoreId,
    staleTime: Infinity,
    retry: 1,
  })
  const depth = useDepthChart(team, live && !boxScoreId)
  const query = boxScoreId ? box : depth
  const lineup = boxScoreId ? box.data?.[team] : depth.data && projectStarters(depth.data)
  const pending = live && query.isPending && query.fetchStatus === 'fetching'
  const slots: LineupSlot[] = lineup ?? (pending || boxScoreId ? [] : usualStarters(snap.players, team)
    .map((p) => ({ position: positionLabel(p.positions).split('/')[0], player: p })))
  return (
    <div className={`min-w-0 space-y-1 ${right ? 'text-right' : ''}`}>
      <button
        type="button"
        onClick={() => onDepth(team)}
        aria-label={`${team} depth chart`}
        className={`flex items-baseline gap-1.5 ${right ? 'ml-auto flex-row-reverse' : ''}`}
      >
        <span className="text-sm font-bold">{team}</span>
        <span className="text-[10px] text-violet-300">Depth chart ›</span>
      </button>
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
              {p && <OwnerTag player={p} />}
            </button>
            {out && <p className="text-[10px] text-amber-200">{player ? 'For' : 'Out:'} {out}{player && ' (out)'}</p>}
          </div>
        )
      })}
    </div>
  )
}
