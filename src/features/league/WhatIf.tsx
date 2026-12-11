import { useState } from 'react'
import type { FantasyTeam } from '../../data/fantasy/types'
import { allPlay, formatRecord, whatIfWeek, winPct, type Record3 } from '../analysis/whatif'
import { Card, Chip, SectionTitle, TeamAvatar } from '../../ui/kit'
import { teamByKey, useSnapshot } from './snapshot'

const resultChip = (r: number) =>
  r === 1 ? 'bg-emerald-500/20 text-emerald-300' : r === 0 ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'
const resultLabel = (r: number) => (r === 1 ? 'W' : r === 0 ? 'L' : 'T')

export function WhatIf() {
  const snap = useSnapshot()
  const teams = teamByKey(snap)
  const [teamKey, setTeamKey] = useState(snap.myTeamKey)
  const [week, setWeek] = useState<number | 'season'>(snap.history.at(-1)?.week ?? 'season')
  const team = teams.get(teamKey)!

  return (
    <>
      <label className="block">
        <span className="sr-only">Team</span>
        <select
          aria-label="What-if team"
          value={teamKey}
          onChange={(e) => setTeamKey(e.target.value)}
          className="w-full rounded-xl border border-white/5 bg-slate-900 px-3 py-2 text-sm"
        >
          {snap.teams.map((t) => <option key={t.key} value={t.key}>{t.key === snap.myTeamKey ? '★ ' : ''}{t.name}</option>)}
        </select>
      </label>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
        <Chip active={week === 'season'} onClick={() => setWeek('season')}>Season</Chip>
        {[...snap.history].reverse().map((w) => (
          <Chip key={w.week} active={week === w.week} onClick={() => setWeek(w.week)}>Week {w.week}</Chip>
        ))}
      </div>
      {week === 'season' ? <Season team={team} /> : <Week team={team} week={week} />}
    </>
  )
}

function Week({ team, week }: { team: FantasyTeam; week: number }) {
  const snap = useSnapshot()
  const teams = teamByKey(snap)
  const rows = whatIfWeek(snap, team.key, week).sort((a, b) => b.h2h.result - a.h2h.result || b.h2h.score.wins - a.h2h.score.wins)
  const beaten = rows.filter((r) => r.h2h.result === 1).length
  const tied = rows.filter((r) => r.h2h.result === 0.5).length
  const actual = rows.find((r) => r.actual)
  return (
    <>
      <Card className="bg-gradient-to-br from-violet-600/20 to-transparent p-4">
        <div className="text-xs uppercase tracking-wider text-slate-400">Week {week} against everyone</div>
        <div className="mt-1 text-3xl font-bold tabular-nums" data-testid="whatif-week-record">
          {beaten}-{rows.length - beaten - tied}{tied ? `-${tied}` : ''}
        </div>
        <p className="text-sm text-slate-300">
          {team.name} would have beaten {beaten} of {rows.length} teams
          {actual && <>; it actually played {teams.get(actual.opponent)!.name} and {actual.h2h.result === 1 ? 'won' : actual.h2h.result === 0 ? 'lost' : 'tied'}</>}.
        </p>
      </Card>
      <Card className="divide-y divide-white/5">
        {rows.map((r) => {
          const opp = teams.get(r.opponent)!
          return (
            <div key={r.opponent} className={`flex items-center gap-3 px-3 py-2.5 ${r.actual ? 'bg-violet-500/10' : ''}`}>
              <TeamAvatar team={opp} size="h-8 w-8 text-xs" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{opp.name}</div>
                {r.actual && <div className="text-[10px] font-semibold uppercase text-violet-300">Actual opponent</div>}
              </div>
              <span className="text-sm tabular-nums text-slate-300">
                {r.h2h.points ? `${r.h2h.points[0].toFixed(1)} – ${r.h2h.points[1].toFixed(1)}` : formatRecord(r.h2h.score)}
              </span>
              <span className={`w-7 rounded-md py-0.5 text-center text-xs font-bold ${resultChip(r.h2h.result)}`}>{resultLabel(r.h2h.result)}</span>
            </div>
          )
        })}
      </Card>
    </>
  )
}

const luck = (actual: Record3, all: Record3) => winPct(actual) - winPct(all)

function Season({ team }: { team: FantasyTeam }) {
  const snap = useSnapshot()
  const teams = teamByKey(snap)
  const table = allPlay(snap)
  const mine = table.find((r) => r.team === team.key)!
  const diff = luck(mine.actual, mine.allPlay)
  const rows = [...table].sort((a, b) => winPct(b.allPlay) - winPct(a.allPlay))
  const opponents = [...mine.byOpponent.entries()].sort((a, b) => winPct(b[1].matchups) - winPct(a[1].matchups))
  return (
    <>
      <Card className="grid grid-cols-3 gap-2 p-4 text-center">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Actual</div>
          <div className="text-xl font-bold tabular-nums">{formatRecord(mine.actual)}</div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Vs everyone</div>
          <div className="text-xl font-bold tabular-nums" data-testid="whatif-season-record">{formatRecord(mine.allPlay)}</div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Luck</div>
          <div className={`text-xl font-bold tabular-nums ${diff > 0.03 ? 'text-emerald-300' : diff < -0.03 ? 'text-red-300' : ''}`}>
            {diff > 0 ? '+' : ''}{Math.round(diff * 100)}%
          </div>
        </div>
        <p className="col-span-3 text-xs text-slate-400">
          Luck compares the actual win rate with the win rate against every team every week. Positive means the schedule helped.
        </p>
      </Card>

      <SectionTitle aside="Matchups · categories">{team.name} vs each team</SectionTitle>
      <Card className="divide-y divide-white/5">
        {opponents.map(([key, r]) => {
          const opp = teams.get(key)!
          return (
            <div key={key} className="flex items-center gap-3 px-3 py-2">
              <TeamAvatar team={opp} size="h-7 w-7 text-[10px]" />
              <span className="min-w-0 flex-1 truncate text-sm">{opp.name}</span>
              <span className="text-sm font-semibold tabular-nums">{formatRecord(r.matchups)}</span>
              {!snap.pointWeights && <span className="w-20 text-right text-xs tabular-nums text-slate-500">{formatRecord(r.categories)}</span>}
            </div>
          )
        })}
      </Card>

      <SectionTitle aside="Sorted by record vs everyone">What-if standings</SectionTitle>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-slate-400">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Team</th>
              <th className="px-2 py-2 text-right font-medium">Vs all</th>
              <th className="px-2 py-2 text-right font-medium">Actual</th>
              <th className="px-3 py-2 text-right font-medium">Luck</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {rows.map((r, i) => {
              const d = luck(r.actual, r.allPlay)
              const t = teams.get(r.team)!
              return (
                <tr key={r.team} className={r.team === team.key ? 'bg-violet-500/10' : ''}>
                  <td className="max-w-[10rem] truncate px-3 py-2"><span className="mr-2 text-slate-500">{i + 1}</span>{t.name}</td>
                  <td className="px-2 text-right tabular-nums">{formatRecord(r.allPlay)}</td>
                  <td className="px-2 text-right tabular-nums text-slate-300">{formatRecord(r.actual)}</td>
                  <td className={`px-3 text-right tabular-nums ${d > 0.03 ? 'text-emerald-300' : d < -0.03 ? 'text-red-300' : 'text-slate-400'}`}>
                    {d > 0 ? '+' : ''}{Math.round(d * 100)}%
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>
    </>
  )
}
