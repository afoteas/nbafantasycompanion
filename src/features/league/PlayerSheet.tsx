import { useEffect, useMemo, useState } from 'react'
import type { CountKey, Player, StatLine } from '../../data/fantasy/types'
import { derivedStats, fantasyPoints, isUsualStarter, leagueTotals, startsLabel, per36, playerValues } from '../analysis/stats'
import { Icon, InjuryTag, StarterTag } from '../../ui/kit'
import { positionLabel } from '../../ui/format'
import { teamByKey, useSnapshot } from './snapshot'
import { TeamWeek } from './TeamWeek'

const f1 = (n: number) => n.toFixed(1)
const f3 = (n: number) => n.toFixed(3).replace(/^0/, '')
const pctOf = (made: number, att: number) => (att > 0 ? f3(made / att) : '—')
const STAT_LABELS: Record<CountKey, string> = {
  pts: 'PTS', reb: 'REB', ast: 'AST', stl: 'STL', blk: 'BLK', tov: 'TO', fg3m: '3PM', fg3a: '3PA', fgm: 'FGM', fga: 'FGA', ftm: 'FTM', fta: 'FTA',
}

interface Metric {
  label: string
  value: string
  name: string
  help: string
  /** League-wide value of the same metric, when one is meaningful. */
  average?: string
}

export function PlayerSheet({ player, onClose }: { player: Player; onClose: () => void }) {
  const snap = useSnapshot()
  const owner = player.owner ? teamByKey(snap).get(player.owner) : undefined
  const values = useMemo(() => playerValues(snap.players, snap.categories), [snap])
  const league = useMemo(() => derivedStats(leagueTotals(snap.players)), [snap])
  const [help, setHelp] = useState(false)
  const z = values.get(player.id)
  const d = derivedStats(player.season)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const rows: [string, StatLine][] = [['Season', player.season], ...(snap.hasLast14 ? [['Last 14', player.last14] as [string, StatLine]] : []), ['Per 36', per36(player.season)]]
  const weights = snap.pointWeights
  const advanced: Metric[] = [
    { label: 'TS%', value: f3(d.tsPct), average: f3(league.tsPct), name: 'True shooting percentage',
      help: 'Scoring efficiency that counts threes and free throws: PTS ÷ (2 × (FGA + 0.44 × FTA)). The 0.44 estimates how many possessions his free throws used. Higher is better.' },
    { label: 'eFG%', value: f3(d.efgPct), average: f3(league.efgPct), name: 'Effective field goal percentage',
      help: 'Field goal percentage that counts a made three as 1.5 makes, because it is worth 3 points: (FGM + 0.5 × 3PM) ÷ FGA. Free throws are left out.' },
    { label: 'AST/TO', value: d.astTo.toFixed(2), average: league.astTo.toFixed(2), name: 'Assist-to-turnover ratio',
      help: 'Assists per turnover: how much he creates for teammates without losing the ball. With no turnovers it shows his assists.' },
    { label: 'STL+BLK', value: f1(d.stocks), name: 'Steals plus blocks ("stocks")',
      help: 'Steals and blocks per game combined. Few players produce a lot of both, which makes them scarce fantasy stats.' },
    { label: 'Usage/36', value: f1(d.usage36), average: f1(league.usage36), name: 'Usage per 36 minutes',
      help: 'Possessions he finishes per 36 minutes with a shot, free throws or a turnover: (FGA + 0.44 × FTA + TO) × 36 ÷ MIN. Higher means more of the offense runs through him. Estimated from his own stats, so it is not the NBA\u2019s team-based USG%.' },
    { label: '3PA rate', value: f3(d.threeRate), average: f3(league.threeRate), name: 'Three-point attempt rate',
      help: 'Share of his field goal attempts taken from three: 3PA ÷ FGA.' },
    { label: 'FT rate', value: f3(d.ftRate), average: f3(league.ftRate), name: 'Free throw rate',
      help: 'Free throw attempts per field goal attempt: FTA ÷ FGA. A high rate means he gets to the line often, so his FT% moves your team\u2019s FT% more.' },
    weights
      ? { label: 'FP/G', value: f1(fantasyPoints(player.season, weights)), name: 'Fantasy points per game',
          help: `His season averages scored with your league\u2019s points: ${Object.entries(weights).map(([k, w]) => `${STAT_LABELS[k as CountKey]} ×${w}`).join(', ')}.` }
      : { label: 'Value', value: (z?.total ?? 0).toFixed(2), name: 'Fantasy value (z-score total)',
          help: `Sum of his z-scores in your ${snap.categories.length} categories. Each z-score compares his season per-game stats with the 156 players who average the most minutes: 0 is average for that group and +1 is one standard deviation better. FG% and FT% are weighted by attempts, and fewer turnovers score higher.` },
  ]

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

        <div className="mt-4">
          <TeamWeek team={player.nbaTeam} />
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

        <div className="mt-4 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Advanced</h3>
          <button
            type="button"
            aria-expanded={help}
            aria-controls="advanced-help"
            onClick={() => setHelp(!help)}
            className="flex items-center gap-1 rounded-full px-2 py-0.5 text-xs text-violet-300 hover:bg-slate-800"
          >
            <Icon name="help" className="h-4 w-4" />
            {help ? 'Hide help' : 'What do these mean?'}
          </button>
        </div>
        <dl className="mt-2 grid grid-cols-4 gap-2 text-center">
          {advanced.map((m) => (
            <div key={m.label} className="rounded-xl bg-slate-900 p-2">
              <dt className="text-[10px] text-slate-500">{m.label}</dt>
              <dd className="text-sm font-semibold tabular-nums">{m.value}</dd>
            </div>
          ))}
        </dl>
        {help && (
          <div id="advanced-help" className="mt-2 space-y-2 rounded-xl bg-slate-900 p-3 text-xs">
            <p className="text-slate-400">All values use season per-game averages. League avg combines the season totals of every NBA player in the app.</p>
            <dl className="space-y-2">
              {advanced.map((m) => (
                <div key={m.label}>
                  <dt className="flex items-baseline justify-between gap-2">
                    <span><b className="text-slate-100">{m.label}</b> <span className="text-slate-400">{m.name}</span></span>
                    {m.average && <span className="shrink-0 tabular-nums text-slate-500">League avg {m.average}</span>}
                  </dt>
                  <dd className="text-slate-300">{m.help}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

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
