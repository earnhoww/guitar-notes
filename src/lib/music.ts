export type Fret = number | null
export type Shape = [Fret, Fret, Fret, Fret, Fret, Fret]
export type TransposeStep = -1 | 1
export type Tuning = readonly [string, string, string, string, string, string]
export type Key = { tonic: number; mode: 'major' | 'minor' }
export type AccidentalSpelling = 'sharps' | 'flats'

export const MAX_FRET = 24
export const MUTED_SHAPE: Shape = [null, null, null, null, null, null]
export const STANDARD_TUNING: Tuning = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']

const sharpNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const flatNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
export const MAJOR_TONICS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
export const MINOR_TONICS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
const naturalPitches: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const letters = Object.keys(naturalPitches)
const pitchClass = (midi: number) => ((midi % 12) + 12) % 12

export function isFret(fret: unknown): fret is Fret {
  return fret === null || (typeof fret === 'number' && Number.isInteger(fret) && fret >= 0 && fret <= MAX_FRET)
}

export function isTuning(value: unknown): value is Tuning {
  return Array.isArray(value) && value.length === STANDARD_TUNING.length &&
    value.every((note) => typeof note === 'string' && /^[A-G][#b]?[0-8]$/.test(note))
}

export function parseTuning(value: string): Tuning | null {
  const notes = value.trim().split(/\s+/).map((note) =>
    note.slice(0, 1).toUpperCase() + note.slice(1).toLowerCase().replaceAll('♯', '#').replaceAll('♭', 'b'),
  )
  return isTuning(notes) ? notes : null
}

export function parseShape(value: string): Shape | null {
  const input = value.trim().toLowerCase()
  const tokens = /\s/.test(input) ? input.split(/\s+/) : [...input]
  if (tokens.length !== STANDARD_TUNING.length || tokens.some((token) => !/^(x|\d{1,2})$/.test(token))) return null
  const frets = tokens.map((token) => token === 'x' ? null : Number(token))
  return frets.every(isFret) ? frets as Shape : null
}

export function formatShape(shape: Shape) {
  return shape.map((fret) => fret ?? 'x').join(shape.some((fret) => (fret ?? 0) > 9) ? ' ' : '')
}

export function transposeShape(shape: Shape, step: TransposeStep): Shape | null {
  if (shape.every((fret) => fret === null)) return null
  const [sixth, fifth, fourth, third, second, first] = shape.map((fret) => fret === null ? null : fret + step)
  const shifted: Shape = [sixth, fifth, fourth, third, second, first]
  return shifted.every(isFret) ? shifted : null
}

type Quality = 'major' | 'minor' | 'dim' | 'aug' | 'sus2' | 'sus4' | 'major7' | 'minor7' |
  'dominant7' | 'halfDim7' | 'dim7' | 'minorMajor7' | 'aug7' | 'augMajor7' | 'major6'

const qualities: { quality: Quality; suffix: string; intervals: number[]; aliases: string[] }[] = [
  { quality: 'major', suffix: '', intervals: [0, 4, 7], aliases: ['maj', 'M'] },
  { quality: 'minor', suffix: 'm', intervals: [0, 3, 7], aliases: ['min', '-'] },
  { quality: 'dim', suffix: 'dim', intervals: [0, 3, 6], aliases: ['°', 'o'] },
  { quality: 'aug', suffix: 'aug', intervals: [0, 4, 8], aliases: ['+'] },
  { quality: 'sus2', suffix: 'sus2', intervals: [0, 2, 7], aliases: [] },
  { quality: 'sus4', suffix: 'sus4', intervals: [0, 5, 7], aliases: ['sus'] },
  { quality: 'major7', suffix: 'maj7', intervals: [0, 4, 7, 11], aliases: ['M7', 'Δ', 'Δ7'] },
  { quality: 'minor7', suffix: 'm7', intervals: [0, 3, 7, 10], aliases: ['min7', '-7'] },
  { quality: 'dominant7', suffix: '7', intervals: [0, 4, 7, 10], aliases: ['dom7'] },
  { quality: 'halfDim7', suffix: 'm7b5', intervals: [0, 3, 6, 10], aliases: ['ø', 'ø7', 'min7b5'] },
  { quality: 'dim7', suffix: 'dim7', intervals: [0, 3, 6, 9], aliases: ['°7', 'o7'] },
  { quality: 'minorMajor7', suffix: 'mMaj7', intervals: [0, 3, 7, 11], aliases: ['m(maj7)', 'mM7', 'minmaj7'] },
  { quality: 'aug7', suffix: 'aug7', intervals: [0, 4, 8, 10], aliases: ['+7', '7#5'] },
  { quality: 'augMajor7', suffix: 'augMaj7', intervals: [0, 4, 8, 11], aliases: ['maj7#5', '+maj7'] },
  { quality: 'major6', suffix: '6', intervals: [0, 4, 7, 9], aliases: ['maj6', 'M6'] },
]

const majorDegrees = [
  [0, 'major', 'I', 'major7', 'Imaj7'],
  [2, 'minor', 'ii', 'minor7', 'ii7'],
  [4, 'minor', 'iii', 'minor7', 'iii7'],
  [5, 'major', 'IV', 'major7', 'IVmaj7'],
  [7, 'major', 'V', 'dominant7', 'V7'],
  [9, 'minor', 'vi', 'minor7', 'vi7'],
  [11, 'dim', 'vii°', 'halfDim7', 'viiø7'],
] as const

const minorDegrees = [
  [0, 'minor', 'i', 'minor7', 'i7'],
  [2, 'dim', 'ii°', 'halfDim7', 'iiø7'],
  [3, 'major', 'III', 'major7', 'IIImaj7'],
  [5, 'minor', 'iv', 'minor7', 'iv7'],
  [7, 'minor', 'v', 'minor7', 'v7'],
  [8, 'major', 'VI', 'major7', 'VImaj7'],
  [10, 'major', 'VII', 'dominant7', 'VII7'],
] as const

export const KEYS: Key[] = (['major', 'minor'] as const).flatMap((mode) =>
  MAJOR_TONICS.map((_, tonic) => ({ tonic, mode })),
)

export function formatKey(key: Key) {
  return `${(key.mode === 'major' ? MAJOR_TONICS : MINOR_TONICS)[key.tonic]} ${key.mode}`
}

function namePitch(pitch: number, key?: Key | null, spelling?: AccidentalSpelling) {
  if (spelling) return (spelling === 'flats' ? flatNames : sharpNames)[pitch]
  if (!key) return sharpNames[pitch]
  const [tonicName] = formatKey(key).split(' ')
  const degrees = key.mode === 'major' ? majorDegrees : minorDegrees
  const degree = degrees.findIndex(([interval]) => pitchClass(key.tonic + interval) === pitch)
  if (degree < 0) {
    const preferFlats = tonicName.includes('b') || (key.mode === 'major' ? tonicName === 'F' : ['C', 'D', 'F', 'G'].includes(tonicName))
    return (preferFlats ? flatNames : sharpNames)[pitch]
  }
  return spellScaleDegree(tonicName, degree, pitch) ?? sharpNames[pitch]
}

function spellScaleDegree(tonicName: string, degree: number, pitch: number) {
  const letter = letters[(letters.indexOf(tonicName[0]) + degree) % letters.length]
  const accidental = pitchClass(pitch - naturalPitches[letter])
  if (accidental === 0) return letter
  if (accidental === 1) return `${letter}#`
  if (accidental === 11) return `${letter}b`
  return null
}

function noteOffset(letter: string, accidental: string) {
  return naturalPitches[letter.toUpperCase()] + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0)
}

function midiAtFret(openNote: string, fret: number) {
  const octave = Number(openNote.slice(-1))
  return (octave + 1) * 12 + noteOffset(openNote[0], openNote.slice(1, -1)) + fret
}

export function midiNotes(shape: Shape, tuning = STANDARD_TUNING) {
  return shape.flatMap((fret, string) => fret === null ? [] : [midiAtFret(tuning[string], fret)])
}

export function noteAtFret(openNote: string, fret: number, key: Key | null, spelling?: AccidentalSpelling) {
  return namePitch(pitchClass(midiAtFret(openNote, fret)), key, spelling)
}

export function soundingNotes(shape: Shape, key?: Key | null, tuning = STANDARD_TUNING, spelling?: AccidentalSpelling) {
  return midiNotes(shape, tuning).map((midi) => namePitch(pitchClass(midi), key, spelling))
}

export function detectChords(shape: Shape, key?: Key | null, tuning = STANDARD_TUNING, spelling?: AccidentalSpelling) {
  const notes = midiNotes(shape, tuning)
  if (notes.length < 3) return []
  const pitches = new Set(notes.map(pitchClass))
  const bass = pitchClass(Math.min(...notes))
  const roots = [bass, ...[...pitches].filter((pitch) => pitch !== bass)]
  return roots.flatMap((root) => qualities
    .filter(({ intervals }) => pitches.size === intervals.length &&
      intervals.every((interval) => pitches.has(pitchClass(root + interval))))
    .map(({ suffix }) => {
      const inversion = bass === root ? '' : `/${namePitch(bass, key, spelling)}`
      return `${namePitch(root, key, spelling)}${suffix}${inversion}`
    }))
}

export function parseChord(name: string) {
  const match = /^([A-Ga-g])([#b]?)([^/]*)(?:\/([A-Ga-g])([#b]?))?$/.exec(
    name.trim().replaceAll('♯', '#').replaceAll('♭', 'b').replace(/\s+/g, ''),
  )
  if (!match) return null
  const [, letter, accidental, suffix, bassLetter, bassAccidental] = match
  const type = qualities.find((entry) => entry.suffix === suffix || entry.aliases.includes(suffix)) ??
    qualities.find((entry) => entry.suffix.toLowerCase() === suffix.toLowerCase())
  if (!type) return null
  const root = pitchClass(noteOffset(letter, accidental))
  const bass = bassLetter ? pitchClass(noteOffset(bassLetter, bassAccidental)) : root
  if (!type.intervals.includes(pitchClass(bass - root))) return null
  return { root, bass, quality: type.quality }
}

export function matchingChordSuggestion(suggestions: string[], name: string, shift: TransposeStep | 0 = 0) {
  const chord = parseChord(name)
  if (!chord) return null
  const root = pitchClass(chord.root + shift)
  const bass = pitchClass(chord.bass + shift)
  return suggestions.find((suggestion) => {
    const candidate = parseChord(suggestion)
    return candidate?.root === root && candidate.bass === bass && candidate.quality === chord.quality
  }) ?? null
}

const CHROMATIC_DEGREES = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7']

export function degreeAtFret(openNote: string, fret: number, chord: NonNullable<ReturnType<typeof parseChord>>) {
  const interval = pitchClass(midiAtFret(openNote, fret) - chord.root)
  if (interval === 8 && chord.quality.startsWith('aug')) return '♯5'
  if (interval === 9 && chord.quality === 'dim7') return '♭♭7'
  return CHROMATIC_DEGREES[interval]
}

function roleInKey(chord: { root: number; quality: Quality }, key: Key) {
  const degree = pitchClass(chord.root - key.tonic)
  if (key.mode === 'minor' && degree === 7) {
    if (chord.quality === 'major') return 'V'
    if (chord.quality === 'dominant7') return 'V7'
  }
  const match = (key.mode === 'major' ? majorDegrees : minorDegrees).find(([interval]) => interval === degree)
  if (match?.[1] === chord.quality) return match[2]
  if (match?.[3] === chord.quality) return match[4]
  return null
}

export function chordRole(name: string, key: Key | null) {
  const chord = parseChord(name)
  return key && chord ? roleInKey(chord, key) : null
}

const parallelScales = [
  { name: 'major', intervals: majorDegrees.map(([interval]) => interval) },
  { name: 'minor', intervals: minorDegrees.map(([interval]) => interval) },
  { name: 'Dorian', intervals: [0, 2, 3, 5, 7, 9, 10] },
  { name: 'Phrygian', intervals: [0, 1, 3, 5, 7, 8, 10] },
  { name: 'Lydian', intervals: [0, 2, 4, 6, 7, 9, 11] },
  { name: 'Mixolydian', intervals: [0, 2, 4, 5, 7, 9, 10] },
  { name: 'Locrian', intervals: [0, 1, 3, 5, 6, 8, 10] },
]

const romanDegrees = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']
const romanNotation: Partial<Record<Quality, { lower: boolean; suffix: string }>> = {
  major: { lower: false, suffix: '' },
  minor: { lower: true, suffix: '' },
  dim: { lower: true, suffix: '°' },
  major7: { lower: false, suffix: 'maj7' },
  minor7: { lower: true, suffix: '7' },
  dominant7: { lower: false, suffix: '7' },
  halfDim7: { lower: true, suffix: 'ø7' },
}

const scaleChords = parallelScales.map(({ name, intervals }) => ({
  name,
  chords: intervals.flatMap((interval, degree) => {
    const tones = [0, 2, 4, 6].map((step) => pitchClass(intervals[(degree + step) % intervals.length] - interval))
    const accidental = interval < majorDegrees[degree][0] ? '♭' : interval > majorDegrees[degree][0] ? '♯' : ''
    return [tones.slice(0, 3), tones].flatMap((voicing) => {
      const chord = qualities.find(({ intervals }) =>
        intervals.length === voicing.length && intervals.every((tone, index) => tone === voicing[index]),
      )
      if (!chord) return []
      const notation = romanNotation[chord.quality]
      if (!notation) return []
      const numeral = notation.lower ? romanDegrees[degree].toLowerCase() : romanDegrees[degree]
      return [{ degree, interval, quality: chord.quality, suffix: chord.suffix, role: `${accidental}${numeral}${notation.suffix}` }]
    })
  }),
}))

export type BorrowedChord = { name: string; role: string; sources: string[] }

export function borrowedChords(key: Key, match?: { root: number; quality: Quality }): BorrowedChord[] {
  const [tonicName] = formatKey(key).split(' ')
  const candidates = new Map<string, BorrowedChord & { interval: number }>()
  for (const scale of scaleChords) {
    if (scale.name === key.mode) continue
    const source = `${tonicName} ${scale.name}`
    for (const chord of scale.chords) {
      const root = pitchClass(key.tonic + chord.interval)
      if (match && (match.root !== root || match.quality !== chord.quality)) continue
      if (roleInKey({ root, quality: chord.quality }, key)) continue
      const id = `${root}:${chord.quality}:${chord.role}`
      const existing = candidates.get(id)
      if (existing) {
        existing.sources.push(source)
      } else {
        const note = spellScaleDegree(tonicName, chord.degree, root) ?? namePitch(root, key)
        candidates.set(id, { name: `${note}${chord.suffix}`, role: chord.role, sources: [source], interval: chord.interval })
      }
    }
  }
  return [...candidates.values()]
    .sort((left, right) => left.interval - right.interval)
    .map(({ name, role, sources }) => ({ name, role, sources }))
}

export type HarmonicRole =
  | { kind: 'key'; role: string }
  | { kind: 'borrowed'; role: string; sources: string[] }
  | { kind: 'secondary'; role: string; target: string }

function secondaryDominant(chord: { root: number; quality: Quality }, key: Key, nextName: string): HarmonicRole | null {
  if (chord.quality !== 'major' && chord.quality !== 'dominant7') return null
  const target = parseChord(nextName)
  if (!target || target.root === key.tonic || pitchClass(chord.root - target.root) !== 7) return null
  const targetRole = roleInKey(target, key)
  if (!targetRole || target.quality === 'dim' || target.quality === 'halfDim7') return null
  const targetDegree = targetRole.replace(/(?:maj)?7$/, '')
  return { kind: 'secondary', role: `${chord.quality === 'dominant7' ? 'V7' : 'V'}/${targetDegree}`, target: nextName }
}

export function analyzeHarmony(name: string, key: Key | null, nextName?: string): HarmonicRole[] {
  const chord = parseChord(name)
  if (!key || !chord) return []
  const role = roleInKey(chord, key)
  if (role) return [{ kind: 'key', role }]

  const secondary = nextName ? secondaryDominant(chord, key, nextName) : null
  const borrowed: HarmonicRole[] = borrowedChords(key, chord).map(({ role, sources }) => ({ kind: 'borrowed', role, sources }))
  return secondary ? [secondary, ...borrowed] : borrowed
}

export function compatibleKeys(name: string) {
  return KEYS.flatMap((key) => {
    const role = chordRole(name, key)
    return role ? [{ key, role }] : []
  })
}
