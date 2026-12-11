import { Link, Outlet } from 'react-router-dom'
import { useSession } from '../auth/context'
import { Attribution } from './Attribution'

export function Layout() {
  const { status, signOut, authError, authBusy } = useSession()
  const signedIn = status === 'signed-in' || status === 'demo'

  return (
    <div className="flex min-h-dvh flex-col bg-slate-950 text-slate-100">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-800 p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <Link to="/" className="font-semibold">
          nbaFantasyCompanion
          {status === 'demo' && <span className="ml-2 rounded bg-amber-900 px-2 py-0.5 text-xs text-amber-200">demo</span>}
        </Link>
        <nav className="flex gap-4 whitespace-nowrap text-sm text-slate-300">
          {signedIn && <Link to="/leagues" state={{ pick: true }}>Leagues</Link>}
          <Link to="/settings">Settings</Link>
          {signedIn && (
            <button type="button" disabled={authBusy} onClick={() => void signOut()}>
              Sign out
            </button>
          )}
        </nav>
      </header>
      <main className="flex-1">
        {authError && (
          <p role="alert" className="m-6 rounded-lg bg-red-950 p-3 text-sm text-red-300">{authError}</p>
        )}
        <Outlet />
      </main>
      <Attribution />
    </div>
  )
}
