import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { ChevronDown, RotateCcw } from 'lucide-react'
import { ChordPlayback } from './chord-playback'
import { Button } from './ui/button'
import { Input } from './ui/input'
import {
  degreeAtFret, formatShape, MAX_FRET, midiNotes, MUTED_SHAPE, noteAtFret, parseChord, parseShape, transposeShape,
  type AccidentalSpelling, type Fret, type Key, type Shape, type TransposeStep, type Tuning,
} from '../lib/music'
import type { PlaybackControls } from '../lib/use-chord-playback'

const FRETS = Array.from({ length: MAX_FRET }, (_, index) => index + 1)
const POSITIONS = [null, 0, ...FRETS]
const MARKED_FRETS = new Set([3, 5, 7, 9, 12, 15, 17, 19, 21, 24])

function revealFret(board: HTMLDivElement | null, cell: HTMLButtonElement | null | undefined) {
  if (!board || !cell || board.scrollWidth <= board.clientWidth) return
  const { left, right } = cell.getBoundingClientRect()
  const boardLeft = board.getBoundingClientRect().left + board.clientLeft
  const visibleLeft = board.querySelector('.fret-rail')?.getBoundingClientRect().right ?? boardLeft
  const visibleRight = boardLeft + board.clientWidth
  if (left < visibleLeft) board.scrollLeft += left - visibleLeft
  else if (right > visibleRight) board.scrollLeft += right - visibleRight
}

function revealShape(board: HTMLDivElement | null, cells: (HTMLButtonElement | null)[], shape: Shape) {
  const fretted = shape.filter((fret): fret is number => fret !== null && fret > 0)
  if (fretted.length) {
    revealFret(board, cells[Math.max(...fretted) + 1])
    revealFret(board, cells[Math.min(...fretted) + 1])
  } else if (board) {
    board.scrollLeft = 0
  }
}

export type FretLabelMode = 'degrees' | 'notes' | 'frets'

export type ShapeEditorControls = {
  labelMode: FretLabelMode
  onLabelModeChange: (mode: FretLabelMode) => void
  accidentalSpelling: AccidentalSpelling
  onAccidentalSpellingChange: (spelling: AccidentalSpelling) => void
  playback: PlaybackControls
}

type ShapeEditorProps = ShapeEditorControls & {
  shape: Shape
  tuning: Tuning
  musicalKey: Key | null
  chordName: string
  onChange?: (shape: Shape, transposeStep?: TransposeStep) => void
  onValidityChange?: (valid: boolean) => void
  onClearDraft?: () => void
}

