import { useId, useState } from 'react'
import { ChevronLeft, ChevronRight, Copy, Guitar, Music2, Plus, Trash2, X } from 'lucide-react'
import { analyzeHarmony, compatibleKeys, detectChords, formatKey, matchingChordSuggestion, matchingOmittedChord, MUTED_SHAPE, parseChord, soundingNotes } from '../lib/music'
import type { Key, Shape, TransposeStep, Tuning } from '../lib/music'
import type { Chord } from '../lib/notebook'
import type { VoicingDraft } from './voicing-finder'
import { ScaleView } from './scale-view'
import { ShapeEditor, type ShapeEditorControls } from './shape-editor'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'

function Harmony({ name, musicalKey, nextChordName, hasManualRole }: {
  name: string
  musicalKey: Key | null
  nextChordName?: string
  hasManualRole?: boolean
}) {
  const roles = analyzeHarmony(name, musicalKey, nextChordName)
  const contexts = !musicalKey && name ? compatibleKeys(name) : []

  return (
    <div className="harmony" aria-live="polite">
      <span className="field-label">{musicalKey ? (hasManualRole ? 'Automatic analysis' : 'Harmonic role') : 'Compatible keys'}</span>
      {musicalKey && roles.map((result) => (
        <div key={`${result.kind}-${result.role}`} className="harmony-result">
          <span className="role-chip" data-harmony={result.kind}>{result.role}</span>
          <span>{result.kind === 'borrowed' ? `Possible borrowing from ${result.sources.join(', ')}` :
            result.kind === 'secondary' ? `Secondary dominant resolving to ${result.target}` : `in ${formatKey(musicalKey)}`}</span>
        </div>
      ))}
      {contexts.length > 0 && (
        <ul className="compatible-keys">
          {contexts.map(({ key, role }) => (
            <li key={formatKey(key)}><span>{formatKey(key)}</span><span className="role-chip">{role}</span></li>
          ))}
        </ul>
      )}
      {roles.length === 0 && contexts.length === 0 && (
        <p className="field-hint">{!parseChord(name) ? 'A supported chord name is needed to analyse the harmony.' :
          musicalKey ? `Outside the supported roles for ${formatKey(musicalKey)}.` : 'No matching roles in the supported keys.'}</p>
      )}
    </div>
  )
}

function ToolHeader({ editing, onClose, titleId }: { editing?: boolean; onClose: () => void; titleId: string }) {
  return (
    <header className="tool-header">
      <span className="tool-icon"><Guitar size={20} aria-hidden="true" /></span>
      <h2 id={titleId} tabIndex={-1} data-tool-title>{editing ? 'Edit chord' : 'Fretboard visualiser'}</h2>
      <Button variant="ghost" size="icon-sm" className="close-tool" onClick={onClose} aria-label={editing ? 'Close chord editor' : 'Close visualiser'}><X /></Button>
    </header>
  )
}

export type VisualiserTab = 'chords' | 'scales'

