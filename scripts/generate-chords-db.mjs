import { readFileSync, writeFileSync } from 'node:fs'
import { formatShape, midiNotes, parseChord, parseShape, STANDARD_TUNING } from '../src/lib/music.ts'

const source = JSON.parse(readFileSync(process.argv[2] ?? 0, 'utf8'))
if (source.main?.name !== 'guitar' || source.tunings?.standard?.join(' ') !== STANDARD_TUNING.join(' ')) {
  throw new Error('Expected the standard-tuning guitar JSON from chords-db')
}

const grips = new Map()
for (const { key, suffix, positions } of Object.values(source.chords).flat()) {
  const chord = parseChord(key + suffix.replace(/^major(?=\/|$)/, '').replace(/^minor(?=\/|$)/, 'm'))
  if (!chord) continue
  const allowed = new Set(chord.intervals.map((interval) => (chord.root + interval) % 12))
  const required = chord.requiredIntervals.map((interval) => (chord.root + interval) % 12)
  const id = `${chord.root}:${chord.quality}`
  const matches = grips.get(id) ?? new Set()

  for (const { frets, baseFret } of positions) {
    const shape = parseShape(frets.map((fret) => fret === -1 ? 'x' : fret === 0 ? 0 : baseFret + fret - 1).join(' '))
    if (!shape) continue
    const notes = midiNotes(shape)
    const pitches = new Set(notes.map((note) => note % 12))
    if (![...pitches].every((pitch) => allowed.has(pitch)) || !required.every((pitch) => pitches.has(pitch))) continue
    if (chord.slashBass && Math.min(...notes) % 12 !== chord.bass) continue
    matches.add(formatShape(shape))
  }

  if (matches.size > 0) grips.set(id, matches)
}

const rows = [...grips.keys()].sort().map((id) => {
  const shapes = [...grips.get(id)].sort().map((shape) => `'${shape}'`)
  return `  '${id}': [${shapes.join(', ')}],`
})
const generated = `// Generated from the MIT-licensed chords-db guitar catalog by David Rubert.
// https://github.com/tombatossals/chords-db/blob/df06fa7b425cf5fd29485ff6591236b3557e3fac/lib/guitar.json
// Run node scripts/generate-chords-db.mjs guitar.json to regenerate.
export const chordsDbGrips: Readonly<Partial<Record<string, readonly string[]>>> = {
${rows.join('\n')}
}\n`
writeFileSync(new URL('../src/lib/chords-db-grips.ts', import.meta.url), generated)
