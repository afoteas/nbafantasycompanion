import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { CountKey, FantasyTeam, LeagueSnapshot } from '../../data/fantasy/types'
import { activeOnDay, defaultRanking, forecastMatchup, remainingDays, type MatchupForecast } from '../analysis/simulate'
import { formatCategory } from '../analysis/stats'
import { Card, ProbBar, SectionTitle, Segmented, TeamAvatar } from '../../ui/kit'
import { dayName, pct, probColor } from '../../ui/format'
import { teamByKey, useSnapshot } from './snapshot'

const ME = '#8b5cf6'
const THEM = '#f97316'

export function MatchupPage() {
  const snap = useSnapshot()
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState<'projected' | 'current'>('projected')
  const teams = teamByKey(snap)
  const focus = params.get('team') ?? snap.myTeamKey
  const pair = snap.matchups.find((m) => m.includes(focus)) ?? snap.matchups[0]
  const [a, b] = pair ? (pair[0] === focus ? pair : [pair[1], pair[0]]) : ['', '']
  const forecast = useMemo(() => (a ? forecastMatchup(snap, a, b) : null), [snap, a, b])

  if (!forecast) {
    return <Card className="p-4 text-sm text-slate-300">Rotisserie leagues have no weekly matchup. See <Link className="underline" to="../league">League</Link> for category ranks.</Card>
  }

  const ta = teams.get(a)!
  const tb = teams.get(b)!
  return (
    <>
      <label className="block">
        <span className="sr-only">Matchup</span>
        <select
          value={a}
          onChange={(e) => setParams(e.target.value === snap.myTeamKey ? {} : { team: e.target.value }, { replace: true })}
          className="w-full rounded-xl border border-white/5 bg-slate-900 px-3 py-2 text-sm"
        >
          {snap.matchups.map((m) => {
            const [x, y] = m[1] === snap.myTeamKey ? [m[1], m[0]] : m
            return (
              <option key={x} value={x}>
                {x === snap.myTeamKey ? '★ ' : ''}{teams.get(x)!.name} vs {teams.get(y)!.name}
              </option>
            )
          })}
        </select>
      </label>

      <Hero snap={snap} forecast={forecast} a={ta} b={tb} view={view} />

      <Segmented
        label="Values"
        value={view}
        onChange={setView}
        options={[{ value: 'projected', label: 'Projected' }, { value: 'current', label: 'Week to date' }]}
      />

      {forecast.points ? <PointsBreakdown snap={snap} a={a} b={b} view={view} /> : <CategoryRows forecast={forecast} view={view} />}

      <GamesLeft snap={snap} a={ta} b={tb} forecast={forecast} />
    </>
  )
}

function Hero({ snap, forecast, a, b, view }: {
  snap: LeagueSnapshot; forecast: MatchupForecast; a: FantasyTeam; b: FantasyTeam; view: 'projected' | 'current'
}) {
  const record = (t: FantasyTeam) => `${t.wins}-${t.losses}${t.ties ? `-${t.ties}` : ''}`
  const score = forecast.points
    ? (view === 'projected' ? forecast.points.projected : forecast.points.current).map((n) => n.toFixed(1))
    : view === 'projected'
      ? [Math.round(forecast.projectedScore[0]), Math.round(forecast.projectedScore[1])]
      : forecast.currentScore
  return (
    <Card className="overflow-hidden">
      <div className="bg-gradient-to-br from-violet-600/25 via-transparent to-orange-500/20 p-4">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <TeamSide team={a} record={record(a)} mine={a.key === snap.myTeamKey} />
          <div className="text-center">
            <div className="text-3xl font-bold tabular-nums" data-testid="matchup-score">{score[0]}<span className="px-1 text-slate-500">–</span>{score[1]}</div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">{view === 'projected' ? 'Projected' : 'Now'}</div>
          </div>
          <TeamSide team={b} record={record(b)} mine={b.key === snap.myTeamKey} right />
        </div>
        <div className="mt-4 space-y-1">
          <div className="flex justify-between text-xs font-semibold">
            <span style={{ color: ME }}>{pct(forecast.winProb)} win</span>
            <span className="text-slate-400">Win probability</span>
            <span style={{ color: THEM }}>{pct(1 - forecast.winProb)}</span>
          </div>
          <ProbBar value={forecast.winProb} left={ME} right={THEM} />
        </div>
      </div>
    </Card>
  )
}

