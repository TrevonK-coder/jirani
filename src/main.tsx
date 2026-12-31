import './lib/old'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { ModeProvider } from './mode'
import { ToastProvider } from './ui/kit'
import { NoticeToasts } from './ui/SignIn'
import { keepUpdated } from './lib/update'

keepUpdated()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ModeProvider>
      <ToastProvider>
        <App />
        <NoticeToasts />
      </ToastProvider>
    </ModeProvider>
  </StrictMode>,
)
