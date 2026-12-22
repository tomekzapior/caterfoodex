import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

// Fala po kliknięciu przycisku zaczyna się w miejscu, które wskazał kursor albo palec.
document.addEventListener('pointerdown', (event) => {
  const button = event.target instanceof Element ? event.target.closest<HTMLElement>('.btn') : null
  if (!button) return
  const rect = button.getBoundingClientRect()
  button.style.setProperty('--press-x', `${event.clientX - rect.left}px`)
  button.style.setProperty('--press-y', `${event.clientY - rect.top}px`)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
