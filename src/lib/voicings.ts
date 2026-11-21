import { chordsDbGrips } from './chords-db-grips.ts'
import {
  formatShape, MAX_FRET, midiAtFret, midiNotes, MUTED_SHAPE, parseChord, STANDARD_TUNING, type Fret, type Shape, type Tuning,
} from './music.ts'

const MAX_FRET_SPAN = 4
const MAX_RESULTS = 6
const CATALOG_GRIP_BONUS = 1.75
const STANDARD_OPEN_NOTES = STANDARD_TUNING.map((note) => midiAtFret(note, 0))

// Physical fret positions in units of the distance from the nut to fret one.
const fretDistances = Array.from({ length: MAX_FRET + 1 }, (_, fret) => (1 - 2 ** (-fret / 12)) / (1 - 2 ** (-1 / 12)))

const commonFirstPositionGrips = new Set([
  'x32010', 'xx0232', '022100', 'xx3211', '133211', '320003', '320033', 'x02220',
  'x02210', 'xx0231', '022000',
  'x02020', 'x02010', 'x02100', 'x32310', 'x32000', 'xx0212', 'xx0211', 'xx0222',
  '020100', '020000', 'xx3210', '320001',
  'x32033', 'x30033', 'xx0230', 'xx0233', '022200', 'x02200', 'x02230',
])

export type Voicing = { shape: Shape; bassString: number }

type Candidate = Voicing & { position: number; score: number; catalogBarre: boolean }

function estimateFingering(shape: Shape) {
  const barreStarts = new Map<number, number>()
  let fingers = 0
  let widestBarre = 0
  for (const [string, fret] of shape.entries()) {
    if (fret === null) continue
    // An open or lower-fretted string interrupts a possible barre.
    for (const barre of barreStarts.keys()) {
      if (barre > fret) barreStarts.delete(barre)
    }
    if (fret === 0) continue
    const start = barreStarts.get(fret)
    if (start === undefined) {
      barreStarts.set(fret, string)
      fingers += 1
    } else {
      widestBarre = Math.max(widestBarre, string - start)
    }
  }
  return { fingers, widestBarre }
}

function rankShape(shape: Shape, tuning: Tuning, span: number, start: number, inversion: boolean, current?: Shape) {
  const { fingers, widestBarre } = estimateFingering(shape)
  if (fingers > 4 || current?.every((fret, string) => fret === shape[string])) return null

  const first = shape.findIndex((fret) => fret !== null)
  let last = shape.length - 1
  while (shape[last] === null) last -= 1
  const gaps = shape.slice(first, last).filter((fret) => fret === null).length
  const open = shape.filter((fret) => fret === 0).length
  const notes = midiNotes(shape, tuning)
  const distinctNotes = new Set(notes).size
  const bass = Math.min(...notes)
  // Seconds below G3 tend to crowd the bass.
  const closeBass = notes.some((note) => note < 55 && note > bass && note - bass <= 2)
  const movement = current?.reduce<number>((distance, fret, string) => {
    const target = shape[string]
    if (fret === target) return distance
    return distance + (fret === null || target === null ? 2 : Math.abs(fret - target))
  }, 0) ?? 0

  const stretch = span === MAX_FRET_SPAN ? (start < 5 ? 3 : 1.5) : 0
  const reach = fretDistances[start + span] - fretDistances[start]
  const reachCost = Math.max(0, reach - 2.5) ** 2 * 1.5
  const barreCost = Math.max(0, widestBarre - 2) * 0.7
  const openStringCost = start <= 4 ? -open * 0.25 : (start - 4) * open * 0.55
  const unisons = notes.length - distinctNotes
  const sparse = Math.max(0, 4 - distinctNotes)
  const fingeringCost = fingers * 1.55 + span * 1.35 + stretch + reachCost + barreCost + gaps * 2.5 + openStringCost
  const soundCost = unisons * 0.9 + sparse * 2.35 - notes.length * 0.45 + (closeBass ? 4.75 : 0) + (inversion ? 6.5 : 0)
  return { score: fingeringCost + soundCost + start * 0.32 + movement * 0.12, widestBarre }
}

function repetitionCost(candidate: Candidate, previous: Candidate) {
  const changedStrings = candidate.shape.filter((fret, string) => fret !== previous.shape[string]).length
  if (changedStrings === 1 && candidate.catalogBarre !== previous.catalogBarre) {
    const [full, short] = candidate.catalogBarre ? [candidate, previous] : [previous, candidate]
    const added = full.shape.findIndex((fret, string) => fret !== short.shape[string])
    const first = full.shape.findIndex((fret) => fret !== null)
    // Leave room for a familiar wide barre alongside the grip with one fewer outer string.
    if (short.shape[added] === null && (full.shape[added] ?? 0) > 0 &&
      (added === first || full.shape.slice(added + 1).every((fret) => fret === null))) return 1.75
  }
  return Math.max(0, 3 - changedStrings) * 1.75
}

