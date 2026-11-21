import { useId, useRef, useState } from 'react'
import { arrayMove } from '@dnd-kit/sortable'
import { AudioLines, ChevronDown, Guitar, ListMusic, NotebookPen, Pencil, Plus, Trash2 } from 'lucide-react'
import { formatKey, KEYS, type AccidentalSpelling, type Key, type Shape } from '../lib/music'
import { makeId, type Chord, type Idea } from '../lib/notebook'
import type { PlaybackControls } from '../lib/use-chord-playback'
import { BorrowedChordBrowser, DiatonicChordBrowser } from './chord-browser'
import { ChordProgression } from './chord-progression'
import { ChordEditor, Visualiser, type VisualiserTab } from './chord-tools'
import type { FretLabelMode } from './shape-editor'
import { TuningControl } from './tuning-control'
import { VoicingFinder, type VoicingDraft } from './voicing-finder'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'

type Panel = { type: 'visualiser'; voicing?: VoicingDraft & { id: string } } | { type: 'chord'; id: string } | null
type VoicingSearch = { name: string; trigger: HTMLButtonElement; chord?: Chord; borrowedFrom?: string }

function keyValue(key: Key) {
  return `${key.mode}-${key.tonic}`
}

export function IdeaWorkspace({ idea, accidentalSpelling, onAccidentalSpellingChange, playback, onChange, onRename, onDelete }: {
  idea: Idea
  accidentalSpelling: AccidentalSpelling
  onAccidentalSpellingChange: (spelling: AccidentalSpelling) => void
  playback: PlaybackControls
  onChange: (change: (idea: Idea) => Idea) => void
  onRename: () => void
  onDelete: () => void
}) {
  const [panel, setPanel] = useState<Panel>({ type: 'visualiser' })
  const [visualiserTab, setVisualiserTab] = useState<VisualiserTab>('chords')
  const [labelMode, setLabelMode] = useState<FretLabelMode>('notes')
  const [voicingSearch, setVoicingSearch] = useState<VoicingSearch | null>(null)
  const visualiserButton = useRef<HTMLButtonElement>(null)
  const panelContainer = useRef<HTMLDivElement>(null)
  const cards = useRef<HTMLDivElement>(null)
  const id = useId()
  const chordIndex = panel?.type === 'chord' ? idea.chords.findIndex((chord) => chord.id === panel.id) : -1
  const selectedChord = idea.chords[chordIndex]
  const visualiserVoicing = panel?.type === 'visualiser' ? panel.voicing : undefined
  const editorControls = { labelMode, onLabelModeChange: setLabelMode, accidentalSpelling, onAccidentalSpellingChange, playback }

  function openPanel(next: Panel, focus: 'shape' | 'heading' = 'heading') {
    if (next?.type === 'visualiser') setVisualiserTab('chords')
    setPanel((current) => next?.type === 'visualiser' && !next.voicing && current?.type === 'visualiser' ? current : next)
    if (next) {
      requestAnimationFrame(() => {
        const target = focus === 'shape' ? '[data-shape-input]' : '[data-tool-title]'
        panelContainer.current?.querySelector<HTMLElement>(target)?.focus()
      })
    }
  }

  function closePanel() {
    setPanel(selectedChord ? { type: 'visualiser' } : null)
    if (selectedChord) {
      setVisualiserTab('chords')
      const selected = cards.current?.querySelector<HTMLButtonElement>('.chord-card[aria-pressed="true"]')
      selected?.focus()
    } else {
      requestAnimationFrame(() => visualiserButton.current?.focus())
    }
  }

  function addChord(name: string, shape: Shape) {
    const chord: Chord = { id: makeId(), name, shape, manualRole: null }
    onChange((current) => ({ ...current, chords: [...current.chords, chord] }))
    openPanel({ type: 'chord', id: chord.id })
  }

  function openVoicings(name: string, trigger: HTMLButtonElement, context?: Pick<VoicingSearch, 'chord' | 'borrowedFrom'>) {
    if (playback.playing) playback.stop()
    setVoicingSearch({ name, trigger, ...context })
  }

  function finishVoicings(voicing?: VoicingDraft) {
    if (!voicingSearch) return
    const { chord, trigger } = voicingSearch
    setVoicingSearch(null)

    if (voicing && !chord) {
      openPanel({ type: 'visualiser', voicing: { ...voicing, id: makeId() } })
      return
    }
    if (voicing && chord) {
      onChange((current) => ({
        ...current,
        chords: current.chords.map((entry) => entry.id === chord.id ? { ...entry, ...voicing } : entry),
      }))
    }
    requestAnimationFrame(() => trigger.focus())
  }

  function duplicateChord() {
    const copy = { ...selectedChord, id: makeId() }
    onChange((current) => {
      const index = current.chords.findIndex((chord) => chord.id === selectedChord.id)
      return { ...current, chords: [...current.chords.slice(0, index + 1), copy, ...current.chords.slice(index + 1)] }
    })
    openPanel({ type: 'chord', id: copy.id })
  }

  function moveChord(id: string, targetId: string) {
    if (id === targetId) return
    onChange((current) => {
      const from = current.chords.findIndex((chord) => chord.id === id)
      const to = current.chords.findIndex((chord) => chord.id === targetId)
      if (from < 0 || to < 0) return current
      return { ...current, chords: arrayMove(current.chords, from, to) }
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
              <div className="select-control">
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
          {panel?.type !== 'visualiser' && (
            <Button ref={visualiserButton} variant="outline" onClick={() => openPanel({ type: 'visualiser' }, 'shape')}>
              <Guitar /> Fretboard visualiser
            </Button>
          )}
          <Button variant="ghost" size="icon" className="delete-idea" aria-label="Delete idea" title="Delete idea" onClick={onDelete}><Trash2 /></Button>
        </div>
      </header>

      <div className="workspace-grid">
        {panel && (
          <div ref={panelContainer} className="panel-container">
            {selectedChord ? (
              <ChordEditor key={selectedChord.id} chord={selectedChord} index={chordIndex} count={idea.chords.length}
                musicalKey={idea.key} nextChordName={idea.chords[chordIndex + 1]?.name}
                tuning={idea.tuning} {...editorControls}
                onClose={closePanel} onDuplicate={duplicateChord}
                onFindVoicings={(trigger) => openVoicings(selectedChord.name, trigger, { chord: selectedChord })}
                onMove={(offset) => {
                  const target = idea.chords[chordIndex + offset]
                  if (target) moveChord(selectedChord.id, target.id)
                }}
                onChange={(change) => onChange((current) => ({
                  ...current, chords: current.chords.map((chord) => chord.id === selectedChord.id ? { ...chord, ...change } : chord),
                }))}
                onRemove={() => {
                  const adjacent = idea.chords[chordIndex + 1] ?? idea.chords[chordIndex - 1]
                  onChange((current) => ({ ...current, chords: current.chords.filter((chord) => chord.id !== selectedChord.id) }))
                  openPanel(adjacent ? { type: 'chord', id: adjacent.id } : { type: 'visualiser' })
                }} />
            ) : <Visualiser key={visualiserVoicing?.id} initialVoicing={visualiserVoicing}
              musicalKey={idea.key} tuning={idea.tuning} chords={idea.chords} tab={visualiserTab} onTabChange={setVisualiserTab}
              {...editorControls}
              onAdd={addChord} onClose={closePanel} onFindVoicings={openVoicings} />}
          </div>
        )}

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
              <ChordProgression chords={idea.chords} musicalKey={idea.key} selectedId={selectedChord?.id} gridRef={cards}
                onSelect={(id) => openPanel({ type: 'chord', id })} onReorder={moveChord} />
            ) : (
              <div className="progression-empty">
                <ListMusic size={27} aria-hidden="true" />
                <p>Your progression is empty.</p>
                <span>Draw a shape in the visualiser to add your first chord.</span>
              </div>
            )}
            {idea.key && (
              <>
                <DiatonicChordBrowser musicalKey={idea.key} onFindVoicings={(name, trigger) => openVoicings(name, trigger)} />
                <BorrowedChordBrowser musicalKey={idea.key}
                  onFindVoicings={(name, trigger, borrowedFrom) => openVoicings(name, trigger, { borrowedFrom })} />
              </>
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
      </div>
      {voicingSearch && (
        <VoicingFinder name={voicingSearch.name} currentShape={voicingSearch.chord?.shape} borrowedFrom={voicingSearch.borrowedFrom}
          tuning={idea.tuning} musicalKey={idea.key} onFinish={finishVoicings} {...editorControls} />
      )}
    </main>
  )
}
