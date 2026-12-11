const params = new URLSearchParams(window.location.search)
const isCallback = !window.location.hash && (params.has('code') || params.has('error')) && params.has('state')

if (isCallback) {
  const callback = new URLSearchParams()
  for (const [key, value] of params) {
    if (['code', 'state', 'error', 'error_description'].includes(key)) callback.append(key, value)
  }
  document.getElementById('open-app').href =
    `intent://yahoo/callback?${callback}#Intent;scheme=com.nbafantasycompanion.app;package=com.nbafantasycompanion.app;end`
  document.getElementById('callback').hidden = false
  document.getElementById('landing').hidden = true
  document.getElementById('copy-callback').addEventListener('click', (e) => copy(window.location.href, e.currentTarget))
}

for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', () => copy(document.getElementById(button.dataset.copy).textContent, button))
}

function copy(text, button) {
  const label = button.textContent
  navigator.clipboard.writeText(text).then(
    () => { button.textContent = 'Copied' },
    () => { button.textContent = 'Copy failed, select it manually' },
  )
  setTimeout(() => { button.textContent = label }, 2000)
}
