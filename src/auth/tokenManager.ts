import { OAuthError, type Tokens } from './yahooOAuth'

export class SessionExpiredError extends Error {
  constructor(message = 'Yahoo session expired, please sign in again') {
    super(message)
    this.name = 'SessionExpiredError'
  }
}

export interface TokenStore {
  load(): Promise<Tokens | null>
  save(tokens: Tokens): Promise<void>
  clear(): Promise<void>
}

/** Hands out valid access tokens; Yahoo rotates refresh tokens, so refreshes are serialized and persisted first. */
export class TokenManager {
  private inflight: Promise<Tokens> | null = null
  private store: TokenStore
  private refresh: (refreshToken: string) => Promise<Tokens>
  private now: () => number
  private skewMs: number

  constructor(
    store: TokenStore,
    refresh: (refreshToken: string) => Promise<Tokens>,
    now: () => number = Date.now,
    skewMs = 60_000,
  ) {
    this.store = store
    this.refresh = refresh
    this.now = now
    this.skewMs = skewMs
  }

  async getAccessToken(forceRefresh = false): Promise<string> {
    const tokens = await this.store.load()
    if (!tokens) throw new SessionExpiredError('Not signed in')
    if (!forceRefresh && tokens.expiresAt - this.skewMs > this.now()) return tokens.accessToken
    return (await this.refreshOnce(tokens)).accessToken
  }

  private refreshOnce(current: Tokens): Promise<Tokens> {
    this.inflight ??= (async () => {
      try {
        const next = await this.refresh(current.refreshToken)
        await this.store.save({ ...next, guid: next.guid ?? current.guid })
        return next
      } catch (error) {
        if (error instanceof OAuthError && error.code === 'invalid_grant') {
          await this.store.clear()
          throw new SessionExpiredError()
        }
        throw error
      } finally {
        this.inflight = null
      }
    })()
    return this.inflight
  }
}
