import { addDays, calendarDay, isoDate, mondayOf, nbaDate } from '../dates'
import { isCourtPosition } from '../fantasy/nba'
import type { Player, WeekSchedule } from '../fantasy/types'
import { parseBoxScoreStarters, parseDepthChart, type DepthRow, type LineupSlot } from './lineups'
import { injuryKey, parseFantasyPositions, parseInjuries, parsePlayers, parseRoster, parseScoreboard, type EspnGame } from './parse'

// site.api.espn.com rejects browser requests; the site.web mirror allows them.
const SITE = 'https://site.web.api.espn.com/apis/site/v2/sports/basketball/nba'
const STATS = 'https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/statistics/byathlete'
const CORE = 'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba'
const FANTASY = 'https://lm-api-reads.fantasy.espn.com/apis/v3/games/fba/seasons'
const CACHE_KEY = 'nfc.nbaData.v5'
const MAX_AGE = 6 * 60 * 60_000
/** Box scores sampled per team to decide who usually starts. */
const RECENT_GAMES = 3
const ESTIMATED_STARTER_MIN = 26

export interface NbaData {
  monday: string
  fetchedAt: number
  hasFantasyPositions: boolean
  players: Player[]
  schedule: WeekSchedule
  teams: string[]
}

export type FetchJson = (url: string, init?: RequestInit) => Promise<unknown>

const defaultFetch: FetchJson = async (url, init) => {
  const res = await fetch(url, init)
  if (!res.ok) throw new Error(`ESPN ${res.status} for ${new URL(url).pathname}`)
  return res.json()
}

export async function fetchDepthChart(team: string): Promise<DepthRow[]> {
  // ESPN's cache ignores Origin, so a copy first fetched without one has no CORS header. A fresh key avoids it.
  return parseDepthChart(await defaultFetch(`${SITE}/teams/${encodeURIComponent(team.toLowerCase())}/depthcharts?_=${Date.now()}`))
}

function fetchGameRoster(event: string, team: string, fetchJson: FetchJson) {
  return fetchJson(`${CORE}/events/${event}/competitions/${event}/competitors/${team}/roster`).then(parseRoster)
}

export async function fetchBoxLineups(event: string, fetchJson: FetchJson = defaultFetch): Promise<Record<string, LineupSlot[]>> {
  const teams = parseBoxScoreStarters(await fetchJson(`${SITE}/summary?event=${encodeURIComponent(event)}`))
  const details = await Promise.allSettled(teams.map(async ({ team, slots }) => {
    if (!team.id || slots.every((s) => isCourtPosition(s.position))) return slots
    const roster = await fetchGameRoster(event, team.id, fetchJson)
    const roles = new Map(roster.filter((p) => p.starter).map((p) => [`espn:${p.playerId}`, p.position]))
    return slots.map((s) => ({ ...s, position: (s.player && roles.get(s.player.id)) ?? s.position }))
  }))
  return Object.fromEntries(teams.map(({ team, slots }, i) => {
    const result = details[i]
    if (result.status === 'fulfilled') return [team.abbreviation, result.value]
    console.warn(`Game positions unavailable for ${team.abbreviation}; using the ESPN box score.`, result.reason)
    return [team.abbreviation, slots]
  }))
}

/** ESPN names a season by the year it ends; it starts in October. */
export const espnSeason = (d: Date) => (d.getMonth() >= 7 ? d.getFullYear() + 1 : d.getFullYear())

async function pool<T, R>(items: T[], size: number, run: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      try {
        out[i] = { status: 'fulfilled', value: await run(items[i]) }
      } catch (reason) {
        out[i] = { status: 'rejected', reason }
      }
    }
  }))
  return out
}

