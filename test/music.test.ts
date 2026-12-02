import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  analyzeHarmony, borrowedChords, chordOmissionVariants, chordRole, chordVariations, compatibleKeys, degreeAtFret, detectChords, diatonicChords,
  formatKey, formatShape, KEYS, matchingChordSuggestion, matchingOmittedChord, midiNotes, minorDominantChords, MUTED_SHAPE, noteAtFret,
  parseChord, parseShape, parseTuning, scaleFretboard, soundingNotes, STANDARD_TUNING, transposeShape,
} from '../src/lib/music.ts'

test('scale maps show open strings and all octaves through fret 24', () => {
  const { notes, strings } = scaleFretboard({ tonic: 0, type: 'major' }, STANDARD_TUNING)
  assert.deepEqual(notes.map(({ name }) => name), ['C', 'D', 'E', 'F', 'G', 'A', 'B'])
  assert.ok(strings.every((string) => string.length === 25))
  assert.deepEqual(strings[0].flatMap((note, fret) => note ? [fret] : []),
    [0, 1, 3, 5, 7, 8, 10, 12, 13, 15, 17, 19, 20, 22, 24])
  assert.deepEqual(strings[0].flatMap((note, fret) => note?.root ? [fret] : []), [8, 20])
})

test('alternate tuning moves positions and scale degrees retain their spelling', () => {
  const dropD = parseTuning('D2 A2 D3 G3 B3 E4')!
  const dMinor = scaleFretboard({ tonic: 2, type: 'minor' }, dropD)
  assert.equal(dMinor.strings[0][0]?.degree, '1')
  assert.equal(dMinor.strings[0][8]?.name, 'Bb')
  assert.equal(dMinor.strings[0][11], null)

  const harmonicMinor = scaleFretboard({ tonic: 8, type: 'harmonicMinor' }, STANDARD_TUNING)
  assert.deepEqual(harmonicMinor.notes.map(({ name }) => name), ['G#', 'A#', 'B', 'C#', 'D#', 'E', 'F##'])
  const majorPenta = scaleFretboard({ tonic: 0, type: 'majorPentatonic' }, STANDARD_TUNING)
  assert.deepEqual(majorPenta.notes.map(({ degree }) => degree), ['1', '2', '3', '5', '6'])
  const minorPenta = scaleFretboard({ tonic: 0, type: 'minorPentatonic' }, STANDARD_TUNING)
  assert.deepEqual(minorPenta.notes.map(({ name }) => name), ['C', 'Eb', 'F', 'G', 'Bb'])
})

test('scale maps mark progression chord tones inside and outside the scale', () => {
  const scale = { tonic: 0, type: 'major' } as const
  const cmaj7 = { name: 'Cmaj7', shape: parseShape('x32000')! }
  const fm = { name: 'Fm', shape: parseShape('xx3111')! }
  const { strings } = scaleFretboard(scale, STANDARD_TUNING, cmaj7)
  assert.deepEqual(strings[0].slice(0, 12).flatMap((note) => note?.chordTone ? [note.name] : []), ['E', 'G', 'B', 'C'])
  assert.ok(strings[0][8]?.root && strings[0][8].chordTone)

  const minorChord = scaleFretboard(scale, STANDARD_TUNING, fm)
  assert.deepEqual(minorChord.strings[0][4], { name: 'Ab', degree: undefined, root: false, chordTone: true })
  assert.equal(minorChord.strings[0][1]?.chordTone, true)

  const custom = { name: 'Riff voicing', shape: parseShape('0xxxxx')! }
  const dropD = parseTuning('D2 A2 D3 G3 B3 E4')!
  const customChord = scaleFretboard(scale, dropD, custom)
  assert.equal(customChord.strings[0][0]?.chordTone, true)
  assert.equal(customChord.strings[0][2]?.chordTone, false)
})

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

