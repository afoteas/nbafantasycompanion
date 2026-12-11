import { z } from 'zod'
import { kvGet, kvRemove, kvSet } from '../storage/kv'
import type { TokenStore } from './tokenManager'
import type { Tokens } from './yahooOAuth'

const TOKENS = 'yahoo.tokens'
const SIGN_IN = 'yahoo.signIn'

const tokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresAt: z.number(),
  guid: z.string().optional(),
})

export const tokenStore: TokenStore = {
  async load(): Promise<Tokens | null> {
    const raw = await kvGet(TOKENS)
    if (!raw) return null
    try {
      return tokensSchema.parse(JSON.parse(raw))
    } catch {
      return null
    }
  },
  save: (tokens) => kvSet(TOKENS, JSON.stringify(tokens)),
  clear: () => kvRemove(TOKENS),
}

const pendingSignInSchema = z.object({
  clientId: z.string().min(1),
  redirectUri: z.string().min(1),
  state: z.string().min(1),
  verifier: z.string().nullable(),
  createdAt: z.number(),
})

export type PendingSignIn = z.infer<typeof pendingSignInSchema>

// State and verifier must survive Android killing the app while Yahoo is open.
export const pendingSignInStore = {
  save: (pending: PendingSignIn) => kvSet(SIGN_IN, JSON.stringify(pending)),
  async load(): Promise<PendingSignIn | null> {
    const raw = await kvGet(SIGN_IN)
    return raw ? pendingSignInSchema.parse(JSON.parse(raw)) : null
  },
  clear: async () => {
    await kvRemove(SIGN_IN)
    await kvRemove('yahoo.pkce')
  },
}
