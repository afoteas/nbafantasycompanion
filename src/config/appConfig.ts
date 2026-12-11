import { Capacitor } from '@capacitor/core'
import { z } from 'zod'
import { kvGet, kvRemove, kvSet } from '../storage/kv'

export interface YahooConfig {
  clientId: string
  redirectUri: string
  /** Native only: on web the gateway holds the secret. */
  clientSecret?: string
  /** Public client: no secret anywhere, the code exchange is protected by PKCE. */
  pkce: boolean
}

const KEYS = { id: 'yahoo.clientId', secret: 'yahoo.clientSecret', redirect: 'yahoo.redirectUri' }

export const DEFAULT_REDIRECT_URI = 'https://nbafantasycompanion.minilab.cyou/auth/callback'

export const hasBundledYahooConfig = () =>
  Capacitor.isNativePlatform() && Boolean(import.meta.env.VITE_YAHOO_CLIENT_ID)

const webConfigSchema = z.object({
  yahooClientId: z.string(),
  redirectUri: z.string().default(DEFAULT_REDIRECT_URI),
  pkce: z.boolean().default(true),
})

export async function loadYahooConfig(): Promise<YahooConfig | null> {
  if (Capacitor.isNativePlatform()) {
    if (hasBundledYahooConfig()) {
      return {
        clientId: import.meta.env.VITE_YAHOO_CLIENT_ID,
        redirectUri: DEFAULT_REDIRECT_URI,
        pkce: true,
      }
    }
    const clientId = await kvGet(KEYS.id)
    if (!clientId) return null
    const clientSecret = (await kvGet(KEYS.secret)) || undefined
    const redirectUri = (await kvGet(KEYS.redirect)) || DEFAULT_REDIRECT_URI
    return { clientId, clientSecret, redirectUri, pkce: !clientSecret }
  }
  try {
    const res = await fetch('/config.json')
    if (!res.ok) return null
    const parsed = webConfigSchema.safeParse(await res.json())
    if (!parsed.success || !parsed.data.yahooClientId) return null
    const { yahooClientId, redirectUri, pkce } = parsed.data
    return { clientId: yahooClientId, redirectUri, pkce }
  } catch {
    return null
  }
}

export async function saveNativeYahooConfig(input: {
  clientId: string
  clientSecret: string
  redirectUri: string
}): Promise<void> {
  await kvSet(KEYS.id, input.clientId.trim())
  if (input.clientSecret.trim()) await kvSet(KEYS.secret, input.clientSecret.trim())
  else await kvRemove(KEYS.secret)
  await kvSet(KEYS.redirect, input.redirectUri.trim() || DEFAULT_REDIRECT_URI)
}
