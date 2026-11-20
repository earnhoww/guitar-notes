import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { borrowedChords, type Key } from '../lib/music'

export function BorrowedChordBrowser({ musicalKey }: { musicalKey: Key }) {
  const [source, setSource] = useState('')
  const { chords, sources } = useMemo(() => {
    const chords = borrowedChords(musicalKey)
    return { chords, sources: [...new Set(chords.flatMap((chord) => chord.sources))] }
  }, [musicalKey])
  const selected = sources.includes(source) ? source : sources[0]

  return (
    <details className="borrowed-chord-browser">
      <summary>Borrowed chords to try</summary>
      <label className="borrowed-source">
        <span>Source scale</span>
        <span className="select-control">
          <select value={selected} onChange={(event) => setSource(event.target.value)}>
            {sources.map((name) => <option key={name}>{name}</option>)}
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </span>
      </label>
      <ul className="compatible-keys" aria-label="Borrowed chord suggestions">
        {chords.filter((chord) => chord.sources.includes(selected)).map((chord) => (
          <li key={`${chord.name}-${chord.role}`}>
            <span>{chord.name}</span>
            <span className="role-chip" data-harmony="borrowed">{chord.role}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}
