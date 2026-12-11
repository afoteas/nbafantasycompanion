import { Capacitor } from '@capacitor/core'
import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin'

// Android Keystore-backed storage on native, localStorage on web.
const native = () => Capacitor.isNativePlatform()

export async function kvGet(key: string): Promise<string | null> {
  if (native()) {
    try {
      return (await SecureStoragePlugin.get({ key })).value
    } catch {
      return null
    }
  }
  return localStorage.getItem(`nfc.${key}`)
}

export async function kvSet(key: string, value: string): Promise<void> {
  if (native()) {
    await SecureStoragePlugin.set({ key, value })
    return
  }
  localStorage.setItem(`nfc.${key}`, value)
}

export async function kvRemove(key: string): Promise<void> {
  if (native()) {
    try {
      await SecureStoragePlugin.remove({ key })
    } catch {
      // key did not exist
    }
    return
  }
  localStorage.removeItem(`nfc.${key}`)
}
