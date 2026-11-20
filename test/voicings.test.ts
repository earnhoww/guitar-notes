import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  detectChords, formatShape, matchingChordSuggestion, midiAtFret, midiNotes, noteAtFret, parseChord, parseShape, parseTuning,
  STANDARD_TUNING,
} from '../src/lib/music.ts'
import { findVoicings } from '../src/lib/voicings.ts'

function pitchClasses(notes: number[]) {
  return [...new Set(notes.map((note) => note % 12))].sort((left, right) => left - right)
}

test('voicing search returns a handful of unique, complete shapes across the neck', () => {
  const voicings = findVoicings('C', STANDARD_TUNING)
  assert.equal(voicings.length, 6)
  assert.ok(voicings.some(({ shape }) => formatShape(shape) === 'x32010'))
  assert.ok(voicings.some(({ shape }) => shape.some((fret) => fret !== null && fret >= 8)))
  assert.equal(new Set(voicings.map(({ shape }) => formatShape(shape))).size, voicings.length)
  for (const { shape } of voicings) {
    assert.deepEqual(pitchClasses(midiNotes(shape)), [0, 4, 7])
    const fretted = shape.filter((fret) => fret !== null && fret > 0) as number[]
    assert.ok(Math.max(...fretted) - Math.min(...fretted) <= 4)
  }
})

test('seventh voicings cover every tone and omit the current finger pattern', () => {
  const current = parseShape('x32000')!
  const alternatives = findVoicings('Cmaj7', STANDARD_TUNING, current)
  assert.ok(alternatives.length > 0)
  for (const { shape } of alternatives) {
    assert.notDeepEqual(shape, current)
    assert.deepEqual(pitchClasses(midiNotes(shape)), [0, 4, 7, 11])
  }
})

test('slash chord voicings honor the lowest sounding pitch in a reentrant tuning', () => {
  const tuning = parseTuning('E4 G3 C4 A3 B3 E4')!
  const alternatives = findVoicings('C/G', tuning)
  assert.ok(alternatives.length > 0)
  for (const { shape, bassString } of alternatives) {
    const notes = midiNotes(shape, tuning)
    assert.deepEqual(pitchClasses(notes), [0, 4, 7])
    assert.equal(Math.min(...notes) % 12, 7)
    assert.equal(midiAtFret(tuning[bassString], shape[bassString]!), Math.min(...notes))
  }
})

test('unrecognised chord names and impossible tuning ranges yield no suggestions', () => {
  assert.deepEqual(findVoicings('Custom chord', STANDARD_TUNING), [])
  const tuning = parseTuning('B8 B8 B8 B8 B8 B8')!
  assert.deepEqual(findVoicings('C', tuning), [])
})

test('extended guitar voicings omit optional tones and round-trip through detection', () => {
  for (const name of ['Csus2', 'G9sus4', 'Cadd9', 'Cmaj9', 'G9', 'G13', 'Dm11', 'Fmaj13#11', 'E7b9', 'C7#9', 'C6/9', 'C6/9/E']) {
    const chord = parseChord(name)!
    const allowed = chord.intervals.map((interval) => (chord.root + interval) % 12)
    const required = chord.requiredIntervals.map((interval) => (chord.root + interval) % 12)
    const voicings = findVoicings(name, STANDARD_TUNING)
    assert.ok(voicings.length > 0, name)
    for (const { shape, bassString } of voicings) {
      const notes = midiNotes(shape)
      const pitches = pitchClasses(notes)
      assert.ok(pitches.every((tone) => allowed.includes(tone)), name)
      assert.ok(required.every((tone) => pitches.includes(tone)), name)
      if (chord.slashBass) assert.equal(Math.min(...notes) % 12, chord.bass)
      const bass = noteAtFret(STANDARD_TUNING[bassString], shape[bassString]!, null)
      const withBass = chord.slashBass || Math.min(...notes) % 12 === chord.root ? name : `${name}/${bass}`
      assert.ok(matchingChordSuggestion(detectChords(shape), withBass), withBass)
    }
  }
})
