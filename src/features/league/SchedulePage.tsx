import { useMemo, useState } from 'react'
import type { Player } from '../../data/fantasy/types'
import { activeOnDay, defaultRanking } from '../analysis/simulate'
import { gameFor, isPlayable, isUsualStarter, opponentLabel, opponentOf } from '../analysis/stats'
import { Card, InjuryTag, SectionTitle, StarterTag } from '../../ui/kit'
import { dayName, dayNumber, positionLabel } from '../../ui/format'
import { FantasyTeamOptions } from './fantasyTeams'
import { PlayerSheet } from './PlayerSheet'
import { teamByKey, useSnapshot } from './snapshot'

export function SchedulePage() {
  const snap = useSnapshot()
  const teams = teamByKey(snap)
  const [picked, setPicked] = useState(snap.myTeamKey)
  const [selected, setSelected] = useState<Player | null>(null)
  const teamKey = teams.has(picked) ? picked : snap.myTeamKey
  const team = teams.get(teamKey)!
  const opponent = teams.get(opponentOf(snap, teamKey) ?? '')
  const rank = useMemo(() => defaultRanking(snap), [snap])
  const { days, games } = snap.schedule

  const roster = snap.players
    .filter((p) => p.owner === teamKey)
    .sort((a, b) => rank(b) - rank(a))
  const active = days.map((_, d) => new Set(activeOnDay(snap, teamKey, d, rank).map((p) => p.id)))

  return (
    <>
      <label className="block">
        <span className="sr-only">Fantasy team</span>
        <select
          value={teamKey}
          onChange={(e) => setPicked(e.target.value)}
          className="w-full rounded-xl border border-white/5 bg-slate-900 px-3 py-2 text-sm"
        >
          <FantasyTeamOptions />
        </select>
      </label>
      <SectionTitle aside={opponent ? `${team.name} vs ${opponent.name}` : team.name}>Week {snap.week}</SectionTitle>
      <Card className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-slate-900 px-2 py-2 text-left font-medium text-slate-400">Player</th>
              {days.map((iso, d) => (
                <th key={iso} className={`px-1 py-2 text-center font-medium ${d === snap.todayIndex ? 'text-violet-300' : d < snap.todayIndex ? 'text-slate-600' : 'text-slate-400'}`}>
                  <div>{dayName(iso)}</div>
                  <div className="text-[10px]">{dayNumber(iso)}</div>
                </th>
              ))}
              <th className="px-2 py-2 text-center font-medium text-slate-400">Left</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {roster.map((p) => {
              const left = days.reduce((n, _, d) => n + (d >= snap.todayIndex && active[d].has(p.id) ? 1 : 0), 0)
              return (
                <tr key={p.id} className={isPlayable(p) ? '' : 'opacity-50'}>
                  <td className="sticky left-0 z-10 bg-slate-900 px-2 py-1.5">
                    <button type="button" onClick={() => setSelected(p)} className="flex max-w-[9rem] items-center gap-1 text-left">
                      <span className="truncate font-medium">{p.name}</span>
                      <StarterTag starter={isUsualStarter(p)} />
                      <InjuryTag injury={p.injury} />
                    </button>
                    <div className="text-[10px] text-slate-500">{p.nbaTeam} · {positionLabel(p.positions)}</div>
                  </td>
                  {days.map((iso, d) => {
                    const g = gameFor(p.nbaTeam, games[d])
                    const benched = g && !active[d].has(p.id)
                    return (
                      <td key={iso} className={`px-0.5 py-1 text-center ${d < snap.todayIndex ? 'opacity-40' : ''}`}>
                        {g ? (
                          <span className={`inline-block min-w-[2.6rem] rounded px-1 py-0.5 text-[10px] font-semibold ${benched ? 'bg-slate-800 text-slate-500 line-through' : d === snap.todayIndex ? 'bg-violet-500/30 text-violet-100' : 'bg-emerald-500/15 text-emerald-200'}`}>
                            {opponentLabel(p.nbaTeam, g)}
                          </span>
                        ) : <span className="text-slate-700">·</span>}
                      </td>
                    )
                  })}
                  <td className="px-2 text-center font-semibold tabular-nums">{left}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-white/10 text-slate-300">
              <td className="sticky left-0 bg-slate-900 px-2 py-2 font-medium">Starts <span className="text-slate-500">(max {snap.activeSlots})</span></td>
              {days.map((iso, d) => <td key={iso} className="text-center font-semibold tabular-nums">{active[d].size}</td>)}
              <td className="text-center font-bold tabular-nums text-violet-300">
                {days.reduce((n, _, d) => n + (d >= snap.todayIndex ? active[d].size : 0), 0)}
              </td>
            </tr>
          </tfoot>
        </table>
      </Card>
      <p className="px-1 text-xs text-slate-500">Struck-through games would not fit in the daily lineup. Injured (O) players are not counted.</p>

      <NbaWeek />
      {selected && <PlayerSheet player={selected} onClose={() => setSelected(null)} />}
    </>
  )
}

function NbaWeek() {
  const snap = useSnapshot()
  const { days, games } = snap.schedule
  const rows = snap.nbaTeams.map((team) => {
    const played = days.map((_, d) => gameFor(team, games[d]))
    const left = played.filter((g, d) => g && d >= snap.todayIndex).length
    return { team, played, left, total: played.filter(Boolean).length }
  }).sort((a, b) => b.left - a.left || b.total - a.total || a.team.localeCompare(b.team))
  return (
    <>
      <SectionTitle aside="Most remaining games first">NBA teams this week</SectionTitle>
      <Card className="divide-y divide-white/5">
        {rows.map((r) => (
          <div key={r.team} className="flex items-center gap-2 px-3 py-1.5 text-xs">
            <span className="w-10 font-semibold">{r.team}</span>
            <div className="flex flex-1 gap-1">
              {r.played.map((g, d) => (
                <span
                  key={d}
                  title={g ? opponentLabel(r.team, g) : 'No game'}
                  className={`h-2.5 flex-1 rounded-sm ${!g ? 'bg-slate-800' : d < snap.todayIndex ? 'bg-slate-600' : 'bg-emerald-400'}`}
                />
              ))}
            </div>
            <span className="w-14 text-right tabular-nums text-slate-300"><b>{r.left}</b> left / {r.total}</span>
          </div>
        ))}
      </Card>
    </>
  )
}
