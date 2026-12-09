import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Poster fonts used across the app (headline and typewriter labels).
import '@fontsource/anton/latin-400.css'
import '@fontsource/special-elite/latin-400.css'
import './index.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
