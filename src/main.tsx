import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import '@fontsource/instrument-serif/400.css'
import './index.css'
import { App } from './app'
import { Cloud, loadCloudConfig } from './lib/cloud'
import { takeCallback } from './lib/google-auth'

async function start() {
  const callback = takeCallback()
  const config = await loadCloudConfig()
  const cloud = config ? new Cloud(config) : null
  let session = null
  let restoreError = false
  let googleError = false
  if (callback && cloud) {
    try {
      session = await cloud.finishGoogle(callback)
    } catch {
      googleError = true
    }
  }
  if (cloud && !session) {
    try {
      session = await cloud.restore()
    } catch {
      restoreError = true
    }
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App restoreError={restoreError} cloud={cloud} initialSession={session} googleError={googleError} />
    </StrictMode>,
  )
}

void start()
