// First, before any glass is drawn: Lite glass hides WebGL from the kit on this device.
import './lib/liteGlass'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import App from './App'
import { DataProvider } from './lib/store'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DataProvider>
      <App />
    </DataProvider>
  </StrictMode>,
)
