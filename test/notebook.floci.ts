import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3'

// Run npm run test:floci after deploying the notebook Lambda to local Floci.
const endpoint = 'http://127.0.0.1:4566'
const invokeUrl = `${endpoint}/2015-03-31/functions/guitar-notes-notebook/invocations`

async function invoke(event: object) {
  // The Lambda Invoke API always uses POST. The event carries the notebook method.
  const response = await fetch(invokeUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(event),
    signal: AbortSignal.timeout(60_000),
  })
  const payload = await response.text()
  assert.equal(response.status, 200, `Floci invocation failed: ${payload}`)
  assert.ok(!response.headers.has('x-amz-function-error'), payload)
  return JSON.parse(payload)
}

test('GET without authorizer claims returns 401', async () => {
  const result = await invoke({ requestContext: { http: { method: 'GET' } } })
  assert.equal(result.statusCode, 401)
})

test('a new user can create and read a notebook, but cannot create it twice', async (t) => {
  const sub = `floci-test-${randomUUID()}`
  const authorizer = { jwt: { claims: { sub, token_use: 'access' } } }
  const get = { requestContext: { http: { method: 'GET' }, authorizer } }
  const create = {
    requestContext: { http: { method: 'PUT' }, authorizer },
    headers: { 'if-none-match': '*' },
    body: JSON.stringify({ version: 2, ideas: [] }),
  }

  const missing = await invoke(get)
  assert.equal(missing.statusCode, 404)

  t.after(async () => {
    const s3 = new S3Client({
      endpoint,
      region: 'us-east-1',
      forcePathStyle: true,
      credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
    })
    await s3.send(new DeleteObjectCommand({
      Bucket: 'guitar-notes-bucket',
      Key: `notebooks/${sub}.json`,
    }))
    s3.destroy()
  })

  const saved = await invoke(create)
  assert.equal(saved.statusCode, 201)
  assert.ok(saved.headers.etag)

  const loaded = await invoke(get)
  assert.equal(loaded.statusCode, 200)
  assert.equal(loaded.body, create.body)
  assert.equal(loaded.headers.etag, saved.headers.etag)

  const duplicate = await invoke(create)
  assert.equal(duplicate.statusCode, 412)
})
