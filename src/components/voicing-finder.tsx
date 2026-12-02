import { useId, useMemo, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { chordOmissionVariants, chordVariations, formatShape, matchingChordSuggestion, noteAtFret, parseChord, type Key, type Shape, type Tuning } from '../lib/music'
import { findVoicings, type Voicing, type VoicingStringCount } from '../lib/voicings'
import { ChordDiagram } from './chord-diagram'
import { ShapeEditor, type ShapeEditorControls } from './shape-editor'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'

export type VoicingDraft = { name: string; shape: Shape }

export function VoicingFinder({
  name, currentShape, tuning, musicalKey, borrowedFrom, onFinish, ...editorControls
}: ShapeEditorControls & {
  name: string
  currentShape?: Shape
  tuning: Tuning
  musicalKey: Key | null
  borrowedFrom?: string
  onFinish: (voicing?: VoicingDraft) => void
}) {
  const [variationName, setVariationName] = useState(name)
  const [omissionName, setOmissionName] = useState<string | null>(null)
  const [stringCount, setStringCount] = useState<VoicingStringCount>()
  const [showGenerated, setShowGenerated] = useState(false)
  const generatedId = useId()
  const selectedName = omissionName ?? variationName
  const originalVariation = chordOmissionVariants(name)[0] ?? name
  const variations = useMemo(() => chordVariations(name, musicalKey, borrowedFrom), [name, musicalKey, borrowedFrom])
  const catalog = useMemo(() => findVoicings(selectedName, tuning, currentShape, 'catalog', stringCount),
    [selectedName, tuning, currentShape, stringCount])
  const generated = useMemo(() => showGenerated ? findVoicings(selectedName, tuning, currentShape, 'generated', stringCount) : [],
    [selectedName, tuning, currentShape, showGenerated, stringCount])
  const [open, setOpen] = useState(true)
  const [selected, setSelected] = useState<string | null>(null)
  const closing = useRef(false)
  const accepted = useRef<VoicingDraft | undefined>(undefined)
  const chord = parseChord(selectedName)
  const omissionVariants = chordOmissionVariants(variationName)
  const omissionChoice = matchingChordSuggestion(omissionVariants, selectedName)
  const minimumStrings = chord ? chord.requiredIntervals.length + Number(!chord.requiredIntervals.includes((chord.bass - chord.root + 12) % 12)) : 0
  const tooFewStrings = stringCount !== undefined && stringCount < minimumStrings
  const preview = [...catalog, ...generated].find(({ shape }) => formatShape(shape) === selected) ?? catalog[0] ?? generated[0]
  const previewShape = preview && formatShape(preview.shape)

  function voicingName({ shape, bassString }: Voicing) {
    const fret = shape[bassString]
    if (!chord || chord.slashBass || fret === null) return selectedName
    const bass = noteAtFret(tuning[bassString], fret, musicalKey, editorControls.accidentalSpelling)
    return parseChord(bass)?.root === chord.root ? selectedName : `${selectedName}/${bass}`
  }

  function close(voicing?: VoicingDraft) {
    if (closing.current) return
    closing.current = true
    accepted.current = voicing
    editorControls.playback.stop()
    setOpen(false)
  }

  function renderOptions(voicings: Voicing[], groupLabel: string) {
    return (
      <div className="voicing-options" role="group" aria-label={groupLabel}>
        {voicings.map((voicing) => {
          const label = voicingName(voicing)
          const text = formatShape(voicing.shape)
          const firstFret = Math.min(...voicing.shape.filter((fret): fret is number => fret !== null && fret > 0))
          const position = Number.isFinite(firstFret) ? `Fret ${firstFret}` : 'Open strings'
          return (
            <Button key={text} type="button" variant="outline" className="voicing-option" aria-pressed={text === previewShape}
              aria-label={`Preview ${label} voicing ${text}`} onClick={() => {
                editorControls.playback.stop()
                setSelected(text)
              }}>
              <span>{label === selectedName ? position : label}</span>
              <ChordDiagram shape={voicing.shape} />
              <span className="voicing-shape">{text}</span>
            </Button>
          )
        })}
      </div>
    )
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close() }}>
      <DialogContent className="voicing-dialog idea-dialog" showCloseButton={false}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (closing.current) onFinish(accepted.current)
        }}>
        <DialogHeader>
          <DialogTitle>{selectedName} voicings</DialogTitle>
          <DialogDescription>
            {tooFewStrings ? `This voicing needs at least ${minimumStrings} sounding strings. Change the string count or try omitting a tone.` :
              preview ? 'Select a fingering to preview it on your fretboard.' : 'No predefined fingerings available for this selection.'}
          </DialogDescription>
        </DialogHeader>
        <div className="chord-browser-filters">
          {variations.length > 0 && (
            <label className="chord-browser-filter">
              <span>Chord variation</span>
              <span className="select-control">
                <select value={variationName} onChange={(event) => {
                  editorControls.playback.stop()
                  setVariationName(event.target.value)
                  setOmissionName(null)
                  setSelected(null)
                  setShowGenerated(stringCount !== undefined)
                }}>
                  <option value={name}>{originalVariation}</option>
                  {variations.map(({ name, role }) => (
                    <option key={name} value={name}>{role ? `${name} (${role})` : name}</option>
                  ))}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </span>
            </label>
          )}
          {omissionChoice && (
            <label className="chord-browser-filter">
              <span>Omitted tones</span>
              <span className="select-control">
                <select value={omissionChoice} onChange={(event) => {
                  editorControls.playback.stop()
                  setOmissionName(event.target.value)
                  setSelected(null)
                  if (event.target.value !== omissionVariants[0]) setShowGenerated(true)
                }}>
                  {omissionVariants.map((variant, index) => (
                    <option key={variant} value={variant}>{index === 0 ? 'None' : variant}</option>
                  ))}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </span>
            </label>
          )}
          <label className="chord-browser-filter">
            <span>Sounding strings</span>
            <span className="select-control">
              <select value={stringCount ?? ''} onChange={(event) => {
                editorControls.playback.stop()
                const count = event.target.value
                setStringCount(count === '2' ? 2 : count === '3' ? 3 : undefined)
                setSelected(null)
                if (count) setShowGenerated(true)
              }}>
                <option value="">Any</option>
                <option value="2">2 strings</option>
                <option value="3">3 strings</option>
              </select>
              <ChevronDown size={15} aria-hidden="true" />
            </span>
          </label>
        </div>
        {catalog.length > 0 && renderOptions(catalog, 'Predefined voicings')}
        <div className="voicing-explore">
          <Button type="button" variant="outline" size="sm" aria-expanded={showGenerated} aria-controls={generatedId}
            onClick={() => {
              editorControls.playback.stop()
              setShowGenerated(!showGenerated)
            }}>
            {showGenerated ? 'Hide generated voicings' : 'Explore more voicings'}
          </Button>
          <div id={generatedId} hidden={!showGenerated}>
            {showGenerated && (generated.length
              ? renderOptions(generated, 'Generated voicings')
              : <p className="field-hint" role="status">No generated fingerings available for this chord and tuning.</p>)}
          </div>
        </div>
        {preview && (
          <div className="voicing-preview">
            <ShapeEditor key={previewShape} shape={preview.shape} tuning={tuning} musicalKey={musicalKey}
              chordName={voicingName(preview)} {...editorControls} />
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => close()}>{preview ? 'Cancel' : 'Close'}</Button>
          {preview && (
            <Button type="button" onClick={() => close({ name: voicingName(preview), shape: preview.shape })}>
              {currentShape ? 'Use voicing' : 'Use in visualiser'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
