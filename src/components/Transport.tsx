import { useEffect, useRef, useState } from 'react'
import { ChevronUp, Circle, Mic, Minus, Play, Plus, Repeat, Square, Timer, Music4 } from 'lucide-react'
import { engine } from '../audio/engine'
import { useStudio } from '../state/store'
import {
  armInput,
  enableMidi,
  play,
  setLoopRegion,
  setSwing,
  setTempo,
  setTimeSignature,
  stop,
  toggleMetronome,
  toggleRecord,
} from '../state/actions'
import { KeyPicker } from './KeyPicker'
import { haptic } from '../ui/feel'

/** the device's bottom panel: transport keys, LCD readouts, tempo, key, toggles and the master meter */
export function Transport() {
  const {
    project,
    edit,
    playing,
    recording,
    playhead,
    positionBeats,
    ready,
    songMode,
    inputArmed,
    recordingAudio,
    midiStatus,
    midiInputs,
    selectedTrackId,
    clockKind,
  } = useStudio()
  const meter = useRef<HTMLCanvasElement>(null)
  const lufs = useRef<HTMLSpanElement>(null)
  const taps = useRef<number[]>([])
  const [tapped, setTapped] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const track = project.tracks.find(item => item.id === selectedTrackId)
  useEffect(() => {
    let frame = 0
    const data = new Float32Array(256)
    const weighted = new Float32Array(2048)
    const ring = new Float32Array(180)
    let ringIndex = 0
    let ringFilled = 0
    const draw = () => {
      const canvas = meter.current
      const context = canvas?.getContext('2d')
      if (engine.graph && lufs.current) {
        // short-term loudness: K-weighted mean square over the last ~3 s of frames
        ring[ringIndex] = engine.graph.loudnessMeanSquare(weighted)
        ringIndex = (ringIndex + 1) % ring.length
        ringFilled = Math.min(ring.length, ringFilled + 1)
        let sum = 0
        for (let index = 0; index < ringFilled; index++) sum += ring[index]
        const mean = sum / (ringFilled || 1)
        const value = mean > 1e-9 ? -0.691 + 10 * Math.log10(mean) : -Infinity
        lufs.current.textContent = Number.isFinite(value) ? `${value.toFixed(1)} LUFS` : '-inf LUFS'
        lufs.current.dataset.lufs = Number.isFinite(value) ? value.toFixed(1) : ''
      }
      if (canvas && context) {
        engine.graph?.analyser.getFloatTimeDomainData(data)
        const rms = Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length)
        const level = Math.max(0, Math.min(1, (20 * Math.log10(rms || 0.00001) + 60) / 60))
        context.clearRect(0, 0, canvas.width, canvas.height)
        for (let index = 0; index < 28; index++) {
          context.fillStyle =
            index / 28 < level ? (index > 24 ? '#ff5a3c' : index > 20 ? '#f3c53d' : '#8fd34a') : '#2a2a21'
          context.fillRect(index * 5, 0, 3, 14)
        }
        canvas.dataset.level = rms.toFixed(5)
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [])
  const beatsPerBar = project.timeSignature.beats
  const beat = songMode ? positionBeats : playhead >= 0 ? playhead / 4 : -1
  const bar =
    beat >= 0 ? Math.floor(beat / beatsPerBar) + 1 : beat < 0 && playing ? Math.floor(beat / beatsPerBar) + 1 : 1
  const beatInBar = beat >= 0 ? (Math.floor(beat) % beatsPerBar) + 1 : 1
  const sixteenth = beat >= 0 ? Math.floor((beat % 1) * 4) + 1 : 1
  // the tempo LED: lit for the first part of every beat, red on the downbeat
  const beatPhase = playing && beat >= 0 ? beat % 1 : 1
  const ledOn = playing && beatPhase < 0.35
  const downbeat = ledOn && beatInBar === 1
  const nudge = (delta: number) => {
    setTempo(Math.max(40, Math.min(240, Math.round(project.bpm + delta))))
    haptic('tick')
  }
  const tap = () => {
    const now = performance.now()
    const recent = taps.current.filter(time => now - time < 2500)
    recent.push(now)
    taps.current = recent.slice(-6)
    setTapped(true)
    setTimeout(() => setTapped(false), 120)
    if (taps.current.length >= 3) {
      const gaps = taps.current.slice(1).map((time, index) => time - taps.current[index])
      const average = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length
      setTempo(Math.max(40, Math.min(240, Math.round(60000 / average))))
    }
  }
  const status =
    playing && beat < 0
      ? 'COUNT-IN'
      : recordingAudio
        ? 'AUDIO RECORDING'
        : recording
          ? 'RECORDING'
          : songMode
            ? 'SONG'
            : `${beatsPerBar} / 4 PATTERN`
  return (
    <div
      className={`transport ${playing ? 'is-playing' : ''} ${recording ? 'is-recording' : ''} ${expanded ? 'expanded' : ''}`}
    >
      <div className="transport-buttons" role="group" aria-label="Transport">
        <button className="transport-key stop-key" aria-label="Stop" onClick={stop} title="Stop (Space while playing)">
          <Square size={15} fill="currentColor" />
          <span>STOP</span>
        </button>
        <button
          className={`transport-key play-button ${playing && !songMode ? 'running' : ''}`}
          aria-label={playing ? 'Stop playback' : 'Play pattern'}
          disabled={!ready}
          onClick={() => (playing ? stop() : void play(false))}
          title="Play the current pattern as a loop (Space)"
        >
          <Play size={18} fill="currentColor" />
          <span>LOOP</span>
          <i className="key-led" />
        </button>
        <button
          className={`transport-key song-key ${playing && songMode ? 'running' : ''}`}
          aria-label={playing && songMode ? 'Stop song' : 'Play song'}
          disabled={!ready}
          onClick={() => (playing && songMode ? stop() : void play(true))}
          title="Play the whole arrangement from the playhead (Enter)"
        >
          <Play size={18} fill="currentColor" />
          <span>SONG</span>
          <i className="key-led" />
        </button>
        <button
          className={`transport-key rec-key ${recording ? 'recording' : ''}`}
          aria-label="Record pads into pattern"
          title="Record pad hits, keys and audio (R)"
          disabled={!ready}
          aria-pressed={recording}
          onClick={toggleRecord}
        >
          <Circle size={16} fill={recording ? 'currentColor' : 'none'} />
          <span>REC</span>
          <i className="key-led" />
        </button>
      </div>
      <div className="lcd-cluster">
        <div className="position lcd" title={songMode ? 'Song position' : 'Pattern position'}>
          <strong>
            {String(Math.max(bar, playing && beat < 0 ? bar : 1)).padStart(2, '0')}
            <span>:</span>
            {String(beatInBar).padStart(2, '0')}
            <span>:</span>
            {String(sixteenth).padStart(2, '0')}
          </strong>
          <small>{status}</small>
        </div>
        <div className="tempo lcd">
          <i className={`beat-led ${ledOn ? 'on' : ''} ${downbeat ? 'down' : ''}`} aria-hidden="true" />
          <button className="nudge" aria-label="Slower" onClick={() => nudge(-1)} title="Tempo down (hold Shift for 5)">
            <Minus size={11} />
          </button>
          <label>
            <input
              aria-label="BPM"
              type="number"
              min="40"
              max="240"
              value={project.bpm}
              onChange={event => setTempo(Number(event.target.value))}
            />
            <span>BPM</span>
          </label>
          <button className="nudge" aria-label="Faster" onClick={() => nudge(1)} title="Tempo up">
            <Plus size={11} />
          </button>
          <button
            className={`tap ${tapped ? 'lit' : ''}`}
            onClick={tap}
            title="Tap this button in time to set the tempo"
          >
            TAP
          </button>
        </div>
        <label className="time-signature lcd">
          <select
            aria-label="Time signature"
            value={project.timeSignature.beats}
            onChange={event => setTimeSignature(Number(event.target.value))}
          >
            {[2, 3, 4, 5, 6, 7].map(beats => (
              <option key={beats} value={beats}>
                {beats}/4
              </option>
            ))}
          </select>
        </label>
        <label className="swing lcd">
          Swing <output>{Math.round(project.swing * 100)}%</output>
          <input
            aria-label="Swing"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={project.swing}
            onChange={event => setSwing(Number(event.target.value))}
          />
        </label>
      </div>
      <button
        className={`transport-more ${expanded ? 'on' : ''}`}
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        aria-label={expanded ? 'Fewer transport controls' : 'More transport controls'}
      >
        <ChevronUp size={14} />
        {expanded ? 'Less' : 'More'}
      </button>
      <KeyPicker />
      <div className="transport-toggles">
        <button
          className={`toggle ${project.metronome ? 'on' : ''}`}
          aria-pressed={project.metronome}
          onClick={toggleMetronome}
          title="Metronome (M)"
        >
          <Timer size={13} />
          Click
        </button>
        <label className="count-in" title="Count-in bars before recording">
          <select
            aria-label="Count-in bars"
            value={project.countInBars}
            onChange={event =>
              edit('Count-in', draft => {
                draft.countInBars = Number(event.target.value)
              })
            }
          >
            {[0, 1, 2].map(bars => (
              <option key={bars} value={bars}>
                {bars ? `${bars} bar${bars > 1 ? 's' : ''} in` : 'No count-in'}
              </option>
            ))}
          </select>
        </label>
        <button
          className={`toggle ${project.loop.enabled ? 'on' : ''}`}
          aria-pressed={project.loop.enabled}
          onClick={() => setLoopRegion({ enabled: !project.loop.enabled })}
          title="Loop region"
        >
          <Repeat size={13} />
          Loop
        </button>
        <button
          className={`toggle ${inputArmed ? 'on armed' : ''}`}
          aria-pressed={inputArmed}
          disabled={!ready || track?.kind !== 'audio'}
          onClick={() => void armInput(!inputArmed)}
          title={
            track?.kind === 'audio'
              ? 'Arm microphone input on the selected audio track'
              : 'Select an audio track to arm input'
          }
        >
          <Mic size={13} />
          {inputArmed ? 'Armed' : 'Arm'}
        </button>
        <button
          className={`toggle ${midiStatus === 'ready' ? 'on' : ''}`}
          aria-pressed={midiStatus === 'ready'}
          onClick={() => void enableMidi()}
          title={
            midiStatus === 'ready'
              ? midiInputs.map(input => input.name).join(', ') || 'No MIDI devices connected'
              : midiStatus === 'unsupported'
                ? 'Web MIDI is not supported in this browser'
                : 'Enable MIDI input'
          }
        >
          <Music4 size={13} />
          {midiStatus === 'ready' ? `MIDI ${midiInputs.length}` : 'MIDI'}
        </button>
      </div>
      <div className="master-meter">
        <span>
          MASTER{' '}
          <small>
            -60 <span>0 dB</span>
          </small>
        </span>
        <canvas ref={meter} width="140" height="14" aria-label="Live master level" />
        <span
          className="lufs"
          ref={lufs}
          title="Short-term loudness (K-weighted). Streaming services normalise to about -14 LUFS."
        >
          -inf LUFS
        </span>
        <input
          aria-label="Master volume"
          type="range"
          min="0"
          max="1.2"
          step="0.01"
          value={project.masterVolume}
          onChange={event =>
            edit(
              'Master volume',
              draft => {
                draft.masterVolume = Number(event.target.value)
              },
              'master',
            )
          }
        />
      </div>
      <div className="engine-status">
        <i className={playing ? 'live' : ''} />
        {playing ? 'AUDIO RUNNING' : 'ENGINE READY'}
        <small>{clockKind === 'worklet' ? 'WORKLET CLOCK' : 'WEB AUDIO / LOCAL'}</small>
      </div>
    </div>
  )
}
