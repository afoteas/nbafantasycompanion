import { Navigate, Route, Routes } from 'react-router-dom'
import { useSession } from '../auth/context'
import { LoginPage } from '../features/auth/LoginPage'
import { SettingsPage } from '../features/auth/SettingsPage'
import { LeaguePage } from '../features/leagues/LeaguePage'
import { LeaguesPage } from '../features/leagues/LeaguesPage'
import { Layout } from './Layout'

export function App() {
  const { status } = useSession()
  const signedIn = status === 'signed-in' || status === 'demo'

  if (status === 'loading') return <p className="p-6 text-slate-400">Loading…</p>

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/settings" element={<SettingsPage />} />
        {signedIn ? (
          <>
            <Route path="/leagues" element={<LeaguesPage />} />
            <Route path="/leagues/:leagueKey" element={<LeaguePage />} />
            <Route path="*" element={<Navigate to="/leagues" replace />} />
          </>
        ) : (
          <Route path="*" element={status === 'needs-config' ? <SettingsPage /> : <LoginPage />} />
        )}
      </Route>
    </Routes>
  )
}
