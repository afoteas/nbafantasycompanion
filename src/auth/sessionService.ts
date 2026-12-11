import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import type { YahooConfig } from '../config/appConfig'
import { YahooClient } from '../data/yahoo/client'
import { pendingSignInStore, tokenStore } from './tokenStore'
import { TokenManager } from './tokenManager'
import {
  buildAuthUrl,
  challengeFor,
  createVerifier,
  exchangeCode,
  extractCode,
  randomState,
  readCallbackCode,
  refreshTokens,
} from './yahooOAuth'

export const isNative = () => Capacitor.isNativePlatform()

let manager: TokenManager | null = null
let managerConfig: YahooConfig | null = null
let completion: { input: string; clientId: string; redirectUri: string; promise: Promise<void> } | null = null
let completedInput: string | null = null

export function getTokenManager(cfg: YahooConfig): TokenManager {
  if (!manager || managerConfig !== cfg) {
    manager = new TokenManager(tokenStore, (refreshToken) => refreshTokens(cfg, refreshToken, isNative()))
    managerConfig = cfg
  }
  return manager
}

export const createClient = (cfg: YahooConfig) => new YahooClient(getTokenManager(cfg), isNative())

export async function hasSavedSession(): Promise<boolean> {
  return (await tokenStore.load()) !== null
}

export async function startSignIn(cfg: YahooConfig): Promise<void> {
  if (completion) throw new Error('Please wait for the current sign-in to finish.')
  completedInput = null
  const verifier = cfg.pkce ? createVerifier() : null
  const state = randomState()
  const challenge = verifier ? await challengeFor(verifier) : undefined
  await pendingSignInStore.save({
    clientId: cfg.clientId, redirectUri: cfg.redirectUri, state, verifier, createdAt: Date.now(),
  })
  const url = buildAuthUrl(cfg, state, challenge)
  if (isNative()) await Browser.open({ url })
  else window.open(url, '_blank', 'noopener')
}

async function exchangeSignIn(cfg: YahooConfig, input: string): Promise<void> {
  const pending = await pendingSignInStore.load()
  if (!pending) throw new Error('Sign-in was not started here. Tap \u201cSign in with Yahoo\u201d first.')
  if (Date.now() - pending.createdAt > 15 * 60_000) {
    await pendingSignInStore.clear()
    throw new Error('Yahoo sign-in expired. Start sign-in again.')
  }
  if (pending.clientId !== cfg.clientId || pending.redirectUri !== cfg.redirectUri) {
    throw new Error('Yahoo configuration changed. Start sign-in again.')
  }
  const code = URL.canParse(input)
    ? readCallbackCode(input, cfg.redirectUri, pending.state)
    : extractCode(input)
  if (!code) throw new Error('Paste the code Yahoo shows after you approve access.')
  if (cfg.pkce && !pending.verifier) throw new Error('Missing PKCE verifier. Start sign-in again.')
  await tokenStore.save(await exchangeCode(cfg, code, pending.verifier, isNative()))
  await pendingSignInStore.clear()
  completedInput = input
}

export function completeSignIn(cfg: YahooConfig, pasted: string): Promise<void> {
  const input = pasted.trim()
  if (completedInput === input) return Promise.resolve()
  if (completion) {
    if (completion.input === input && completion.clientId === cfg.clientId &&
      completion.redirectUri === cfg.redirectUri) return completion.promise
    return Promise.reject(new Error('Please wait for the current sign-in to finish.'))
  }
  const promise = exchangeSignIn(cfg, input).finally(() => { completion = null })
  completion = { input, clientId: cfg.clientId, redirectUri: cfg.redirectUri, promise }
  return promise
}

export async function signOutSession(): Promise<void> {
  completedInput = null
  await tokenStore.clear()
  await pendingSignInStore.clear()
}
