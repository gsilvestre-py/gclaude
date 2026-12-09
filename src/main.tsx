import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
// Poster fonts used across the app (headline and typewriter labels).
import '@fontsource/anton/latin-400.css'
import '@fontsource/special-elite/latin-400.css'
import './index.css'
import App from './App'

// Phones keep an installed app suspended for days and reopen the copy they saved.
// Look for a new version whenever the app comes back to the screen (and every hour);
// when one is found it is installed and the page reloads into it.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return
    const check = () => {
      if (navigator.onLine) void registration.update().catch(() => {})
    }
    setInterval(check, 60 * 60 * 1000)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check()
    })
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
