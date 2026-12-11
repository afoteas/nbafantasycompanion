import { useState } from 'react'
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
  const opponent = opponentOf(snap, snap.myTeamKey)
  const idle = snap.nbaTeams.filter((t) => !gameFor(t, games))

  const tag = (p: Player) => {
    if (p.owner === snap.myTeamKey) return <span className="rounded bg-violet-500/25 px-1 text-[10px] font-bold text-violet-200">MINE</span>
    if (opponent && p.owner === opponent) return <span className="rounded bg-orange-500/20 px-1 text-[10px] font-bold text-orange-200">OPP</span>
    if (!p.owner) return <span className="rounded bg-emerald-500/20 px-1 text-[10px] font-bold text-emerald-200">FA</span>
    return null
  }

  const teamColumn = (team: string, right = false) => {
    const starters = usualStarters(snap.players, team)
    const outStarter = starters.some((p) => p.injury === 'O' || p.injury === 'INJ')
    const nextUp = outStarter
      ? snap.players.filter((p) => p.nbaTeam === team && !starters.includes(p) && !p.injury).sort((a, b) => b.season.min - a.season.min)[0]
      : undefined
    return (
      <div className={`min-w-0 space-y-1 ${right ? 'text-right' : ''}`}>
        <div className="text-sm font-bold">{team}</div>
        {starters.map((p) => (
          <button key={p.id} type="button" onClick={() => setSelected(p)} className={`flex w-full items-center gap-1 text-xs ${right ? 'flex-row-reverse text-right' : 'text-left'}`}>
            <span className="w-7 shrink-0 text-[10px] text-slate-500">{positionLabel(p.positions).split('/')[0]}</span>
            <span className={`truncate ${p.injury === 'O' ? 'text-slate-500 line-through' : ''}`}>{p.name}</span>
            <InjuryTag injury={p.injury} />
            {tag(p)}
          </button>
        ))}
        {nextUp && (
          <button type="button" onClick={() => setSelected(nextUp)} className={`flex w-full items-center gap-1 text-xs text-amber-200 ${right ? 'flex-row-reverse text-right' : 'text-left'}`}>
            <span className="w-7 shrink-0 text-[10px]">NEXT</span>
            <span className="truncate">{nextUp.name}</span>
            {tag(nextUp)}
          </button>
        )}
      </div>
    )
  }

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
            <span>Away</span><span>Usual starters</span><span>Home</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {teamColumn(g.away)}
            {teamColumn(g.home, true)}
          </div>
        </Card>
      ))}

      {idle.length > 0 && <p className="px-1 text-xs text-slate-500">No game: {idle.join(', ')}</p>}
      <p className="px-1 text-xs text-slate-500">
        {snap.source === 'espn'
          ? 'Usual starters come from each team\u2019s last three box scores (started at least two). '
          : 'Usual starters are each team\u2019s five most frequent starters this season. '}
        When a starter is out, NEXT is the healthy player most likely to take the minutes.
      </p>
      {selected && <PlayerSheet player={selected} onClose={() => setSelected(null)} />}
    </>
  )
}
