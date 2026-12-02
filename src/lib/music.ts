import { chordDefinition, qualities, type ChordDefinition, type ChordFamily, type Quality } from './chord-qualities.ts'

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
const CHROMATIC_DEGREES = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7']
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

function spellScaleDegree(tonicName: string, degree: number, pitch: number, allowDoubleAccidentals = false) {
  const letter = letters[(letters.indexOf(tonicName[0]) + degree) % letters.length]
  const accidental = pitchClass(pitch - naturalPitches[letter])
  if (accidental === 0) return letter
  if (accidental === 1) return `${letter}#`
  if (allowDoubleAccidentals && accidental === 2) return `${letter}##`
  if (accidental === 11) return `${letter}b`
  if (allowDoubleAccidentals && accidental === 10) return `${letter}bb`
  return null
}

function noteOffset(letter: string, accidental: string) {
  return naturalPitches[letter.toUpperCase()] + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0)
}

export function midiAtFret(openNote: string, fret: number) {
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

const omissionOptions = [['3'], ['5'], ['3', '5']] as const
type OmittedDegree = (typeof omissionOptions)[number][number]
type ChordType = (typeof qualities)[number]

function omissionSuffix(omissions: readonly OmittedDegree[]) {
  return `(${omissions.map((degree) => `no${degree}`).join(',')})`
}

function withoutDegrees(type: ChordType, omissions: readonly OmittedDegree[]) {
  const intervals = type.intervals.filter((interval) => {
    const degree = chordDegree(type.quality, interval).replace(/^[♭♯]+/, '')
    return !omissions.some((omission) => omission === degree)
  })
  return intervals.length >= 2 && intervals.length === type.intervals.length - omissions.length ? intervals : null
}

const incompleteChords = qualities.flatMap((type) => omissionOptions.flatMap((omissions) => {
  const intervals = withoutDegrees(type, omissions)
  return intervals ? [{ ...type, suffix: `${type.suffix}${omissionSuffix(omissions)}`, intervals, omissions }] : []
}))

// Prefer the unmarked quality when both thirdless interpretations fit equally well.
const equivalentWithoutThird: readonly Quality[] = ['minor', 'minor6', 'minor7', 'minorMajor7', 'minorAdd9', 'minorAdd11']

function missingChordTones(intervals: readonly number[], optional: readonly number[] | undefined, pitches: Set<number>, root: number) {
  const omitted = intervals.length - pitches.size
  if (omitted < 0 || omitted > (optional?.length ?? 0)) return null
  const missing = intervals.filter((interval) => !pitches.has(pitchClass(root + interval)))
  return missing.length === omitted && missing.every((interval) => optional?.includes(interval)) ? omitted : null
}

export function detectChords(shape: Shape, key?: Key | null, tuning = STANDARD_TUNING, spelling?: AccidentalSpelling) {
  const notes = midiNotes(shape, tuning)
  const pitches = new Set(notes.map(pitchClass))
  if (pitches.size < 2) return []
  const bass = pitchClass(Math.min(...notes))
  const roots = [bass, ...[...pitches].filter((pitch) => pitch !== bass)]
  const incomplete: { name: string; hasThird: boolean }[] = []
  const matches = roots.flatMap((root) => {
    const rootName = namePitch(root, key, spelling)
    const inversion = bass === root ? '' : `/${namePitch(bass, key, spelling)}`
    const exact = qualities.flatMap(({ quality, intervals, optional, suffix }) => {
      const omitted = missingChordTones(intervals, optional, pitches, root)
      return omitted === null ? [] : [{ name: `${rootName}${suffix}${inversion}`, omitted, quality }]
    })
    if (exact.every(({ quality }) => quality === 'power')) {
      // Keep one omitted-tone interpretation per root when the notes are identical.
      const [candidate] = incompleteChords.flatMap(({ quality, suffix, intervals, optional, omissions }) => {
        const missing = missingChordTones(intervals, optional, pitches, root)
        if (missing === null) return []
        const inKey = key && roleInKey({ root, quality }, key)
        const markedQuality = omissions.some((degree) => degree === '3') && equivalentWithoutThird.includes(quality)
        return [{ suffix, intervals, missing: missing + omissions.length, inKey: Boolean(inKey), markedQuality }]
      }).sort((left, right) => left.missing - right.missing || Number(right.inKey) - Number(left.inKey) ||
        Number(left.markedQuality) - Number(right.markedQuality))
      if (candidate) incomplete.push({
        name: `${rootName}${candidate.suffix}${inversion}`,
        hasThird: candidate.intervals.some((interval) => interval === 3 || interval === 4),
      })
    }
    return exact
  })
  return [
    ...matches.sort((left, right) => left.omitted - right.omitted).map(({ name }) => name),
    ...incomplete.sort((left, right) => Number(right.hasThird) - Number(left.hasThird)).map(({ name }) => name),
  ]
}

export function parseChord(name: string) {
  const match = /^([A-Ga-g])([#b]?)(.*?)(?:\/([A-Ga-g])([#b]?))?$/.exec(
    name.trim().replaceAll('♯', '#').replaceAll('♭', 'b').replace(/\s+/g, ''),
  )
  if (!match) return null
  const [, letter, accidental, writtenSuffix, bassLetter, bassAccidental] = match
  const normalized = writtenSuffix.replace(/\(([^()]+)\)/g, '$1')
  const omissionText = /(?:no[35],?)*no[35]$/i.exec(normalized)
  const suffix = omissionText ? normalized.slice(0, omissionText.index) : normalized
  const omissions = (omissionText?.[0].match(/[35]/g) ?? []) as OmittedDegree[]
  if (new Set(omissions).size !== omissions.length) return null
  const type = qualities.find((entry) => entry.suffix === suffix || entry.aliases?.includes(suffix)) ??
    qualities.find((entry) => entry.suffix.toLowerCase() === suffix.toLowerCase() ||
      entry.aliases?.some((alias) => alias.toLowerCase() === suffix.toLowerCase()))
  if (!type) return null
  const intervals = omissions.length ? withoutDegrees(type, omissions) : type.intervals
  if (!intervals) return null
  const root = pitchClass(noteOffset(letter, accidental))
  const bass = bassLetter ? pitchClass(noteOffset(bassLetter, bassAccidental)) : root
  if (!intervals.includes(pitchClass(bass - root))) return null
  const requiredIntervals = intervals.filter((interval) => !type.optional?.includes(interval))
  const rootName = `${letter.toUpperCase()}${accidental}`
  const bassName = bassLetter ? `${bassLetter.toUpperCase()}${bassAccidental}` : null
  return { root, rootName, bass, bassName, quality: type.quality, intervals, requiredIntervals, omissions, slashBass: Boolean(bassLetter) }
}

export function chordOmissionVariants(name: string) {
  const chord = parseChord(name)
  if (!chord) return []
  const bass = chord.bassName ? `/${chord.bassName}` : ''
  const variants = incompleteChords.filter(({ quality, intervals }) =>
    quality === chord.quality && intervals.includes(pitchClass(chord.bass - chord.root)),
  )
  if (!variants.length) return []
  const fullName = `${chord.rootName}${chordDefinition(chord.quality).suffix}${bass}`
  return [fullName, ...variants.map(({ suffix }) => `${chord.rootName}${suffix}${bass}`)]
}

export function matchingOmittedChord(
  name: string, shape: Shape, key?: Key | null, tuning = STANDARD_TUNING, spelling?: AccidentalSpelling, shift: TransposeStep | 0 = 0,
) {
  const chord = parseChord(name)
  if (!chord?.omissions.length) return null
  const root = pitchClass(chord.root + shift)
  const bass = pitchClass(chord.bass + shift)
  const notes = midiNotes(shape, tuning)
  if (!notes.length || pitchClass(Math.min(...notes)) !== bass) return null
  const intervals = new Set(notes.map((note) => pitchClass(note - root)))
  if (!chord.requiredIntervals.every((interval) => intervals.has(interval)) ||
    [...intervals].some((interval) => !chord.intervals.includes(interval))) return null
  if (!shift) return name
  const inversion = chord.slashBass ? `/${namePitch(bass, key, spelling)}` : ''
  return `${namePitch(root, key, spelling)}${chordDefinition(chord.quality).suffix}${omissionSuffix(chord.omissions)}${inversion}`
}

export function matchingChordSuggestion(suggestions: string[], name: string, shift: TransposeStep | 0 = 0) {
  const chord = parseChord(name)
  if (!chord) return null
  const root = pitchClass(chord.root + shift)
  const bass = pitchClass(chord.bass + shift)
  const candidates = suggestions.flatMap((suggestion) => {
    const candidate = parseChord(suggestion)
    return candidate?.root === root && candidate.bass === bass ? [{ candidate, suggestion }] : []
  })
  const exact = candidates.find(({ candidate }) => candidate.quality === chord.quality &&
    candidate.omissions.length === chord.omissions.length && chord.omissions.every((degree) => candidate.omissions.includes(degree)))
  if (exact || !chord.omissions.length) return exact?.suggestion ?? null
  // Different qualities can sound the same once their defining tone is omitted.
  return candidates.find(({ candidate }) => candidate.intervals.length === chord.intervals.length &&
    chord.intervals.every((interval) => candidate.intervals.includes(interval)))?.suggestion ?? null
}

export function degreeAtFret(openNote: string, fret: number, chord: NonNullable<ReturnType<typeof parseChord>>) {
  const interval = pitchClass(midiAtFret(openNote, fret) - chord.root)
  return chordDegree(chord.quality, interval)
}

function chordDegree(quality: Quality, interval: number) {
  if (interval === 8 && quality.startsWith('aug')) return '♯5'
  return chordDefinition(quality).markers?.[interval] ?? CHROMATIC_DEGREES[interval]
}

type RootedChord = { root: number; quality: Quality }

function basicRoleInKey(chord: RootedChord, key: Key) {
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

const majorScale = majorDegrees.map(([interval]) => interval)
const naturalMinorScale = minorDegrees.map(([interval]) => interval)
const harmonicMinorScale = [0, 2, 3, 5, 7, 8, 11]

export const SCALE_TYPES = {
  major: { label: 'Major', mode: 'major', intervals: majorScale },
  minor: { label: 'Natural minor', mode: 'minor', intervals: naturalMinorScale },
  majorPentatonic: { label: 'Major pentatonic', mode: 'major', intervals: [0, 2, 4, 7, 9] },
  minorPentatonic: { label: 'Minor pentatonic', mode: 'minor', intervals: [0, 3, 5, 7, 10] },
  harmonicMinor: { label: 'Harmonic minor', mode: 'minor', intervals: harmonicMinorScale },
} as const

export type ScaleType = keyof typeof SCALE_TYPES
type Scale = { tonic: number; type: ScaleType }

function spellInterval(tonicName: string, degree: string, pitch: number) {
  const letterOffset = Number(degree.replace(/^[♭♯]+/, '')) - 1
  return spellScaleDegree(tonicName, letterOffset, pitch, true) ?? namePitch(pitch)
}

function chordToneNames(chord: { name: string; shape: Shape }, tuning: Tuning, key: Key) {
  const parsed = parseChord(chord.name)
  if (parsed) {
    return new Map(parsed.intervals.map((interval) => {
      const pitch = pitchClass(parsed.root + interval)
      return [pitch, spellInterval(parsed.rootName, chordDegree(parsed.quality, interval), pitch)]
    }))
  }
  return new Map(midiNotes(chord.shape, tuning).map((midi) => {
    const pitch = pitchClass(midi)
    return [pitch, namePitch(pitch, key)]
  }))
}

export function scaleFretboard({ tonic, type }: Scale, tuning: Tuning, chord?: { name: string; shape: Shape }) {
  const { mode, intervals } = SCALE_TYPES[type]
  const tonicName = (mode === 'major' ? MAJOR_TONICS : MINOR_TONICS)[tonic]
  const notes = intervals.map((interval) => {
    const pitch = pitchClass(tonic + interval)
    const degree = CHROMATIC_DEGREES[interval]
    return { pitch, degree, name: spellInterval(tonicName, degree, pitch) }
  })
  const scaleNotes = new Map(notes.map((note) => [note.pitch, note]))
  const chordTones = chord ? chordToneNames(chord, tuning, { tonic, mode }) : undefined
  const strings = tuning.map((openNote) => Array.from({ length: MAX_FRET + 1 }, (_, fret) => {
    const pitch = pitchClass(midiAtFret(openNote, fret))
    const note = scaleNotes.get(pitch)
    const chordNote = chordTones?.get(pitch)
    const name = note?.name ?? chordNote
    return name ? {
      name, degree: note?.degree, root: pitch === tonic, chordTone: chordNote !== undefined,
    } : null
  }))
  return { notes, strings }
}

function fitsScale(degree: number, definition: ChordDefinition, intervals: readonly number[]) {
  return definition.intervals.every((interval) => intervals.includes(pitchClass(degree + interval)))
}

function extendedRole(role: string, definition: ChordDefinition) {
  return `${role.replace(/(?:maj|ø)?7$|°$/, '')}${definition.roman}`
}

function matchesBase(base: NonNullable<ChordDefinition['base']>, quality: Quality) {
  if (base === 'triad') return chordDefinition(quality).intervals.length === 3
  if (base === 'minorOrDominant7') return quality === 'minor7' || quality === 'dominant7'
  return base === quality
}

function roleInKey(chord: RootedChord, key: Key) {
  const basic = basicRoleInKey(chord, key)
  const definition = chordDefinition(chord.quality)
  const { base: chordBase } = definition
  if (basic || !chordBase) return basic
  const degrees = key.mode === 'major' ? majorDegrees : minorDegrees
  const degree = pitchClass(chord.root - key.tonic)
  const degreeInfo = degrees.find(([interval]) => interval === degree)
  const minorDominant = key.mode === 'minor' && degree === 7
  const base = [degreeInfo?.[1], degreeInfo?.[3], ...(minorDominant ? ['major', 'dominant7'] as const : [])]
    .find((quality) => quality && matchesBase(chordBase, quality))
  if (!base) return null
  const role = basicRoleInKey({ root: chord.root, quality: base }, key)
  const intervals = key.mode === 'major' ? majorScale : naturalMinorScale
  const fitsMinorDominant = minorDominant && (base === 'major' || base === 'dominant7') && fitsScale(degree, definition, harmonicMinorScale)
  return role && (fitsScale(degree, definition, intervals) || fitsMinorDominant) ?
    extendedRole(role, definition) : null
}

export function chordRole(name: string, key: Key | null) {
  const chord = parseChord(name)
  return key && chord ? roleInKey(chord, key) : null
}

const parallelScales = [
  { name: 'major', intervals: majorScale },
  { name: 'minor', intervals: naturalMinorScale },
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
      const chord = qualities.find((definition) =>
        definition.intervals.length === voicing.length && definition.intervals.every((tone, index) => tone === voicing[index]),
      )
      if (!chord) return []
      const notation = romanNotation[chord.quality]
      if (!notation) return []
      const numeral = notation.lower ? romanDegrees[degree].toLowerCase() : romanDegrees[degree]
      const role = `${accidental}${numeral}${notation.suffix}`
      const variants = qualities.filter((definition) =>
        definition.base && matchesBase(definition.base, chord.quality) && fitsScale(interval, definition, intervals),
      )
      return [chord, ...variants].map((definition) => ({
        degree, interval, quality: definition.quality, suffix: definition.suffix, family: definition.family,
        role: definition.base ? extendedRole(role, definition) : role,
      }))
    })
  }),
}))

