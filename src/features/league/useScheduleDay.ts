import { useEffect, useState } from 'react'
import { nbaDate } from '../../data/dates'

export function useScheduleDay() {
  const [day, setDay] = useState(() => nbaDate())
  useEffect(() => {
    let timer: number
    const sync = () => {
      setDay(nbaDate())
      window.clearTimeout(timer)
      timer = window.setTimeout(sync, 60_000 - Date.now() % 60_000)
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
