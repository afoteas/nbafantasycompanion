import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { scoreboard } from '../analysis/simulate'
import { rankTeams } from '../analysis/stats'
import { Card, Segmented, TeamAvatar } from '../../ui/kit'
import { pct } from '../../ui/format'
import { WhatIf } from './WhatIf'
import { teamByKey, useSnapshot } from './snapshot'

type View = 'standings' | 'ranks' | 'scoreboard' | 'whatif'

export function LeagueOverviewPage() {
  const snap = useSnapshot()
  const [view, setView] = useState<View>('standings')
  const options: { value: View; label: string }[] = [
    { value: 'standings', label: 'Standings' },
    { value: 'ranks', label: 'Ranks' },
    ...(snap.matchups.length ? [{ value: 'scoreboard' as View, label: 'Scores' }] : []),
    ...(snap.matchups.length && snap.history.length ? [{ value: 'whatif' as View, label: 'What if' }] : []),
  ]
  return (
    <>
      <Segmented label="League view" value={view} onChange={setView} options={options} />
      {view === 'standings' && <Standings />}
      {view === 'ranks' && <CategoryRanks />}
      {view === 'scoreboard' && <Scoreboard />}
      {view === 'whatif' && <WhatIf />}
    </>
  )
}

function Standings() {
  const snap = useSnapshot()
  const rows = [...snap.teams].sort((x, y) => winPct(y) - winPct(x))
  return (
    <Card className="divide-y divide-white/5">
      {rows.map((t, i) => (
        <div key={t.key} className={`flex items-center gap-3 px-3 py-2.5 ${t.key === snap.myTeamKey ? 'bg-violet-500/10' : ''}`}>
          <span className="w-5 text-right text-sm font-semibold text-slate-400">{i + 1}</span>
          <TeamAvatar team={t} size="h-8 w-8 text-xs" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{t.name}</div>
            <div className="text-xs text-slate-500">{t.key === snap.myTeamKey ? 'You' : t.manager}</div>
          </div>
          <div className="text-right">
            <div className="text-sm tabular-nums">{t.wins}-{t.losses}{snap.pointWeights ? '' : `-${t.ties}`}</div>
            <div className="text-xs tabular-nums text-slate-500">{winPct(t).toFixed(3).replace(/^0/, '')}</div>
          </div>
        </div>
      ))}
    </Card>
  )
}

const winPct = (t: { wins: number; losses: number; ties: number }) => {
  const g = t.wins + t.losses + t.ties
  return g ? (t.wins + t.ties / 2) / g : 0
}

function heat(rank: number, n: number): string {
  const x = (rank - 1) / Math.max(1, n - 1)
  if (x <= 0.2) return 'bg-emerald-500/40 text-emerald-100'
  if (x <= 0.4) return 'bg-emerald-500/15 text-emerald-200'
  if (x < 0.6) return 'bg-slate-700/40 text-slate-300'
  if (x < 0.8) return 'bg-red-500/15 text-red-200'
  return 'bg-red-500/35 text-red-100'
}

function CategoryRanks() {
  const snap = useSnapshot()
  const ranks = useMemo(() => rankTeams(snap), [snap])
  const n = snap.teams.length
  const avg = (key: string) => snap.categories.reduce((s, c) => s + (ranks.get(key)![c.id] ?? n), 0) / snap.categories.length
  const rows = [...snap.teams].sort((x, y) => avg(x.key) - avg(y.key))
  return (
    <>
      <Card className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-slate-400">
              <th className="sticky left-0 bg-slate-900 px-2 py-2 text-left font-medium">Team</th>
              {snap.categories.map((c) => <th key={c.id} className="px-1 py-2 font-medium">{c.label}</th>)}
              <th className="px-2 py-2 font-medium">Avg</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.key} className={t.key === snap.myTeamKey ? 'outline outline-1 -outline-offset-1 outline-violet-500' : ''}>
                <td className="sticky left-0 max-w-[8.5rem] truncate bg-slate-900 px-2 py-1.5 font-medium">{t.name}</td>
                {snap.categories.map((c) => {
                  const r = ranks.get(t.key)![c.id] ?? n
                  return <td key={c.id} className="p-0.5"><div className={`rounded py-1 text-center font-semibold tabular-nums ${heat(r, n)}`}>{r}</div></td>
                })}
                <td className="px-2 text-center tabular-nums text-slate-300">{avg(t.key).toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="px-1 text-xs text-slate-500">Rank 1 is best. Based on season per-game averages of each roster&apos;s healthy players. Turnovers rank lowest-is-best.</p>
    </>
  )
}

function Scoreboard() {
  const snap = useSnapshot()
  const teams = teamByKey(snap)
  const forecasts = scoreboard(snap)
  return (
    <div className="space-y-2">
      {forecasts.map((f) => {
        const [a, b] = f.teams.map((k) => teams.get(k)!)
        const mine = f.teams.includes(snap.myTeamKey)
        const score = f.points ? f.points.current.map((p) => p.toFixed(0)) : f.currentScore
        return (
          <Link key={a.key} to={`../matchup${a.key === snap.myTeamKey || b.key === snap.myTeamKey ? '' : `?team=${a.key}`}`} className="block">
            <Card className={`p-3 ${mine ? 'border-violet-500/50' : ''}`}>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="flex min-w-0 items-center gap-2"><TeamAvatar team={a} size="h-8 w-8 text-xs" /><span className="truncate text-sm">{a.name}</span></div>
                <span className="text-lg font-bold tabular-nums">{score[0]}–{score[1]}</span>
                <div className="flex min-w-0 items-center justify-end gap-2"><span className="truncate text-right text-sm">{b.name}</span><TeamAvatar team={b} size="h-8 w-8 text-xs" /></div>
              </div>
              <div className="mt-2 flex justify-between text-xs text-slate-400">
                <span>{pct(f.winProb)} win</span>
                <span>{f.points ? 'Points now' : 'Categories now'}</span>
                <span>{pct(1 - f.winProb)} win</span>
              </div>
            </Card>
          </Link>
        )
      })}
    </div>
  )
}
