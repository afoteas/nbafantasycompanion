import { Navigate, Route, Routes } from 'react-router-dom'
import { useSession } from '../auth/context'
import { LoginPage } from '../features/auth/LoginPage'
import { SettingsPage } from '../features/auth/SettingsPage'
import { LeagueOverviewPage } from '../features/league/LeagueOverviewPage'
import { LeagueShell } from '../features/league/LeagueShell'
import { MatchupPage } from '../features/league/MatchupPage'
import { PlayersPage } from '../features/league/PlayersPage'
import { SchedulePage } from '../features/league/SchedulePage'
import { StartersPage } from '../features/league/StartersPage'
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
            <Route path="/leagues/:leagueKey" element={<LeagueShell />}>
              <Route index element={<Navigate to="matchup" replace />} />
              <Route path="matchup" element={<MatchupPage />} />
              <Route path="league" element={<LeagueOverviewPage />} />
              <Route path="schedule" element={<SchedulePage />} />
              <Route path="players" element={<PlayersPage />} />
              <Route path="starters" element={<StartersPage />} />
              <Route path="*" element={<Navigate to="matchup" replace />} />
            </Route>
            <Route path="*" element={<Navigate to="/leagues" replace />} />
          </>
        ) : (
          <Route path="*" element={status === 'needs-config' ? <SettingsPage /> : <LoginPage />} />
        )}
      </Route>
    </Routes>
  )
}
