import { App } from '@capacitor/app'
import { DEFAULT_REDIRECT_URI } from '../config/appConfig'

let handledLaunchUrl: string | undefined
const appCallback = 'com.nbafantasycompanion.app://yahoo/callback?'

export function watchNativeCallback(
  redirectUri: string,
  complete: (url: string) => Promise<void>,
  reportError: (error: unknown) => void,
): () => void {
  let active = true
  const receive = (url: string) => {
    if (!active || redirectUri !== DEFAULT_REDIRECT_URI || !url.startsWith(appCallback) || url.includes('#')) return
    // The intent is only a handoff. Validate state and redeem the code against Yahoo's HTTPS redirect.
    void complete(`${redirectUri}?${url.slice(appCallback.length)}`).catch(reportError)
  }
  const listener = App.addListener('appUrlOpen', ({ url }) => receive(url))
  void listener.then(async () => {
    if (!active) return
    const launch = await App.getLaunchUrl()
    if (active && launch?.url && launch.url !== handledLaunchUrl) {
      handledLaunchUrl = launch.url
      receive(launch.url)
    }
  }).catch(reportError)

  return () => {
    active = false
    void listener.then((handle) => handle.remove()).catch(reportError)
  }
}
