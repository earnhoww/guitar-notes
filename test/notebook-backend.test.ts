import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GetObjectCommand, PutObjectCommand, S3Client, S3ServiceException } from '@aws-sdk/client-s3'
import { handler } from '../backend/notebook.ts'
import { EXAMPLE, NOTEBOOK_VERSION } from '../src/lib/notebook.ts'

process.env.NOTEBOOK_BUCKET = 'test-notebook-bucket'

const body = JSON.stringify({ version: NOTEBOOK_VERSION, ideas: [EXAMPLE] })

function event(method: string, sub = 'account-1', tokenUse = 'access') {
  return {
    requestContext: {
      http: { method },
      authorizer: { jwt: { claims: { sub, token_use: tokenUse } } },
    },
  }
}

function s3Error(name: string, status: number) {
  return new S3ServiceException({ name, $fault: 'client', $metadata: { httpStatusCode: status } })
}

test('requires a verified access-token identity before accessing storage', async (t) => {
  const send = t.mock.method(S3Client.prototype, 'send')
  assert.equal((await handler({ headers: { authorization: 'Bearer token' } })).statusCode, 401)
  assert.equal((await handler(event('GET', 'account-1', 'id'))).statusCode, 401)
  assert.equal(send.mock.callCount(), 0)
})

test('GET uses the authenticated account key and returns the stored ETag', async (t) => {
  t.mock.method(S3Client.prototype, 'send', async (command: unknown) => {
    assert.ok(command instanceof GetObjectCommand)
    assert.deepEqual(command.input, { Bucket: 'test-notebook-bucket', Key: 'notebooks/account-2.json' })
    return { Body: { transformToString: async () => body }, ETag: '"stored"' }
  })

  const result = await handler({ ...event('GET', 'account-2'), body: '{"sub":"account-1"}' })
  assert.equal(result.statusCode, 200)
  assert.equal(result.headers.etag, '"stored"')
  assert.equal(result.body, body)
})

test('GET returns 404 when the account has no notebook yet', async (t) => {
  t.mock.method(S3Client.prototype, 'send', async () => { throw s3Error('NoSuchKey', 404) })
  assert.equal((await handler(event('GET'))).statusCode, 404)
})

test('PUT sends S3 the creation or update precondition and preserves the notebook bytes', async (t) => {
  const { tuning, ...legacyIdea } = EXAMPLE
  assert.ok(tuning)
  const firstBody = JSON.stringify({ version: 1, ideas: [legacyIdea] })
  const send = t.mock.method(S3Client.prototype, 'send', async (command: unknown) => {
    assert.ok(command instanceof PutObjectCommand)
    assert.equal(command.input.Key, 'notebooks/account-1.json')
    return { ETag: command.input.IfNoneMatch === '*' ? '"first"' : '"second"' }
  })

  const firstSave = await handler({
    ...event('PUT'),
    headers: { 'if-none-match': '*' },
    body: Buffer.from(firstBody).toString('base64'),
    isBase64Encoded: true,
  })
  assert.equal(firstSave.statusCode, 201)
  assert.equal(firstSave.headers.etag, '"first"')
  const uploaded = send.mock.calls[0].arguments[0] as PutObjectCommand
  assert.equal(uploaded.input.IfNoneMatch, '*')
  assert.deepEqual(uploaded.input.Body, Buffer.from(firstBody))

  const update = await handler({ ...event('PUT'), headers: { 'if-match': firstSave.headers.etag }, body })
  assert.equal(update.statusCode, 204)
  assert.equal(update.headers.etag, '"second"')
  const updated = send.mock.calls[1].arguments[0] as PutObjectCommand
  assert.equal(updated.input.IfMatch, '"first"')
  assert.deepEqual(updated.input.Body, Buffer.from(body))
})

test('PUT rejects unconditional writes and invalid notebooks before contacting S3', async (t) => {
  const send = t.mock.method(S3Client.prototype, 'send')
  assert.equal((await handler({ ...event('PUT'), body })).statusCode, 428)
  assert.equal((await handler({ ...event('PUT'), headers: { 'if-match': '*' }, body })).statusCode, 400)
  for (const invalidBody of ['{', JSON.stringify({ version: NOTEBOOK_VERSION, ideas: [EXAMPLE, EXAMPLE] })]) {
    const result = await handler({ ...event('PUT'), headers: { 'if-none-match': '*' }, body: invalidBody })
    assert.equal(result.statusCode, 400)
  }
  assert.equal(send.mock.callCount(), 0)
})

test('PUT reports a stale ETag and a concurrent write without retrying as an unconditional save', async (t) => {
  const send = t.mock.method(S3Client.prototype, 'send', async () => { throw s3Error('PreconditionFailed', 412) })
  const update = { ...event('PUT'), headers: { 'if-match': '"old"' }, body }
  assert.equal((await handler(update)).statusCode, 412)
  send.mock.mockImplementation(async () => { throw s3Error('ConditionalRequestConflict', 409) })
  assert.equal((await handler(update)).statusCode, 409)
  assert.equal(send.mock.callCount(), 2)
})
