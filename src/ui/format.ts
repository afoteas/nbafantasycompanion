import { calendarDay, isoDate } from '../data/dates'
import { isCourtPosition } from '../data/fantasy/nba'

export function probColor(p: number): string {
  if (p >= 0.65) return 'text-emerald-300 bg-emerald-500/15'
  if (p >= 0.35) return 'text-amber-300 bg-amber-500/15'
  return 'text-red-300 bg-red-500/15'
}

export const pct = (p: number) => `${Math.round(p * 100)}%`

export const dayName = (iso: string) =>
  calendarDay(iso).toLocaleDateString('en-US', { weekday: 'short' })

export const dayNumber = (iso: string) => Number(iso.slice(8, 10))

export const fullDay = (iso: string) =>
  calendarDay(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

export function tipoffTime(iso: string, gameDay: string) {
  const start = new Date(iso)
  const localDay = isoDate(start)
  const time = start.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  return `${localDay === gameDay ? '' : `${dayName(localDay)} `}${time} local`
}

export function positionLabel(positions: string[]): string {
  const specific = positions.filter(isCourtPosition)
  return (specific.length ? specific : positions).join('/') || '—'
}

export const teamInitials = (name: string) =>
  name.split(/\s+/).filter((w) => /[A-Za-z]/.test(w[0] ?? '')).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
