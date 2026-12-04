import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import GuestApp from './guest/GuestApp.jsx'
import './styles.css'

const familyCode = new URLSearchParams(window.location.search).get('family')
createRoot(document.getElementById('root')).render(familyCode ? <GuestApp code={familyCode} /> : <App />)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    // updateViaCache: 'none' - the SW update check must see a new sw.js
    // immediately, not up to 10 minutes later from the HTTP cache.
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {})
  })
}
