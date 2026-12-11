import type { TokenManager } from '../../auth/tokenManager'

const API_NATIVE = 'https://fantasysports.yahooapis.com/fantasy/v2'
// On web the gateway forwards this to Yahoo (Yahoo sends no CORS headers).
const API_WEB = '/api/yahoo'

export class YahooApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'YahooApiError'
    this.status = status
  }
}

export class YahooClient {
  private tokens: TokenManager
  private base: string

  constructor(tokens: TokenManager, native: boolean) {
    this.tokens = tokens
    this.base = native ? API_NATIVE : API_WEB
  }

  async get(path: string): Promise<unknown> {
    const url = `${this.base}/${path}${path.includes('?') ? '&' : '?'}format=json`
    let res = await this.send(url, false)
    if (res.status === 401) res = await this.send(url, true)
    if (!res.ok) throw new YahooApiError(res.status, await describeFailure(res))
    return res.json()
  }

  private async send(url: string, forceRefresh: boolean): Promise<Response> {
    const accessToken = await this.tokens.getAccessToken(forceRefresh)
    return fetch(url, { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' } })
  }
}

async function describeFailure(res: Response): Promise<string> {
  const text = await res.text().catch(() => '')
  const match = /<description>([^<]*)<\/description>/.exec(text)
  if (match) return match[1]
  try {
    const json = JSON.parse(text) as { error?: { description?: string } }
    if (json.error?.description) return json.error.description
  } catch {
    // not JSON
  }
  return `Yahoo responded ${res.status}`
}
