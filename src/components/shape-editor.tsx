import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { formatShape, MAX_FRET, MUTED_SHAPE, parseShape, STRINGS, type Fret, type Shape } from '../lib/music'

const FRETS_PER_PAGE = 6
const COLUMNS = FRETS_PER_PAGE + 2
const REVERSED_STRINGS = [...STRINGS].reverse()

function pageOfShape(shape: Shape) {
  const fretted = shape.filter((fret): fret is number => fret !== null && fret > 0)
  return fretted.length ? Math.floor((Math.min(...fretted) - 1) / FRETS_PER_PAGE) : 0
}

type ShapeEditorProps = {
  shape: Shape
  onChange: (shape: Shape) => void
  onValidityChange?: (valid: boolean) => void
}

export function ShapeEditor({ shape, onChange, onValidityChange }: ShapeEditorProps) {
  const fieldId = useId()
  const [text, setText] = useState<string | null>(null)
  const [page, setPage] = useState(() => pageOfShape(shape))
  const [activeCell, setActiveCell] = useState(0)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const start = page * FRETS_PER_PAGE + 1
  const end = start + FRETS_PER_PAGE - 1
  const visibleFrets = Array.from({ length: FRETS_PER_PAGE }, (_, index) => start + index)
  const columns = [null, 0, ...visibleFrets]
  const invalid = text !== null && parseShape(text) === null

  function pickFret(string: number, fret: Fret) {
    const next: Shape = [...shape]
    next[string] = fret === shape[string] ? null : fret
    setText(null)
    onValidityChange?.(true)
    onChange(next)
  }

  function handleText(value: string) {
    setText(value)
    const parsed = parseShape(value)
    onValidityChange?.(parsed !== null)
    if (parsed) {
      setPage(pageOfShape(parsed))
      onChange(parsed)
    }
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, row: number, column: number) {
    let nextRow = row
    let nextColumn = column
    switch (event.key) {
      case 'ArrowUp': nextRow = Math.max(0, row - 1); break
      case 'ArrowDown': nextRow = Math.min(STRINGS.length - 1, row + 1); break
      case 'ArrowLeft': nextColumn = Math.max(0, column - 1); break
      case 'ArrowRight': nextColumn = Math.min(COLUMNS - 1, column + 1); break
      case 'Home': nextColumn = 0; break
      case 'End': nextColumn = COLUMNS - 1; break
      default: return
    }
    event.preventDefault()
    buttons.current[nextRow * COLUMNS + nextColumn]?.focus()
  }

  return (
    <div className="shape-editor">
      <div className="fret-controls">
        <div className="tuning-caption">Standard tuning</div>
        <div className="fret-pagination">
          <Button type="button" variant="ghost" size="icon-sm" title="Previous frets" aria-label="Previous frets"
            disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft /></Button>
          <span aria-live="polite">Frets {start}–{end}</span>
          <Button type="button" variant="ghost" size="icon-sm" title="Next frets" aria-label="Next frets"
            disabled={end >= MAX_FRET} onClick={() => setPage(page + 1)}><ChevronRight /></Button>
        </div>
      </div>
      <div className="fretboard" role="group" aria-label="Guitar fretboard" aria-describedby={`${fieldId}-keyboard`}>
        <div className="fret-header" aria-hidden="true">
          <span />
          <span>×</span>
          <span>0</span>
          {visibleFrets.map((fret) => <span key={fret}>{fret}</span>)}
        </div>
        {REVERSED_STRINGS.map(({ label, octave }, row) => {
          const string = STRINGS.length - 1 - row
          const selectedFret = shape[string]
          const offscreen = selectedFret !== null && selectedFret !== 0 && (selectedFret < start || selectedFret > end)
          return (
            <div className="fret-row" key={octave + label}>
              <span className="string-label" aria-hidden="true">{label}<sub>{octave}</sub></span>
              {columns.map((fret, column) => {
                const cell = row * COLUMNS + column
                const pressed = fret === selectedFret
                const action = fret === null ? 'mute' : fret === 0 ? 'open' : `fret ${fret}`
                return (
                  <button key={column} type="button" ref={(node) => { buttons.current[cell] = node }}
                    className={column < 2 ? 'fret-cell string-action' : 'fret-cell fret-wire'}
                    data-first={column === 2 ? 'true' : undefined}
                    data-nut={column === 2 && start === 1 ? 'true' : undefined}
                    data-last={column === COLUMNS - 1 ? 'true' : undefined}
                    aria-label={`${label}${octave} string, ${action}${fret === null && offscreen ? `, currently at fret ${selectedFret}` : ''}`}
                    aria-pressed={pressed} tabIndex={activeCell === cell ? 0 : -1}
                    onFocus={() => setActiveCell(cell)} onKeyDown={(event) => moveFocus(event, row, column)}
                    onClick={() => pickFret(string, fret)}>
                    <span aria-hidden="true">{fret === null ? '×' : fret === 0 ? '○' : pressed ? fret : ''}</span>
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>
      <p id={`${fieldId}-keyboard`} className="sr-only">Use arrow keys to move between positions. Press Enter or Space to select or mute a position.</p>
      <div className="shape-field">
        <div className="field-heading">
          <label htmlFor={fieldId}>Shape</label>
          <Button type="button" variant="ghost" size="sm" className="clear-shape" disabled={!invalid && shape.every((fret) => fret === null)}
            onClick={() => {
              setText(null)
              setPage(0)
              onValidityChange?.(true)
              onChange(MUTED_SHAPE)
            }}><RotateCcw /> Clear</Button>
        </div>
        <Input id={fieldId} className="shape-input" value={text ?? formatShape(shape)} autoComplete="off" spellCheck={false}
          aria-invalid={invalid || undefined} aria-describedby={`${fieldId}-hint`} onChange={(event) => handleText(event.target.value)}
          onBlur={() => { if (!invalid) setText(null) }} data-shape-input />
        <p id={`${fieldId}-hint`} className={invalid ? 'field-error' : 'field-hint'}>
          {invalid ? `Enter six positions, using x or frets 0–${MAX_FRET}.` : 'Low E to high E · x muted · 0 open'}
        </p>
      </div>
    </div>
  )
}
