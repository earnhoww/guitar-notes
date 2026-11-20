import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { borrowedChords, diatonicChords, type DiatonicChordFamily, type Key } from '../lib/music'
import { Button } from './ui/button'

type BrowserProps = {
  musicalKey: Key
  onFindVoicings: (name: string, trigger: HTMLButtonElement) => void
}

function ChordChoices({ chords, harmony, onFindVoicings }: Pick<BrowserProps, 'onFindVoicings'> & {
  chords: { name: string; role: string }[]
  harmony: 'key' | 'borrowed'
}) {
  return (
    <ul className="compatible-keys" aria-label={harmony === 'key' ? 'Diatonic chords' : 'Borrowed chord suggestions'}>
      {chords.map((chord) => (
        <li key={`${chord.name}-${chord.role}`}>
          <Button type="button" variant="outline" size="sm" aria-label={`Find voicings for ${chord.name}, ${chord.role}`}
            onClick={(event) => onFindVoicings(chord.name, event.currentTarget)}>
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
  const { chords, sources } = useMemo(() => {
    const chords = borrowedChords(musicalKey)
    return { chords, sources: [...new Set(chords.flatMap((chord) => chord.sources))] }
  }, [musicalKey])
  const selected = sources.includes(source) ? source : sources[0]

  return (
    <details className="chord-browser">
      <summary>Borrowed chords to try</summary>
      <label className="chord-browser-filter">
        <span>Source scale</span>
        <span className="select-control">
          <select value={selected} onChange={(event) => setSource(event.target.value)}>
            {sources.map((name) => <option key={name}>{name}</option>)}
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </span>
      </label>
      <p className="field-hint chord-browser-hint">Choose a chord to find voicings.</p>
      <ChordChoices chords={chords.filter((chord) => chord.sources.includes(selected))} harmony="borrowed"
        onFindVoicings={onFindVoicings} />
    </details>
  )
}

export function DiatonicChordBrowser({ musicalKey, onFindVoicings }: BrowserProps) {
  const [family, setFamily] = useState<DiatonicChordFamily>('triads')
  const chords = diatonicChords(musicalKey, family)

  return (
    <details className="chord-browser">
      <summary>Diatonic chords</summary>
      <label className="chord-browser-filter">
        <span>Chord type</span>
        <span className="select-control">
          <select value={family} onChange={(event) => setFamily(event.target.value as DiatonicChordFamily)}>
            <option value="triads">Triads</option>
            <option value="sevenths">Sevenths</option>
            <option value="extensions">Extensions</option>
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </span>
      </label>
      <p className="field-hint chord-browser-hint">Choose a chord to find voicings.</p>
      <ChordChoices chords={chords} harmony="key" onFindVoicings={onFindVoicings} />
    </details>
  )
}
