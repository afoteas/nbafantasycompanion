import { defineConfig, loadEnv, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Yahoo rejects browser Origin/Referer headers, so the proxy strips them.
const stripBrowserHeaders: NonNullable<ProxyOptions['configure']> = (proxy) => {
  proxy.on('proxyReq', (req) => {
    req.removeHeader('origin')
    req.removeHeader('referer')
  })
}

export default defineConfig(({ mode }) => {
  // Only the public Client ID is bundled for native sign-in; never bundle the secret.
  const env = loadEnv(mode, process.cwd(), '')
  const clientId = env.YAHOO_CLIENT_ID ?? ''
  const clientSecret = env.YAHOO_CLIENT_SECRET ?? ''
  const redirectUri = env.YAHOO_REDIRECT_URI || 'https://afoteas.github.io/nbafantasycompanion/'
  // Public clients have no secret: the gateway sends no Authorization header and the app uses PKCE.
  const tokenAuth: Record<string, string> = clientSecret
    ? { Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}` }
    : {}

  return {
    define: {
      'import.meta.env.VITE_YAHOO_CLIENT_ID': JSON.stringify(clientId),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'runtime-config',
        configureServer(server) {
          server.middlewares.use('/config.json', (_req, res) => {
            res.setHeader('content-type', 'application/json')
            res.end(JSON.stringify({ yahooClientId: clientId, redirectUri, pkce: !clientSecret }))
          })
        },
      },
    ],
    server: {
      port: 5180,
      strictPort: true,
      proxy: {
        '/api/oauth/token': {
          target: 'https://api.login.yahoo.com',
          changeOrigin: true,
          rewrite: () => '/oauth2/get_token',
          headers: tokenAuth,
          configure: stripBrowserHeaders,
        },
        '/api/yahoo': {
          target: 'https://fantasysports.yahooapis.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/yahoo/, '/fantasy/v2'),
          configure: stripBrowserHeaders,
        },
        '^/api/espn/teams/[a-z]+/depthcharts(?:\\?.*)?$': {
          target: 'https://site.web.api.espn.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/espn/, '/apis/site/v2/sports/basketball/nba'),
          configure(proxy, options) {
            stripBrowserHeaders(proxy, options)
            proxy.on('proxyReq', (req) => {
              req.removeHeader('authorization')
              req.removeHeader('cookie')
            })
          },
        },
      },
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  }
})
