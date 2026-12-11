import { useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useSession } from '../../auth/context'
import { isNative } from '../../auth/sessionService'
import { DEFAULT_REDIRECT_URI, hasBundledYahooConfig } from '../../config/appConfig'

export function SettingsPage() {
  const { config, saveConfig, enterDemo } = useSession()
  const navigate = useNavigate()
  const [clientId, setClientId] = useState(config?.clientId ?? '')
  const [clientSecret, setClientSecret] = useState(config?.clientSecret ?? '')
  const [redirectUri, setRedirectUri] = useState(config?.redirectUri ?? DEFAULT_REDIRECT_URI)

  if (!isNative() || hasBundledYahooConfig()) {
    return (
      <section className="mx-auto max-w-md space-y-4 p-6">
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-slate-400">
          {hasBundledYahooConfig()
            ? 'Yahoo sign-in is configured for this app. Enter your credentials only on Yahoo\u2019s sign-in page.'
            : config
            ? `Yahoo app ${config.clientId.slice(0, 12)}… · redirect ${config.redirectUri} · ${config.pkce ? 'public client (PKCE)' : 'confidential client'}.`
            : 'No Yahoo app configured. Copy .env.example to .env, fill YAHOO_CLIENT_ID and restart the dev server.'}
        </p>
        <button type="button" onClick={enterDemo} className="text-sm text-slate-400 underline">
          Explore with demo data
        </button>
      </section>
    )
  }

  return (
    <form
      className="mx-auto max-w-md space-y-4 p-6"
      onSubmit={(e) => {
        e.preventDefault()
        void saveConfig({ clientId, clientSecret, redirectUri }).then(() => navigate('/'))
      }}
    >
      <h1 className="text-2xl font-semibold">Yahoo app</h1>
      <p className="text-sm text-slate-400">
        Enter the details of the Yahoo developer app you registered. They are stored in the Android Keystore.
      </p>
      <Field label="Client ID" value={clientId} onChange={setClientId} required />
      <Field label="Client secret (leave empty for a public client)" value={clientSecret} onChange={setClientSecret} type="password" />
      <Field label="Redirect URI" value={redirectUri} onChange={setRedirectUri} />
      <button type="submit" className="w-full rounded-lg bg-violet-600 px-4 py-3 font-medium hover:bg-violet-500">
        Save
      </button>
      <button type="button" onClick={enterDemo} className="w-full text-sm text-slate-400 underline">
        Explore with demo data
      </button>
    </form>
  )
}

interface FieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  required?: boolean
}

function Field({ label, value, onChange, type = 'text', required }: FieldProps) {
  return (
    <label className="block space-y-1 text-sm text-slate-300">
      <span>{label}</span>
      <input
        value={value}
        type={type}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
      />
    </label>
  )
}
