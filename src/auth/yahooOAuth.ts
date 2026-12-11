import { z } from 'zod'
import type { YahooConfig } from '../config/appConfig'

const AUTH_URL = 'https://api.login.yahoo.com/oauth2/request_auth'
const TOKEN_URL_NATIVE = 'https://api.login.yahoo.com/oauth2/get_token'
// On web the gateway (Vite proxy locally, nginx in the container) forwards this to Yahoo.
const TOKEN_URL_WEB = '/api/oauth/token'

export interface Tokens {
  accessToken: string
  refreshToken: string
  /** epoch milliseconds */
  expiresAt: number
  guid?: string
}

export class OAuthError extends Error {
  code: string
  status: number
  constructor(code: string, message: string, status: number) {
    super(message)
    this.name = 'OAuthError'
    this.code = code
    this.status = status
  }
}

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')

export function createVerifier(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(48)))
}

export async function challengeFor(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64Url(new Uint8Array(digest))
}

export function randomState(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(16)))
}

export function buildAuthUrl(cfg: YahooConfig, state: string, challenge?: string): string {
  const url = new URL(AUTH_URL)
  url.searchParams.set('client_id', cfg.clientId)
  url.searchParams.set('redirect_uri', cfg.redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('state', state)
  url.searchParams.set('language', 'en-us')
  if (challenge) {
    url.searchParams.set('code_challenge', challenge)
    url.searchParams.set('code_challenge_method', 'S256')
  }
  return url.toString()
}

/** Accepts the bare code Yahoo shows, or the full redirect URL (even if the page itself failed to load). */
export function extractCode(input: string): string {
  const text = input.trim()
  const query = text.includes('?') ? text.slice(text.indexOf('?') + 1) : text
  const fromQuery = new URLSearchParams(query).get('code')
  return (fromQuery ?? text).trim()
}

export function isCallbackUrl(input: string, redirectUri: string): boolean {
  if (!URL.canParse(input) || !URL.canParse(redirectUri)) return false
  const url = new URL(input)
  const expected = new URL(redirectUri)
  return url.origin === expected.origin && url.pathname === expected.pathname &&
    !url.username && !url.password && !url.hash
}

export function readCallbackCode(input: string, redirectUri: string, state: string): string {
  if (!isCallbackUrl(input, redirectUri)) throw new Error('Unexpected Yahoo callback address.')
  const params = new URL(input).searchParams
  if (params.getAll('state').length !== 1 || params.get('state') !== state) {
    throw new Error('Yahoo sign-in state did not match. Start sign-in again.')
  }
  if (params.has('error')) {
    throw new Error(params.get('error') === 'access_denied'
      ? 'Yahoo sign-in was cancelled. You can try again.'
      : `Yahoo sign-in failed: ${params.get('error_description') || params.get('error')}`)
  }
  const code = params.get('code')
  if (params.getAll('code').length !== 1 || !code?.trim()) {
    throw new Error('Yahoo did not return an authorization code. Start sign-in again.')
  }
  return code
}

const tokenSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string().optional(),
  expires_in: z.coerce.number(),
  xoauth_yahoo_guid: z.string().optional(),
})

async function requestToken(
  cfg: YahooConfig,
  params: Record<string, string>,
  native: boolean,
  now: number,
  previousRefreshToken?: string,
): Promise<Tokens> {
  const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' }
  if (native && cfg.clientSecret) {
    headers.Authorization = `Basic ${btoa(`${cfg.clientId}:${cfg.clientSecret}`)}`
  }
  const body = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    ...params,
  }).toString()

  const res = await fetch(native ? TOKEN_URL_NATIVE : TOKEN_URL_WEB, { method: 'POST', headers, body })
  const json: unknown = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = z
      .object({ error: z.string().optional(), error_description: z.string().optional() })
      .safeParse(json)
    const data = err.success ? err.data : {}
    throw new OAuthError(
      data.error ?? `http_${res.status}`,
      data.error_description ?? res.statusText ?? 'Token request failed',
      res.status,
    )
  }
  const parsed = tokenSchema.parse(json)
  const refreshToken = parsed.refresh_token ?? previousRefreshToken
  if (!refreshToken) throw new OAuthError('invalid_response', 'Yahoo returned no refresh token', res.status)
  return {
    accessToken: parsed.access_token,
    refreshToken,
    expiresAt: now + parsed.expires_in * 1000,
    guid: parsed.xoauth_yahoo_guid,
  }
}

export function exchangeCode(
  cfg: YahooConfig,
  code: string,
  verifier: string | null,
  native: boolean,
  now = Date.now(),
): Promise<Tokens> {
  const params: Record<string, string> = { grant_type: 'authorization_code', code }
  if (verifier) params.code_verifier = verifier
  return requestToken(cfg, params, native, now)
}

export function refreshTokens(
  cfg: YahooConfig,
  refreshToken: string,
  native: boolean,
  now = Date.now(),
): Promise<Tokens> {
  return requestToken(
    cfg,
    { grant_type: 'refresh_token', refresh_token: refreshToken },
    native,
    now,
    refreshToken,
  )
}