test('extended symbols preserve their chord quality, extensions, and slash bass', () => {
  assert.equal(parseChord('CM9')?.quality, 'major9')
  assert.equal(parseChord('Cm9')?.quality, 'minor9')
  assert.equal(parseChord('C(add9)')?.quality, 'add9')
  assert.equal(parseChord('C6/9')?.slashBass, false)
  assert.equal(parseChord('C6/9/E')?.bass, 4)
  assert.equal(parseChord('C6/9/E')?.slashBass, true)
  assert.equal(parseChord('C6/9/F'), null)
  assert.equal(degreeAtFret('D3', 0, parseChord('Cmaj9')!), '9')
  assert.equal(degreeAtFret('F3', 0, parseChord('Cm11')!), '11')
  assert.equal(degreeAtFret('A2', 0, parseChord('C13')!), '13')
  assert.equal(degreeAtFret('D3', 1, parseChord('C7(♯9)')!), '♯9')
})

test('detection recognises power chords and extended voicings with missing fifths', () => {
  assert.equal(detectChords(parseShape('133xxx')!)[0], 'F5')
  const shape = parseShape('000000')!
  assert.equal(detectChords(shape, null, ['G2', 'F3', 'B3', 'E4', 'F4', 'G4'])[0], 'G13')
  const sixNine = detectChords(shape, null, ['C3', 'E3', 'A3', 'D4', 'E4', 'C5'])
  assert.equal(sixNine[0], 'Amadd11/C')
  assert.ok(sixNine.includes('C6/9'))
  assert.ok(!detectChords(shape, null, ['G2', 'F3', 'B3', 'D4', 'F4', 'G4']).includes('G13'))
  assert.ok(!detectChords(shape, null, ['G2', 'F3', 'B3', 'E4', 'Ab4', 'G4']).includes('G13'))
})

test('detection prefers complete triads and identifies omitted tones in dyads and seventh shells', () => {
  for (const [shape, name] of [
    ['xx201x', 'C/E'], ['x321xx', 'Caug'], ['xx121x', 'Adim/D#'],
    ['x32xxx', 'C(no5)'], ['x31xxx', 'Cm(no5)'], ['xx2x1x', 'C(no5)/E'],
    ['x323xx', 'C7(no5)'], ['x3x3xx', 'C7(no3,no5)'], ['x3xx0x', 'Cmaj7(no3,no5)'],
  ]) {
    assert.equal(detectChords(parseShape(shape)!)[0], name, shape)
  }
  assert.deepEqual(detectChords(parseShape('x35xxx')!).slice(0, 2), ['C5', 'C(no3)'])
  assert.deepEqual(detectChords(parseShape('0xxxx0')!), [])
  const cMinor = { tonic: 0, mode: 'minor' } as const
  assert.equal(detectChords(parseShape('x3x3xx')!, cMinor)[0], 'Cm7(no3,no5)')
  assert.equal(chordRole('Cm7(no3,no5)', cMinor), 'i7')
})

test('omitted tones affect allowed pitches, compatible basses, and suggestion matching', () => {
  assert.deepEqual(parseChord('Cno3/G')?.intervals, [0, 7])
  assert.deepEqual(parseChord('C7(no5,no3)')?.requiredIntervals, [0, 10])
  assert.deepEqual(parseChord('C6/9(no5)/E')?.intervals, [0, 4, 9, 2])
  assert.equal(parseChord('C(no5)/G'), null)
  assert.equal(parseChord('Csus4(no3)'), null)
  assert.equal(parseChord('C(no3,no5)'), null)
  assert.deepEqual(chordOmissionVariants('C/E'), ['C/E', 'C(no5)/E'])
  assert.deepEqual(chordOmissionVariants('C(no3)'), ['C', 'C(no3)', 'C(no5)'])
  assert.equal(matchingChordSuggestion(['C#(no5)/F'], 'C(no5)/E', 1), 'C#(no5)/F')
  assert.equal(matchingChordSuggestion(['C7(no3,no5)'], 'Cm7(no3,no5)'), 'C7(no3,no5)')
  assert.equal(matchingChordSuggestion(['C/E'], 'C(no5)/E'), null)
})