function chooseVoicings(candidates: Candidate[]): Voicing[] {
  const chosen: Candidate[] = []
  const positionCounts = new Map<number, number>()
  while (chosen.length < MAX_RESULTS && candidates.length) {
    let bestIndex = 0
    let bestScore = Infinity
    for (const [index, candidate] of candidates.entries()) {
      // Pick for playability first, then favor changes you can hear or feel.
      const positionCost = (positionCounts.get(candidate.position) ?? 0) * 1.75
      const score = candidate.score + positionCost + Math.max(0, ...chosen.map((previous) => repetitionCost(candidate, previous)))
      if (score >= bestScore) continue
      bestIndex = index
      bestScore = score
    }
    const [best] = candidates.splice(bestIndex, 1)
    chosen.push(best)
    positionCounts.set(best.position, (positionCounts.get(best.position) ?? 0) + 1)
  }
  return chosen.map(({ shape, bassString }) => ({ shape, bassString }))
}

export function findVoicings(name: string, tuning: Tuning, current?: Shape): Voicing[] {
  const chord = parseChord(name)
  if (!chord) return []
  const root = chord.root
  const openNotes = tuning.map((note) => midiAtFret(note, 0))
  const standardTuning = openNotes.every((note, string) => note === STANDARD_OPEN_NOTES[string])
  const catalogGrips = new Set(standardTuning ? chordsDbGrips[`${root}:${chord.quality}`] : undefined)
  const tones = new Set(chord.intervals.map((interval) => (root + interval) % 12))
  const requiredBass = chord.slashBass ? chord.bass : null
  const requiredMask = chord.requiredIntervals.reduce((mask, interval) => mask | (1 << ((root + interval) % 12)),
    requiredBass === null ? 0 : 1 << requiredBass)
  // A natural 11 can clash with the major third. Favor omitting it when the chord allows it.
  const optionalEleventh = chord.intervals.includes(4) && chord.intervals.includes(5) && !chord.requiredIntervals.includes(5)
    ? 1 << ((root + 5) % 12) : 0
  const options = openNotes.map((openMidi) => {
    const positions: { fret: Fret; midi: number; tone: number }[] = [{ fret: null, midi: Infinity, tone: 0 }]
    for (let fret = 0; fret <= MAX_FRET; fret += 1) {
      const midi = openMidi + fret
      if (midi <= 127 && tones.has(midi % 12)) positions.push({ fret, midi, tone: 1 << (midi % 12) })
    }
    return positions
  })

  const remainingTones = Array<number>(tuning.length + 1).fill(0)
  for (let string = tuning.length - 1; string >= 0; string -= 1) {
    remainingTones[string] = options[string].reduce((mask, option) => mask | option.tone, remainingTones[string + 1])
  }

  const shape: Shape = [...MUTED_SHAPE]
  const candidates: Candidate[] = []

  function search(string: number, mask: number, low: number, high: number, bass: number, bassString: number) {
    if (((mask | remainingTones[string]) & requiredMask) !== requiredMask) return
    if (string === tuning.length) {
      if (requiredBass !== null && bass % 12 !== requiredBass) return
      const start = high ? low : 0
      const rank = rankShape(shape, tuning, high - start, start, requiredBass === null && bass % 12 !== root, current)
      if (rank === null) return
      let omitted = 0
      for (const tone of tones) {
        if ((mask & (1 << tone)) === 0) omitted += 1
      }
      const grip = standardTuning ? formatShape(shape) : ''
      const commonGrip = high <= 4 && commonFirstPositionGrips.has(grip)
      const catalogGrip = catalogGrips.has(grip)
      const eleventhCost = (mask & optionalEleventh) !== 0 ? 3.6 : 0
      candidates.push({
        shape: [...shape],
        bassString,
        position: Math.floor(Math.max(0, start - 1) / 3),
        score: rank.score + omitted * 0.45 + eleventhCost - (commonGrip ? 3.25 : 0) - (catalogGrip ? CATALOG_GRIP_BONUS : 0),
        catalogBarre: catalogGrip && rank.widestBarre >= 4,
      })
      return
    }

    for (const { fret, midi, tone } of options[string]) {
      const fretted = fret !== null && fret > 0
      const nextLow = fretted ? Math.min(low, fret) : low
      const nextHigh = fretted ? Math.max(high, fret) : high
      if (nextHigh - nextLow > MAX_FRET_SPAN) continue
      shape[string] = fret
      search(string + 1, mask | tone, nextLow, nextHigh, Math.min(bass, midi), midi < bass ? string : bassString)
    }
  }

  search(0, 0, Infinity, 0, Infinity, -1)
  return chooseVoicings(candidates)
}
