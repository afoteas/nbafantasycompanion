import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.nbafantasycompanion.app',
  appName: 'nbaFantasyCompanion',
  webDir: 'dist',
  plugins: {
    // Routes fetch/XHR through native HTTP, which is not subject to browser CORS.
    CapacitorHttp: { enabled: true },
    // The app is dark, so the status bar needs light icons.
    SystemBars: { style: 'DARK' },
  },
}

export default config
