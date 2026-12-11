import { Link, Outlet } from 'react-router-dom'
import { useSession } from '../auth/context'
import { Icon } from '../ui/kit'
import { Attribution } from './Attribution'

export function Layout() {
  const { status, signOut, authError, authBusy } = useSession()
  const signedIn = status === 'signed-in' || status === 'demo'

  return (
    <div className="flex min-h-dvh flex-col bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-white/5 bg-slate-950/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-2.5">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-orange-400 text-xs font-black">NF</span>
            <span className="text-sm">nbaFantasyCompanion</span>
            {status === 'demo' && <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-300">demo</span>}
          </Link>
          <nav className="flex items-center gap-1 text-slate-400">
            <Link to="/settings" aria-label="Settings" className="rounded-full p-2 hover:bg-slate-900"><Icon name="settings" /></Link>
            {signedIn && (
              <button type="button" aria-label="Sign out" title={status === 'demo' ? 'Leave demo' : 'Sign out'} disabled={authBusy} onClick={() => void signOut()} className="rounded-full p-2 hover:bg-slate-900">
                <Icon name="logout" />
              </button>
            )}
          </nav>
        </div>
      </header>
      <main className="flex-1">
        {authError && (
          <p role="alert" className="m-4 rounded-lg bg-red-950 p-3 text-sm text-red-300">{authError}</p>
        )}
        <Outlet />
      </main>
      <Attribution />
    </div>
  )
}
