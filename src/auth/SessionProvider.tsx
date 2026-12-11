import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { loadYahooConfig, saveNativeYahooConfig, type YahooConfig } from '../config/appConfig'
import { SessionContext, type SessionStatus, type SessionValue } from './context'
import { watchNativeCallback } from './nativeCallback'
import {
  completeSignIn,
  createClient,
  hasSavedSession,
  isNative,
  signOutSession,
  startSignIn,
} from './sessionService'

async function readSession(): Promise<{ config: YahooConfig | null; status: SessionStatus }> {
  const config = await loadYahooConfig()
  if (!config) return { config, status: 'needs-config' }
  return { config, status: (await hasSavedSession()) ? 'signed-in' : 'signed-out' }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<SessionStatus>('loading')
  const [config, setConfig] = useState<YahooConfig | null>(null)
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)

  const finishSignIn = useCallback(async (input: string) => {
    if (!config) throw new Error('Yahoo sign-in is not configured.')
    setAuthError(null)
    setAuthBusy(true)
    try {
      await completeSignIn(config, input)
      queryClient.clear()
      setStatus('signed-in')
    } finally {
      setAuthBusy(false)
    }
  }, [config, queryClient])

  useEffect(() => {
    if (!config || !isNative()) return
    return watchNativeCallback(config.redirectUri, finishSignIn, (error) => {
      setAuthError(error instanceof Error ? error.message : 'Yahoo sign-in failed.')
    })
  }, [config, finishSignIn])

  const resolve = useCallback(async () => {
    const next = await readSession()
    setConfig(next.config)
    setStatus(next.status)
  }, [])

  useEffect(() => {
    let live = true
    void readSession().then((next) => {
      if (!live) return
      setConfig(next.config)
      setStatus(next.status)
    })
    return () => {
      live = false
    }
  }, [])

  const value = useMemo<SessionValue>(
    () => ({
      status,
      config,
      authBusy,
      authError,
      client: config && status === 'signed-in' ? createClient(config) : null,
      signIn: async () => {
        setAuthError(null)
        if (!config) throw new Error('Yahoo sign-in is not configured.')
        await startSignIn(config)
      },
      completeSignIn: finishSignIn,
      signOut: async () => {
        await signOutSession()
        setAuthError(null)
        queryClient.clear()
        await resolve()
      },
      enterDemo: () => setStatus('demo'),
      saveConfig: async (input) => {
        await saveNativeYahooConfig(input)
        await signOutSession()
        queryClient.clear()
        await resolve()
      },
    }),
    [status, config, authBusy, authError, finishSignIn, queryClient, resolve],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
