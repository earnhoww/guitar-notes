import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { parseTuning, STANDARD_TUNING, type Tuning } from '../lib/music'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog'
import { Input } from './ui/input'

const presets = [
  { name: 'Standard', tuning: STANDARD_TUNING },
  { name: 'Drop D', tuning: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { name: 'DADGAD', tuning: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'] },
  { name: 'Open G', tuning: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'] },
  { name: 'F Standard', tuning: ['F2', 'A#2', 'D#3', 'G#3', 'C3', 'F4'] },
  { name: 'Eb Standard', tuning: ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4'] },
  { name: 'FACGCE', tuning: ['F2', 'A2', 'C3', 'G3', 'C3', 'E4'] },
] satisfies { name: string; tuning: Tuning }[]

export function TuningControl({ tuning, hasChords, onChange }: {
  tuning: Tuning
  hasChords: boolean
  onChange: (tuning: Tuning) => void
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const saved = tuning.join(' ')
  const savedPreset = presets.find((preset) => preset.tuning.join(' ') === saved)
  const parsed = parseTuning(draft)

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (next) setDraft(saved)
      setOpen(next)
    }}>
      <DialogTrigger asChild>
        <Button variant="outline" className="tuning-trigger">
          <span>Tuning</span> {savedPreset?.name ?? 'Custom'} <ChevronDown aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent className="idea-dialog" showCloseButton={false}>
        <form onSubmit={(event) => {
          event.preventDefault()
          if (!parsed) return
          if (parsed.join(' ') !== saved) onChange(parsed)
          setOpen(false)
        }}>
          <DialogHeader>
            <DialogTitle>Guitar tuning</DialogTitle>
            <DialogDescription>Set the six open-string pitches for this idea.</DialogDescription>
          </DialogHeader>
          <label className="stacked-field dialog-field" htmlFor={id}>
            <span>Open strings, 6th to 1st</span>
            <Input id={id} className="tuning-input" value={draft} onChange={(event) => setDraft(event.target.value)}
              autoComplete="off" autoCapitalize="off" spellCheck={false} aria-invalid={!parsed || undefined}
              aria-describedby={`${id}-hint`} />
          </label>
          <p id={`${id}-hint`} className={parsed ? 'field-hint' : 'field-error'}>
            Enter six notes with octaves 0–8, separated by spaces, such as D2 A2 D3 G3 B3 E4.
          </p>
          <div className="tuning-presets" role="group" aria-label="Tuning presets">
            {presets.map(({ name, tuning }) => {
              const text = tuning.join(' ')
              return (
                <Button key={name} type="button" size="sm" variant="outline" aria-pressed={parsed?.join(' ') === text}
                  onClick={() => setDraft(text)}>{name}</Button>
              )
            })}
          </div>
          {hasChords && <p className="field-hint tuning-retune-note">Retuning can change how existing shapes sound. Their fret positions, chord names, and roles stay as recorded.</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={!parsed}>Save tuning</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
