import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'

async function bootstrap(): Promise<void> {
  const nativeRuntime = (
    window as typeof window & {
      Capacitor?: { isNativePlatform?: () => boolean }
    }
  ).Capacitor?.isNativePlatform?.()

  if (nativeRuntime) {
    const { installMobileApi } = await import('../../mobile/mobileApi')
    await installMobileApi()
  }

  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  )
}

void bootstrap().catch((error) => {
  const root = document.getElementById('root')
  if (root) {
    root.innerHTML = `<div style="padding:40px;font-family:sans-serif"><h1>本地数据库初始化失败</h1><p>${String(
      error instanceof Error ? error.message : error
    )}</p></div>`
  }
})

