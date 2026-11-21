import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { MAJOR_TONICS, MINOR_TONICS, SCALE_TYPES, scaleFretboard, type Key, type ScaleType, type Tuning } from '../lib/music'
import type { Chord } from '../lib/notebook'
import { Fretboard, fretCellClass } from './fretboard'
import { Button } from './ui/button'

export function ScaleView({ musicalKey, tuning, chords }: {
  musicalKey: Key | null
  tuning: Tuning
  chords: readonly Chord[]
}) {
  const id = useId()
  const [rootOverride, setRootOverride] = useState<number | null>(null)
  const [typeOverride, setTypeOverride] = useState<ScaleType | null>(null)
  const [showDegrees, setShowDegrees] = useState(false)
  const [chordId, setChordId] = useState('')
  const tonic = rootOverride ?? musicalKey?.tonic
  const type = typeOverride ?? musicalKey?.mode ?? 'major'
  const tonics = SCALE_TYPES[type].mode === 'major' ? MAJOR_TONICS : MINOR_TONICS
  const chord = chords.find(({ id }) => id === chordId)
  const map = tonic === undefined ? null : scaleFretboard({ tonic, type }, tuning, chord)
  const hasOutsideTones = map?.strings.some((string) => string.some((note) => note?.chordTone && !note.degree))

  return (
    <div className="scale-view">
      <div className="scale-controls">
        <label className="stacked-field">
          <span className="field-label">Root</span>
          <span className="select-control">
            <select value={tonic ?? ''} onChange={(event) => setRootOverride(Number(event.target.value))}>
              <option value="" disabled>Choose root</option>
              {tonics.map((note, pitch) => <option key={note} value={pitch}>{note}</option>)}
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </span>
        </label>
        <label className="stacked-field">
          <span className="field-label">Scale</span>
          <span className="select-control">
            <select value={type} onChange={(event) => setTypeOverride(event.target.value as ScaleType)}>
              {Object.entries(SCALE_TYPES).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </span>
        </label>
        {musicalKey && (rootOverride !== null || typeOverride !== null) && (
          <Button type="button" variant="outline" size="sm" onClick={() => {
            setRootOverride(null)
            setTypeOverride(null)
          }}>Use idea key</Button>
        )}
        <label className="stacked-field">
          <span className="field-label">Marker labels</span>
          <span className="select-control">
            <select value={showDegrees ? 'degrees' : 'notes'} onChange={(event) => setShowDegrees(event.target.value === 'degrees')}>
              <option value="notes">Note names</option>
              <option value="degrees">Scale degrees</option>
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </span>
        </label>
        {chords.length > 0 && (
          <label className="stacked-field">
            <span className="field-label">Highlight chord tones</span>
            <span className="select-control">
              <select className="scale-chord-select" value={chord?.id ?? ''} onChange={(event) => setChordId(event.target.value)}>
                <option value="">None</option>
                {chords.map(({ id, name }, index) => <option key={id} value={id}>{index + 1}. {name}</option>)}
              </select>
              <ChevronDown size={15} aria-hidden="true" />
            </span>
          </label>
        )}
      </div>
      {map ? (
        <>
          <Fretboard tuning={tuning} label="Scale fretboard" describedBy={`${id}-notes`} showMute={false}
            renderCell={(fret, string) => {
              if (fret === null) return null
              const note = map.strings[string][fret]
              return (
                <div key={fret} className={fretCellClass(fret)} data-fret={fret} data-open={fret === 0 || undefined}>
                  {note && (
                    <span className="scale-marker" data-root={note.root || undefined}
                      data-chord-tone={note.chordTone || undefined} data-outside={!note.degree || undefined}
                      title={note.name}>
                      {showDegrees ? note.degree ?? note.name : note.name}
                    </span>
                  )}
                </div>
              )
            }} />
          <div className="scale-caption">
            <p id={`${id}-notes`} className="scale-notes">
              {map.notes.map(({ name }) => name).join(' · ')}
            </p>
            <ul className="scale-legend" aria-label="Fretboard legend">
              <li><span className="scale-marker" data-root aria-hidden="true" />Root</li>
              <li><span className="scale-marker" aria-hidden="true" />Scale note</li>
              {chord && <li><span className="scale-marker" data-chord-tone aria-hidden="true" />Chord tone</li>}
              {hasOutsideTones && <li><span className="scale-marker" data-outside aria-hidden="true" />Chord tone outside scale</li>}
            </ul>
          </div>
          <ol className="sr-only" aria-label="Highlighted frets by string, first to sixth">
            {[...tuning].reverse().map((openNote, row) => (
              <li key={row}>
                String {row + 1}, {openNote}. {map.strings[tuning.length - 1 - row].flatMap((note, fret) => note
                  ? [`${fret === 0 ? 'Open' : `Fret ${fret}`} ${note.name}${note.root ? ', root' : ''}${note.chordTone ? ', chord tone' : ''}${note.degree ? '' : ' outside scale'}`]
                  : []).join('; ')}
              </li>
            ))}
          </ol>
        </>
      ) : <p className="scale-empty">Choose a root to show the scale across the fretboard.</p>}
    </div>
  )
}
