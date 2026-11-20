import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { ChordFamily } from '../lib/chord-qualities'
import { borrowedChords, diatonicChords, minorDominantChords, type Key } from '../lib/music'
import { Button } from './ui/button'

const familyLabels: Record<ChordFamily, string> = {
  triads: 'Triads',
  sevenths: 'Sevenths',
  suspended: 'Suspended',
  added: 'Sixths & added tones',
  extensions: '9ths, 11ths & 13ths',
  altered: 'Altered sevenths',
}

type BrowserProps = {
  musicalKey: Key
  onFindVoicings: (name: string, trigger: HTMLButtonElement, source?: string) => void
}

function ChordFamilyFilter({ family, onChange }: { family: ChordFamily; onChange: (family: ChordFamily) => void }) {
  return (
    <label className="chord-browser-filter">
      <span>Chord type</span>
      <span className="select-control">
        <select value={family} onChange={(event) => onChange(event.target.value as ChordFamily)}>
          {Object.entries(familyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <ChevronDown size={15} aria-hidden="true" />
      </span>
    </label>
  )
}

function ChordChoices({ chords, harmony, label, source, onFindVoicings }: Pick<BrowserProps, 'onFindVoicings'> & {
  chords: { name: string; role: string }[]
  harmony: 'key' | 'borrowed'
  label: string
  source?: string
}) {
  return (
    <ul className="compatible-keys" aria-label={label}>
      {chords.map((chord) => (
        <li key={`${chord.name}-${chord.role}`}>
          <Button type="button" variant="outline" size="sm" aria-label={`Find voicings for ${chord.name}, ${chord.role}`}
            onClick={(event) => onFindVoicings(chord.name, event.currentTarget, source)}>
            <span>{chord.name}</span>
            <span className="role-chip" data-harmony={harmony}>{chord.role}</span>
          </Button>
        </li>
      ))}
    </ul>
  )
}

export function BorrowedChordBrowser({ musicalKey, onFindVoicings }: BrowserProps) {
  const [source, setSource] = useState('')
  const [family, setFamily] = useState<ChordFamily>('triads')
  const { chords, sources } = useMemo(() => {
    const chords = borrowedChords(musicalKey)
    return { chords, sources: [...new Set(chords.flatMap((chord) => chord.sources))] }
  }, [musicalKey])
  const selected = sources.includes(source) ? source : sources[0]
  const choices = chords.filter((chord) => chord.family === family && chord.sources.includes(selected))

  return (
    <details className="chord-browser">
      <summary>Borrowed chords to try</summary>
      <div className="chord-browser-filters">
        <label className="chord-browser-filter">
          <span>Source scale</span>
          <span className="select-control">
            <select value={selected} onChange={(event) => setSource(event.target.value)}>
              {sources.map((name) => <option key={name}>{name}</option>)}
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </span>
        </label>
        <ChordFamilyFilter family={family} onChange={setFamily} />
      </div>
      {choices.length ? <ChordChoices chords={choices} harmony="borrowed" label="Borrowed chord suggestions"
        source={selected} onFindVoicings={onFindVoicings} /> : <p className="field-hint">No borrowed chords of this type from {selected}.</p>}
    </details>
  )
}

export function DiatonicChordBrowser({ musicalKey, onFindVoicings }: BrowserProps) {
  const [family, setFamily] = useState<ChordFamily>('triads')
  const chords = diatonicChords(musicalKey, family)
  const dominants = minorDominantChords(musicalKey, family)

  return (
    <details className="chord-browser">
      <summary>Diatonic chords</summary>
      <div className="chord-browser-filters"><ChordFamilyFilter family={family} onChange={setFamily} /></div>
      {chords.length > 0 && <ChordChoices chords={chords} harmony="key" label="Diatonic chords" onFindVoicings={onFindVoicings} />}
      {dominants.length > 0 && (
        <div className="minor-dominant">
          <h3 className="field-label">Harmonic minor dominant</h3>
          <ChordChoices chords={dominants} harmony="key" label="Harmonic minor dominant" onFindVoicings={onFindVoicings} />
        </div>
      )}
      {chords.length === 0 && dominants.length === 0 && <p className="field-hint">No chords of this type in the selected key.</p>}
    </details>
  )
}
