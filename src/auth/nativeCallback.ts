import { App } from '@capacitor/app'
import { isCallbackUrl } from './yahooOAuth'

let handledLaunchUrl: string | undefined

export function watchNativeCallback(
  redirectUri: string,
  complete: (url: string) => Promise<void>,
  reportError: (error: unknown) => void,
): () => void {
  let active = true
  const receive = (url: string) => {
    if (active && isCallbackUrl(url, redirectUri)) void complete(url).catch(reportError)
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
