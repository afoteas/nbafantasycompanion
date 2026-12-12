import { gameFor, opponentLabel } from '../analysis/stats'
import { dayName, dayNumber, tipoffTime } from '../../ui/format'
import { useSnapshot } from './snapshot'

/** An NBA team's games this fantasy week, Monday to Sunday. */
export function TeamWeek({ team }: { team: string }) {
  const snap = useSnapshot()
  return (
    <div className="grid grid-cols-7 gap-1 text-center text-[10px]">
      {snap.schedule.days.map((iso, i) => {
        const g = gameFor(team, snap.schedule.games[i])
        return (
          <div key={iso} className={`rounded-lg py-1 ${i < snap.todayIndex ? 'opacity-40' : ''} ${g ? 'bg-emerald-500/15 text-emerald-200' : 'bg-slate-900 text-slate-600'}`}>
            <div>{i === snap.todayIndex ? 'Today' : dayName(iso)} {dayNumber(iso)}</div>
            <div className="font-semibold">{g ? opponentLabel(team, g) : '—'}</div>
            {g?.tipoff && <time dateTime={g.tipoff}>{tipoffTime(g.tipoff, iso)}</time>}
          </div>
        )
      })}
    </div>
  )
}
