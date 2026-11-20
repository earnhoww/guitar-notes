import { useId, useRef, useState } from 'react'
import { AudioLines, ChevronDown, Guitar, ListMusic, NotebookPen, Pencil, Plus, Trash2 } from 'lucide-react'
import { chordRole, formatKey, KEYS, type Key, type Shape } from '../lib/music'
import { makeId, type Chord, type Idea } from '../lib/notebook'
import { ChordDiagram } from './chord-diagram'
import { ChordEditor, Visualiser } from './chord-tools'
import { TuningControl } from './tuning-control'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'

type Panel = { type: 'visualiser' } | { type: 'chord'; id: string } | null

function keyValue(key: Key) {
  return `${key.mode}-${key.tonic}`
}

export function IdeaWorkspace({ idea, onChange, onRename, onDelete }: {
  idea: Idea
  onChange: (change: (idea: Idea) => Idea) => void
  onRename: () => void
  onDelete: () => void
}) {
  const [panel, setPanel] = useState<Panel>({ type: 'visualiser' })
  const visualiserButton = useRef<HTMLButtonElement>(null)
  const panelContainer = useRef<HTMLDivElement>(null)
  const cards = useRef<HTMLDivElement>(null)
  const id = useId()
  const chordIndex = panel?.type === 'chord' ? idea.chords.findIndex((chord) => chord.id === panel.id) : -1
  const selectedChord = idea.chords[chordIndex]

  function openPanel(next: Panel, focus: 'shape' | 'heading' = 'heading') {
    setPanel(next)
    if (next) {
      requestAnimationFrame(() => {
        const target = focus === 'shape' ? '[data-shape-input]' : '[data-tool-title]'
        panelContainer.current?.querySelector<HTMLElement>(target)?.focus()
      })
    }
  }

  function closePanel() {
    setPanel(null)
    if (selectedChord) {
      const selected = cards.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
      selected?.focus()
    } else {
      visualiserButton.current?.focus()
    }
  }

  function addChord(name: string, shape: Shape) {
    const chord: Chord = { id: makeId(), name, shape, manualRole: null }
    onChange((current) => ({ ...current, chords: [...current.chords, chord] }))
    openPanel({ type: 'chord', id: chord.id })
  }

  function duplicateChord() {
    const copy = { ...selectedChord, id: makeId() }
    onChange((current) => {
      const index = current.chords.findIndex((chord) => chord.id === selectedChord.id)
      return { ...current, chords: [...current.chords.slice(0, index + 1), copy, ...current.chords.slice(index + 1)] }
    })
    openPanel({ type: 'chord', id: copy.id })
  }

  function moveChord(offset: number) {
    onChange((current) => {
      const chords = [...current.chords]
      const from = chords.findIndex((chord) => chord.id === selectedChord.id)
      const to = from + offset
      if (from < 0 || to < 0 || to >= chords.length) return current
      chords[to] = current.chords[from]
      chords[from] = current.chords[to]
      return { ...current, chords }
    })
  }

  return (
    <main className="workspace" id="workspace" tabIndex={-1}>
      <header className="idea-hero">
        <div className="idea-heading">
          <h1>{idea.title}</h1>
          <Button variant="ghost" size="icon-sm" aria-label="Rename idea" title="Rename idea" onClick={onRename}><Pencil /></Button>
        </div>
        <div className="idea-controls">
          <div className="idea-settings">
            <div className="key-control">
              <AudioLines size={17} aria-hidden="true" />
              <label htmlFor={`${id}-key`}>Key</label>
              <div className="key-select">
                <select id={`${id}-key`} value={idea.key ? keyValue(idea.key) : ''}
                  onChange={(event) => {
                    const key = KEYS.find((key) => keyValue(key) === event.target.value) ?? null
                    onChange((current) => ({ ...current, key }))
                  }}>
                  <option value="">No key</option>
                  {(['major', 'minor'] as const).map((mode) => (
                    <optgroup key={mode} label={mode === 'major' ? 'Major keys' : 'Minor keys'}>
                      {KEYS.filter((key) => key.mode === mode).map((key) => (
                        <option key={keyValue(key)} value={keyValue(key)}>{formatKey(key)}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </div>
            </div>
            <TuningControl tuning={idea.tuning} hasChords={idea.chords.length > 0}
              onChange={(tuning) => onChange((current) => ({ ...current, tuning }))} />
          </div>
          <div className="idea-actions">
            <Button ref={visualiserButton} variant="outline" className="open-visualiser" data-active={panel?.type === 'visualiser'}
              onClick={() => openPanel({ type: 'visualiser' }, 'shape')}>
              <Guitar /> Fretboard visualiser
            </Button>
            <Button variant="ghost" size="icon" className="delete-idea" aria-label="Delete idea" title="Delete idea" onClick={onDelete}><Trash2 /></Button>
          </div>
        </div>
      </header>

      <div className="workspace-grid" data-panel-open={Boolean(panel)}>
        <div className="idea-content">
          <section className="progression-section" aria-labelledby={`${id}-progression`}>
            <header className="section-heading">
              <div className="section-title">
                <span className="section-icon"><ListMusic size={20} aria-hidden="true" /></span>
                <div>
                  <h2 id={`${id}-progression`}>Progression</h2>
                  <p aria-live="polite">{idea.chords.length} {idea.chords.length === 1 ? 'chord' : 'chords'}</p>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => openPanel({ type: 'visualiser' }, 'shape')}><Plus /> Add chord</Button>
            </header>
            {idea.chords.length > 0 ? (
              <div ref={cards} className="chord-grid">
                {idea.chords.map((chord, index) => {
                  const role = chord.manualRole ?? chordRole(chord.name, idea.key)
                  return (
                    <button type="button" className="chord-card" key={chord.id} aria-pressed={selectedChord?.id === chord.id}
                      onClick={() => openPanel({ type: 'chord', id: chord.id })}>
                      <span className="sr-only">Chord {index + 1}: </span>
                      <span className="chord-title">{chord.name}</span>
                      <ChordDiagram shape={chord.shape} />
                      <span className="chord-role">{role && <span className={chord.manualRole ? 'role-chip manual-chip' : 'role-chip'}>{role}</span>}</span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="progression-empty">
                <ListMusic size={27} aria-hidden="true" />
                <p>Your progression is empty.</p>
                <span>Draw a shape in the visualiser to add your first chord.</span>
              </div>
            )}
          </section>

          <section className="notes-section" aria-labelledby={`${id}-notes`}>
            <header className="section-heading section-title">
              <span className="section-icon"><NotebookPen size={19} aria-hidden="true" /></span>
              <h2 id={`${id}-notes`}>Playing notes</h2>
            </header>
            <Textarea className="notes-paper" aria-labelledby={`${id}-notes`} value={idea.notes} placeholder="Add a strumming pattern, a fingering reminder, or a lyric…"
              onChange={(event) => {
                const notes = event.target.value
                onChange((current) => ({ ...current, notes }))
              }} />
          </section>
        </div>

        {panel && (
          <div ref={panelContainer} className="panel-container">
            {selectedChord ? (
              <ChordEditor key={selectedChord.id} chord={selectedChord} index={chordIndex} count={idea.chords.length}
                musicalKey={idea.key} tuning={idea.tuning}
                onClose={closePanel} onDuplicate={duplicateChord} onMove={moveChord}
                onChange={(change) => onChange((current) => ({
                  ...current, chords: current.chords.map((chord) => chord.id === selectedChord.id ? { ...chord, ...change } : chord),
                }))}
                onRemove={() => {
                  const adjacent = idea.chords[chordIndex + 1] ?? idea.chords[chordIndex - 1]
                  onChange((current) => ({ ...current, chords: current.chords.filter((chord) => chord.id !== selectedChord.id) }))
                  openPanel(adjacent ? { type: 'chord', id: adjacent.id } : { type: 'visualiser' })
                }} />
            ) : <Visualiser musicalKey={idea.key} tuning={idea.tuning} onAdd={addChord} onClose={closePanel} />}
          </div>
        )}
      </div>
    </main>
  )
}
