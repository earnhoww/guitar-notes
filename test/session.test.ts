import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CognitoIdentityProviderClient, InitiateAuthCommand, RevokeTokenCommand } from '@aws-sdk/client-cognito-identity-provider'
import { handler } from '../backend/notebook.ts'
import { Cloud, SessionExpired } from '../src/lib/cloud.ts'

const origin = 'https://notes.example.org'
const clientId = 'test-client'
const notebookUrl = 'https://example.execute-api.us-east-1.amazonaws.com/notebook'
const config = { clientId, notebookUrl, region: 'us-east-1' }
process.env.SESSION_CLIENT_ID = clientId
process.env.SESSION_ORIGINS = JSON.stringify([origin])
process.env.SESSION_OAUTH_URL = 'https://example.auth.us-east-1.amazoncognito.com/oauth2/token'
delete process.env.SESSION_FLOCI

function jwt(sub: string) {
  return 'header.' + Buffer.from(JSON.stringify({ sub, token_use: 'access', username: 'user' })).toString('base64url') + '.test'
}

const headers = { origin, 'x-notebook-session': '1', 'content-type': 'application/json' }
function request(action: string, fields = {}, cookies: string[] = [], customHeaders = headers) {
  return handler({
    requestContext: { http: { method: 'POST' } }, headers: customHeaders, cookies,
    body: JSON.stringify({ action, clientId, ...fields }),
  })
}

test('session requests require a trusted origin, JSON, a custom header and the correct client', async t => {
  const send = t.mock.method(CognitoIdentityProviderClient.prototype, 'send', () => assert.fail())
  for (const patch of [{ origin: 'https://other.example.org' }, { 'content-type': 'text/plain' }, { 'x-notebook-session': '' }]) {
    assert.equal((await request('login', {}, [], { ...headers, ...patch })).statusCode, 403)
  }
  assert.equal((await request('refresh', { clientId: 'other' })).statusCode, 400)
  assert.equal((await request('refresh', { refreshToken: 'body' })).statusCode, 401)
  assert.equal(send.mock.callCount(), 0)
})

test('password session sets a fixed 30 day HttpOnly cookie, renews and revokes it', async t => {
  const send = t.mock.method(CognitoIdentityProviderClient.prototype, 'send', async (command: unknown) => {
    if (command instanceof RevokeTokenCommand) {
      assert.equal(command.input.Token, 'private')
      return {}
    }
    assert.ok(command instanceof InitiateAuthCommand)
    if (command.input.AuthFlow === 'REFRESH_TOKEN_AUTH') assert.equal(command.input.AuthParameters?.REFRESH_TOKEN, 'private')
    return { AuthenticationResult: { AccessToken: jwt('a'), RefreshToken: 'private', ExpiresIn: 3600 } }
  })
  const login = await request('login', { username: 'user', password: 'example' })
  assert.equal(login.statusCode, 200)
  assert.equal(login.headers['cache-control'], 'no-store')
  assert.doesNotMatch(login.body!, /private/)
  const cookie = 'gn-refresh-test-client=p.private'
  assert.deepEqual('cookies' in login && login.cookies, [cookie + '; Max-Age=2592000; HttpOnly; SameSite=Lax; Path=/auth; Secure'])
  const restored = await request('refresh', {}, ['other=value', cookie])
  assert.equal(restored.statusCode, 200)
  assert.ok(!('cookies' in restored))
  assert.equal((await request('refresh', { expectedSub: 'b' }, [cookie])).statusCode, 401)
  const logout = await request('logout', {}, [cookie])
  assert.ok('cookies' in logout && Array.isArray(logout.cookies) && logout.cookies[0].includes('Max-Age=0'))
  assert.equal(send.mock.callCount(), 4)
})

test('Google exchanges PKCE and refresh grants on the server and rejects a different account', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, process.env.SESSION_OAUTH_URL)
    const grant = init.body as URLSearchParams
    assert.equal(grant.get('client_id'), clientId)
    if (grant.get('grant_type') === 'authorization_code') {
      assert.equal(grant.get('redirect_uri'), origin + '/')
      assert.equal(grant.get('code_verifier'), 'verifier')
      return Response.json({ access_token: jwt('google'), refresh_token: 'private' })
    }
    assert.equal(grant.get('refresh_token'), 'private')
    return Response.json({ access_token: jwt('google') })
  })
  const grant = { code: 'code', verifier: 'verifier', redirect_uri: 'https://other.example.org/' }
  const wrong = await request('google', { ...grant, expectedSub: 'other' })
  assert.equal(wrong.statusCode, 401)
  assert.ok(!('cookies' in wrong))
  const login = await request('google', grant)
  assert.ok('cookies' in login && Array.isArray(login.cookies) && login.cookies[0].includes('=g.private;'))
  assert.doesNotMatch(login.body!, /private/)
  const renewed = await request('refresh', {}, ['gn-refresh-test-client=g.private'])
  assert.equal(JSON.parse(renewed.body!).google, true)
  assert.equal(fetch.mock.callCount(), 3)
})

test('a new page restores the session and refuses to save with another account after renewal', async t => {
  let sub = 'first'
  let writes = 0
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === notebookUrl) {
      writes++
      return new Response(null, { status: 401 })
    }
    assert.equal(url, '/auth/session')
    assert.equal(init.credentials, 'same-origin')
    const body = JSON.parse(String(init.body))
    assert.ok(!('refreshToken' in body))
    if (body.action === 'logout') return Response.json({})
    return Response.json({ accessToken: jwt(sub), expiresIn: 1, username: 'user', google: false })
  })
  const first = await new Cloud(config).signIn('user', 'example')
  const second = await new Cloud(config).restore()
  assert.ok(second)
  assert.equal(first.draftKey, second.draftKey)
  sub = 'other'
  await assert.rejects(second.save({ notebook: { version: 2, ideas: [] }, etag: null }), SessionExpired)
  assert.equal(writes, 0)
  await first.signOut()
  await assert.rejects(first.load(), SessionExpired)
})

test('missing session routes are distinguished from bad credentials or a signed-out browser', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('<html>Not found</html>', { status: 404 }))
  const cloud = new Cloud(config)
  await assert.rejects(cloud.signIn('user', 'example'), { name: 'SessionEndpointMissing' })
  await assert.rejects(cloud.restore(), { name: 'SessionEndpointMissing' })
})
