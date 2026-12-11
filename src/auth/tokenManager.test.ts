import { describe, expect, it, vi } from 'vitest'
import { SessionExpiredError, TokenManager, type TokenStore } from './tokenManager'
import { OAuthError, type Tokens } from './yahooOAuth'

function memoryStore(initial: Tokens | null): TokenStore & { current: Tokens | null } {
  const store = {
    current: initial,
    load: async () => store.current,
    save: async (t: Tokens) => {
      store.current = t
    },
    clear: async () => {
      store.current = null
    },
  }
  return store
}

const tokens = (over: Partial<Tokens> = {}): Tokens => ({
  accessToken: 'old-access',
  refreshToken: 'old-refresh',
  expiresAt: 10_000_000,
  ...over,
})

describe('TokenManager', () => {
  it('returns the stored token while it is valid', async () => {
    const refresh = vi.fn()
    const manager = new TokenManager(memoryStore(tokens()), refresh, () => 0)
    expect(await manager.getAccessToken()).toBe('old-access')
    expect(refresh).not.toHaveBeenCalled()
  })

  it('refreshes inside the skew window and persists the rotated refresh token', async () => {
    const store = memoryStore(tokens({ expiresAt: 30_000, guid: 'g' }))
    const refresh = vi.fn().mockResolvedValue(tokens({ accessToken: 'new', refreshToken: 'new-refresh', expiresAt: 3_600_000 }))
    const manager = new TokenManager(store, refresh, () => 0)

    expect(await manager.getAccessToken()).toBe('new')
    expect(refresh).toHaveBeenCalledWith('old-refresh')
    expect(store.current).toMatchObject({ refreshToken: 'new-refresh', guid: 'g' })
  })

  it('shares one refresh between concurrent callers', async () => {
    const refresh = vi.fn().mockResolvedValue(tokens({ accessToken: 'new', expiresAt: 3_600_000 }))
    const manager = new TokenManager(memoryStore(tokens({ expiresAt: 0 })), refresh, () => 0)

    const results = await Promise.all([manager.getAccessToken(), manager.getAccessToken(), manager.getAccessToken()])

    expect(results).toEqual(['new', 'new', 'new'])
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('signs the user out when the refresh token is rejected', async () => {
    const store = memoryStore(tokens({ expiresAt: 0 }))
    const refresh = vi.fn().mockRejectedValue(new OAuthError('invalid_grant', 'expired', 400))
    const manager = new TokenManager(store, refresh, () => 0)

    await expect(manager.getAccessToken()).rejects.toBeInstanceOf(SessionExpiredError)
    expect(store.current).toBeNull()
  })

  it('keeps the session on transient refresh failures', async () => {
    const store = memoryStore(tokens({ expiresAt: 0 }))
    const manager = new TokenManager(store, vi.fn().mockRejectedValue(new Error('offline')), () => 0)

    await expect(manager.getAccessToken()).rejects.toThrow('offline')
    expect(store.current).not.toBeNull()
  })

  it('forces a refresh on request even when the token looks valid', async () => {
    const refresh = vi.fn().mockResolvedValue(tokens({ accessToken: 'forced' }))
    const manager = new TokenManager(memoryStore(tokens()), refresh, () => 0)
    expect(await manager.getAccessToken(true)).toBe('forced')
  })
})
