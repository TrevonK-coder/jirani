import '../lib/old'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import './nipeleke.css'
import { ToastProvider } from '../ui/kit'
import App from './App'
import { RideProvider } from './store'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RideProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </RideProvider>
  </StrictMode>,
)
