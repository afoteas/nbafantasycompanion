export function probColor(p: number): string {
  if (p >= 0.65) return 'text-emerald-300 bg-emerald-500/15'
  if (p >= 0.35) return 'text-amber-300 bg-amber-500/15'
  return 'text-red-300 bg-red-500/15'
}

export const pct = (p: number) => `${Math.round(p * 100)}%`

export const dayName = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })

export const dayNumber = (iso: string) => Number(iso.slice(8, 10))

export const fullDay = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

export const tipoffTime = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** Yahoo-style eligibility, e.g. PG/SG, without the G/F umbrella positions. */
export function positionLabel(positions: string[]): string {
  const specific = positions.filter((x) => x.length === 2 || x === 'C')
  return (specific.length ? specific : positions).join('/')
}
