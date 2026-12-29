import assert from 'node:assert/strict'
import { test } from 'node:test'
import { consumeGoogleCode, oauthTokens, startGoogle } from '../src/lib/google-auth.ts'

import { parseCloudConfig } from '../src/lib/cloud.ts'

const config = { clientId: 'notebook-web', region: 'us-east-1', notebookUrl: 'https://abc.execute-api.us-east-1.amazonaws.com/notebook', oauthOrigin: 'https://example.auth.us-east-1.amazoncognito.com' }

test('Google sign-in uses a one-time state and a matching PKCE verifier', async t => {
  const storage = new Map<string, string>()
  let redirect = ''
  const origin = 'http://localhost:5173'
  const globals = {
    location: { origin, assign: (url: string) => { redirect = url } },
    sessionStorage: {
      setItem: (key: string, value: string) => storage.set(key, value),
      getItem: (key: string) => storage.get(key),
      removeItem: (key: string) => storage.delete(key),
    },
  }
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous)
      else Reflect.deleteProperty(globalThis, key)
    })
  }

  await assert.rejects(startGoogle({ ...config, oauthOrigin: null }))
  assert.equal(redirect, '')
  await startGoogle(config, 'existing-user')
  const url = new URL(redirect)
  assert.equal(url.origin + url.pathname, config.oauthOrigin + '/oauth2/authorize')
  assert.equal(url.searchParams.get('identity_provider'), 'Google')
  assert.equal(url.searchParams.get('redirect_uri'), origin + '/')
  assert.equal(url.searchParams.get('response_type'), 'code')
  assert.equal(url.searchParams.get('client_id'), config.clientId)
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
  const state = url.searchParams.get('state')
  assert.ok(state)
  const params = new URLSearchParams({ code: 'temporary', state })
  const { grant, expectedSub } = consumeGoogleCode(config.clientId, params)
  assert.equal(expectedSub, 'existing-user')
  assert.equal(grant.code, 'temporary')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(grant.code_verifier))
  assert.equal(Buffer.from(digest).toString('base64url'), url.searchParams.get('code_challenge'))
  assert.throws(() => consumeGoogleCode(config.clientId, params))

  await startGoogle(config)
  assert.throws(() => consumeGoogleCode(config.clientId, params), 'Reject a state from an earlier attempt')
  await startGoogle(config)
  const canceled = new URLSearchParams(new URL(redirect).search)
  canceled.set('error', 'access_denied')
  assert.throws(() => consumeGoogleCode(config.clientId, canceled))
  assert.equal(storage.size, 0)
})

test('cloud settings require regional AWS endpoints', () => {
  assert.deepEqual(parseCloudConfig(config), config)
  assert.equal(parseCloudConfig({ ...config, region: 'ap-southeast-1' }), null)
  const local = { ...config, notebookUrl: 'http://127.0.0.1:4566/notebook', oauthOrigin: null }
  assert.equal(parseCloudConfig(local)?.local, true)
  assert.equal(parseCloudConfig({ ...local, notebookUrl: 'http://example.com:4566/notebook' }), null)
  assert.equal(parseCloudConfig({ ...config, local: true })?.local, undefined)
  assert.equal(parseCloudConfig({ ...config, oauthOrigin: 'https://example.org' }), null)
})

test('OAuth refresh goes directly to the Cognito domain', async t => {
  t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
    assert.equal(url.href, config.oauthOrigin + '/oauth2/token')
    assert.equal(String(init.body), 'client_id=notebook-web&grant_type=refresh_token&refresh_token=sample')
    return Response.json({ access_token: 'renewed', expires_in: 3600 })
  })
  const tokens = await oauthTokens(config, { grant_type: 'refresh_token', refresh_token: 'sample' })
  assert.equal(tokens.AccessToken, 'renewed')
})
