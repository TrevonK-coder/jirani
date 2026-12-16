import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { StoreProvider } from './store'
import { ToastProvider } from './ui/kit'
import { NoticeToasts } from './ui/SignIn'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <ToastProvider>
        <App />
        <NoticeToasts />
      </ToastProvider>
    </StoreProvider>
  </StrictMode>,
)
