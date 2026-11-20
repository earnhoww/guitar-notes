import { MAX_FRET, midiAtFret, MUTED_SHAPE, parseChord, type Fret, type Shape, type Tuning } from './music.ts'

const MAX_FRET_SPAN = 4
const MAX_RESULTS = 6

export type Voicing = { shape: Shape; bassString: number }

type Candidate = Voicing & { position: number; score: number }

function estimateFingers(shape: Shape) {
  const barreFrets = new Set<number>()
  let fingers = 0
  for (const fret of shape) {
    if (fret === null) continue
    // An open or lower-fretted string interrupts a possible barre.
    for (const barre of barreFrets) {
      if (barre > fret) barreFrets.delete(barre)
    }
    if (fret > 0 && !barreFrets.has(fret)) {
      barreFrets.add(fret)
      fingers += 1
    }
  }
  return fingers
}

function rankShape(shape: Shape, span: number, start: number, inversion: boolean, current?: Shape) {
  const fingers = estimateFingers(shape)
  if (fingers > 4 || current?.every((fret, string) => fret === shape[string])) return null

  const first = shape.findIndex((fret) => fret !== null)
  let last = shape.length - 1
  while (shape[last] === null) last -= 1
  const gaps = shape.slice(first, last).filter((fret) => fret === null).length
  const open = shape.filter((fret) => fret === 0).length
  const sounding = shape.filter((fret) => fret !== null).length
  const movement = current?.reduce<number>((distance, fret, string) => {
    const target = shape[string]
    if (fret === target) return distance
    return distance + (fret === null || target === null ? 2 : Math.abs(fret - target))
  }, 0) ?? 0

  return fingers + span * 1.5 + gaps * 2 - open * 0.65 - sounding * 1.15 +
    start * 0.3 + movement * 0.28 + (inversion ? 3 : 0)
}

export function findVoicings(name: string, tuning: Tuning, current?: Shape): Voicing[] {
  const chord = parseChord(name)
  if (!chord) return []
  const root = chord.root
  const tones = new Set(chord.intervals.map((interval) => (root + interval) % 12))
  const requiredBass = chord.slashBass ? chord.bass : null
  const requiredMask = chord.requiredIntervals.reduce((mask, interval) => mask | (1 << ((root + interval) % 12)),
    requiredBass === null ? 0 : 1 << requiredBass)
  const options = tuning.map((openNote) => {
    const openMidi = midiAtFret(openNote, 0)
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
      const score = rankShape(shape, high - start, start, bass % 12 !== root, current)
      if (score === null) return
      let omitted = 0
      for (const tone of tones) {
        if ((mask & (1 << tone)) === 0) omitted += 1
      }
      candidates.push({
        shape: [...shape],
        bassString,
        position: Math.floor(Math.max(0, start - 1) / 3),
        score: score + omitted * 1.2,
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
  candidates.sort((left, right) => left.score - right.score)
  const chosen = new Set(candidates.slice(0, 2))
  const positions = new Set([...chosen].map((candidate) => candidate.position))
  // Spread suggestions along the neck after showing the closest matches.
  for (const candidate of candidates) {
    if (chosen.size >= MAX_RESULTS) break
    if (positions.has(candidate.position)) continue
    positions.add(candidate.position)
    chosen.add(candidate)
  }
  for (const candidate of candidates) {
    if (chosen.size >= MAX_RESULTS) break
    chosen.add(candidate)
  }
  return [...chosen].map(({ shape, bassString }) => ({ shape, bassString }))
}
