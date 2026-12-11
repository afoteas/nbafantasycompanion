import { afterEach, describe, expect, it, vi } from 'vitest'
import type { YahooConfig } from '../config/appConfig'
import {
  OAuthError,
  buildAuthUrl,
  challengeFor,
  exchangeCode,
  extractCode,
  readCallbackCode,
  refreshTokens,
} from './yahooOAuth'

const publicCfg: YahooConfig = { clientId: 'cid', redirectUri: 'oob', pkce: true }
const secretCfg: YahooConfig = { clientId: 'cid', clientSecret: 'sec', redirectUri: 'oob', pkce: false }

const tokenResponse = (body: object, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => vi.unstubAllGlobals())

describe('extractCode', () => {
  it.each([
    ['abc123', 'abc123'],
    ['  abc123 \n', 'abc123'],
    ['https://localhost/auth/callback?code=abc123&state=xyz', 'abc123'],
    ['code=abc123&state=xyz', 'abc123'],
  ])('reads %j', (input, expected) => {
    expect(extractCode(input)).toBe(expected)
  })
})

describe('PKCE', () => {
  it('matches the RFC 7636 test vector', async () => {
    expect(await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    )
  })

  describe('callback validation', () => {
    const redirect = 'https://nbafantasycompanion.minilab.cyou/auth/callback'

    it('accepts a code only for the expected callback and state', () => {
      expect(readCallbackCode(`${redirect}?code=abc&state=expected`, redirect, 'expected')).toBe('abc')
    })

    it.each([
      ['https://other.invalid/auth/callback?code=abc&state=expected', 'callback address'],
      [`${redirect}/other?code=abc&state=expected`, 'callback address'],
      [`${redirect}?code=abc`, 'state did not match'],
      [`${redirect}?code=abc&state=wrong`, 'state did not match'],
      [`${redirect}?code=abc&state=expected&state=wrong`, 'state did not match'],
      [`${redirect}?state=expected`, 'authorization code'],
      [`${redirect}?code=abc&code=def&state=expected`, 'authorization code'],
      [`${redirect}?error=access_denied&state=expected`, 'cancelled'],
    ])('rejects %s', (url, message) => {
      expect(() => readCallbackCode(url, redirect, 'expected')).toThrow(message)
    })
  })

  it('adds the challenge to the authorization URL only when given', () => {
    const withChallenge = new URL(buildAuthUrl(publicCfg, 's', 'chal'))
    expect(withChallenge.searchParams.get('code_challenge')).toBe('chal')
    expect(withChallenge.searchParams.get('code_challenge_method')).toBe('S256')
    expect(new URL(buildAuthUrl(secretCfg, 's')).searchParams.has('code_challenge')).toBe(false)
  })
})

describe('token requests', () => {
  it('public client on web: verifier in body, no Authorization header, via the gateway', async () => {
    const fetchMock = vi.fn().mockResolvedValue(tokenResponse({ access_token: 'a', refresh_token: 'r', expires_in: 3600 }))
    vi.stubGlobal('fetch', fetchMock)

    const tokens = await exchangeCode(publicCfg, 'the-code', 'the-verifier', false, 1_000)

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/oauth/token')
    expect(new Headers(init.headers).has('Authorization')).toBe(false)
    const body = new URLSearchParams(init.body as string)
    expect(body.get('grant_type')).toBe('authorization_code')
    expect(body.get('code_verifier')).toBe('the-verifier')
    expect(tokens).toMatchObject({ accessToken: 'a', refreshToken: 'r', expiresAt: 1_000 + 3_600_000 })
  })

  it('confidential client on native: Basic auth straight to Yahoo', async () => {
    const fetchMock = vi.fn().mockResolvedValue(tokenResponse({ access_token: 'a', refresh_token: 'r2', expires_in: 3600 }))
    vi.stubGlobal('fetch', fetchMock)

    await refreshTokens(secretCfg, 'r1', true)

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.login.yahoo.com/oauth2/get_token')
    expect(new Headers(init.headers).get('Authorization')).toBe(`Basic ${btoa('cid:sec')}`)
    expect(new URLSearchParams(init.body as string).get('refresh_token')).toBe('r1')
  })

  it('keeps the old refresh token when Yahoo omits a new one', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(tokenResponse({ access_token: 'a', expires_in: '3600' })))
    expect((await refreshTokens(publicCfg, 'old', false)).refreshToken).toBe('old')
  })

  it('surfaces Yahoo error codes', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(tokenResponse({ error: 'invalid_grant', error_description: 'bad' }, 400)))
    await expect(exchangeCode(publicCfg, 'x', 'v', false)).rejects.toMatchObject({
      name: OAuthError.name,
      code: 'invalid_grant',
      status: 400,
    })
  })
})
