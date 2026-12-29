import type { CloudConfig } from './cloud.ts'

const pendingKey = 'guitar-notes:google-oauth'
const lifetime = 10 * 60 * 1000

function base64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export async function startGoogle(config: CloudConfig, expectedSub?: string) {
  if (!config.oauthOrigin) throw new Error('Google sign-in is disabled.')
  const state = base64url(crypto.getRandomValues(new Uint8Array(32)))
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  const redirect = location.origin + '/'
  const authorize = new URL(config.local ? '/cognito-idp/oauth2/authorize' : '/oauth2/authorize', config.oauthOrigin)
  authorize.search = new URLSearchParams({
    identity_provider: 'Google', client_id: config.clientId, redirect_uri: redirect,
    response_type: 'code', scope: 'openid email profile', state,
    code_challenge_method: 'S256', code_challenge: base64url(new Uint8Array(digest)),
  }).toString()
  sessionStorage.setItem(pendingKey, JSON.stringify({
    state, verifier, clientId: config.clientId, redirect, expectedSub, expires: Date.now() + lifetime,
  }))
  location.assign(authorize)
}

// Clear the one-time code from the address bar before rendering the app.
export function takeCallback() {
  const params = new URLSearchParams(location.search)
  if (!params.has('code') && !params.has('error')) return null
  history.replaceState(history.state, '', location.pathname + location.hash)
  return params
}

export function consumeGoogleCode(clientId: string, params: URLSearchParams) {
  const value = sessionStorage.getItem(pendingKey)
  sessionStorage.removeItem(pendingKey)
  const pending = value && JSON.parse(value)
  const code = params.get('code')
  if (!pending || pending.clientId !== clientId || pending.redirect !== location.origin + '/' ||
      pending.expires <= Date.now() || params.getAll('state').length !== 1 ||
      params.get('state') !== pending.state || params.has('error') || !code || params.getAll('code').length !== 1) {
    throw new Error('Google sign-in was canceled or expired.')
  }
  return {
    expectedSub: pending.expectedSub as string | undefined,
    grant: { grant_type: 'authorization_code', code, redirect_uri: pending.redirect, code_verifier: pending.verifier },
  }
}
