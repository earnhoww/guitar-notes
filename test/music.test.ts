import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chordRole, compatibleKeys, detectChords, formatKey, formatShape, parseShape, parseTuning, soundingNotes } from '../src/lib/music.ts'

test('compact and high-fret shapes preserve the six low-to-high positions', () => {
  assert.deepEqual(parseShape('x32000'), [null, 3, 2, 0, 0, 0])
  const high = parseShape(' x X 10 12 12 10 ')!
  assert.deepEqual(high, [null, null, 10, 12, 12, 10])
  assert.equal(formatShape(high), 'x x 10 12 12 10')
  assert.equal(parseShape('x x 25 12 12 10'), null)
  assert.equal(parseShape('x3200'), null)
  assert.equal(parseShape('x x -1 0 0 0'), null)
})

test('detection matches exact pitch sets and retains inversion alternatives', () => {
  const cmaj7 = parseShape('x32000')!
  assert.deepEqual(soundingNotes(cmaj7), ['C', 'E', 'G', 'B', 'E'])
  assert.deepEqual(detectChords(cmaj7), ['Cmaj7'])
  assert.deepEqual(detectChords(parseShape('x02010')!), ['Am7', 'C6/A'])
  assert.deepEqual(detectChords(parseShape('x x x x x 0')!), [])
  assert.deepEqual(detectChords(parseShape('12 10 10 x x x')!), ['C/E'])
  assert.deepEqual(detectChords(parseShape('15 3 2 0 1 x')!), ['C'])
})

test('custom tuning accepts six explicit pitches and preserves accidental spellings', () => {
  assert.deepEqual(parseTuning(' e♭2  b♭2\tEb3\nA♭3 c4 e♭4 '), ['Eb2', 'Bb2', 'Eb3', 'Ab3', 'C4', 'Eb4'])
  assert.equal(parseTuning('D2 A2 D3 G3 B3'), null)
  assert.equal(parseTuning('D A D G B E'), null)
  assert.equal(parseTuning('D2 A2 D3 G3 H3 E4'), null)
  assert.equal(parseTuning('D2 A2 D3 G3 B3 E9'), null)
})

test('open pitches update chord detection and their octaves determine the bass', () => {
  const openG = parseTuning('D2 G2 D3 G3 B3 D4')!
  const openShape = parseShape('000000')!
  assert.deepEqual(soundingNotes(openShape, null, openG), ['D', 'G', 'D', 'G', 'B', 'D'])
  assert.deepEqual(detectChords(openShape, null, openG), ['G/D'])
  assert.deepEqual(detectChords(parseShape('000xxx')!, null, ['E4', 'G3', 'C4', 'A3', 'B3', 'E4']), ['C/G'])
  assert.deepEqual(detectChords(parseShape('000xxx')!, null, ['B#3', 'E3', 'G3', 'A3', 'B3', 'E4']), ['C/E'])
})

test('roles agree across saved chords and compatible keys', () => {
  const c = { tonic: 0, mode: 'major' } as const
  assert.deepEqual(['Cmaj7', 'Am7', 'Fmaj7', 'Fm'].map((name) => chordRole(name, c)), [
    'Imaj7', 'vi7', 'IVmaj7', null,
  ])
  assert.equal(chordRole('Bø7/D', c), 'viiø7')
  assert.equal(chordRole('Fmaj7/A', c), 'IVmaj7')
  assert.deepEqual(compatibleKeys('Cmaj7').filter(({ key }) => key.mode === 'major').map(({ key, role }) => [
    formatKey(key), role,
  ]), [['C major', 'Imaj7'], ['G major', 'IVmaj7']])
})

test('minor keys support natural-minor roles and major dominants', () => {
  const a = { tonic: 9, mode: 'minor' } as const
  assert.deepEqual(['Am7', 'Em', 'E', 'E7', 'G7', 'Bdim7'].map((name) => chordRole(name, a)), [
    'i7', 'v', 'V', 'V7', 'VII7', null,
  ])
  assert.equal(chordRole('D♭maj7', { tonic: 1, mode: 'major' }), 'Imaj7')
})
