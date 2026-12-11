import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { YahooConfig } from '../config/appConfig'

const mocks = vi.hoisted(() => ({
  storage: new Map<string, string>(),
  open: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
vi.mock('@capacitor/browser', () => ({ Browser: { open: mocks.open } }))
vi.mock('../storage/kv', () => ({
  kvGet: async (key: string) => mocks.storage.get(key) ?? null,
  kvSet: async (key: string, value: string) => { mocks.storage.set(key, value) },
  kvRemove: async (key: string) => { mocks.storage.delete(key) },
}))

const config: YahooConfig = {
  clientId: 'public-client',
  redirectUri: 'https://nbafantasycompanion.minilab.cyou/auth/callback',
  pkce: true,
}

beforeEach(() => {
  vi.resetModules()
  mocks.storage.clear()
  mocks.open.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('uses the bundled public config on a fresh install and ignores old manual credentials', async () => {
  vi.stubEnv('VITE_YAHOO_CLIENT_ID', 'public-client')
  const { loadYahooConfig } = await import('../config/appConfig')
  expect(await loadYahooConfig()).toEqual(config)

  mocks.storage.set('yahoo.clientId', 'obsolete-client')
  mocks.storage.set('yahoo.clientSecret', 'obsolete-secret')
  mocks.storage.set('yahoo.redirectUri', 'oob')
  expect(await loadYahooConfig()).toEqual(config)
})

it('finishes native sign-in after a process restart and exchanges duplicate callbacks only once', async () => {
  const service = await import('./sessionService')
  await service.startSignIn(config)
  const auth = new URL(mocks.open.mock.calls[0][0].url)
  expect(auth.searchParams.get('redirect_uri')).toBe(config.redirectUri)
  expect(auth.searchParams.get('code_challenge_method')).toBe('S256')

  vi.resetModules()
  const restarted = await import('./sessionService')
  const fetchMock = vi.fn().mockImplementation(async () =>
    new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 3600 })),
  )
  vi.stubGlobal('fetch', fetchMock)
  const callback = `${config.redirectUri}?code=one-time-code&state=${auth.searchParams.get('state')}`
  await Promise.all([
    restarted.completeSignIn(config, callback),
    restarted.completeSignIn(config, callback),
  ])
  await restarted.completeSignIn(config, callback)

  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('https://api.login.yahoo.com/oauth2/get_token')
  const body = new URLSearchParams(init.body as string)
  const { challengeFor } = await import('./yahooOAuth')
  expect(await challengeFor(body.get('code_verifier')!)).toBe(auth.searchParams.get('code_challenge'))
  expect(body.get('redirect_uri')).toBe(config.redirectUri)
  expect(body.get('code')).toBe('one-time-code')
  expect(new Headers(init.headers).has('Authorization')).toBe(false)
  expect(mocks.storage.has('yahoo.signIn')).toBe(false)
  expect(await restarted.hasSavedSession()).toBe(true)
})

it('rejects unsolicited or mismatched callbacks without contacting Yahoo', async () => {
  const service = await import('./sessionService')
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  const callback = `${config.redirectUri}?code=abc&state=wrong`
  await expect(service.completeSignIn(config, callback)).rejects.toThrow('not started here')
  await service.startSignIn(config)
  await expect(service.completeSignIn(config, callback)).rejects.toThrow('state did not match')
  expect(fetchMock).not.toHaveBeenCalled()
  expect(await service.hasSavedSession()).toBe(false)
})

it('reports token failures and allows retrying without discarding the pending sign-in', async () => {
  const service = await import('./sessionService')
  await service.startSignIn(config)
  const auth = new URL(mocks.open.mock.calls[0][0].url)
  const callback = `${config.redirectUri}?code=abc&state=${auth.searchParams.get('state')}`
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'temporarily_unavailable' }), { status: 503 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 3600 })))
  vi.stubGlobal('fetch', fetchMock)
  await expect(service.completeSignIn(config, callback)).rejects.toMatchObject({ status: 503 })
  expect(await service.hasSavedSession()).toBe(false)
  await service.completeSignIn(config, callback)
  expect(await service.hasSavedSession()).toBe(true)
})
