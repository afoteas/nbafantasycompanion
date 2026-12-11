import { useEffect, useState } from 'react'
import { isoDate } from '../../data/dates'

function localCalendar(now: Date) {
  return { today: isoDate(now), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }
}

export function useScheduleDay() {
  const [day, setDay] = useState(() => localCalendar(new Date()))
  useEffect(() => {
    let timer: number
    const sync = () => {
      const now = new Date()
      const next = localCalendar(now)
      setDay((previous) => previous.today === next.today && previous.timeZone === next.timeZone ? previous : next)
      const midnight = new Date(now)
      midnight.setHours(24, 0, 0, 0)
      window.clearTimeout(timer)
      timer = window.setTimeout(sync, midnight.getTime() - now.getTime())
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('focus', sync)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('focus', sync)
    }
  }, [])
  return day
}
