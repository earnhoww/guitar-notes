import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CloudNotebook, type SyncState } from '../src/lib/cloud-notebook.ts'
import { SaveConflict, SessionExpired, type CloudCopy } from '../src/lib/cloud.ts'
import { EXAMPLE, type Notebook } from '../src/lib/notebook.ts'

function book(title: string): Notebook {
  return { version: 2, ideas: [{ ...EXAMPLE, title }] }
}

const empty: CloudCopy = { notebook: { version: 2, ideas: [] }, etag: null }

function setup(save: (copy: CloudCopy) => Promise<string>, load = async () => empty) {
  const states: { status: SyncState; notebook?: Notebook }[] = []
  const sync = new CloudNotebook({ draftKey: 'test', load, save }, (status, notebook) => states.push({ status, notebook }))
  return { sync, last: () => states.at(-1) }
}

test('edits are debounced and the next upload waits for the previous ETag', async (t) => {
  const writes: CloudCopy[] = []
  let complete!: (etag: string) => void
  const first = new Promise<string>(resolve => { complete = resolve })
  const { sync, last } = setup(async copy => {
    writes.push(copy)
    return writes.length === 1 ? first : '"second"'
  })
  t.after(sync.start())
  await Promise.resolve()
  sync.edit(book('A'))
  sync.edit(book('AB'))
  const upload = sync.flush()
  sync.edit(book('ABC'))
  await sync.flush()
  assert.deepEqual(writes, [{ notebook: book('AB'), etag: null }])
  complete('"first"')
  await upload
  await sync.flush()
  assert.deepEqual(writes[1], { notebook: book('ABC'), etag: '"first"' })
  assert.deepEqual(last(), { status: 'saved', notebook: book('ABC') })
})

test('conflict fetches the cloud version and keeps edits under distinct IDs', async (t) => {
  const writes: CloudCopy[] = []
  let remote = { notebook: book('Original'), etag: '"v1"' }
  const { sync, last } = setup(async copy => {
    writes.push(copy)
    if (writes.length === 1) throw new SaveConflict()
    return '"v3"'
  }, async () => remote)
  t.after(sync.start())
  await Promise.resolve()
  remote = { notebook: book('Elsewhere'), etag: '"v2"' }
  sync.edit(book('Here'))
  await sync.flush()
  assert.deepEqual(last(), { status: 'conflict', notebook: book('Here') })
  sync.edit(book('Here again'))
  await sync.flush()
  assert.equal(writes.length, 1)
  sync.keepBoth()
  await sync.flush()
  assert.equal(writes[1].etag, '"v2"')
  const ideas = writes[1].notebook.ideas
  assert.deepEqual(ideas.map(idea => idea.title), ['Elsewhere', 'Here again'])
  assert.notEqual(ideas[0].id, ideas[1].id)
})

test('retry preserves offline edits and recognizes a successful upload with a lost response', async (t) => {
  let attempts = 0
  let remote = empty
  const { sync, last } = setup(async copy => {
    if (++attempts === 2) remote = { ...copy, etag: '"saved"' }
    throw new Error('Network unavailable')
  }, async () => remote)
  t.after(sync.start())
  await Promise.resolve()
  sync.edit(book('First draft'))
  await sync.flush()
  sync.edit(book('Revised draft'))
  assert.deepEqual(last(), { status: 'failed', notebook: book('Revised draft') })
  await sync.reload()
  await sync.flush()
  await sync.reload()
  assert.deepEqual(last(), { status: 'saved', notebook: book('Revised draft') })
  assert.equal(attempts, 2)
})

test('signing back in recovers the unsaved draft even without browser storage', async (t) => {
  const { sync } = setup(async () => { throw new SessionExpired() })
  const stop = sync.start()
  await Promise.resolve()
  sync.edit(book('Recover me'))
  await sync.flush()
  stop()
  const next = setup(async () => '"saved"')
  t.after(next.sync.start(sync))
  await Promise.resolve()
  await next.sync.flush()
  assert.deepEqual(next.last(), { status: 'saved', notebook: book('Recover me') })
})
