import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'

const endpoint = 'http://127.0.0.1:4566'
const origin = 'http://localhost:5173'
const outputs = JSON.parse(execFileSync('terraform', ['-chdir=infrastructure/environments/local', 'output', '-json'], { encoding: 'utf8' }))
const url = new URL(outputs.cloud_config.value.notebookUrl)
assert.equal(url.origin, endpoint)

async function cognito(action: string, body: object) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': `AWSCognitoIdentityProviderService.${action}`,
    },
    body: JSON.stringify(body),
  })
  const result = await response.json()
  assert.ok(response.ok, `${action} failed: ${result.message}`)
  return result
}

test('the gateway requires a token but accepts browser preflight', async () => {
  assert.equal((await fetch(url)).status, 401)
  assert.equal((await fetch(url, { method: 'PUT' })).status, 401)
  const response = await fetch(url, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'PUT',
      'Access-Control-Request-Headers': 'authorization,content-type,if-none-match',
    },
  })
  assert.ok(response.ok)
  assert.equal(response.headers.get('access-control-allow-origin'), origin)
  assert.match(response.headers.get('access-control-allow-headers') ?? '', /if-none-match/i)
})

test('a Cognito access token lets the user save and load their notebook through HTTP', async (t) => {
  const ClientId = outputs.user_pool_client_id.value
  const UserPoolId = outputs.user_pool_id.value
  const Username = `gateway-test-${randomUUID()}`
  const Password = `Test1!${randomUUID()}`
  const { UserSub } = await cognito('SignUp', { ClientId, Username, Password })
  t.after(async () => {
    await cognito('AdminDeleteUser', { UserPoolId, Username })
  })
  await cognito('AdminConfirmSignUp', { UserPoolId, Username })
  const sessionUrl = new URL(outputs.cloud_config.value.sessionUrl)
  assert.equal(sessionUrl.origin, endpoint)
  function session(action: string, fields = {}, cookie = '') {
    return fetch(sessionUrl, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Notebook-Session': '1', Cookie: cookie },
      body: JSON.stringify({ clientId: ClientId, action, ...fields }),
    })
  }
  const login = await session('login', { username: Username, password: Password })
  assert.equal(login.status, 200)
  const cookie = login.headers.get('set-cookie')?.split(';')[0]
  assert.ok(cookie, 'Sign-in must set a cookie')
  assert.ok(!/refreshToken/i.test(await login.text()))
  const restored = await session('refresh', {}, cookie)
  assert.equal(restored.status, 200)
  const { accessToken } = await restored.json()
  const headers = { Authorization: 'Bearer ' + accessToken, Origin: origin }
  assert.equal((await fetch(url, { headers })).status, 404)
  t.after(async () => {
    const key = `notebooks/${encodeURIComponent(UserSub)}.json`
    const deleted = await fetch(`${endpoint}/guitar-notes-bucket/${key}`, { method: 'DELETE' })
    assert.ok(deleted.ok)
  })

  const body = JSON.stringify({ version: 2, ideas: [] })
  const saved = await fetch(url, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json', 'If-None-Match': '*' },
    body,
  })
  assert.equal(saved.status, 201)
  assert.ok(saved.headers.get('etag'))
  assert.match(saved.headers.get('access-control-expose-headers') ?? '', /etag/i)

  const loaded = await fetch(url, { headers })
  assert.equal(loaded.status, 200)
  assert.equal(loaded.headers.get('etag'), saved.headers.get('etag'))
  assert.equal(await loaded.text(), body)

  const logout = await session('logout', {}, cookie)
  assert.equal(logout.status, 200)
  assert.ok(logout.headers.get('set-cookie')?.includes('Max-Age=0'))
})
