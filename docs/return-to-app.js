const params = new URLSearchParams(window.location.search)
if (!window.location.hash && (params.has('code') || params.has('error')) && params.has('state')) {
  const callback = new URLSearchParams()
  for (const [key, value] of params) {
    if (['code', 'state', 'error', 'error_description'].includes(key)) callback.append(key, value)
  }
  document.getElementById('open-app').href =
    `intent://yahoo/callback?${callback}#Intent;scheme=com.nbafantasycompanion.app;package=com.nbafantasycompanion.app;end`
  document.getElementById('callback').hidden = false
}