export function ShapeEditor({
  shape, tuning, musicalKey, chordName, labelMode, onLabelModeChange,
  accidentalSpelling, onAccidentalSpellingChange, playback, onChange, onValidityChange, onClearDraft,
}: ShapeEditorProps) {
  const fieldId = useId()
  const [text, setText] = useState<string | null>(null)
  const [activeCell, setActiveCell] = useState(0)
  const board = useRef<HTMLDivElement>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const initialShape = useRef(shape)
  const invalid = text !== null && parseShape(text) === null
  const canClear = invalid || shape.some((fret) => fret !== null) || (onClearDraft && chordName !== '')
  const chord = labelMode === 'degrees' ? parseChord(chordName) : null
  const down = onChange ? transposeShape(shape, -1) : null
  const up = onChange ? transposeShape(shape, 1) : null

  useLayoutEffect(() => {
    revealShape(board.current, buttons.current, initialShape.current)
  }, [])

  function applyShape(next: Shape, step?: TransposeStep) {
    setText(null)
    onValidityChange?.(true)
    onChange?.(next, step)
  }

  function pickFret(string: number, fret: Fret) {
    const next: Shape = [...shape]
    next[string] = fret === shape[string] ? null : fret
    applyShape(next)
  }

  function transpose(next: Shape | null, step: TransposeStep) {
    if (!next) return
    revealShape(board.current, buttons.current, next)
    applyShape(next, step)
  }

  function markerLabel(openNote: string, fret: Fret) {
    if (fret === null) return ''
    if (labelMode === 'notes') return noteAtFret(openNote, fret, musicalKey, accidentalSpelling)
    if (labelMode === 'degrees') return chord ? degreeAtFret(openNote, fret, chord) : '—'
    return fret === 0 ? '○' : String(fret)
  }

  function handleText(value: string) {
    setText(value)
    const parsed = parseShape(value)
    onValidityChange?.(parsed !== null)
    if (parsed) {
      revealShape(board.current, buttons.current, parsed)
      onChange?.(parsed)
    }
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, row: number, column: number) {
    let nextRow = row
    let nextColumn = column
    switch (event.key) {
      case 'ArrowUp': nextRow = Math.max(0, row - 1); break
      case 'ArrowDown': nextRow = Math.min(tuning.length - 1, row + 1); break
      case 'ArrowLeft': nextColumn = Math.max(0, column - 1); break
      case 'ArrowRight': nextColumn = Math.min(POSITIONS.length - 1, column + 1); break
      case 'Home': nextColumn = 0; break
      case 'End': nextColumn = POSITIONS.length - 1; break
      default: return
    }
    event.preventDefault()
    buttons.current[nextRow * POSITIONS.length + nextColumn]?.focus()
  }

  return (
    <>
      <div className="fret-surface">
        {onChange && <div className="fret-controls">
          <div className="transpose-controls" role="group" aria-label="Transpose chord">
            <span>Transpose</span>
            <Button type="button" variant="outline" size="sm" aria-label="Transpose down one semitone"
              title="Transpose down one semitone" disabled={invalid || !down} onClick={() => transpose(down, -1)}>−1</Button>
            <Button type="button" variant="outline" size="sm" aria-label="Transpose up one semitone"
              title="Transpose up one semitone" disabled={invalid || !up} onClick={() => transpose(up, 1)}>+1</Button>
          </div>
          <div className="fret-display-controls">
            <label className="fret-label-control">
              <span className="fret-label-text">Marker labels</span>
              <span className="select-control">
                <select value={labelMode} onChange={(event) => onLabelModeChange(event.target.value as FretLabelMode)}>
                  <option value="notes">Note names</option>
                  <option value="degrees">Chord degrees</option>
                  <option value="frets">Fret numbers</option>
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </span>
            </label>
            <div className="accidental-toggle" role="group" aria-label="Accidental spelling">
              <Button type="button" variant="ghost" size="sm" aria-label="Sharps" title="Spell notes with sharps"
                aria-pressed={accidentalSpelling === 'sharps'} onClick={() => onAccidentalSpellingChange('sharps')}>
                <span aria-hidden="true">♯</span>
              </Button>
              <Button type="button" variant="ghost" size="sm" aria-label="Flats" title="Spell notes with flats"
                aria-pressed={accidentalSpelling === 'flats'} onClick={() => onAccidentalSpellingChange('flats')}>
                <span aria-hidden="true">♭</span>
              </Button>
            </div>
          </div>
        </div>}
        <div ref={board} className="fretboard" role={onChange ? 'group' : 'region'}
          aria-label={onChange ? 'Guitar fretboard' : 'Guitar fretboard preview'} tabIndex={onChange ? undefined : 0}
          aria-describedby={`${fieldId}-keyboard`} style={{ '--fret-count': MAX_FRET } as CSSProperties}>
          <div className="fret-track" aria-hidden={onChange ? undefined : true}>
            <div className="fret-header" aria-hidden="true">
              <div className="fret-rail"><span /><span>×</span><span>0</span></div>
              {FRETS.map((fret) => <span key={fret} data-marker={MARKED_FRETS.has(fret) || undefined}>{fret}</span>)}
            </div>
            {[...tuning].reverse().map((note, row) => {
              const string = tuning.length - 1 - row
              const selectedFret = shape[string]
              const marker = markerLabel(note, selectedFret)
              const cells = POSITIONS.map((fret, column) => {
                const cell = row * POSITIONS.length + column
                const pressed = fret === selectedFret
                const action = fret === null ? 'mute' : fret === 0 ? 'open' : `fret ${fret}`
                const markerDescription = !pressed || fret === null ? '' :
                  labelMode === 'notes' ? `, note ${marker}` : labelMode === 'degrees' && chord ? `, degree ${marker}` : ''
                return (
                  <button key={column} type="button" disabled={!onChange} ref={(node) => { buttons.current[cell] = node }}
                    className={column < 2 ? 'fret-cell string-action' : 'fret-cell fret-wire'}
                    data-open={fret === 0 ? 'true' : undefined}
                    data-fret={fret ?? undefined}
                    aria-label={`String ${row + 1}, ${note}, ${action}${markerDescription}`}
                    aria-pressed={pressed} tabIndex={activeCell === cell ? 0 : -1}
                    onFocus={(event) => {
                      setActiveCell(cell)
                      if (column >= 2) revealFret(board.current, event.currentTarget)
                    }}
                    onKeyDown={(event) => moveFocus(event, row, column)}
                    onClick={() => pickFret(string, fret)}>
                    <span aria-hidden="true">{fret === null ? '×' : pressed ? marker : fret === 0 ? '○' : ''}</span>
                  </button>
                )
              })
              return (
                <div className="fret-row" key={string}>
                  <div className="fret-rail">
                    <span className="string-label" aria-hidden="true">{note.slice(0, -1)}<sub>{note.slice(-1)}</sub></span>
                    {cells.slice(0, 2)}
                  </div>
                  {cells.slice(2)}
                </div>
              )
            })}
          </div>
        </div>
        <p id={`${fieldId}-keyboard`} className="sr-only">
          {onChange
            ? `Use the arrow keys to move between positions. Home goes to mute and End goes to fret ${MAX_FRET}. Press Enter or Space to select or mute a position.`
            : `Preview of shape ${formatShape(shape)}, from sixth string to first. Scroll sideways to view more frets.`}
        </p>
        {labelMode === 'degrees' && !chord && shape.some((fret) => fret !== null) && (
          <p className="field-hint" role="status">Choose a supported chord name to show degrees.</p>
        )}
      </div>
      <div className="shape-field">
        <div className="field-heading">
          <label htmlFor={fieldId}>Shape</label>
          {onChange && <Button type="button" variant="ghost" size="sm" className="clear-shape" disabled={!canClear}
            onClick={() => {
              revealShape(board.current, buttons.current, MUTED_SHAPE)
              applyShape(MUTED_SHAPE)
              onClearDraft?.()
            }}><RotateCcw /> {onClearDraft ? 'Clear draft' : 'Clear'}</Button>}
        </div>
        <Input id={fieldId} className="shape-input" value={text ?? formatShape(shape)} readOnly={!onChange} autoComplete="off" spellCheck={false}
          aria-invalid={invalid || undefined} aria-describedby={`${fieldId}-hint`} onChange={(event) => handleText(event.target.value)}
          onBlur={() => { if (!invalid) setText(null) }} data-shape-input />
        <p id={`${fieldId}-hint`} className={invalid ? 'field-error' : 'field-hint'}>
          {invalid ? `Enter six positions, using x or frets 0–${MAX_FRET}.` : '6th to 1st string · x muted · 0 open'}
        </p>
        <ChordPlayback notes={invalid ? [] : midiNotes(shape, tuning)} playback={playback} />
      </div>
    </>
  )
}