test('an explicit extended omission survives opening and transposing a generated shape', () => {
  const shape = parseShape('x0001x')!
  const name = 'C6/9(no3)/A'
  assert.equal(matchingOmittedChord(name, shape), name)
  assert.equal(matchingOmittedChord(name, transposeShape(shape, 1)!, null, STANDARD_TUNING, 'flats', 1), 'Db6/9(no3)/Bb')
  assert.equal(matchingOmittedChord(name, parseShape('x02010')!), null)
  assert.ok(chordOmissionVariants('C6/9/A').includes(name))
})

test('transposing shifts every sounding string together within the fretboard', () => {
  const cmaj7 = parseShape('x32000')!
  const higher = transposeShape(cmaj7, 1)!
  assert.deepEqual(higher, [null, 4, 3, 1, 1, 1])
  assert.deepEqual(transposeShape(higher, -1), cmaj7)
  assert.equal(transposeShape(cmaj7, -1), null)
  assert.equal(transposeShape(parseShape('x x x x x 24')!, 1), null)
  assert.equal(transposeShape(MUTED_SHAPE, 1), null)
})

test('an edited shape retains a matching interpretation and updates its inversion', () => {
  const shifted = transposeShape(parseShape('x02010')!, 1)!
  assert.equal(matchingChordSuggestion(detectChords(shifted), 'C6/A', 1), 'C#6/A#')
  assert.equal(matchingChordSuggestion(['C/E'], 'C'), null)
  assert.equal(matchingChordSuggestion(['C#maj7'], 'D♭Δ7'), 'C#maj7')
})

test('fret labels respect tuning, key spelling, and the chord root rather than the bass', () => {
  assert.equal(noteAtFret('D2', 1, { tonic: 3, mode: 'major' }), 'Eb')
  assert.equal(degreeAtFret('A2', 3, parseChord('C/E')!), '1')
  assert.equal(degreeAtFret('E4', 0, parseChord('C/E')!), '3')
  assert.equal(degreeAtFret('G3', 0, parseChord('C/E')!), '5')
  assert.equal(degreeAtFret('D3', 1, parseChord('Cm')!), '♭3')
  assert.equal(degreeAtFret('G3', 1, parseChord('Caug')!), '♯5')
  assert.equal(degreeAtFret('A2', 0, parseChord('Cdim7')!), '♭♭7')
})