export async function fetchNbaData(now = new Date(), fetchJson: FetchJson = defaultFetch): Promise<NbaData> {
  const today = calendarDay(nbaDate(now))
  const monday = mondayOf(today)
  const scoreboards = new Map<string, Promise<EspnGame[]>>()
  const scoreboard = (d: Date) => {
    const key = isoDate(d)
    let p = scoreboards.get(key)
    if (!p) {
      p = fetchJson(`${SITE}/scoreboard?dates=${key.replaceAll('-', '')}`).then(parseScoreboard)
      scoreboards.set(key, p)
    }
    return p
  }

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const season = espnSeason(today)
  const [playersJson, injuriesJson, week, [positions]] = await Promise.all([
    fetchJson(`${STATS}?region=us&lang=en&contentorigin=espn&isqualified=false&limit=1000&season=${season}&seasontype=2`),
    fetchJson(`${SITE}/injuries`).catch(() => ({ injuries: [] })),
    Promise.all(weekDays.map(scoreboard)),
    Promise.allSettled([fetchJson(`${FANTASY}/${season}/players?view=players_wl`, {
      headers: { 'X-Fantasy-Filter': JSON.stringify({ players: { limit: 2000 } }) },
    }).then(parseFantasyPositions)]),
  ])
  const players = parsePlayers(playersJson)
  if (players.length < 150) throw new Error('NBA season statistics are not available yet.')
  const teams = [...new Set(players.map((p) => p.nbaTeam))].sort()

  // Walk back from today until every team has a few finished games to read starters from.
  const recent = new Map<string, { event: string; team: string }[]>(teams.map((t) => [t, []]))
  for (let back = 0; back < 16; back += 4) {
    const days = [0, 1, 2, 3].map((i) => addDays(today, -(back + i)))
    const boards = await Promise.all(days.map((d) => scoreboard(d).catch(() => [])))
    for (const games of boards) {
      for (const g of games.filter((x) => x.final)) {
        for (const side of [g.home, g.away]) {
          const list = recent.get(side.abbr)
          if (list && list.length < RECENT_GAMES && !list.some((x) => x.event === g.id)) list.push({ event: g.id, team: side.id })
        }
      }
    }
    if ([...recent.values()].every((l) => l.length >= RECENT_GAMES)) break
  }

  const jobs = [...recent.entries()].flatMap(([abbr, games]) => games.map((g) => ({ abbr, ...g })))
  const rosters = await pool(jobs, 8, (j) => fetchGameRoster(j.event, j.team, fetchJson))
  const played = new Map<string, number>()
  const starts = new Map<string, number>()
  for (const r of rosters) {
    if (r.status !== 'fulfilled') continue
    for (const e of r.value) {
      if (!e.played) continue
      played.set(e.playerId, (played.get(e.playerId) ?? 0) + 1)
      if (e.starter) starts.set(e.playerId, (starts.get(e.playerId) ?? 0) + 1)
    }
  }

  const injuries = parseInjuries(injuriesJson)
  for (const p of players) {
    if (positions.status === 'fulfilled') p.positions = positions.value.get(p.id) ?? p.positions
    const espnId = p.id.slice(5)
    const games = played.get(espnId) ?? 0
    // Players who sat out the sampled games (injury, rest) are judged by their season minutes.
    p.recentStarts = games > 0
      ? { started: starts.get(espnId) ?? 0, games }
      : { started: p.season.min >= ESTIMATED_STARTER_MIN ? 1 : 0, games: 1, estimated: true }
    p.injury = injuries.get(injuryKey(p.nbaTeam, p.name))
  }

  const seen = new Set<string>()
  return {
    monday: isoDate(monday),
    fetchedAt: now.getTime(),
    hasFantasyPositions: positions.status === 'fulfilled',
    players,
    teams,
    schedule: {
      days: weekDays.map(isoDate),
      // The scoreboard owns the game date, even if tipoff is after midnight elsewhere.
      games: week.map((board) => board.flatMap((g) => {
        if (seen.has(g.id)) return []
        seen.add(g.id)
        return [{ home: g.home.abbr, away: g.away.abbr, tipoff: g.date, boxScoreId: g.final ? g.id : undefined }]
      })),
    },
  }
}

function readCache(): NbaData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    return raw ? (JSON.parse(raw) as NbaData) : null
  } catch {
    return null
  }
}

/** Real NBA players, this week's schedule and recent starters; cached for a few hours. */
export async function loadNbaData(now = new Date(), fetchJson: FetchJson = defaultFetch): Promise<NbaData> {
  const cached = readCache()
  const sameWeek = cached && cached.monday === isoDate(mondayOf(calendarDay(nbaDate(now))))
  if (sameWeek && now.getTime() - cached.fetchedAt < MAX_AGE) return cached
  try {
    const data = await fetchNbaData(now, fetchJson)
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(data))
    } catch {
      // Storage full or unavailable: the data still works for this session.
    }
    return data
  } catch (error) {
    if (sameWeek) return cached
    throw error
  }
}
