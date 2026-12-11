import { createContext, useContext } from 'react'
import type { YahooConfig } from '../config/appConfig'
import type { YahooClient } from '../data/yahoo/client'

export type SessionStatus = 'loading' | 'needs-config' | 'signed-out' | 'signed-in' | 'demo'

export interface SessionValue {
  status: SessionStatus
  config: YahooConfig | null
  authBusy: boolean
  authError: string | null
  client: YahooClient | null
  signIn: () => Promise<void>
  completeSignIn: (pasted: string) => Promise<void>
  signOut: () => Promise<void>
  enterDemo: () => void
  saveConfig: (input: { clientId: string; clientSecret: string; redirectUri: string }) => Promise<void>
}

export const SessionContext = createContext<SessionValue | null>(null)

export function useSession(): SessionValue {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession must be used inside SessionProvider')
  return value
}
