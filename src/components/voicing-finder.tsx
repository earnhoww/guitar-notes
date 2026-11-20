import { useMemo, useRef, useState } from 'react'
import { formatShape, noteAtFret, parseChord, type Key, type Shape, type Tuning } from '../lib/music'
import { findVoicings, type Voicing } from '../lib/voicings'
import { ChordDiagram } from './chord-diagram'
import { ShapeEditor, type ShapeEditorControls } from './shape-editor'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'

export type VoicingDraft = { name: string; shape: Shape }

export function VoicingFinder({
  name, currentShape, tuning, musicalKey, onFinish, ...editorControls
}: ShapeEditorControls & {
  name: string
  currentShape?: Shape
  tuning: Tuning
  musicalKey: Key | null
  onFinish: (voicing?: VoicingDraft) => void
}) {
  const voicings = useMemo(() => findVoicings(name, tuning, currentShape), [name, tuning, currentShape])
  const [open, setOpen] = useState(true)
  const [selected, setSelected] = useState(0)
  const closing = useRef(false)
  const accepted = useRef<VoicingDraft | undefined>(undefined)
  const chord = parseChord(name)
  const preview = voicings[selected]

  function voicingName({ shape, bassString }: Voicing) {
    const fret = shape[bassString]
    if (!chord || chord.slashBass || fret === null) return name
    const bass = noteAtFret(tuning[bassString], fret, musicalKey, editorControls.accidentalSpelling)
    return parseChord(bass)?.root === chord.root ? name : `${name}/${bass}`
  }

  function close(voicing?: VoicingDraft) {
    if (closing.current) return
    closing.current = true
    accepted.current = voicing
    editorControls.playback.stop()
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close() }}>
      <DialogContent className="voicing-dialog idea-dialog" showCloseButton={false}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (closing.current) onFinish(accepted.current)
        }}>
        <DialogHeader>
          <DialogTitle>{name} voicings</DialogTitle>
          <DialogDescription>
            {preview ? 'Select a fingering to preview it on your fretboard.' : 'No alternate fingerings fit this chord and tuning.'}
          </DialogDescription>
        </DialogHeader>
        {preview && (
          <>
            <div className="voicing-options" role="group" aria-label="Voicings">
              {voicings.map((voicing, index) => {
                const label = voicingName(voicing)
                const text = formatShape(voicing.shape)
                const firstFret = Math.min(...voicing.shape.filter((fret): fret is number => fret !== null && fret > 0))
                const position = Number.isFinite(firstFret) ? `Fret ${firstFret}` : 'Open strings'
                return (
                  <Button key={text} type="button" variant="outline" className="voicing-option" aria-pressed={index === selected}
                    aria-label={`Preview ${label} voicing ${text}`} onClick={() => {
                      editorControls.playback.stop()
                      setSelected(index)
                    }}>
                    <span>{label === name ? position : label}</span>
                    <ChordDiagram shape={voicing.shape} />
                    <span className="voicing-shape">{text}</span>
                  </Button>
                )
              })}
            </div>
            <div className="voicing-preview">
              <ShapeEditor key={formatShape(preview.shape)} shape={preview.shape} tuning={tuning} musicalKey={musicalKey}
                chordName={voicingName(preview)} {...editorControls} />
            </div>
          </>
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
