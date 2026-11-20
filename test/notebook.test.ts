import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STANDARD_TUNING } from '../src/lib/music.ts'
import { EXAMPLE, mergeIdeas, NOTEBOOK_VERSION, readNotebook } from '../src/lib/notebook.ts'

test('a backup round-trips tuning, chord order, exact positions, and manual roles', () => {
  const tunedIdea = { ...EXAMPLE, tuning: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'] }
  const backup = { version: NOTEBOOK_VERSION, ideas: [EXAMPLE, { ...tunedIdea, id: 'dadgad' }] }
  assert.deepEqual(readNotebook(JSON.stringify(backup)), backup)
})

test('version 1 ideas load with standard tuning and retain their chords', () => {
  const { tuning, ...legacyIdea } = EXAMPLE
  assert.equal(tuning, STANDARD_TUNING)
  const backup = readNotebook(JSON.stringify({ version: 1, ideas: [legacyIdea] }))
  assert.deepEqual(backup, { version: NOTEBOOK_VERSION, ideas: [EXAMPLE] })
})

test('validation rejects an entire backup containing an invalid idea, chord, or tuning', () => {
  const invalidIdea = { ...EXAMPLE, chords: [{ ...EXAMPLE.chords[0], shape: [0, 0, 0, 0, 0, 25] }] }
  const invalidTuning = { ...EXAMPLE, tuning: ['D2', 'A2', 'D3', 'G3', 'B3', 'E'] }
  for (const invalid of [invalidIdea, invalidTuning]) {
    assert.throws(() => readNotebook(JSON.stringify({ version: NOTEBOOK_VERSION, ideas: [EXAMPLE, invalid] })), /invalid idea, chord, or tuning/)
  }
  assert.throws(() => readNotebook('{"version":3,"ideas":[]}'), /version is unsupported/)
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
