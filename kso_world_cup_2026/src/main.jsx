import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { DEMO_MODE } from './config'
import DemoRoot from './demo/DemoRoot'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {DEMO_MODE ? <DemoRoot /> : <App />}
  </StrictMode>,
)
