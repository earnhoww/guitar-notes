import { isFret, isTuning, STANDARD_TUNING, type Key, type Shape, type Tuning } from './music.ts'

export interface Chord {
  id: string
  name: string
  shape: Shape
  manualRole: string | null
}

export interface Idea {
  id: string
  title: string
  notes: string
  key: Key | null
  tuning: Tuning
  chords: Chord[]
}

export const NOTEBOOK_VERSION = 2

export interface Notebook {
  version: typeof NOTEBOOK_VERSION
  ideas: Idea[]
}

export const STORAGE_KEY = 'guitar-notes:notebook'
export const EXAMPLE: Idea = {
  id: 'example-idea',
  title: 'Late night changes',
  key: { tonic: 0, mode: 'major' },
  tuning: STANDARD_TUNING,
  notes: 'Let the top strings ring through the first three chords.\nPlay the Fm softly and leave a breath before going back to Cmaj7.',
  chords: [
    { id: 'example-c', name: 'Cmaj7', shape: [null, 3, 2, 0, 0, 0], manualRole: null },
    { id: 'example-a', name: 'Am7', shape: [null, 0, 2, 0, 1, 0], manualRole: null },
    { id: 'example-f', name: 'Fmaj7', shape: [null, null, 3, 2, 1, 0], manualRole: null },
    { id: 'example-fm', name: 'Fm', shape: [null, null, 3, 1, 1, 1], manualRole: 'iv (borrowed)' },
  ],
}

// The fallback also works on a local-network HTTP address without a secure context.
export function makeId(): string {
  return globalThis.crypto.randomUUID?.() ??
    Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, '0')).join('')
}

export function newIdea(): Idea {
  return { id: makeId(), title: 'Untitled idea', notes: '', key: null, tuning: STANDARD_TUNING, chords: [] }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const hasText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0

function isKey(value: unknown): value is Key | null {
  return value === null || (isObject(value) && typeof value.tonic === 'number' &&
    Number.isInteger(value.tonic) && value.tonic >= 0 && value.tonic < 12 &&
    (value.mode === 'major' || value.mode === 'minor'))
}

function isChord(chord: unknown): chord is Chord {
  return isObject(chord) && hasText(chord.id) && hasText(chord.name) &&
    Array.isArray(chord.shape) && chord.shape.length === 6 && chord.shape.every(isFret) &&
    (chord.manualRole === null || hasText(chord.manualRole))
}

function isIdea(idea: unknown): idea is Omit<Idea, 'tuning'> {
  return isObject(idea) && hasText(idea.id) && hasText(idea.title) &&
    typeof idea.notes === 'string' && isKey(idea.key) &&
    Array.isArray(idea.chords) && idea.chords.every(isChord) &&
    new Set(idea.chords.map((chord) => chord.id)).size === idea.chords.length
}

function isTunedIdea(idea: unknown): idea is Idea {
  return isObject(idea) && isTuning(idea.tuning) && isIdea(idea)
}

export function readNotebook(json: string): Notebook {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    throw new Error('The file is not valid JSON.')
  }
  if (!isObject(value) || (value.version !== 1 && value.version !== NOTEBOOK_VERSION)) {
    throw new Error('This notebook backup version is unsupported.')
  }
  if (Array.isArray(value.ideas)) {
    if (value.version === 1 && value.ideas.every(isIdea)) {
      return { version: NOTEBOOK_VERSION, ideas: value.ideas.map((idea) => ({ ...idea, tuning: STANDARD_TUNING })) }
    }
    if (value.version === NOTEBOOK_VERSION && value.ideas.every(isTunedIdea)) {
      return { version: NOTEBOOK_VERSION, ideas: value.ideas }
    }
  }
  throw new Error('The backup contains an invalid idea, chord, or tuning.')
}

export function mergeIdeas(current: Idea[], incoming: Idea[], createId = makeId) {
  const used = new Set(current.map((idea) => idea.id))
  // Reserve every incoming ID so a replacement cannot take a later idea's ID.
  const reserved = new Set([...used, ...incoming.map((idea) => idea.id)])
  const added = incoming.map((idea) => {
    let id = idea.id
    if (used.has(id)) {
      do {
        id = createId()
      } while (reserved.has(id))
      reserved.add(id)
    }
    used.add(id)
    return id === idea.id ? idea : { ...idea, id }
  })
  return [...current, ...added]
}