test('explicit accidental spelling applies to note labels, chord roots, and slash basses', () => {
  const shape = parseShape('x13121')!
  const key = { tonic: 3, mode: 'major' } as const
  assert.equal(noteAtFret('D2', 1, key, 'sharps'), 'D#')
  assert.equal(noteAtFret('D2', 1, key, 'flats'), 'Eb')
  assert.deepEqual(soundingNotes(shape, key, undefined, 'flats'), ['Bb', 'F', 'Ab', 'Db', 'F'])
  assert.deepEqual(detectChords(shape, key, undefined, 'sharps'), ['A#m7', 'C#6/A#'])
  const flats = detectChords(shape, key, undefined, 'flats')
  assert.deepEqual(flats, ['Bbm7', 'Db6/Bb'])
  assert.equal(matchingChordSuggestion(flats, 'C#6/A#'), 'Db6/Bb')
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

test('playback pitches preserve string order, tuning, and octaves', () => {
  assert.deepEqual(midiNotes(parseShape('x32000')!), [48, 52, 55, 59, 64])
  const openG = parseTuning('D2 G2 D3 G3 B3 D4')!
  assert.deepEqual(midiNotes(parseShape('000000')!, openG), [38, 43, 50, 55, 59, 62])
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

test('mode mixture shows the Roman role and groups parallel scales with the same chord', () => {
  const c = { tonic: 0, mode: 'major' } as const
  assert.deepEqual(analyzeHarmony('Fm/Ab', c), [{
    kind: 'borrowed', role: 'iv', sources: ['C minor', 'C Phrygian', 'C Locrian'],
  }])
  assert.deepEqual(analyzeHarmony('Bb', c), [{
    kind: 'borrowed', role: '♭VII', sources: ['C minor', 'C Dorian', 'C Mixolydian'],
  }])
  assert.deepEqual(analyzeHarmony('F#m7b5', c), [{ kind: 'borrowed', role: '♯ivø7', sources: ['C Lydian'] }])
  assert.deepEqual(analyzeHarmony('D', { tonic: 9, mode: 'minor' }), [{
    kind: 'borrowed', role: 'IV', sources: ['A major', 'A Dorian', 'A Mixolydian'],
  }])
  assert.deepEqual(analyzeHarmony('Cmaj7', c), [{ kind: 'key', role: 'Imaj7' }])
  assert.deepEqual(analyzeHarmony('Fm', null), [])
  assert.deepEqual(analyzeHarmony('Unnamed chord', c), [])
})

test('secondary dominants require the next diatonic target and rank above modal alternatives', () => {
  const c = { tonic: 0, mode: 'major' } as const
  assert.deepEqual(analyzeHarmony('D7/F#', c, 'G7'), [
    { kind: 'secondary', role: 'V7/V', target: 'G7' },
    { kind: 'borrowed', role: 'II7', sources: ['C Lydian'] },
  ])
  assert.deepEqual(analyzeHarmony('E7', c, 'Am7')[0], { kind: 'secondary', role: 'V7/vi', target: 'Am7' })
  assert.deepEqual(analyzeHarmony('A', c, 'Dm')[0], { kind: 'secondary', role: 'V/ii', target: 'Dm' })
  assert.deepEqual(analyzeHarmony('B7', { tonic: 9, mode: 'minor' }, 'E7')[0], {
    kind: 'secondary', role: 'V7/V', target: 'E7',
  })
  assert.deepEqual(analyzeHarmony('D7', c, 'F'), [{ kind: 'borrowed', role: 'II7', sources: ['C Lydian'] }])
  assert.ok(analyzeHarmony('F#7', c, 'Bdim').every((result) => result.kind !== 'secondary'))
  assert.ok(analyzeHarmony('Bb7', c, 'Eb').every((result) => result.kind !== 'secondary'))
  assert.deepEqual(analyzeHarmony('G7', c, 'C'), [{ kind: 'key', role: 'V7' }])
})

test('borrowed chord suggestions are usable names and agree with the analysis in all keys', () => {
  const c = { tonic: 0, mode: 'major' } as const
  assert.ok(borrowedChords(c).some(({ name, role, sources }) => name === 'Ab' && role === '♭VI' && sources.includes('C minor')))
  for (const key of KEYS) {
    const suggestions = borrowedChords(key)
    assert.ok(suggestions.length > 0)
    for (const { name, role, sources } of suggestions) {
      assert.ok(parseChord(name), `${name} in ${formatKey(key)}`)
      assert.equal(chordRole(name, key), null)
      assert.ok(analyzeHarmony(name, key).some((result) =>
        result.kind === 'borrowed' && result.role === role && result.sources.join() === sources.join(),
      ))
    }
  }
})

test('diatonic suggestions follow the selected scale and agree with the analysis', () => {
  const c = { tonic: 0, mode: 'major' } as const
  const a = { tonic: 9, mode: 'minor' } as const
  const db = { tonic: 1, mode: 'major' } as const
  assert.deepEqual(diatonicChords(c, 'triads').map(({ name }) => name), ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'])
  assert.deepEqual(diatonicChords(c, 'sevenths').map(({ name }) => name), ['Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7b5'])
  assert.deepEqual(diatonicChords(a, 'sevenths').map(({ name }) => name), ['Am7', 'Bm7b5', 'Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7'])
  assert.deepEqual(diatonicChords(db, 'triads').map(({ name }) => name), ['Db', 'Ebm', 'Fm', 'Gb', 'Ab', 'Bbm', 'Cdim'])
  const extensions = diatonicChords(c, 'extensions')
  assert.ok(extensions.some(({ name, role }) => name === 'G13' && role === 'V13'))
  assert.ok(extensions.some(({ name, role }) => name === 'Fmaj13#11' && role === 'IVmaj13♯11'))
  assert.ok(!extensions.some(({ name }) => name === 'Fmaj13'))
  assert.ok(!diatonicChords(a, 'extensions').some(({ name }) => name === 'E7b9'))
  assert.ok(diatonicChords(c, 'suspended').some(({ name, role }) => name === 'G9sus4' && role === 'V9sus4'))
  assert.ok(!diatonicChords(c, 'suspended').some(({ name }) => name === 'Fsus4'))
  assert.ok(diatonicChords(c, 'added').some(({ name, role }) => name === 'Cadd9' && role === 'Iadd9'))
  assert.deepEqual(minorDominantChords(a, 'sevenths'), [{ name: 'E7', role: 'V7' }])
  assert.ok(minorDominantChords(a, 'altered').some(({ name, role }) => name === 'E7b9' && role === 'V7♭9'))
  for (const key of KEYS) {
    for (const family of ['triads', 'sevenths', 'suspended', 'added', 'extensions', 'altered'] as const) {
      for (const { name, role } of [...diatonicChords(key, family), ...minorDominantChords(key, family)]) {
        assert.equal(chordRole(name, key), role, `${name} in ${formatKey(key)}`)
      }
    }
  }
})

test('chord variations follow the selected key or borrowed scale and retain compatible slash basses', () => {
  const c = { tonic: 0, mode: 'major' } as const
  const dominant = chordVariations('G', c)
  assert.ok(dominant.some(({ name, role }) => name === 'G7' && role === 'V7'))
  assert.ok(dominant.some(({ name, role }) => name === 'G9' && role === 'V9'))
  assert.ok(!dominant.some(({ name }) => name === 'Gmaj7' || name === 'Gmaj9'))
  const inverted = chordVariations('C/E', c)
  assert.ok(inverted.some(({ name, role }) => name === 'Cmaj9/E' && role === 'Imaj9'))
  assert.ok(inverted.some(({ name }) => name === 'Csus4'))
  assert.ok(chordVariations('G', null).some(({ name, role }) => name === 'Gmaj9' && role === null))

  const borrowed = borrowedChords(c)
  assert.ok(borrowed.some(({ name, family, sources }) => name === 'Fm9' && family === 'extensions' && sources.includes('C minor')))
  const modalVariations = chordVariations('Fm', c, 'C minor')
  assert.ok(modalVariations.some(({ name, role }) => name === 'Fm9' && role === 'iv9'))
  assert.ok(!modalVariations.some(({ name }) => name === 'Fmaj7'))
})

test('extended chords receive diatonic, borrowed, and secondary roles', () => {
  const c = { tonic: 0, mode: 'major' } as const
  assert.equal(chordRole('Dm11', c), 'ii11')
  assert.equal(chordRole('D7sus4', c), 'ii7sus4')
  assert.equal(chordRole('E7b9', { tonic: 9, mode: 'minor' }), 'V7♭9')
  assert.deepEqual(analyzeHarmony('Cmaj9#11', c), [{ kind: 'borrowed', role: 'Imaj9♯11', sources: ['C Lydian'] }])
  assert.deepEqual(analyzeHarmony('D9', c, 'G13'), [
    { kind: 'secondary', role: 'V9/V', target: 'G13' },
    { kind: 'borrowed', role: 'II9', sources: ['C Lydian'] },
  ])
})
