import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import './wae/wae.css'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './auth/AuthProvider'
import { LocaleProvider } from './i18n/LocaleContext'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <LocaleProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </LocaleProvider>
    </BrowserRouter>
    <Analytics />
  </StrictMode>,
)
