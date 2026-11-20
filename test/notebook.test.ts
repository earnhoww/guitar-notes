import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EXAMPLE, mergeIdeas, readNotebook } from '../src/lib/notebook.ts'

test('a backup round-trips ideas, chord order, exact positions, and manual roles', () => {
  const backup = { version: 1, ideas: [EXAMPLE] }
  assert.deepEqual(readNotebook(JSON.stringify(backup)), backup)
})

test('validation rejects an entire backup containing an invalid idea or chord', () => {
  const invalidIdea = { ...EXAMPLE, chords: [{ ...EXAMPLE.chords[0], shape: [0, 0, 0, 0, 0, 25] }] }
  assert.throws(() => readNotebook(JSON.stringify({ version: 1, ideas: [EXAMPLE, invalidIdea] })), /invalid idea or chord/)
  assert.throws(() => readNotebook('{"version":2,"ideas":[]}'), /version is unsupported/)
  assert.throws(() => readNotebook('{"version":'), /not valid JSON/)
})

test('merge assigns fresh IDs without taking IDs from later incoming ideas', () => {
  const incoming = [EXAMPLE, { ...EXAMPLE, id: 'incoming' }, EXAMPLE]
  const candidates = ['incoming', 'duplicate-1', 'duplicate-1', 'duplicate-2']
  const result = mergeIdeas([EXAMPLE], incoming, () => candidates.shift()!)
  assert.deepEqual(result.map((idea) => idea.id), [EXAMPLE.id, 'duplicate-1', 'incoming', 'duplicate-2'])
  assert.deepEqual(result[1].chords, EXAMPLE.chords)
  assert.equal(EXAMPLE.id, 'example-idea')
})
