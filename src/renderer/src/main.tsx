import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles/index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)

// Remove zero-JS pre-paint splash after React paints the live LaunchSplash
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    const pre = document.getElementById('boot-prepaint')
    if (pre) pre.remove()
  })
})