type ChordChoice = { name: string; role: string }
export type BorrowedChord = ChordChoice & { sources: string[]; family?: ChordFamily }

export function diatonicChords(key: Key, family: ChordFamily): ChordChoice[] {
  const degrees = key.mode === 'major' ? majorDegrees : minorDegrees
  const intervals = key.mode === 'major' ? majorScale : naturalMinorScale
  return degrees.flatMap(([interval]) => {
    const root = pitchClass(key.tonic + interval)
    return scaleChoices(root, key, family, intervals)
  })
}

export function minorDominantChords(key: Key, family: ChordFamily): ChordChoice[] {
  if (key.mode !== 'minor') return []
  return scaleChoices(pitchClass(key.tonic + 7), key, family, harmonicMinorScale)
    .filter(({ role }) => role.startsWith('V'))
}

function scaleChoices(root: number, key: Key, family: ChordFamily, intervals: readonly number[]) {
  const note = namePitch(root, key)
  const degree = pitchClass(root - key.tonic)
  return qualities.flatMap((definition) => {
    if (definition.family !== family || !fitsScale(degree, definition, intervals)) return []
    const role = roleInKey({ root, quality: definition.quality }, key)
    return role ? [{ name: `${note}${definition.suffix}`, role }] : []
  })
}

export function borrowedChords(key: Key, match?: RootedChord): BorrowedChord[] {
  if (match && roleInKey(match, key)) return []
  const [tonicName] = formatKey(key).split(' ')
  const candidates = new Map<string, BorrowedChord & { interval: number }>()
  for (const scale of scaleChords) {
    if (scale.name === key.mode) continue
    const source = `${tonicName} ${scale.name}`
    for (const chord of scale.chords) {
      const root = pitchClass(key.tonic + chord.interval)
      if (match && (match.root !== root || match.quality !== chord.quality)) continue
      if (!match && roleInKey({ root, quality: chord.quality }, key)) continue
      const { role, family } = chord
      const id = `${root}:${chord.quality}:${role}`
      const existing = candidates.get(id)
      if (existing) {
        existing.sources.push(source)
      } else {
        const note = spellScaleDegree(tonicName, chord.degree, root) ?? namePitch(root, key)
        candidates.set(id, { name: `${note}${chord.suffix}`, role, family, sources: [source], interval: chord.interval })
      }
    }
  }
  return [...candidates.values()]
    .sort((left, right) => left.interval - right.interval)
    .map(({ name, role, family, sources }) => ({ name, role, family, sources }))
}

