import { Play, Square } from 'lucide-react'
import type { PlaybackControls } from '../lib/use-chord-playback'
import { Button } from './ui/button'

export function ChordPlayback({ notes, playback }: { notes: number[]; playback: PlaybackControls }) {
  const outOfRange = notes.some((note) => note < 0 || note > 127)

  return (
    <div className="chord-playback">
      <div className="playback-controls">
        <Button type="button" variant="outline" size="sm" disabled={!playback.playing && (!notes.length || outOfRange)}
          onClick={() => playback.playing ? playback.stop() : void playback.play(notes)}>
          {playback.playing ? <><Square /> Stop playback</> : <><Play /> Play chord</>}
        </Button>
        {playback.midiAvailable}
      </div>
      {playback.connecting && <p className="field-hint" role="status">Connecting to MIDI…</p>}
      {playback.message && <p className="field-hint" role="status">{playback.message}</p>}
      {outOfRange && <p className="field-hint">This shape includes a note outside the MIDI range.</p>}
    </div>
  )
}