function TeamSide({ team, record, mine, right }: { team: FantasyTeam; record: string; mine: boolean; right?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${right ? 'items-end text-right' : 'items-start'}`}>
      <TeamAvatar team={team} size="h-12 w-12 text-base" />
      <span className="w-full truncate text-sm font-semibold">{team.name}</span>
      <span className="text-xs text-slate-400">{record}{mine ? ' · You' : ` · ${team.manager}`}</span>
    </div>
  )
}

function CategoryRows({ forecast, view }: { forecast: MatchupForecast; view: 'projected' | 'current' }) {
  return (
    <Card className="divide-y divide-white/5">
      {forecast.categories.map((f) => {
        const [x, y] = view === 'projected' ? f.projected : f.current
        const p = f.winProb
        const lead = Math.abs(x - y) < 1e-9 ? 0 : (x > y) !== Boolean(f.cat.lowerIsBetter) ? 1 : -1
        return (
          <div key={f.cat.id} className="grid grid-cols-[3.5rem_1fr_auto_1fr] items-center gap-2 px-3 py-2.5" data-testid={`cat-${f.cat.id}`}>
            <span className={`rounded-md px-1.5 py-0.5 text-center text-xs font-bold tabular-nums ${probColor(p)}`}>{pct(p)}</span>
            <span className={`text-right tabular-nums ${lead > 0 ? 'font-semibold text-white' : 'text-slate-400'}`}>{formatCategory(f.cat, round(f.cat.ratio, x))}</span>
            <span className="w-12 text-center text-xs font-semibold text-slate-300">{f.cat.label}</span>
            <span className={`tabular-nums ${lead < 0 ? 'font-semibold text-white' : 'text-slate-400'}`}>{formatCategory(f.cat, round(f.cat.ratio, y))}</span>
          </div>
        )
      })}
    </Card>
  )
}

const round = (ratio: unknown, v: number) => (ratio ? v : Math.round(v))

const POINT_LABELS: Partial<Record<CountKey, string>> = { pts: 'PTS', reb: 'REB', ast: 'AST', stl: 'STL', blk: 'BLK', tov: 'TO' }

function PointsBreakdown({ snap, a, b, view }: { snap: LeagueSnapshot; a: string; b: string; view: 'projected' | 'current' }) {
  const rank = useMemo(() => defaultRanking(snap), [snap])
  const days = remainingDays(snap)
  const totals = [a, b].map((key) => {
    const base = { ...snap.current[key] }
    if (view === 'projected') {
      for (const d of days) for (const p of activeOnDay(snap, key, d, rank)) {
        for (const k of Object.keys(POINT_LABELS) as CountKey[]) base[k] += p.season[k]
      }
    }
    return base
  })
  return (
    <Card className="divide-y divide-white/5">
      {Object.entries(snap.pointWeights ?? {}).map(([k, w]) => {
        const key = k as CountKey
        const x = totals[0][key] * (w ?? 0)
        const y = totals[1][key] * (w ?? 0)
        return (
          <div key={k} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-2.5 text-sm">
            <span className="text-right tabular-nums">{Math.round(totals[0][key])} <span className="text-xs text-slate-500">({x.toFixed(1)})</span></span>
            <span className="w-20 text-center text-xs font-semibold text-slate-300">{POINT_LABELS[key]} ×{w}</span>
            <span className="tabular-nums">{Math.round(totals[1][key])} <span className="text-xs text-slate-500">({y.toFixed(1)})</span></span>
          </div>
        )
      })}
    </Card>
  )
}

function GamesLeft({ snap, a, b, forecast }: { snap: LeagueSnapshot; a: FantasyTeam; b: FantasyTeam; forecast: MatchupForecast }) {
  const rank = useMemo(() => defaultRanking(snap), [snap])
  const days = remainingDays(snap)
  return (
    <>
      <SectionTitle aside={<Link to="../schedule" className="text-violet-300">Full schedule</Link>}>Games left this week</SectionTitle>
      <Card className="p-3">
        <div className="mb-3 flex justify-between text-sm">
          <span><b className="text-lg tabular-nums" style={{ color: ME }}>{forecast.gamesLeft[0]}</b> <span className="text-slate-400">{a.name}</span></span>
          <span><span className="text-slate-400">{b.name}</span> <b className="text-lg tabular-nums" style={{ color: THEM }}>{forecast.gamesLeft[1]}</b></span>
        </div>
        {days.length === 0 ? (
          <p className="text-sm text-slate-400">The week is over.</p>
        ) : (
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
            {days.map((d) => {
              const x = activeOnDay(snap, a.key, d, rank).length
              const y = activeOnDay(snap, b.key, d, rank).length
              return (
                <div key={d} className="rounded-lg bg-slate-800/60 py-1.5 text-center">
                  <div className="text-[11px] text-slate-400">{d === snap.todayIndex ? 'Today' : dayName(snap.schedule.days[d])}</div>
                  <div className="text-sm font-semibold tabular-nums"><span style={{ color: ME }}>{x}</span><span className="text-slate-600"> · </span><span style={{ color: THEM }}>{y}</span></div>
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </>
  )
}
