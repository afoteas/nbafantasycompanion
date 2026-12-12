import type { ReactNode } from 'react'
import type { FantasyTeam, Injury } from '../data/fantasy/types'
import { teamInitials } from './format'

const PATHS = {
  matchup: 'M4 5h6v14H4zM14 5h6v14h-6zM12 3v18',
  league: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3',
  schedule: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  players: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  starters: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  swap: 'M7 7h13l-4-4M17 17H4l4 4',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  close: 'M6 6l12 12M18 6L6 18',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.3M12 16.8v.2',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

export function TeamAvatar({ team, size = 'h-10 w-10 text-sm' }: { team: Pick<FantasyTeam, 'name' | 'color'>; size?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white shadow ${size}`} style={{ background: team.color }}>
      {teamInitials(team.name)}
    </span>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-white/5 bg-slate-900/80 ${className}`}>{children}</div>
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between px-1">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{children}</h2>
      {aside && <span className="text-xs text-slate-500">{aside}</span>}
    </div>
  )
}

export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-slate-900 p-1 text-sm">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`flex-1 rounded-lg px-2 py-1.5 font-medium transition ${o.value === value ? 'bg-violet-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${active ? 'border-violet-500 bg-violet-500/20 text-violet-200' : 'border-slate-700 text-slate-400'}`}
    >
      {children}
    </button>
  )
}

export function StarterTag({ starter }: { starter: boolean }) {
  return starter
    ? <span title="Usual starter" className="rounded bg-emerald-500/20 px-1 text-[10px] font-bold text-emerald-300">S</span>
    : <span title="Usually comes off the bench" className="rounded bg-slate-700/60 px-1 text-[10px] font-bold text-slate-400">B</span>
}

export function InjuryTag({ injury }: { injury?: Injury }) {
  if (!injury) return null
  return <span className={`rounded px-1 text-[10px] font-bold ${injury === 'GTD' ? 'bg-amber-500/20 text-amber-300' : 'bg-red-500/20 text-red-300'}`}>{injury}</span>
}

export function ProbBar({ value, left = '#8b5cf6', right = '#f97316' }: { value: number; left?: string; right?: string }) {
  return (
    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
      <div style={{ width: `${value * 100}%`, background: left }} />
      <div style={{ width: `${(1 - value) * 100}%`, background: right }} />
    </div>
  )
}
