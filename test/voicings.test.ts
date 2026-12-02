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

test('predefined voicings return a handful of unique, complete shapes across the neck', () => {
  const voicings = findVoicings('C', STANDARD_TUNING)
  assert.equal(voicings.length, 6)
  assert.equal(formatShape(voicings[0].shape), 'x32010')
  assert.ok(voicings.some(({ shape }) => !shape.includes(0) && shape.some((fret) => fret !== null && fret >= 8)))
  assert.equal(new Set(voicings.map(({ shape }) => formatShape(shape))).size, voicings.length)
  for (const { shape } of voicings) {
    assert.deepEqual(pitchClasses(midiNotes(shape)), [0, 4, 7])
    const fretted = shape.filter((fret) => fret !== null && fret > 0) as number[]
    assert.ok(Math.max(...fretted) - Math.min(...fretted) <= 4)
  }
})

test('standard tuning ranks familiar first-position grips ahead of other valid shapes', () => {
  for (const [name, grip] of [['Am7', 'x02010'], ['Fmaj7', 'xx3210'], ['Cadd9', 'x32033'], ['F', 'xx3211']]) {
    const [first] = findVoicings(name, STANDARD_TUNING)
    assert.equal(formatShape(first.shape), grip, name)
  }
  assert.ok(findVoicings('F', STANDARD_TUNING).some(({ shape }) => formatShape(shape) === '133211'))
})

test('generated voicings add unique alternatives to predefined grips', () => {
  const shapes = findVoicings('Bb', STANDARD_TUNING).map(({ shape }) => formatShape(shape))
  const generated = findVoicings('Bb', STANDARD_TUNING, undefined, 'generated').map(({ shape }) => formatShape(shape))
  assert.equal(shapes[0], 'x13331')
  assert.ok(generated.includes('x1333x'))
  assert.ok(generated.every((shape) => !shapes.includes(shape)))
  assert.equal(new Set(generated).size, generated.length)
  assert.ok(findVoicings('C', STANDARD_TUNING).some(({ shape }) => formatShape(shape) === 'x35553'))
})

test('catalog search can return one shape or none for an uncommon slash chord', () => {
  const one = findVoicings('F13/C', STANDARD_TUNING)
  assert.deepEqual(one.map(({ shape }) => formatShape(shape)), ['8 8 8 8 10 10'])
  assert.deepEqual(findVoicings('F13/C', STANDARD_TUNING, one[0].shape), [])
  assert.deepEqual(findVoicings('C6/9/E', STANDARD_TUNING), [])
  const generated = findVoicings('C6/9/E', STANDARD_TUNING, undefined, 'generated')
  assert.ok(generated.length > 0)
  assert.ok(generated.every(({ shape }) => Math.min(...midiNotes(shape)) % 12 === 4))
})

test('physical reach favors a more compact F13 near the nut', () => {
  const [first] = findVoicings('F13', STANDARD_TUNING, undefined, 'generated')
  assert.equal(formatShape(first.shape), '101033')
})

test('dominant extensions prefer root bass without a closely spaced low ninth or an optional natural eleventh', () => {
  const [ninth] = findVoicings('G9', STANDARD_TUNING)
  const notes = midiNotes(ninth.shape).sort((left, right) => left - right)
  assert.equal(notes[0] % 12, 7)
  assert.ok(!notes.some((note) => note > notes[0] && note <= notes[0] + 2))

  const [thirteenth] = findVoicings('G13', STANDARD_TUNING)
  const thirteenthNotes = midiNotes(thirteenth.shape)
  assert.equal(Math.min(...thirteenthNotes) % 12, 7)
  assert.ok(!pitchClasses(thirteenthNotes).includes(0))
})

test('generated Drop D voicings can use the open bass strings for D major', () => {
  const tuning = parseTuning('D2 A2 D3 G3 B3 E4')!
  assert.deepEqual(findVoicings('D', tuning), [])
  const [first] = findVoicings('D', tuning, undefined, 'generated')
  assert.equal(formatShape(first.shape), '000232')
  assert.deepEqual(pitchClasses(midiNotes(first.shape, tuning)), [2, 6, 9])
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
  const alternatives = findVoicings('C/G', tuning, undefined, 'generated')
  assert.ok(alternatives.length > 0)
  for (const { shape, bassString } of alternatives) {
    const notes = midiNotes(shape, tuning)
    assert.deepEqual(pitchClasses(notes), [0, 4, 7])
    assert.equal(Math.min(...notes) % 12, 7)
    assert.equal(midiAtFret(tuning[bassString], shape[bassString]!), Math.min(...notes))
  }
})

test('compact triads show each available inversion on exactly three strings', () => {
  const alternatives = findVoicings('C', STANDARD_TUNING, undefined, 'generated', 3)
  assert.deepEqual(pitchClasses(alternatives.map(({ shape }) => Math.min(...midiNotes(shape)))), [0, 4, 7])
  for (const { shape } of alternatives) {
    const notes = midiNotes(shape)
    assert.equal(notes.length, 3)
    assert.deepEqual(pitchClasses(notes), [0, 4, 7])
  }
  assert.deepEqual(findVoicings('C', STANDARD_TUNING, undefined, 'generated', 2), [])
})

test('two-string voicings honor omitted tones and preserve a requested bass', () => {
  const catalog = findVoicings('C5', STANDARD_TUNING, undefined, 'catalog', 2)
  assert.ok(catalog.length > 0)
  assert.ok(catalog.every(({ shape }) => midiNotes(shape).length === 2))
  for (const [name, pitches, bass] of [['C(no5)/E', [0, 4], 4], ['C7(no3,no5)/Bb', [0, 10], 10]] as const) {
    const alternatives = findVoicings(name, STANDARD_TUNING, undefined, 'generated', 2)
    assert.ok(alternatives.length > 0, name)
    for (const { shape } of alternatives) {
      const notes = midiNotes(shape)
      assert.equal(notes.length, 2)
      assert.deepEqual(pitchClasses(notes), pitches)
      assert.equal(Math.min(...notes) % 12, bass)
      assert.ok(matchingChordSuggestion(detectChords(shape), name))
    }
  }
})

test('unrecognised chord names and impossible tuning ranges yield no suggestions', () => {
  assert.deepEqual(findVoicings('Custom chord', STANDARD_TUNING), [])
  const tuning = parseTuning('B8 B8 B8 B8 B8 B8')!
  assert.deepEqual(findVoicings('C', tuning, undefined, 'generated'), [])
})

test('extended guitar voicings omit optional tones and round-trip through detection', () => {
  for (const name of ['Csus2', 'G9sus4', 'Cadd9', 'Cmaj9', 'G9', 'G13', 'Dm11', 'Fmaj13#11', 'E7b9', 'C7#9', 'C6/9', 'C6/9/E']) {
    const chord = parseChord(name)!
    const allowed = chord.intervals.map((interval) => (chord.root + interval) % 12)
    const required = chord.requiredIntervals.map((interval) => (chord.root + interval) % 12)
    const catalog = findVoicings(name, STANDARD_TUNING)
    const generated = findVoicings(name, STANDARD_TUNING, undefined, 'generated')
    assert.ok(generated.length > 0, name)
    for (const { shape, bassString } of [...catalog, ...generated]) {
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
