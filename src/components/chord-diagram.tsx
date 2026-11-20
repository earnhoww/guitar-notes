import { formatShape, type Shape } from '../lib/music'

export function ChordDiagram({ shape }: { shape: Shape }) {
  const fretted = shape.filter((fret): fret is number => fret !== null && fret > 0)
  const lowest = fretted.length ? Math.min(...fretted) : 1
  const highest = fretted.length ? Math.max(...fretted) : 1
  const start = highest <= 4 ? 1 : lowest
  const rows = Math.max(4, highest - start + 1)

  return (
    <span className="chord-diagram" role="img" aria-label={`Shape ${formatShape(shape)}`}>
      <span className="diagram-strings" aria-hidden="true">
        {shape.map((fret, string) => <span key={string}>{fret === null ? '×' : fret === 0 ? '○' : ''}</span>)}
      </span>
      <span className="diagram-frets" data-nut={start === 1}>
        {start > 1 && <span className="diagram-start" aria-hidden="true">{start}fr</span>}
        {Array.from({ length: rows - 1 }, (_, row) => (
          <i key={row} className="diagram-fret" style={{ top: `${(row + 1) / rows * 100}%` }} />
        ))}
        {shape.map((fret, string) => (
          <span className="diagram-wire" key={string} style={{ left: `${string * 20}%` }}>
            {fret !== null && fret > 0 && (
              <i className="diagram-dot" style={{
                top: `${(fret - start + 0.5) / rows * 100}%`,
                width: rows > 8 ? Math.max(3, 62 / rows) : undefined,
              }} />
            )}
          </span>
        ))}
      </span>
    </span>
  )
}
