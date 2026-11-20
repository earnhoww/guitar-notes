import { useEffect, useRef, useState } from 'react'

const STRUM_MS = 24
const NOTE_MS = 1000

function connectedOutputs(access: MIDIAccess) {
  return [...access.outputs.values()].filter((output) => output.state === 'connected')
}

function playMidi(output: MIDIOutput, notes: number[]) {
  function stop() {
    try {
      output.send(notes.flatMap((note) => [0x80, note, 0]))
    } catch {
      // The device can be unplugged during playback.
    }
  }

  try {
    output.send(notes.flatMap((note) => [0x90, note, 76]))
    return stop
  } catch (error) {
    stop()
    throw error
  }
}

function playBuiltIn(context: AudioContext, notes: number[]) {
  const start = context.currentTime + 0.01
  const voices = notes.map((note, index) => {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const at = start + index * STRUM_MS / 1000
    const end = at + NOTE_MS / 1000

    oscillator.type = 'triangle'
    oscillator.frequency.value = 440 * 2 ** ((note - 69) / 12)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.26 / notes.length, at + 0.009)
    gain.gain.exponentialRampToValueAtTime(0.0001, end)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.onended = () => {
      oscillator.disconnect()
      gain.disconnect()
    }
    oscillator.start(at)
    oscillator.stop(end)
    return { oscillator, gain }
  })

  return () => {
    const now = context.currentTime
    for (const { oscillator, gain } of voices) {
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(0, now, 0.008)
      oscillator.stop(now + 0.03)
    }
  }
}

export function useChordPlayback() {
  const audio = useRef<AudioContext | null>(null)
  const stopActive = useRef<(() => void) | null>(null)
  const playGeneration = useRef(0)
  const [access, setAccess] = useState<MIDIAccess | null>(null)
  const [outputs, setOutputs] = useState<MIDIOutput[]>([])
  const [outputId, setOutputId] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const output = outputs.find((port) => port.id === outputId)
  const midiAvailable = typeof navigator.requestMIDIAccess === 'function'

  useEffect(() => {
    if (!access) return
    const refresh = () => setOutputs(connectedOutputs(access))
    access.addEventListener('statechange', refresh)
    return () => access.removeEventListener('statechange', refresh)
  }, [access])

  useEffect(() => {
    const cancel = () => {
      playGeneration.current += 1
      stopActive.current?.()
      stopActive.current = null
    }
    const pageHide = () => {
      cancel()
      setPlaying(false)
    }
    window.addEventListener('pagehide', pageHide)
    return () => {
      window.removeEventListener('pagehide', pageHide)
      cancel()
      if (audio.current) void audio.current.close().catch(() => undefined)
    }
  }, [])

  function stop() {
    playGeneration.current += 1
    stopActive.current?.()
    stopActive.current = null
    setPlaying(false)
  }

  function selectOutput(id: string) {
    stop()
    setMessage(null)
    setOutputId(id)
  }

  async function connectMidi() {
    setConnecting(true)
    setMessage(null)
    try {
      const connection = await navigator.requestMIDIAccess({ sysex: false })
      const ports = connectedOutputs(connection)
      setAccess(connection)
      setOutputs(ports)
      if (ports.length) selectOutput(ports[0].id)
      else setMessage('No MIDI outputs found.')
    } catch {
      setMessage('Could not access MIDI outputs.')
    } finally {
      setConnecting(false)
    }
  }

  async function play(notes: number[]) {
    stop()
    setPlaying(true)
    setMessage(null)
    const generation = playGeneration.current
    const unique = [...new Set(notes)]
    try {
      let release: () => void
      if (output) {
        await output.open()
        if (generation !== playGeneration.current) return
        release = playMidi(output, unique)
      } else {
        const context = audio.current ??= new AudioContext()
        if (context.state !== 'running') await context.resume()
        if (generation !== playGeneration.current) return
        release = playBuiltIn(context, unique)
      }
      const timer = window.setTimeout(() => {
        if (output) release()
        stopActive.current = null
        setPlaying(false)
      }, output ? NOTE_MS : NOTE_MS + (unique.length - 1) * STRUM_MS + 30)
      stopActive.current = () => {
        window.clearTimeout(timer)
        release()
      }
    } catch {
      if (generation !== playGeneration.current) return
      setPlaying(false)
      setMessage('Could not play the chord on the selected output.')
    }
  }

  return { output, outputs, midiAvailable, connecting, playing, message, selectOutput, connectMidi, play, stop }
}

export type PlaybackControls = ReturnType<typeof useChordPlayback>
