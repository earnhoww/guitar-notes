import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { formatShape, MAX_FRET, MUTED_SHAPE, parseShape, type Fret, type Shape, type Tuning } from '../lib/music'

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
  const firstFret = Math.min(...shape.filter((fret): fret is number => fret !== null && fret > 0))
  if (Number.isFinite(firstFret)) revealFret(board, cells[firstFret + 1])
  else if (board) board.scrollLeft = 0
}

type ShapeEditorProps = {
  shape: Shape
  tuning: Tuning
  onChange: (shape: Shape) => void
  onValidityChange?: (valid: boolean) => void
}

export function ShapeEditor({ shape, tuning, onChange, onValidityChange }: ShapeEditorProps) {
  const fieldId = useId()
  const [text, setText] = useState<string | null>(null)
  const [activeCell, setActiveCell] = useState(0)
  const board = useRef<HTMLDivElement>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const initialShape = useRef(shape)
  const invalid = text !== null && parseShape(text) === null

  useLayoutEffect(() => {
    revealShape(board.current, buttons.current, initialShape.current)
  }, [])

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
      revealShape(board.current, buttons.current, parsed)
      onChange(parsed)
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
        {/* <div className="fret-controls">
          <span className="fret-caption">Frets 1–{MAX_FRET}</span>
          <span className="fret-scroll-hint">Scroll sideways for more frets</span>
        </div> */}
        <div ref={board} className="fretboard" role="group" aria-label="Guitar fretboard"
          aria-describedby={`${fieldId}-keyboard`} style={{ '--fret-count': MAX_FRET } as CSSProperties}>
          <div className="fret-track">
            <div className="fret-header" aria-hidden="true">
              <div className="fret-rail"><span /><span>×</span><span>0</span></div>
              {FRETS.map((fret) => <span key={fret} data-marker={MARKED_FRETS.has(fret) || undefined}>{fret}</span>)}
            </div>
            {[...tuning].reverse().map((note, row) => {
              const string = tuning.length - 1 - row
              const selectedFret = shape[string]
              const cells = POSITIONS.map((fret, column) => {
                const cell = row * POSITIONS.length + column
                const pressed = fret === selectedFret
                const action = fret === null ? 'mute' : fret === 0 ? 'open' : `fret ${fret}`
                return (
                  <button key={column} type="button" ref={(node) => { buttons.current[cell] = node }}
                    className={column < 2 ? 'fret-cell string-action' : 'fret-cell fret-wire'}
                    data-open={fret === 0 ? 'true' : undefined}
                    data-fret={fret ?? undefined}
                    aria-label={`String ${row + 1}, ${note}, ${action}`}
                    aria-pressed={pressed} tabIndex={activeCell === cell ? 0 : -1}
                    onFocus={(event) => {
                      setActiveCell(cell)
                      if (column >= 2) revealFret(board.current, event.currentTarget)
                    }}
                    onKeyDown={(event) => moveFocus(event, row, column)}
                    onClick={() => pickFret(string, fret)}>
                    <span aria-hidden="true">{fret === null ? '×' : fret === 0 ? '○' : pressed ? fret : ''}</span>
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
          Use the arrow keys to move between positions. Home goes to mute and End goes to fret {MAX_FRET}.
          Press Enter or Space to select or mute a position.
        </p>
      </div>
      <div className="shape-field">
        <div className="field-heading">
          <label htmlFor={fieldId}>Shape</label>
          <Button type="button" variant="ghost" size="sm" className="clear-shape" disabled={!invalid && shape.every((fret) => fret === null)}
            onClick={() => {
              setText(null)
              revealShape(board.current, buttons.current, MUTED_SHAPE)
              onValidityChange?.(true)
              onChange(MUTED_SHAPE)
            }}><RotateCcw /> Clear</Button>
        </div>
        <Input id={fieldId} className="shape-input" value={text ?? formatShape(shape)} autoComplete="off" spellCheck={false}
          aria-invalid={invalid || undefined} aria-describedby={`${fieldId}-hint`} onChange={(event) => handleText(event.target.value)}
          onBlur={() => { if (!invalid) setText(null) }} data-shape-input />
        <p id={`${fieldId}-hint`} className={invalid ? 'field-error' : 'field-hint'}>
          {invalid ? `Enter six positions, using x or frets 0–${MAX_FRET}.` : '6th to 1st string · x muted · 0 open'}
        </p>
      </div>
    </>
  )
}