export function Visualiser({
  musicalKey, tuning, chords, tab, onTabChange, initialVoicing, onAdd, onClose, onFindVoicings, ...editorControls
}: ShapeEditorControls & {
  musicalKey: Key | null
  tuning: Tuning
  chords: readonly Chord[]
  tab: VisualiserTab
  onTabChange: (tab: VisualiserTab) => void
  initialVoicing?: VoicingDraft
  onAdd: (name: string, shape: Shape) => void
  onClose: () => void
  onFindVoicings: (name: string, trigger: HTMLButtonElement) => void
}) {
  const id = useId()
  const [shape, setShape] = useState<Shape>(initialVoicing?.shape ?? MUTED_SHAPE)
  const [valid, setValid] = useState(true)
  const [choice, setChoice] = useState<string | null>(initialVoicing?.name ?? null)
  const [manualName, setManualName] = useState<string | null>(null)
  const notes = soundingNotes(shape, musicalKey, tuning, editorControls.accidentalSpelling)
  const suggestions = detectChords(shape, musicalKey, tuning, editorControls.accidentalSpelling)
  const matchingChoice = choice ? matchingChordSuggestion(suggestions, choice) : null
  const omittedChoice = choice && matchingOmittedChord(choice, shape, musicalKey, tuning, editorControls.accidentalSpelling)
  const suggested = omittedChoice ?? (matchingChoice && choice === initialVoicing?.name ? initialVoicing.name : matchingChoice ?? suggestions[0] ?? '')
  const name = manualName ?? suggested

  function changeShape(next: Shape, step?: TransposeStep) {
    setShape(next)
    if (!step) {
      setChoice(null)
      return
    }
    const shiftedSuggestions = detectChords(next, musicalKey, tuning, editorControls.accidentalSpelling)
    const shiftedChoice = matchingOmittedChord(name, next, musicalKey, tuning, editorControls.accidentalSpelling, step) ??
      matchingChordSuggestion(shiftedSuggestions, name, step)
    setChoice(shiftedChoice)
    if ((shiftedSuggestions.length || shiftedChoice) && manualName && parseChord(manualName)) setManualName(null)
  }

  return (
    <section className="tool-panel" aria-labelledby={id}>
      <ToolHeader onClose={onClose} titleId={id} />
      <Tabs value={tab} onValueChange={(value) => onTabChange(value === 'scales' ? 'scales' : 'chords')} className="visualiser-tabs">
        <TabsList aria-label="Fretboard view" className="visualiser-tab-list">
          <TabsTrigger value="chords">Chords</TabsTrigger>
          <TabsTrigger value="scales">Scales</TabsTrigger>
        </TabsList>
        <TabsContent value="chords" forceMount hidden={tab !== 'chords'} className="tool-body visualiser-tab-panel">
          <ShapeEditor shape={shape} tuning={tuning} musicalKey={musicalKey} chordName={name}
            onChange={changeShape} onValidityChange={setValid} onClearDraft={() => {
              setManualName(null)
              editorControls.playback.stop()
            }} {...editorControls} />
          <div className="tool-details">
            <section className="analysis-section" aria-label="Chord analysis">
              <div className="field-heading">
                <span className="field-label">Sounding notes</span>
                {notes.length > 0 && <span className="analysis-count">{notes.length} {notes.length === 1 ? 'string' : 'strings'}</span>}
              </div>
              {notes.length ? (
                <ul className="note-list" aria-label="Notes from 6th to 1st string">{notes.map((note, index) => <li key={index}>{note}</li>)}</ul>
              ) : <p className="note-placeholder"><Music2 size={15} aria-hidden="true" /> Pick a fret or open string to see its note.</p>}
              {suggestions.length > 0 && (
                <div className="suggestions">
                  <span className="field-label">Chord suggestions</span>
                  <div className="suggestion-options">
                    {suggestions.map((suggestion) => (
                      <Button key={suggestion} type="button" variant="outline" size="sm"
                        aria-pressed={name === suggestion || (manualName === null && matchingChoice === suggestion)}
                        onClick={() => { setManualName(null); setChoice(suggestion) }}>{suggestion}</Button>
                    ))}
                  </div>
                </div>
              )}
              {notes.length > 0 && suggestions.length === 0 && (
                <p className="field-hint">No supported chord matches this shape. You can enter a name below.</p>
              )}
              <div className="stacked-field">
                <div className="field-heading">
                  <label htmlFor={`${id}-name`}>Chord name</label>
                  <Button type="button" variant="outline" size="sm" disabled={!parseChord(name)}
                    onClick={(event) => onFindVoicings(name.trim(), event.currentTarget)}>Find voicings</Button>
                </div>
                <Input id={`${id}-name`} value={name} placeholder="Enter a chord name" autoComplete="off" spellCheck={false}
                  onChange={(event) => setManualName(event.target.value)} />
              </div>
              {name.trim() && <Harmony name={name} musicalKey={musicalKey} />}
            </section>
            <footer className="tool-footer">
              <Button type="button" disabled={!valid || notes.length === 0 || !name.trim()}
                onClick={() => onAdd(name.trim(), shape)}><Plus /> Add to progression</Button>
            </footer>
          </div>
        </TabsContent>
        <TabsContent value="scales" forceMount hidden={tab !== 'scales'} className="visualiser-tab-panel">
          <ScaleView musicalKey={musicalKey} tuning={tuning} chords={chords} />
        </TabsContent>
      </Tabs>
    </section>
  )
}

