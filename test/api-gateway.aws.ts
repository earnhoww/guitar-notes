import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'

import {
  AdminCreateUserCommand, AdminDeleteUserCommand, AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient, InitiateAuthCommand,
} from '@aws-sdk/client-cognito-identity-provider'
import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { NOTEBOOK_VERSION } from '../src/lib/notebook.ts'

const outputs = JSON.parse(execFileSync('terraform', ['-chdir=infrastructure/environments/aws', 'output', '-json'], { encoding: 'utf8' }))
const { notebookUrl, region, clientId: ClientId } = outputs.cloud_config.value
const origin = outputs.frontend_origins.value[0]
const url = new URL(notebookUrl)
assert.equal(url.protocol, 'https:')
assert.ok(url.hostname.endsWith('.execute-api.' + region + '.amazonaws.com'))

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
  const cognito = new CognitoIdentityProviderClient({ region })
  const s3 = new S3Client({ region })
  const UserPoolId = outputs.user_pool_id.value
  const Username = 'gateway-' + randomUUID() + '@example.com'
  const Password = 'Test1!' + randomUUID()
  const { User } = await cognito.send(new AdminCreateUserCommand({
    UserPoolId, Username, MessageAction: 'SUPPRESS',
    UserAttributes: [{ Name: 'email', Value: Username }],
  }))
  t.after(async () => {
    await cognito.send(new AdminDeleteUserCommand({ UserPoolId, Username }))
  })
  const sub = User?.Attributes?.find(attribute => attribute.Name === 'sub')?.Value
  assert.ok(sub)
  await cognito.send(new AdminSetUserPasswordCommand({ UserPoolId, Username, Password, Permanent: true }))
  const { AuthenticationResult } = await cognito.send(new InitiateAuthCommand({
    ClientId,
    AuthFlow: 'USER_PASSWORD_AUTH',
    AuthParameters: { USERNAME: Username, PASSWORD: Password },
  }))
  assert.ok(AuthenticationResult?.AccessToken)
  const headers = { Authorization: 'Bearer ' + AuthenticationResult.AccessToken, Origin: origin }
  assert.equal((await fetch(url, { headers })).status, 404)
  t.after(async () => {
    await s3.send(new DeleteObjectCommand({
      Bucket: outputs.notebook_bucket.value, Key: 'notebooks/' + sub + '.json',
    }))
  })

  const body = JSON.stringify({ version: NOTEBOOK_VERSION, ideas: [] })
  const saved = await fetch(url, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json', 'If-None-Match': '*' },
    body,
  })
  assert.equal(saved.status, 201)
  assert.ok(saved.headers.get('etag'))
  assert.match(saved.headers.get('access-control-expose-headers') ?? '', /etag/i)

  const duplicate = await fetch(url, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json', 'If-None-Match': '*' },
    body,
  })
  assert.equal(duplicate.status, 412)

  const loaded = await fetch(url, { headers })
  assert.equal(loaded.status, 200)
  assert.equal(loaded.headers.get('etag'), saved.headers.get('etag'))
  assert.equal(await loaded.text(), body)
})
