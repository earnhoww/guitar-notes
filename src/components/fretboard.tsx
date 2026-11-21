import type { CSSProperties, ReactNode, Ref } from 'react'
import { MAX_FRET, type Fret, type Tuning } from '../lib/music'

export const FRETS = Array.from({ length: MAX_FRET }, (_, index) => index + 1)
const MARKED_FRETS = new Set([3, 5, 7, 9, 12, 15, 17, 19, 21, 24])

export function fretCellClass(fret: Fret) {
  return fret === null || fret === 0 ? 'fret-cell string-action' : 'fret-cell fret-wire'
}

export function Fretboard({ tuning, renderCell, label, describedBy, interactive, showMute = true, ref }: {
  tuning: Tuning
  renderCell: (fret: Fret, string: number, row: number, column: number) => ReactNode
  label: string
  describedBy?: string
  interactive?: boolean
  showMute?: boolean
  ref?: Ref<HTMLDivElement>
}) {
  const railLength = showMute ? 2 : 1

  return (
    <div ref={ref} className="fretboard" role={interactive ? 'group' : 'region'}
      aria-label={label} aria-describedby={describedBy} tabIndex={interactive ? undefined : 0}
      data-show-mute={showMute} style={{ '--fret-count': MAX_FRET } as CSSProperties}>
      <div className="fret-track" aria-hidden={interactive ? undefined : true}>
        <div className="fret-header" aria-hidden="true">
          <div className="fret-rail"><span />{showMute && <span>×</span>}<span>0</span></div>
          {FRETS.map((fret) => <span key={fret} data-marker={MARKED_FRETS.has(fret) || undefined}>{fret}</span>)}
        </div>
        {[...tuning].reverse().map((note, row) => {
          const string = tuning.length - 1 - row
          return (
            <div className="fret-row" key={string}>
              <div className="fret-rail">
                <span className="string-label" aria-hidden="true">{note.slice(0, -1)}<sub>{note.slice(-1)}</sub></span>
                {showMute && renderCell(null, string, row, 0)}
                {renderCell(0, string, row, railLength - 1)}
              </div>
              {FRETS.map((fret, index) => renderCell(fret, string, row, index + railLength))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
