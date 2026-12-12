import { DEFAULT_POINT_WEIGHTS, NINE_CATS, addTotals, emptyTotals, playerValues } from '../features/analysis/stats'
import { mulberry32, playDays, defaultRanking, sampleGame, type Rng } from '../features/analysis/simulate'
import { standingsRecord } from '../features/analysis/whatif'
import type { FantasyTeam, LeagueSnapshot, NbaGame, Player, StatLine, Totals, WeekResult, WeekSchedule } from './fantasy/types'
import type { NbaData } from './espn/nbaData'
import type { League } from './yahoo/leagues'
import { NBA_TEAMS } from './fantasy/nba'
import { calendarDay, isoDate, mondayOf, nbaDate, weekdayIndex } from './dates'


const FIRST = [
  'Jalen', 'Marcus', 'Darius', 'Tyrese', 'Malik', 'Andre', 'Isaiah', 'Caleb', 'Jordan', 'Devin', 'Cameron', 'Trey',
  'Elijah', 'Xavier', 'Miles', 'Jaylen', 'Keon', 'Damon', 'Nikola', 'Luka', 'Bogdan', 'Lauri', 'Rudy', 'Evan',
  'Aaron', 'Derrick', 'Zion', 'Scottie', 'Paolo', 'Franz', 'Cade', 'Jabari', 'Kobe', 'Amen', 'Ausar', 'Dyson',
  'Reed', 'Collin', 'Austin', 'Brandon', 'Kevin', 'Victor', 'Alperen', 'Domantas', 'Josh', 'Walker', 'Desmond', 'Mikal',
]
const LAST = [
  'Carter', 'Brooks', 'Hayes', 'Mitchell', 'Coleman', 'Porter', 'Bennett', 'Ellis', 'Grant', 'Harper', 'Jenkins',
  'Lawson', 'Monroe', 'Nash', 'Owens', 'Pierce', 'Reid', 'Sutton', 'Tate', 'Vaughn', 'Wallace', 'Young', 'Banks',
  'Crawford', 'Dawson', 'Fields', 'Gibson', 'Holloway', 'Ingram', 'Jacobs', 'Kemp', 'Lowry', 'Marshall', 'Noel',
  'Oakley', 'Payton', 'Quinn', 'Rivers', 'Simmons', 'Thornton', 'Vasquez', 'Whitfield', 'Kovac', 'Petrov', 'Markkanen',
  'Silva', 'Duarte', 'Okafor', 'Adeyemi', 'Nwosu',
]

const FANTASY_NAMES = [
  'Splash Mountain', 'Glass Cleaners', 'Paint Protectors', 'Dime Droppers', 'Board Men', 'Fast Breakers',
  'Logo Lotto', 'Zone Busters', 'Bench Mob', 'Full Court Press', 'Pick & Rollers', 'Clutch City',
  'Corner Threes', 'Hack-a-Team',
]
const MANAGERS = ['Nikos', 'Maria', 'Giorgos', 'Eleni', 'Kostas', 'Sofia', 'Dimitris', 'Anna', 'Yannis', 'Katerina', 'Petros', 'Ioanna', 'Alexis', 'Christina']
const COLORS = ['#8b5cf6', '#22c55e', '#f97316', '#06b6d4', '#ef4444', '#eab308', '#ec4899', '#14b8a6', '#6366f1', '#84cc16', '#f43f5e', '#0ea5e9', '#a855f7', '#10b981']

type Archetype = 'G' | 'F' | 'C'

/** Per-36 rates for an average rotation player of each archetype. */
const BASE: Record<Archetype, { fga: number; fg: number; fg3a: number; fg3: number; fta: number; ft: number; reb: number; ast: number; stl: number; blk: number; tov: number }> = {
  G: { fga: 15.5, fg: 0.45, fg3a: 7.2, fg3: 0.365, fta: 4.0, ft: 0.83, reb: 4.6, ast: 6.0, stl: 1.3, blk: 0.35, tov: 2.4 },
  F: { fga: 14.0, fg: 0.47, fg3a: 5.0, fg3: 0.355, fta: 3.8, ft: 0.78, reb: 7.4, ast: 3.1, stl: 1.1, blk: 0.8, tov: 1.8 },
  C: { fga: 12.0, fg: 0.56, fg3a: 1.6, fg3: 0.33, fta: 4.4, ft: 0.69, reb: 11.8, ast: 2.7, stl: 0.9, blk: 1.9, tov: 2.0 },
}

