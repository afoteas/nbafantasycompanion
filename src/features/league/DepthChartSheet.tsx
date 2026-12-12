import { useEffect, useMemo, useState } from 'react'
import { projectStarters, type DepthRow } from '../../data/espn/lineups'
import type { Player } from '../../data/fantasy/types'
import { rosterDepth } from '../analysis/stats'
import { Icon, InjuryTag } from '../../ui/kit'
import { OwnerTag } from './fantasyTeams'
import { PlayerSheet } from './PlayerSheet'
import { useSnapshot } from './snapshot'
import { TeamWeek } from './TeamWeek'
import { useDepthChart } from './useDepthChart'

function ordinal(n: number) {
  const tens = n % 100
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'
  return `${n}${suffix}`
}

/** An NBA team's players by position and depth, like ESPN's depth chart page. */
export function DepthChartSheet({ team: initialTeam, onClose }: { team: string; onClose: () => void }) {
  const snap = useSnapshot()
  const [team, setTeam] = useState(initialTeam)
  const [selected, setSelected] = useState<Player | null>(null)
  const live = snap.source === 'espn'
  const query = useDepthChart(team, live)
  const byId = useMemo(() => new Map(snap.players.map((p) => [p.id, p])), [snap])
  const chart = query.data
  const pending = live && query.isPending && query.fetchStatus === 'fetching'
  const rows: DepthRow[] = chart ?? (pending ? [] : rosterDepth(snap.players, team))
  const projected = useMemo(
    () => new Set(chart ? projectStarters(chart).flatMap((s) => (s.player ? [`${s.position}|${s.player.id}`] : [])) : []),
    [chart],
  )
  const depth = Math.max(0, ...rows.map((r) => r.players.length))

  useEffect(() => {
    // An open player sheet handles Escape itself; close only the top sheet.
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !selected && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, selected])

  return (
    <>
      <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${team} depth chart`}
          onClick={(e) => e.stopPropagation()}
          className="max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-white/10 bg-slate-950 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-3xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold">{team} depth chart</h2>
              <p className="text-xs text-slate-400">
                {chart
                  ? `ESPN depth chart · checked ${new Date(query.dataUpdatedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`
                  : live ? 'ESPN depth chart' : 'Simulated roster'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <label>
                <span className="sr-only">NBA team</span>
                <select value={team} onChange={(e) => setTeam(e.target.value)} className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-sm">
                  {snap.nbaTeams.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <button type="button" onClick={onClose} aria-label="Close" className="rounded-full bg-slate-800 p-2"><Icon name="close" className="h-4 w-4" /></button>
            </div>
          </div>

          <div className="mt-3">
            <TeamWeek team={team} />
          </div>

          {pending && <p className="mt-3 text-sm text-slate-400">Loading depth chart…</p>}
          {live && !pending && !chart && <p className="mt-3 text-xs text-amber-200">ESPN depth chart unavailable. Showing the roster by primary position: usual starters first, then minutes.</p>}
          {chart && query.isRefetchError && <p className="mt-3 text-xs text-amber-200">Refresh failed. Showing the last loaded depth chart.</p>}

          {depth > 0 && (
            <div className="mt-3 overflow-x-auto rounded-2xl border border-white/5 bg-slate-900/80">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-400">
                    <th className="sticky left-0 z-10 bg-slate-900 px-2 py-2 text-left font-medium">Pos</th>
                    {Array.from({ length: depth }, (_, i) => (
                      <th key={i} className="px-2 py-2 text-left font-medium">{chart && i === 0 ? 'Starter' : ordinal(i + 1)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {rows.map((row) => (
                    <tr key={row.position}>
                      <th scope="row" className="sticky left-0 z-10 bg-slate-900 px-2 py-1.5 text-left font-semibold">{row.position}</th>
                      {Array.from({ length: depth }, (_, i) => {
                        const entry = row.players[i]
                        if (!entry) return <td key={i} className="px-2 text-slate-700">{i === 0 ? '—' : ''}</td>
                        const p = byId.get(entry.id)
                        const starter = projected.has(`${row.position}|${entry.id}`)
                        return (
                          <td key={i} className="px-1 py-1 align-top">
                            <button
                              type="button"
                              disabled={!p}
                              onClick={() => p && setSelected(p)}
                              aria-label={`${entry.name}, ${row.position}${starter ? ', projected starter' : ''}`}
                              className={`block w-full min-w-[7.5rem] rounded-lg px-1.5 py-1 text-left ${starter ? 'bg-emerald-500/15 ring-1 ring-emerald-400/60' : ''} ${entry.injury === 'O' ? 'opacity-60' : ''}`}
                            >
                              <span className="block font-medium leading-tight text-slate-100">{entry.name}</span>
                              <span className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-500">
                                {p && <span className="tabular-nums">{p.season.min.toFixed(0)} min</span>}
                                <InjuryTag injury={entry.injury} />
                                {p && <OwnerTag player={p} />}
                              </span>
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="mt-3 text-xs text-slate-500">
            {chart
              ? 'Starter is ESPN\u2019s first choice at each position. Green marks the projected starter: the first available player, the same rule as the Starters tab. A player can be listed at more than one position.'
              : 'Each player is listed once, at his primary position.'}
            {' '}Minutes are season averages. Tap a player for his stats.
          </p>
        </div>
      </div>
      {selected && <PlayerSheet player={selected} onClose={() => setSelected(null)} />}
    </>
  )
}
