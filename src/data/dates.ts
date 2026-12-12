const easternDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
})

export const nbaDate = (now = new Date()) => easternDate.format(now)

/** A calendar date for date arithmetic, not a tipoff instant. */
export const calendarDay = (iso: string) => new Date(`${iso}T12:00:00`)

export function mondayOf(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function addDays(d: Date, days: number): Date {
  const out = new Date(d)
  out.setDate(d.getDate() + days)
  return out
}

/** Monday-based index of the day in its week. */
export const weekdayIndex = (d: Date) => (d.getDay() + 6) % 7
