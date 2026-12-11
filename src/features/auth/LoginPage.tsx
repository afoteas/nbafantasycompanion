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
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="text-sm text-slate-400">
          You sign in on Yahoo&apos;s own page; this app never sees your password.
        </p>
      </div>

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

      <button type="button" onClick={enterDemo} className="w-full text-sm text-slate-400 underline">
        Explore with demo data
      </button>
    </section>
  )
}
