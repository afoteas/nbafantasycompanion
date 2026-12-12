import type { Player } from '../../data/fantasy/types'
import { opponentOf } from '../analysis/stats'
import { teamInitials } from '../../ui/format'
import { useSnapshot } from './snapshot'

/** Who owns a player in this league: MINE, OPP, FA, or the other fantasy team's initials. */
export function OwnerTag({ player }: { player: Pick<Player, 'owner'> }) {
  const snap = useSnapshot()
  if (!player.owner) return <span className="shrink-0 rounded bg-emerald-500/20 px-1 text-[10px] font-bold text-emerald-200">FA</span>
  if (player.owner === snap.myTeamKey) return <span className="shrink-0 rounded bg-violet-500/25 px-1 text-[10px] font-bold text-violet-200">MINE</span>
  if (player.owner === opponentOf(snap, snap.myTeamKey)) return <span className="shrink-0 rounded bg-orange-500/20 px-1 text-[10px] font-bold text-orange-200">OPP</span>
  const team = snap.teams.find((t) => t.key === player.owner)
  if (!team) return null
  return (
    <span title={team.name} aria-label={`Owned by ${team.name}`} className="inline-flex shrink-0 items-center gap-0.5 rounded bg-slate-700/60 px-1 text-[10px] font-bold text-slate-200">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ background: team.color }} />
      <span aria-hidden="true">{teamInitials(team.name)}</span>
    </span>
  )
}

/** Every fantasy team as select options: mine first, then this week's opponent, then the rest by name. */
export function FantasyTeamOptions() {
  const snap = useSnapshot()
  const opponent = opponentOf(snap, snap.myTeamKey)
  const rank = (key: string) => (key === snap.myTeamKey ? 0 : key === opponent ? 1 : 2)
  return [...snap.teams]
    .sort((a, b) => rank(a.key) - rank(b.key) || a.name.localeCompare(b.name))
    .map((t) => (
      <option key={t.key} value={t.key}>
        {t.key === snap.myTeamKey ? `★ ${t.name} (you)` : t.key === opponent ? `${t.name} · your opponent` : `${t.name} · ${t.manager}`}
      </option>
    ))
}