const ROSTER_SLOTS: { pos: string[]; arch: Archetype }[] = [
  { pos: ['PG'], arch: 'G' }, { pos: ['SG', 'SF'], arch: 'G' }, { pos: ['SF', 'PF'], arch: 'F' },
  { pos: ['PF', 'C'], arch: 'F' }, { pos: ['C'], arch: 'C' }, { pos: ['PG', 'SG'], arch: 'G' },
  { pos: ['SG'], arch: 'G' }, { pos: ['SF'], arch: 'F' }, { pos: ['PF'], arch: 'F' }, { pos: ['C'], arch: 'C' },
  { pos: ['PG'], arch: 'G' }, { pos: ['SF', 'PF'], arch: 'F' }, { pos: ['C'], arch: 'C' },
]

const between = (rng: Rng, lo: number, hi: number) => lo + (hi - lo) * rng()
const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d

function hash(text: string): number {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

function statLine(arch: Archetype, talent: number, min: number, gp: number, gs: number, rng: Rng): StatLine {
  const b = BASE[arch]
  const f = min / 36
  const fga = b.fga * talent ** 1.05 * between(rng, 0.88, 1.12) * f
  const fg3a = Math.min(fga * 0.75, b.fg3a * between(rng, 0.5, 1.5) * f)
  const fta = b.fta * talent ** 1.3 * between(rng, 0.7, 1.3) * f
  const fgm = fga * (b.fg + between(rng, -0.04, 0.045))
  const fg3m = Math.min(fgm * 0.9, fg3a * (b.fg3 + between(rng, -0.05, 0.05)))
  const ftm = fta * Math.min(0.94, b.ft + between(rng, -0.08, 0.08))
  return {
    gp, gs, min: round(min),
    fga: round(fga), fgm: round(fgm), fg3a: round(fg3a), fg3m: round(fg3m), fta: round(fta), ftm: round(ftm),
    pts: round(2 * fgm + fg3m + ftm),
    reb: round(b.reb * talent ** 0.5 * between(rng, 0.75, 1.25) * f),
    ast: round(b.ast * talent ** 0.8 * between(rng, 0.6, 1.4) * f),
    stl: round(b.stl * talent ** 0.4 * between(rng, 0.7, 1.3) * f),
    blk: round(b.blk * talent ** 0.4 * between(rng, 0.5, 1.6) * f),
    tov: round(b.tov * talent ** 1.1 * between(rng, 0.8, 1.2) * f),
  }
}

function recent(s: StatLine, rng: Rng): StatLine {
  const minScale = between(rng, 0.85, 1.15)
  const out = { ...s, gp: Math.min(s.gp, 6 + Math.floor(rng() * 2)), min: round(s.min * minScale) }
  out.gs = s.gp > 0 ? Math.round(out.gp * (s.gs / s.gp)) : 0
  for (const k of ['pts', 'reb', 'ast', 'stl', 'blk', 'tov', 'fg3a', 'fga', 'fta'] as const) {
    out[k] = round(s[k] * minScale * between(rng, 0.8, 1.2))
  }
  out.fgm = round(out.fga * (s.fga > 0 ? s.fgm / s.fga : 0) * between(rng, 0.92, 1.08))
  out.fg3m = round(Math.min(out.fgm, out.fg3a * (s.fg3a > 0 ? s.fg3m / s.fg3a : 0) * between(rng, 0.85, 1.15)))
  out.ftm = round(Math.min(out.fta, out.fta * (s.fta > 0 ? s.ftm / s.fta : 0) * between(rng, 0.95, 1.05)))
  out.pts = round(2 * out.fgm + out.fg3m + out.ftm)
  return out
}

function nbaPlayers(rng: Rng, teamGames: number): Player[] {
  const used = new Set<string>()
  const name = () => {
    for (;;) {
      const n = `${FIRST[Math.floor(rng() * FIRST.length)]} ${LAST[Math.floor(rng() * LAST.length)]}`
      if (!used.has(n)) {
        used.add(n)
        return n
      }
    }
  }
  const players: Player[] = []
  for (const team of NBA_TEAMS) {
    const star = Math.floor(rng() * 5)
    // Some teams have a sixth man who starts part of the time.
    const swing = rng() < 0.35 ? 5 + Math.floor(rng() * 3) : -1
    ROSTER_SLOTS.forEach((slot, i) => {
      const starter = i < 5
      const talent = i === star ? between(rng, 1.3, 1.6) : starter ? between(rng, 0.9, 1.2) : i < 9 ? between(rng, 0.75, 1.0) : between(rng, 0.6, 0.85)
      const min = i === star ? between(rng, 33, 37) : starter ? between(rng, 27, 34) : i < 9 ? between(rng, 17, 26) : between(rng, 7, 14)
      const gp = Math.max(1, teamGames - Math.floor(rng() * (i < 9 ? 6 : 14)))
      const gs = starter ? gp - Math.floor(rng() * 4) : i === swing ? Math.round(gp * between(rng, 0.35, 0.6)) : Math.floor(rng() * 3)
      const season = statLine(slot.arch, talent, min, gp, Math.max(0, gs), rng)
      const r = rng()
      players.push({
        id: `${team}-${i}`,
        name: name(),
        nbaTeam: team,
        positions: [...slot.pos],
        injury: r < 0.04 ? 'GTD' : r < 0.065 ? 'O' : undefined,
        season,
        last14: recent(season, rng),
        owner: null,
      })
    })
  }
  return players
}

export function demoSchedule(rng: Rng, monday: Date): WeekSchedule {
  const need = new Map(NBA_TEAMS.map((t) => [t, rng() < 0.45 ? 4 : 3]))
  const days: string[] = []
  const games: NbaGame[][] = []
  const lastPlayed = new Map<string, number>()
  for (let d = 0; d < 7; d++) {
    const date = new Date(monday)
    date.setDate(monday.getDate() + d)
    days.push(isoDate(date))
    const maxGames = Math.max(3, [8, 5, 10, 6, 9, 7, 8][d] + Math.floor(rng() * 5) - 2)
    const candidates = shuffle(NBA_TEAMS.filter((t) => need.get(t)! > 0), rng)
      // Teams with more games still to schedule and no game yesterday go first.
      .sort((a, b) => need.get(b)! - need.get(a)! + ((lastPlayed.get(a) === d - 1 ? 1 : 0) - (lastPlayed.get(b) === d - 1 ? 1 : 0)) * 2)
      .slice(0, maxGames * 2)
    const day: NbaGame[] = []
    for (let i = 0; i + 1 < candidates.length; i += 2) {
      const [home, away] = rng() < 0.5 ? [candidates[i], candidates[i + 1]] : [candidates[i + 1], candidates[i]]
      day.push({ home, away })
      for (const t of [home, away]) {
        need.set(t, need.get(t)! - 1)
        lastPlayed.set(t, d)
      }
    }
    games.push(day)
  }
  return { days, games }
}

const cache = new Map<string, LeagueSnapshot>()

/** Week-by-week pairings: the circle method gives everyone a new opponent each week. */
export function roundRobin(keys: string[], week: number): [string, string][] {
  const n = keys.length - (keys.length % 2)
  if (n < 2) return []
  const ring = keys.slice(1, n)
  const r = (week - 1) % (n - 1)
  const rotated = [...ring.slice(ring.length - r), ...ring.slice(0, ring.length - r)]
  const order = [keys[0], ...rotated]
  return Array.from({ length: n / 2 }, (_, i) => [order[i], order[n - 1 - i]] as [string, string])
}

function pastWeek(players: Player[], teamKeys: string[], rng: Rng): Record<string, Totals> {
  const out: Record<string, Totals> = Object.fromEntries(teamKeys.map((k) => [k, emptyTotals()]))
  for (const p of players) {
    if (!p.owner) continue
    const games = rng() < 0.45 ? 4 : 3
    for (let g = 0; g < games; g++) {
      // Rest days, minor injuries and bench decisions.
      if (rng() < 0.12) continue
      addTotals(out[p.owner], sampleGame(p.season, rng))
    }
  }
  return out
}

/**
 * A complete fantasy league for demo mode. With real NBA data the players, schedule and
 * starters are real; teams, rosters and results are always simulated.
 */
export function demoSnapshot(league: League, now = calendarDay(nbaDate()), nba?: NbaData): LeagueSnapshot {
  const monday = mondayOf(now)
  const cacheKey = `${league.key}|${isoDate(monday)}|${now.getDay()}|${nba ? nba.fetchedAt : 'generated'}`
  const hit = cache.get(cacheKey)
  if (hit) return hit

  const rng = mulberry32(hash(league.key))
  const numTeams = league.numTeams ?? 12
  const points = league.scoringType === 'headpoint'
  const realGp = nba ? Math.max(...nba.players.map((p) => p.season.gp)) : 0
  const week = nba ? Math.max(1, Math.round(realGp / 3.4) + 1) : league.currentWeek ?? 1
  const players: Player[] = nba
    ? nba.players.map((p) => ({ ...p, owner: null }))
    : nbaPlayers(rng, Math.round((week - 1) * 3.4 + 2))
  const myIndex = Math.max(0, Number(league.myTeam?.key.split('.t.')[1] ?? 1) - 1) % numTeams

  const teams: FantasyTeam[] = Array.from({ length: numTeams }, (_, i) => ({
    key: `${league.key}.t.${i + 1}`,
    name: i === myIndex && league.myTeam ? league.myTeam.name : FANTASY_NAMES[(i + hash(league.key)) % FANTASY_NAMES.length],
    manager: i === myIndex ? 'You' : MANAGERS[i % MANAGERS.length],
    wins: 0, losses: 0, ties: 0,
    color: COLORS[i % COLORS.length],
  }))

  // Snake draft by value so rosters look like a real league.
  const values = playerValues(players, NINE_CATS)
  const byValue = [...players].sort((a, b) => values.get(b.id)!.total - values.get(a.id)!.total)
  const draftOrder = shuffle(teams.map((t) => t.key), rng)
  const rosterSize = 13
  for (let pick = 0; pick < rosterSize * numTeams; pick++) {
    const round = Math.floor(pick / numTeams)
    const slot = pick % numTeams
    const team = draftOrder[round % 2 === 0 ? slot : numTeams - 1 - slot]
    // Drafts are not perfect: managers sometimes reach a few spots.
    const idx = Math.min(byValue.length - 1, Math.floor(rng() ** 3 * 6))
    const [p] = byValue.splice(idx, 1)
    p.owner = team
  }

  const keys = shuffle(teams.map((t) => t.key), rng)
  const roto = league.scoringType === 'roto'
  const history: WeekResult[] = Array.from({ length: week - 1 }, (_, i) => ({
    week: i + 1,
    matchups: roto ? [] : roundRobin(keys, i + 1),
    totals: pastWeek(players, keys, rng),
  }))

  const snap: LeagueSnapshot = {
    league: { ...league, currentWeek: week },
    week,
    categories: NINE_CATS,
    pointWeights: points ? DEFAULT_POINT_WEIGHTS : undefined,
    teams,
    myTeamKey: teams[myIndex].key,
    players,
    matchups: roto ? [] : roundRobin(keys, week),
    current: {},
    schedule: nba ? nba.schedule : demoSchedule(rng, monday),
    todayIndex: weekdayIndex(now),
    activeSlots: 10,
    history,
    nbaTeams: nba ? nba.teams : NBA_TEAMS,
    source: nba ? 'espn' : 'generated',
    hasLast14: !nba,
  }
  for (const t of teams) Object.assign(t, standingsRecord(snap, t.key))
  const rank = defaultRanking(snap)
  const played = snap.schedule.days.map((_, i) => i).filter((i) => i < snap.todayIndex)
  for (const t of teams) snap.current[t.key] = playDays(snap, t.key, played, rank, rng)
  cache.set(cacheKey, snap)
  return snap
}