const UNNAMED_CHORD = 'Unnamed chord'

export function ChordEditor({
  chord, index, count, musicalKey, nextChordName, tuning, onChange, onClose, onDuplicate, onMove, onRemove,
  onFindVoicings, ...editorControls
}: ShapeEditorControls & {
  chord: Chord
  index: number
  count: number
  musicalKey: Key | null
  nextChordName?: string
  tuning: Tuning
  onChange: (change: Partial<Pick<Chord, 'name' | 'shape' | 'manualRole'>>) => void
  onClose: () => void
  onDuplicate: () => void
  onMove: (offset: number) => void
  onRemove: () => void
  onFindVoicings: (trigger: HTMLButtonElement) => void
}) {
  const id = useId()
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const invalidName = nameDraft !== null && !nameDraft.trim()

  function changeShape(shape: Shape, step?: TransposeStep) {
    if (shape.every((fret, string) => fret === chord.shape[string])) return
    const suggestions = detectChords(shape, musicalKey, tuning, editorControls.accidentalSpelling)
    const match = matchingOmittedChord(chord.name, shape, musicalKey, tuning, editorControls.accidentalSpelling, step) ??
      matchingChordSuggestion(suggestions, chord.name, step)
    const name = match && !step ? chord.name :
      (match ?? suggestions[0] ?? (parseChord(chord.name) ? UNNAMED_CHORD : chord.name))
    setNameDraft(null)
    onChange({ shape, name })
  }

  return (
    <section className="tool-panel" aria-labelledby={id}>
      <ToolHeader editing onClose={onClose} titleId={id} />
      <div className="tool-body">
        <ShapeEditor shape={chord.shape} tuning={tuning} musicalKey={musicalKey} chordName={chord.name}
          onChange={changeShape} {...editorControls} />
        <div className="tool-details">
          <div className="editor-position">Chord {index + 1} of {count}</div>
          <div className="stacked-field">
            <div className="field-heading">
              <label htmlFor={`${id}-name`}>Chord name</label>
              {!invalidName && parseChord(chord.name) && (
                <Button type="button" variant="outline" size="sm" onClick={(event) => onFindVoicings(event.currentTarget)}>
                  Find voicings
                </Button>
              )}
            </div>
            <Input id={`${id}-name`} value={nameDraft ?? chord.name} aria-invalid={invalidName || undefined}
              aria-describedby={invalidName ? `${id}-name-error` : undefined} onBlur={() => { if (!invalidName) setNameDraft(null) }}
              autoComplete="off" spellCheck={false} onChange={(event) => {
                const name = event.target.value
                setNameDraft(name)
                if (name.trim()) onChange({ name: name.trim() })
              }} />
          </div>
          {invalidName && <p id={`${id}-name-error`} className="field-error">Enter a name for this chord.</p>}
          {chord.name === UNNAMED_CHORD && <p className="field-hint">Enter a name for this shape.</p>}
          <Harmony name={chord.name} musicalKey={musicalKey} nextChordName={nextChordName} hasManualRole={Boolean(chord.manualRole)} />
          <footer className="tool-footer chord-actions">
            <Button variant="outline" size="icon" aria-label="Move chord earlier" title="Move chord earlier"
              disabled={index === 0} onClick={() => onMove(-1)}><ChevronLeft /></Button>
            <Button variant="outline" size="icon" aria-label="Move chord later" title="Move chord later"
              disabled={index === count - 1} onClick={() => onMove(1)}><ChevronRight /></Button>
            <Button variant="outline" onClick={onDuplicate}><Copy /> Duplicate</Button>
            <Button variant="ghost" size="icon" className="remove-chord" aria-label="Remove chord" title="Remove chord"
              onClick={onRemove}><Trash2 /></Button>
          </footer>
        </div>
      </div>
    </section>
  )
}
