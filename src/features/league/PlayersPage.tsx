import { useMemo, useState } from 'react'
import { COURT_POSITIONS, type CourtPosition } from '../../data/fantasy/nba'
import type { Player, StatLine } from '../../data/fantasy/types'
import { fantasyPoints, gameFor, isUsualStarter, opponentLabel, per36, playerValues } from '../analysis/stats'
import { Card, Chip, Icon, InjuryTag, Segmented, StarterTag } from '../../ui/kit'
import { positionLabel, tipoffTime } from '../../ui/format'
import { FantasyTeamOptions } from './fantasyTeams'
import { PlayerSheet } from './PlayerSheet'
import { teamByKey, useSnapshot } from './snapshot'

/** 'all', 'fa' (free agents) or a fantasy team key. */
type Owner = string
type Mode = 'avg' | 'p36' | 'z'
type Window = 'season' | 'last14'

interface Column {
  key: string
  label: string
  value: (p: Player, s: StatLine) => number
  format: (n: number) => string
  /** Lower is better, so sort ascending by default. */
  asc?: boolean
}

const f1 = (n: number) => n.toFixed(1)
const f3 = (n: number) => (Number.isFinite(n) ? n.toFixed(3).replace(/^0/, '') : '—')
const ratio = (m: number, a: number) => (a > 0 ? m / a : NaN)
const signed = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}`

export function PlayersPage() {
  const snap = useSnapshot()
  const teams = teamByKey(snap)
  const [picked, setPicked] = useState<Owner>('all')
  const [pos, setPos] = useState<'all' | CourtPosition>('all')
  const [statWindow, setStatWindow] = useState<Window>('season')
  const [mode, setMode] = useState<Mode>('avg')
  const [today, setToday] = useState(false)
  const [startersOnly, setStartersOnly] = useState(false)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ key: string; asc: boolean }>({ key: 'value', asc: false })
  const [limit, setLimit] = useState(50)
  const [selected, setSelected] = useState<Player | null>(null)

  const values = useMemo(() => playerValues(snap.players, snap.categories, statWindow), [snap, statWindow])
  const todayGames = snap.schedule.games[snap.todayIndex] ?? []

  const valueColumn: Column = snap.pointWeights
    ? { key: 'value', label: 'FP/G', value: (_, s) => fantasyPoints(s, snap.pointWeights!), format: f1 }
    : { key: 'value', label: 'Value', value: (p) => values.get(p.id)?.total ?? 0, format: signed }

  const columns: Column[] = mode === 'z'
    ? [valueColumn, ...snap.categories.map<Column>((c) => ({ key: c.id, label: c.label, value: (p) => values.get(p.id)?.byCat[c.id] ?? 0, format: signed }))]
    : [
        valueColumn,
        { key: 'min', label: 'MIN', value: (_, s) => s.min, format: f1 },
        { key: 'pts', label: 'PTS', value: (_, s) => s.pts, format: f1 },
        { key: 'reb', label: 'REB', value: (_, s) => s.reb, format: f1 },
        { key: 'ast', label: 'AST', value: (_, s) => s.ast, format: f1 },
        { key: 'stl', label: 'STL', value: (_, s) => s.stl, format: f1 },
        { key: 'blk', label: 'BLK', value: (_, s) => s.blk, format: f1 },
        { key: 'fg3m', label: '3PM', value: (_, s) => s.fg3m, format: f1 },
        { key: 'fgp', label: 'FG%', value: (_, s) => ratio(s.fgm, s.fga), format: f3 },
        { key: 'ftp', label: 'FT%', value: (_, s) => ratio(s.ftm, s.fta), format: f3 },
        { key: 'tov', label: 'TO', value: (_, s) => s.tov, format: f1, asc: true },
      ]

  const line = (p: Player) => (mode === 'p36' ? per36(p[statWindow]) : p[statWindow])
  const needle = query.trim().toLowerCase()
  const owner = picked === 'all' || picked === 'fa' || teams.has(picked) ? picked : 'all'
  const rows = snap.players
    .filter((p) => owner === 'all' || (owner === 'fa' ? p.owner === null : p.owner === owner))
    .filter((p) => pos === 'all' || p.positions.includes(pos))
    .filter((p) => !today || gameFor(p.nbaTeam, todayGames))
    .filter((p) => !startersOnly || isUsualStarter(p))
    .filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.nbaTeam.toLowerCase() === needle)
    .filter((p) => mode !== 'p36' || p[statWindow].min >= 10)
  const col = columns.find((c) => c.key === sort.key) ?? valueColumn
  const sorted = rows
    .map((p) => ({ p, v: col.value(p, line(p)) }))
    .sort((a, b) => {
      if (!Number.isFinite(a.v)) return 1
      if (!Number.isFinite(b.v)) return -1
      return sort.asc ? a.v - b.v : b.v - a.v
    })

  return (
    <>
      <label className="flex items-center gap-2 rounded-xl border border-white/5 bg-slate-900 px-3 py-2">
        <Icon name="search" className="h-4 w-4 text-slate-500" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search player or NBA team (e.g. BOS)"
          aria-label="Search players"
          className="w-full bg-transparent text-sm outline-none placeholder:text-slate-600"
        />
      </label>

      <label className="block">
        <span className="sr-only">Owner</span>
        <select
          value={owner}
          onChange={(e) => setPicked(e.target.value)}
          className="w-full rounded-xl border border-white/5 bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="all">All players</option>
          <option value="fa">Free agents</option>
          <optgroup label="Fantasy teams">
            <FantasyTeamOptions />
          </optgroup>
        </select>
      </label>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {(['all', ...COURT_POSITIONS] as const).map((v) => (
          <Chip key={v} active={pos === v} onClick={() => setPos(v)}>{v === 'all' ? 'All pos' : v}</Chip>
        ))}
        <span className="w-px shrink-0 bg-slate-800" />
        <Chip active={today} onClick={() => setToday(!today)}>Team plays today</Chip>
        <Chip active={startersOnly} onClick={() => setStartersOnly(!startersOnly)}>Starters</Chip>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Segmented label="Stat window" value={statWindow} onChange={setStatWindow} options={[{ value: 'season', label: 'Season' }, ...(snap.hasLast14 ? [{ value: 'last14' as Window, label: 'Last 14' }] : [])]} />
        <Segmented label="Stat mode" value={mode} onChange={setMode} options={[{ value: 'avg', label: 'Avg' }, { value: 'p36', label: 'Per 36' }, ...(snap.pointWeights ? [] : [{ value: 'z' as Mode, label: 'Z' }])]} />
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full text-xs tabular-nums">
          <thead>
            <tr className="text-slate-400">
              <th className="sticky left-0 z-10 bg-slate-900 px-2 py-2 text-left font-medium">{sorted.length} players</th>
              {columns.map((c) => (
                <th key={c.key} className="px-1.5 py-2 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => setSort((s) => ({ key: c.key, asc: s.key === c.key ? !s.asc : Boolean(c.asc) }))}
                    className={sort.key === c.key ? 'text-violet-300' : ''}
                  >
                    {c.label}{sort.key === c.key ? (sort.asc ? '↑' : '↓') : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {sorted.slice(0, limit).map(({ p }) => {
              const g = gameFor(p.nbaTeam, todayGames)
              const s = line(p)
              const ownerTeam = p.owner ? teams.get(p.owner) : undefined
              return (
                <tr key={p.id} className={p.owner === snap.myTeamKey ? 'bg-violet-500/5' : ''}>
                  <td className="sticky left-0 z-10 bg-slate-900 px-2 py-1.5">
                    <button type="button" onClick={() => setSelected(p)} className="block max-w-[10.5rem] text-left">
                      <span className="flex items-center gap-1">
                        <span className="truncate font-medium text-slate-100">{p.name}</span>
                        <StarterTag starter={isUsualStarter(p)} />
                        <InjuryTag injury={p.injury} />
                      </span>
                      <span className="block truncate text-[10px] text-slate-500">
                        {p.nbaTeam} · {positionLabel(p.positions)} · {ownerTeam ? (p.owner === snap.myTeamKey ? 'Mine' : ownerTeam.name) : <span className="text-emerald-400">FA</span>}
                      </span>
                      {g && <span className="block text-[10px] text-violet-300">Today · {opponentLabel(p.nbaTeam, g)}{g.tipoff && ` · ${tipoffTime(g.tipoff, snap.schedule.days[snap.todayIndex])}`}</span>}
                    </button>
                  </td>
                  {columns.map((c) => {
                    const v = c.value(p, s)
                    const zTone = mode === 'z' || c.key === 'value' && !snap.pointWeights
                      ? v >= 1 ? 'text-emerald-300' : v <= -1 ? 'text-red-300' : 'text-slate-300'
                      : 'text-slate-200'
                    return <td key={c.key} className={`px-1.5 text-right ${zTone} ${c.key === 'value' ? 'font-semibold' : ''}`}>{c.format(v)}</td>
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>
      {sorted.length > limit && (
        <button type="button" onClick={() => setLimit(limit + 50)} className="w-full rounded-xl bg-slate-900 py-2 text-sm text-slate-300">Show more</button>
      )}
      <p className="px-1 text-xs text-slate-500">
        <b className="text-emerald-300">S</b> usual starter ({snap.source === 'espn' ? 'started at least two of his team\u2019s last three games' : 'started at least half his games'}) · <b>B</b> bench.
        {snap.pointWeights ? ' FP/G uses your league scoring.' : ' Value is the sum of category z-scores against the top fantasy players.'}
      </p>
      {selected && <PlayerSheet player={selected} onClose={() => setSelected(null)} />}
    </>
  )
}