export function chordVariations(name: string, key: Key | null, source?: string) {
  const chord = parseChord(name)
  if (!chord) return []
  return qualities.flatMap(({ quality, suffix, intervals }) => {
    if (quality === chord.quality) return []
    const candidate = { root: chord.root, quality }
    const role = key && (source ? borrowedChords(key, candidate).find(({ sources }) => sources.includes(source))?.role : roleInKey(candidate, key))
    if (key && !role) return []
    const bass = chord.bassName && intervals.includes(pitchClass(chord.bass - chord.root)) ? `/${chord.bassName}` : ''
    return [{ name: `${chord.rootName}${suffix}${bass}`, role }]
  })
}

export type HarmonicRole =
  | { kind: 'key'; role: string }
  | { kind: 'borrowed'; role: string; sources: string[] }
  | { kind: 'secondary'; role: string; target: string }

function secondaryDominant(chord: RootedChord, key: Key, nextName: string): HarmonicRole | null {
  const definition = chordDefinition(chord.quality)
  const extended = definition.base === 'dominant7' && definition.intervals.includes(4)
  if (chord.quality !== 'major' && chord.quality !== 'dominant7' && !extended) return null
  const target = parseChord(nextName)
  if (!target || target.root === key.tonic || pitchClass(chord.root - target.root) !== 7) return null
  const targetRole = roleInKey(target, key)
  if (!targetRole || target.quality === 'dim' || target.quality === 'halfDim7') return null
  const targetDegree = /^[IViv]+/.exec(targetRole)?.[0]
  if (!targetDegree) return null
  const suffix = extended ? definition.roman : definition.suffix
  return { kind: 'secondary', role: `V${suffix}/${targetDegree}`, target: nextName }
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
