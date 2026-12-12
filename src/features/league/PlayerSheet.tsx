import { useEffect, useMemo } from 'react'
import type { Player, StatLine } from '../../data/fantasy/types'
import { derivedStats, fantasyPoints, gameFor, isUsualStarter, startsLabel, opponentLabel, per36, playerValues } from '../analysis/stats'
import { Icon, InjuryTag, StarterTag } from '../../ui/kit'
import { dayName, dayNumber, positionLabel, tipoffTime } from '../../ui/format'
import { teamByKey, useSnapshot } from './snapshot'

const f1 = (n: number) => n.toFixed(1)
const f3 = (n: number) => n.toFixed(3).replace(/^0/, '')
const pctOf = (made: number, att: number) => (att > 0 ? f3(made / att) : '—')

export function PlayerSheet({ player, onClose }: { player: Player; onClose: () => void }) {
  const snap = useSnapshot()
  const owner = player.owner ? teamByKey(snap).get(player.owner) : undefined
  const values = useMemo(() => playerValues(snap.players, snap.categories), [snap])
  const z = values.get(player.id)
  const d = derivedStats(player.season)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const rows: [string, StatLine][] = [['Season', player.season], ...(snap.hasLast14 ? [['Last 14', player.last14] as [string, StatLine]] : []), ['Per 36', per36(player.season)]]

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={player.name}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-white/10 bg-slate-950 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-semibold">{player.name}</h2>
              <StarterTag starter={isUsualStarter(player)} />
              <InjuryTag injury={player.injury} />
            </div>
            <p className="text-sm text-slate-400">
              {player.nbaTeam} · {positionLabel(player.positions)} · {owner ? owner.name : 'Free agent'}
            </p>
            <p className="text-xs text-slate-500">
              {startsLabel(player)} · {isUsualStarter(player) ? 'usual starter' : 'usually off the bench'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full bg-slate-800 p-2"><Icon name="close" className="h-4 w-4" /></button>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[10px]">
          {snap.schedule.days.map((iso, i) => {
            const g = gameFor(player.nbaTeam, snap.schedule.games[i])
            return (
              <div key={iso} className={`rounded-lg py-1 ${i < snap.todayIndex ? 'opacity-40' : ''} ${g ? 'bg-emerald-500/15 text-emerald-200' : 'bg-slate-900 text-slate-600'}`}>
                <div>{i === snap.todayIndex ? 'Today' : dayName(iso)} {dayNumber(iso)}</div>
                <div className="font-semibold">{g ? opponentLabel(player.nbaTeam, g) : '—'}</div>
                {g?.tipoff && <time dateTime={g.tipoff}>{tipoffTime(g.tipoff, iso)}</time>}
              </div>
            )
          })}
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-xs tabular-nums">
            <thead className="text-slate-400">
              <tr>{['', 'MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', '3PM', 'FG%', 'FT%', 'TO'].map((h) => <th key={h} className="px-1 py-1 text-right font-medium first:text-left">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map(([label, s]) => (
                <tr key={label} className="border-t border-white/5">
                  <td className="py-1.5 pr-2 text-left text-slate-400">{label}</td>
                  {[f1(s.min), f1(s.pts), f1(s.reb), f1(s.ast), f1(s.stl), f1(s.blk), f1(s.fg3m), pctOf(s.fgm, s.fga), pctOf(s.ftm, s.fta), f1(s.tov)].map((v, i) => (
                    <td key={i} className="px-1 text-right">{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-400">Advanced</h3>
        <dl className="mt-2 grid grid-cols-4 gap-2 text-center">
          {[
            ['TS%', f3(d.tsPct)], ['eFG%', f3(d.efgPct)], ['AST/TO', d.astTo.toFixed(2)], ['STL+BLK', f1(d.stocks)],
            ['Usage/36', f1(d.usage36)], ['3PA rate', f3(d.threeRate)], ['FT rate', f3(d.ftRate)],
            snap.pointWeights ? ['FP/G', f1(fantasyPoints(player.season, snap.pointWeights))] : ['Value', (z?.total ?? 0).toFixed(2)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-slate-900 p-2">
              <dt className="text-[10px] text-slate-500">{k}</dt>
              <dd className="text-sm font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>

        {!snap.pointWeights && z && (
          <>
            <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-400">Category value (z-score)</h3>
            <div className="mt-2 space-y-1">
              {snap.categories.map((c) => {
                const v = z.byCat[c.id] ?? 0
                const w = Math.min(50, Math.abs(v) * 20)
                return (
                  <div key={c.id} className="grid grid-cols-[2.5rem_1fr_2.5rem] items-center gap-2 text-xs">
                    <span className="text-slate-400">{c.label}</span>
                    <div className="relative h-2 rounded-full bg-slate-800">
                      <div className="absolute top-0 h-2 w-px bg-slate-500" style={{ left: '50%' }} />
                      <div
                        className={`absolute top-0 h-2 rounded-full ${v >= 0 ? 'bg-emerald-400' : 'bg-red-400'}`}
                        style={v >= 0 ? { left: '50%', width: `${w}%` } : { right: '50%', width: `${w}%` }}
                      />
                    </div>
                    <span className="text-right tabular-nums">{v.toFixed(2)}</span>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
