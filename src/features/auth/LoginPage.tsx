import { useState } from 'react'
import { useSession } from '../../auth/context'

export function LoginPage() {
  const { config, signIn, completeSignIn, enterDemo, authBusy } = useSession()
  const [started, setStarted] = useState(false)
  const [pasted, setPasted] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-6 p-6">
      <div className="space-y-4 rounded-3xl bg-gradient-to-br from-violet-600/30 via-slate-900 to-orange-500/20 p-5">
        <h1 className="text-2xl font-bold">Win your fantasy week</h1>
        <ul className="space-y-1.5 text-sm text-slate-300">
          {[
            'Matchup win probability for every category',
            'Games left and daily lineup counts',
            'Category ranks across your league',
            'Usual starters for all 30 NBA teams',
            'Per-36, last 14 days, z-scores and advanced stats',
          ].map((f) => (
            <li key={f} className="flex gap-2"><span className="text-emerald-400">✓</span>{f}</li>
          ))}
        </ul>
      </div>
      <p className="text-sm text-slate-400">
        Sign in on Yahoo&apos;s own page; this app never sees your password.
      </p>

      <button
        type="button"
        disabled={busy || authBusy}
        onClick={() =>
          void run(async () => {
            await signIn()
            setStarted(true)
          })
        }
        className="w-full rounded-lg bg-violet-600 px-4 py-3 font-medium hover:bg-violet-500 disabled:opacity-50"
      >
        {authBusy ? 'Completing Yahoo sign-in...' : 'Sign in with Yahoo'}
      </button>

      {started && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void run(() => completeSignIn(pasted))
          }}
        >
          {config?.redirectUri !== 'oob' && (
            <p className="text-sm text-slate-400">
              After approving access on Android, tap Open Android app on the return page.
              If you are on the web or the app does not open, paste the callback address below.
            </p>
          )}
          <label className="block text-sm text-slate-300" htmlFor="code">
            After approving, paste the code Yahoo shows
            {config?.redirectUri !== 'oob' && ' (or the full address of the page you land on)'}
          </label>
          <input
            id="code"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2"
          />
          <button
            type="submit"
            disabled={busy || authBusy || !pasted.trim()}
            className="w-full rounded-lg bg-slate-700 px-4 py-2 hover:bg-slate-600 disabled:opacity-50"
          >
            Continue
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-950 p-3 text-sm text-red-300">
          {error}
        </p>
      )}

      <button type="button" onClick={enterDemo} className="w-full rounded-lg border border-slate-700 px-4 py-3 text-sm font-medium text-slate-200 hover:bg-slate-900">
        Explore with demo data
      </button>
    </section>
  )
}
