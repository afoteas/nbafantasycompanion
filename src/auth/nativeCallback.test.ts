import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  addListener: vi.fn(),
  getLaunchUrl: vi.fn(),
  remove: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@capacitor/app', () => ({ App: mocks }))

const redirect = 'https://afoteas.github.io/nbafantasycompanion/'
const appLink = 'com.nbafantasycompanion.app://yahoo/callback'
const callback = `${appLink}?code=abc&state=expected`

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  mocks.addListener.mockResolvedValue({ remove: mocks.remove })
  mocks.getLaunchUrl.mockResolvedValue(undefined)
})

it('receives a cold-start callback and subsequent warm links, ignoring unrelated addresses', async () => {
  const { watchNativeCallback } = await import('./nativeCallback')
  mocks.getLaunchUrl.mockResolvedValue({ url: callback })
  const complete = vi.fn().mockResolvedValue(undefined)
  const error = vi.fn()
  const stop = watchNativeCallback(redirect, complete, error)
  await vi.waitFor(() => expect(complete).toHaveBeenCalledWith(`${redirect}?code=abc&state=expected`))

  const receive = mocks.addListener.mock.calls[0][1]
  receive({ url: 'https://other.invalid/auth/callback?code=abc' })
  receive({ url: `${appLink}/other?code=next&state=expected` })
  receive({ url: `${callback}#unexpected` })
  receive({ url: `${appLink}?error=access_denied&state=expected` })
  expect(complete).toHaveBeenCalledTimes(2)
  expect(complete).toHaveBeenLastCalledWith(`${redirect}?error=access_denied&state=expected`)
  stop()
  await vi.waitFor(() => expect(mocks.remove).toHaveBeenCalledOnce())
  receive({ url: callback })
  expect(complete).toHaveBeenCalledTimes(2)
  expect(error).not.toHaveBeenCalled()

  const stopAgain = watchNativeCallback(redirect, complete, error)
  await vi.waitFor(() => expect(mocks.getLaunchUrl).toHaveBeenCalledTimes(2))
  expect(complete).toHaveBeenCalledTimes(2)
  stopAgain()
})

it('surfaces callback failures instead of leaving an unhandled rejection', async () => {
  const { watchNativeCallback } = await import('./nativeCallback')
  mocks.getLaunchUrl.mockResolvedValue({ url: callback })
  const failure = new Error('Yahoo sign-in state did not match.')
  const error = vi.fn()
  const stop = watchNativeCallback(redirect, vi.fn().mockRejectedValue(failure), error)
  await vi.waitFor(() => expect(error).toHaveBeenCalledWith(failure))
  stop()
})
