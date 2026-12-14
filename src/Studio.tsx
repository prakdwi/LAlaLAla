import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  GraduationCap,
  FlaskConical,
  AudioLines,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileJson,
  FolderOpen,
  Grid2X2,
  Headphones,
  Keyboard,
  Layers,
  LayoutTemplate,
  HardDriveDownload,
  Sparkles,
  SlidersHorizontal,
  Sparkle,
  TriangleAlert,
  Mic,
  Music2,
  Package,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  Upload,
  Vibrate,
  Volume2,
  Waves,
  X,
  Zap,
} from 'lucide-react'
import { PadGrid } from './components/PadGrid'
import { WaveformEditor } from './components/WaveformEditor'
import { StepSequencer } from './components/StepSequencer'
import { Mixer } from './components/Mixer'
import { Transport } from './components/Transport'
import { EffectRack } from './components/EffectRack'
import { Timeline } from './components/Timeline'
import { JamPanel } from './components/JamPanel'
import { SoundLab } from './components/SoundLab'
import { Tutorials } from './components/Tutorials'
import { LibraryPanel } from './components/LibraryPanel'
import { PianoRoll } from './components/PianoRoll'
import { AudioClipEditor } from './components/AudioClipEditor'
import { AutomationEditor } from './components/AutomationEditor'
import { SynthPanel } from './components/SynthPanel'
import { KeyboardPiano } from './components/KeyboardPiano'
import { IconButton } from './components/Controls'
import { notify, reportError, SCREENS, setScreen, useStudio, type EditorKind, type Screen } from './state/store'
import {
  addClip,
  addTrack,
  armInput,
  deleteClip,
  padKeys,
  play,
  seek,
  selectTrack,
  setLoopRegion,
  stop,
  toggleMetronome,
  toggleRecord,
} from './state/actions'
import { feel, haptic, installFeel, setFeel, watchFeel } from './ui/feel'
import { hitPad, stopRepeat } from './state/mpc'
import { keyOff, keyOn, releaseKeys } from './state/performance'
import { markBackedUp, snoozeBackup, watchBackup } from './state/backup'
import { Coach, StarterPicker } from './components/Welcome'
import { welcomeSeen } from './state/welcome'
import { BROWSER_LABEL, support } from './support'
import { keyName } from './state/scale'
import {
  createProject,
  deleteProject,
  duplicateProject,
  importProject,
  initializeSession,
  openProject,
  watchPersistence,
} from './db/persistence'
import { engine } from './audio/engine'
import { download } from './audio/wav'
import { PIANO_KEYS } from './audio/midi'
import { wavToMp3 } from './export/mp3'
import { exportBundle, readBundle } from './export/bundle'
import { zipSync, strToU8 } from 'fflate'
import type { TrackKind } from './state/types'
import { BASE } from './routes'
import './studio.css'
import './hardware.css'
import './daw.css'
import './device.css'

const KIND_ICON: Record<TrackKind, typeof AudioLines> = {
  drums: AudioLines,
  keys: Music2,
  synth: Waves,
  audio: Mic,
  bus: Layers,
}
const KIND_NAME: Record<TrackKind, string> = {
  drums: 'Drum sampler',
  keys: 'Pitched sampler',
  synth: 'Synthesizer',
  audio: 'Audio track',
  bus: 'Bus (group / send)',
}
const KIND_BLURB: Record<TrackKind, string> = {
  drums: '16 pads, one sample chopped across them',
  keys: 'one sample played on the keyboard',
  synth: 'two oscillators, filter, presets',
  audio: 'record a microphone or line-in',
  bus: 'group tracks or share a reverb',
}
const SCREEN_INFO: Record<Screen, { label: string; icon: typeof Grid2X2; blurb: string }> = {
  play: { label: 'Play', icon: Grid2X2, blurb: 'pads, keys and the grid' },
  sound: { label: 'Sound', icon: Waves, blurb: 'shape the selected sound' },
  song: { label: 'Song', icon: LayoutTemplate, blurb: 'arrange loops into a track' },
  mix: { label: 'Mix', icon: SlidersHorizontal, blurb: 'levels, pan and effects' },
}

/** one plain sentence per screen, read off the help LCD */
function screenHint(screen: Screen, kind: TrackKind, hasClip: boolean) {
  switch (screen) {
    case 'play':
      if (kind === 'drums')
        return 'Tap the pads (keys 1-4 Q-R A-F Z-V). Click a square in the grid to place a hit; right-click it for how hard. Space plays the loop.'
      if (kind === 'keys' || kind === 'synth')
        return hasClip
          ? 'Click in the piano roll to add notes, drag to move them. In key keeps every note in tune. Space plays.'
          : 'Play the keys (A-L, W-P; Z and X change octave). Press New MIDI clip to write notes, or let the grid trigger the root note.'
      if (kind === 'audio')
        return 'Arm the microphone, press REC, then SONG. The recording lands as a clip you can trim.'
      return 'A bus collects other tracks. Send them here from the Mix screen and put a shared reverb on it.'
    case 'sound':
      return kind === 'synth'
        ? 'Pick a preset, then drag the knobs up or down to shape it. Add an effect at the bottom.'
        : kind === 'drums' || kind === 'keys'
          ? 'Pick a pad, trim its slice in the waveform, drag the knobs. Load a file or chop a new sample.'
          : 'Effects for this track live here. Add one, then drag its knobs.'
    case 'song':
      return 'Double-click a lane to drop the pattern, or press Build song for a whole structure. Drag clips to move, drag their right edge to resize. Click the ruler to jump.'
    case 'mix':
      return 'Balance the tracks with the faders. M mutes, S solos. Assist does common mixing moves in one click.'
  }
}

function useFeel() {
  const [, bump] = useState(0)
  useEffect(() => {
    const unwatch = watchFeel(() => bump(value => value + 1))
    return () => {
      unwatch()
    }
  }, [])
  return feel
}

function Studio({ view, navigate }: { view: 'studio' | 'jam' | 'lab' | 'learn'; navigate: (path: string) => void }) {
  const jamMode = view === 'jam'
  const learnMode = view === 'learn'
  const labMode = view === 'lab' || learnMode
  const state = useStudio()
  const [exporting, setExporting] = useState('')
  const [exportMenu, setExportMenu] = useState(false)
  const [projectMenu, setProjectMenu] = useState(false)
  const [starter, setStarter] = useState<'welcome' | 'picker' | ''>(() => (welcomeSeen() ? '' : 'welcome'))
  const [supportNote, setSupportNote] = useState(support.missing.length > 0 && support.browser !== 'chromium')
  const [feelMenu, setFeelMenu] = useState(false)
  const [addMenu, setAddMenu] = useState(false)
  const [booted, setBooted] = useState(false)
  const importInput = useRef<HTMLInputElement>(null)
  const heldKeys = useRef(new Set<string>())
  const prefs = useFeel()

  useEffect(() => {
    void initializeSession()
    const unwatch = watchPersistence()
    const unwatchBackup = watchBackup()
    const uninstallFeel = installFeel()
    const bootTimer = setTimeout(() => setBooted(true), 1500)
    let frame = 0
    const animate = () => {
      const now = performance.now()
      const current = useStudio.getState()
      const flashes = Object.fromEntries(Object.entries(current.flashes).filter(([, until]) => until > now))
      const noteFlashes = Object.fromEntries(Object.entries(current.noteFlashes).filter(([, until]) => until > now))
      let changed =
        Object.keys(flashes).length !== Object.keys(current.flashes).length ||
        Object.keys(noteFlashes).length !== Object.keys(current.noteFlashes).length
      let playhead = current.playhead
      let patternId = current.patternId
      for (const event of engine.consumeEvents()) {
        if (event.padId) flashes[event.padId] = now + 110
        if (event.trackId && event.pitch !== undefined) noteFlashes[`${event.trackId}:${event.pitch}`] = now + 140
        if (event.patternId !== undefined && event.localStep !== undefined) {
          if (
            current.songMode &&
            !current.project.clips.some(
              clip =>
                clip.kind === 'pattern' &&
                clip.patternId === current.patternId &&
                Math.abs(clip.start * 4 - (event.step ?? 0)) < 1e9,
            )
          )
            patternId = event.patternId
          if (event.patternId === patternId) playhead = event.localStep
        }
        changed = true
      }
      const positionBeats = engine.playing ? engine.positionBeats() : -1
      const positionChanged = Math.abs(positionBeats - current.positionBeats) > 0.01
      if (changed || positionChanged || current.playing !== engine.playing) {
        useStudio.setState({
          flashes,
          noteFlashes,
          playhead: engine.playing ? playhead : -1,
          positionBeats: engine.playing ? positionBeats : current.playing ? -1 : current.positionBeats,
          playing: engine.playing,
          patternId,
        })
      }
      frame = requestAnimationFrame(animate)
    }
    animate()

    const keydown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return
      const current = useStudio.getState()
      const key = event.key.toLowerCase()
      if ((event.ctrlKey || event.metaKey) && key === 'z') {
        event.preventDefault()
        stop()
        if (event.shiftKey) current.redo()
        else current.undo()
        return
      }
      if (event.ctrlKey || event.metaKey || event.altKey || !current.ready) return
      if (event.key === '?' || (event.shiftKey && event.key === '/')) {
        event.preventDefault()
        useStudio.setState({ showShortcuts: !current.showShortcuts })
        return
      }
      if (event.key === 'Escape') {
        useStudio.setState({ showShortcuts: false, selectedClipId: '', drawer: false })
        return
      }
      if (event.shiftKey && /^Digit[1-4]$/.test(event.code)) {
        event.preventDefault()
        setScreen(SCREENS[Number(event.code.slice(5)) - 1])
        haptic('press')
        return
      }
      if (event.repeat) return
      if (event.code === 'Space') {
        event.preventDefault()
        if (engine.playing) stop()
        else void play(event.shiftKey ? true : current.songMode)
        return
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        if (engine.playing) stop()
        void play(true)
        return
      }
      if (event.key === 'Home') {
        seek(0)
        return
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (current.selectedClipId) deleteClip(current.selectedClipId)
        return
      }
      const track = current.project.tracks.find(item => item.id === current.selectedTrackId)
      if (!track) return
      if (track.kind === 'drums') {
        const index = padKeys.indexOf(key)
        if (index >= 0) {
          event.preventDefault()
          void hitPad(track, index, 1)
          return
        }
      } else if (track.kind === 'keys' || track.kind === 'synth') {
        if (key in PIANO_KEYS) {
          event.preventDefault()
          const pitch = current.keyboardOctave * 12 + 12 + PIANO_KEYS[key]
          heldKeys.current.add(key)
          void keyOn(track, pitch, 0.9)
          return
        }
        if (key === 'z' || key === 'x') {
          useStudio.setState({
            keyboardOctave: Math.max(0, Math.min(7, current.keyboardOctave + (key === 'z' ? -1 : 1))),
          })
          return
        }
      }
      if (key === 'l') setLoopRegion({ enabled: !current.project.loop.enabled })
      else if (key === 'm') toggleMetronome()
      else if (key === 'r') toggleRecord()
      else if (key === '+' || key === '=') useStudio.setState({ zoom: Math.min(160, current.zoom * 1.5) })
      else if (key === '-') useStudio.setState({ zoom: Math.max(6, current.zoom / 1.5) })
    }
    const keyup = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (padKeys.includes(key)) stopRepeat()
      if (!heldKeys.current.has(key)) return
      heldKeys.current.delete(key)
      const current = useStudio.getState()
      const track = current.project.tracks.find(item => item.id === current.selectedTrackId)
      if (track) keyOff(track, current.keyboardOctave * 12 + 12 + PIANO_KEYS[key])
    }
    const blur = () => {
      heldKeys.current.clear()
      releaseKeys()
      engine.releaseAll()
    }
    window.addEventListener('keydown', keydown)
    window.addEventListener('keyup', keyup)
    window.addEventListener('blur', blur)
    return () => {
      unwatch()
      unwatchBackup()
      uninstallFeel()
      clearTimeout(bootTimer)
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
      window.removeEventListener('blur', blur)
      engine.stop()
    }
  }, [])

  useEffect(() => {
    if (!state.ready) return
    engine.sync(state.project)
    const track = state.project.tracks.find(item => item.id === state.selectedTrackId)
    if (!track) selectTrack(state.project.tracks[0])
    else if (track.pads.length && !track.pads.some(pad => pad.id === state.selectedPadId))
      useStudio.setState({ selectedPadId: track.pads[0].id })
    if (!state.project.patterns.some(pattern => pattern.id === state.patternId))
      useStudio.setState({ patternId: state.project.patterns[0].id })
    if (state.selectedClipId && !state.project.clips.some(clip => clip.id === state.selectedClipId))
      useStudio.setState({ selectedClipId: '' })
    if (!state.project.lanes.some(lane => lane.id === state.selectedLaneId))
      useStudio.setState({ selectedLaneId: state.project.lanes[0].id })
  }, [
    state.project,
    state.ready,
    state.selectedTrackId,
    state.selectedPadId,
    state.patternId,
    state.selectedClipId,
    state.selectedLaneId,
  ])

  const runExport = async (label: string, job: () => Promise<void>) => {
    setExporting(label)
    setExportMenu(false)
    try {
      await job()
    } catch (error) {
      reportError(error)
    } finally {
      setExporting('')
    }
  }
  const name = state.project.name || 'La La La La'
  const exportWav = () =>
    runExport('Rendering WAV', async () => download(await engine.render(state.project), `${name}.wav`))
  const exportMp3 = () =>
    runExport('Encoding MP3', async () => {
      const wav = await engine.render(state.project)
      download(
        await wavToMp3(wav, 192, fraction => setExporting(`Encoding MP3 ${Math.round(fraction * 100)}%`)),
        `${name}.mp3`,
      )
    })
  const exportStems = () =>
    runExport('Rendering stems', async () => {
      const stems = await engine.renderStems(state.project, (done, total) =>
        setExporting(`Rendering stems ${done}/${total}`),
      )
      const files: Record<string, Uint8Array> = {}
      for (const stem of stems)
        files[`${stem.name.replace(/[^\w\- ]+/g, '_')}.wav`] = new Uint8Array(await stem.blob.arrayBuffer())
      files['README.txt'] = strToU8(`Stems rendered from "${name}" at ${state.project.bpm} BPM.`)
      download(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' }), `${name} stems.zip`)
    })
  const exportBundleZip = () =>
    runExport('Packing project', async () => {
      download(await exportBundle(state.project, engine.blobs), `${name}.lalala.zip`)
      markBackedUp()
    })
  const exportJson = () => {
    download(new Blob([JSON.stringify(state.project, null, 2)], { type: 'application/json' }), `${name}.json`)
    setExportMenu(false)
  }
  const importFile = async (file?: File) => {
    if (!file) return
    try {
      if (file.name.endsWith('.zip')) {
        const bundle = await readBundle(file)
        await importProject(bundle.json, bundle.audio)
      } else await importProject(await file.text())
    } catch (error) {
      reportError(error instanceof SyntaxError ? 'That file is not valid project JSON.' : error)
    } finally {
      if (importInput.current) importInput.current.value = ''
    }
  }

  const track = state.project.tracks.find(item => item.id === state.selectedTrackId) ?? state.project.tracks[0]
  const clip = state.project.clips.find(item => item.id === state.selectedClipId)
  const editor: EditorKind =
    state.editor !== 'auto'
      ? state.editor
      : clip?.kind === 'midi'
        ? 'piano'
        : clip?.kind === 'audio'
          ? 'audio'
          : clip?.kind === 'automation'
            ? 'automation'
            : 'sequencer'
  const editors: { id: EditorKind; label: string; available: boolean }[] = [
    { id: 'sequencer', label: 'Step sequencer', available: true },
    { id: 'piano', label: 'Piano roll', available: clip?.kind === 'midi' },
    { id: 'audio', label: 'Audio clip', available: clip?.kind === 'audio' },
    { id: 'automation', label: 'Automation', available: clip?.kind === 'automation' },
  ]

  const screen = state.screen
  const Icon = KIND_ICON[track.kind]
  const hint = screenHint(screen, track.kind, Boolean(clip && clip.kind === 'midi'))
  const editorBlock = (
    <>
      <div className="editor-tabs" role="tablist">
        {editors
          .filter(item => item.available)
          .map(item => (
            <button
              key={item.id}
              role="tab"
              aria-selected={editor === item.id}
              className={editor === item.id ? 'selected' : ''}
              onClick={() => useStudio.setState({ editor: item.id })}
            >
              {item.label}
            </button>
          ))}
        {clip?.kind === 'pattern' && <span className="eyebrow">Editing pattern clip "{clip.name}"</span>}
        {!clip && track.kind !== 'drums' && track.kind !== 'bus' && (
          <button
            className="add-clip"
            onClick={() =>
              addClip(
                track.kind === 'audio' ? 'pattern' : 'midi',
                state.selectedLaneId,
                Math.max(0, state.positionBeats),
                { trackId: track.id },
              )
            }
            disabled={track.kind === 'audio'}
          >
            <Plus size={13} />
            {track.kind === 'audio' ? 'Arm input and record to add audio' : `New MIDI clip for ${track.name}`}
          </button>
        )}
      </div>
      {editor === 'piano' && clip?.kind === 'midi' ? (
        <PianoRoll clip={clip} />
      ) : editor === 'audio' && clip?.kind === 'audio' ? (
        <AudioClipEditor clip={clip} />
      ) : editor === 'automation' && clip?.kind === 'automation' ? (
        <AutomationEditor clip={clip} />
      ) : (
        <StepSequencer />
      )}
    </>
  )
  const audioPanel = (
    <section className="pads-section audio-track-panel" aria-label="Audio track">
      <div className="section-heading">
        <h2>
          <Mic size={15} />
          Audio track
        </h2>
        <span className="tag">{state.inputArmed ? 'ARMED' : 'IDLE'}</span>
      </div>
      <div className="audio-track-body">
        <p>
          Arm the input, press REC, then SONG. A count-in runs if one is set. Recording stops with the transport and
          lands as a clip on this track.
        </p>
        <div className="inline-actions">
          <button
            className={`toggle ${state.inputArmed ? 'on armed' : ''}`}
            onClick={() => void armInput(!state.inputArmed)}
          >
            <Mic size={13} />
            {state.inputArmed ? 'Disarm input' : 'Arm microphone'}
          </button>
          {state.inputDevices.length > 1 && (
            <select
              aria-label="Input device"
              value={state.inputDeviceId}
              onChange={event => {
                useStudio.setState({ inputDeviceId: event.target.value })
                if (state.inputArmed) void armInput(true)
              }}
            >
              {state.inputDevices.map(device => (
                <option key={device.id} value={device.id}>
                  {device.label}
                </option>
              ))}
            </select>
          )}
        </div>
        <small>
          Clips on this track:{' '}
          {state.project.clips.filter(item => item.kind === 'audio' && item.trackId === track.id).length}
        </small>
      </div>
    </section>
  )
  const busPanel = (
    <section className="pads-section audio-track-panel" aria-label="Bus track">
      <div className="section-heading">
        <h2>
          <Layers size={15} />
          Bus
        </h2>
        <span className="tag">GROUP / SEND</span>
      </div>
      <div className="audio-track-body">
        <p>
          Other tracks can route their output here or send a copy of their signal. Put shared reverb, delay, or group
          compression in this bus's effect rack.
        </p>
        <small>
          Feeding tracks:{' '}
          {state.project.tracks
            .filter(
              item =>
                item.outputBusId === track.id || item.sends.some(send => send.busId === track.id && send.level > 0),
            )
            .map(item => item.name)
            .join(', ') || 'none yet'}
        </small>
      </div>
    </section>
  )
  const surface =
    track.kind === 'drums' ? (
      <PadGrid />
    ) : track.kind === 'keys' || track.kind === 'synth' ? (
      <KeyboardPiano track={track} />
    ) : track.kind === 'audio' ? (
      audioPanel
    ) : (
      busPanel
    )
  const selectedPad = track.pads.find(pad => pad.id === state.selectedPadId)
  let screenBody: ReactNode
  // the Jam room has its own pads and keys above the screens
  const jamOwnsSurface = jamMode && (track.kind === 'drums' || track.kind === 'keys')
  if (screen === 'play')
    screenBody = (
      <>
        {editorBlock}
        {jamOwnsSurface ? null : (
          <div className="play-layout">
            {surface}
            {!jamMode && (
              <aside className="now-card lcd" aria-label="Selected sound">
                <span className="eyebrow">
                  NOW <b>/</b> {String(state.project.tracks.indexOf(track) + 1).padStart(2, '0')}
                </span>
                <strong>
                  <Icon size={15} /> {track.name}
                </strong>
                <small>
                  {track.kind === 'drums' && selectedPad
                    ? `Pad ${track.pads.indexOf(selectedPad) + 1}: ${selectedPad.name || 'slice'}`
                    : KIND_NAME[track.kind]}
                </small>
                <div className="now-actions">
                  <button onClick={() => setScreen('sound')}>
                    <Waves size={13} />
                    Edit this sound
                  </button>
                  <button onClick={() => setScreen('song')}>
                    <LayoutTemplate size={13} />
                    Arrange the song
                  </button>
                </div>
              </aside>
            )}
          </div>
        )}
      </>
    )
  else if (screen === 'sound')
    screenBody = (
      <>
        {track.kind === 'drums' ? (
          <div className={`sampler-layout ${jamOwnsSurface ? 'single' : ''}`}>
            {jamOwnsSurface ? null : <PadGrid />}
            <WaveformEditor key={track.sampleBufferId + track.id} />
          </div>
        ) : track.kind === 'keys' || track.kind === 'synth' ? (
          // the editor wants the full width; the keyboard sits under it, full width too
          <>
            <div className="sampler-layout single">
              {track.kind === 'keys' ? (
                <WaveformEditor key={track.sampleBufferId + track.id} />
              ) : (
                <SynthPanel track={track} />
              )}
            </div>
            {!jamOwnsSurface && (
              <div className="sound-keyboard">
                <KeyboardPiano track={track} />
              </div>
            )}
          </>
        ) : (
          <div className="sampler-layout">
            {surface}
            <EffectRack />
          </div>
        )}
        {(track.kind === 'drums' || track.kind === 'keys' || track.kind === 'synth') && <EffectRack />}
      </>
    )
  else if (screen === 'song')
    screenBody = (
      <>
        <Timeline />
        {editorBlock}
      </>
    )
  else
    screenBody = (
      <div className="bottom-layout">
        <div className="arrangement-column">
          <EffectRack />
        </div>
        <Mixer />
      </div>
    )

  return (
    <div className={`app-shell device ${booted ? 'booted' : 'booting'} ${state.drawer ? 'drawer-open' : ''}`}>
      <header className="app-header">
        <a
          className="brand"
          href={`${BASE}/`}
          onClick={event => {
            event.preventDefault()
            navigate('/')
          }}
        >
          <span className="brand-mark">
            <AudioLines size={23} />
          </span>
          La La La La<span className="beta">{learnMode ? 'LEARN' : labMode ? 'LAB' : jamMode ? 'JAM' : 'STUDIO'}</span>
        </a>
        <nav className="nav-rocker">
          <a
            href={`${BASE}/`}
            className={view === 'studio' ? 'active' : ''}
            onClick={event => {
              event.preventDefault()
              navigate('/')
            }}
          >
            <Layers size={14} />
            Studio
          </a>
          <a
            href={`${BASE}/jam`}
            className={jamMode ? 'active' : ''}
            onClick={event => {
              event.preventDefault()
              navigate('/jam')
            }}
          >
            <Headphones size={14} />
            Jam
          </a>
          <a
            href={`${BASE}/lab`}
            className={view === 'lab' ? 'active' : ''}
            onClick={event => {
              event.preventDefault()
              navigate('/lab')
            }}
          >
            <FlaskConical size={14} />
            Sound Lab
          </a>
          <a
            href={`${BASE}/learn`}
            className={learnMode ? 'active' : ''}
            onClick={event => {
              event.preventDefault()
              navigate('/learn')
            }}
          >
            <GraduationCap size={14} />
            Tutorials
          </a>
        </nav>
        <div className="header-right">
          <div className="export-container">
            <button
              className="shortcut-button feel-button"
              onClick={() => setFeelMenu(!feelMenu)}
              aria-expanded={feelMenu}
              title="Feel: vibration, click sounds and animations"
            >
              <Vibrate size={13} />
              Feel
            </button>
            {feelMenu && (
              <div className="export-menu feel-menu" role="menu" aria-label="Feel settings">
                <button
                  role="menuitemcheckbox"
                  aria-checked={prefs.vibrate}
                  onClick={() => setFeel({ vibrate: !prefs.vibrate })}
                >
                  <Vibrate size={14} />
                  Vibration
                  <i className={`menu-led ${prefs.vibrate ? 'on' : ''}`} />
                </button>
                <button
                  role="menuitemcheckbox"
                  aria-checked={prefs.clicks}
                  onClick={() => setFeel({ clicks: !prefs.clicks })}
                >
                  <Volume2 size={14} />
                  Click sounds
                  <i className={`menu-led ${prefs.clicks ? 'on' : ''}`} />
                </button>
                <button
                  role="menuitemcheckbox"
                  aria-checked={prefs.motion}
                  onClick={() => setFeel({ motion: !prefs.motion })}
                >
                  <Zap size={14} />
                  Animations
                  <i className={`menu-led ${prefs.motion ? 'on' : ''}`} />
                </button>
                <small>
                  Vibration works on phones and some laptops. Clicks come from the device, never your export.
                </small>
              </div>
            )}
          </div>
          <button
            className="shortcut-button"
            onClick={() => useStudio.setState({ showShortcuts: true })}
            title="Keyboard shortcuts (?)"
          >
            <Keyboard size={13} />
            Keys
          </button>
          {supportNote && (
            <button
              className="support-badge"
              title={`Tested on Chrome and Edge. On ${BROWSER_LABEL[support.browser]} you lose: ${support.missing.join('; ')}.`}
              onClick={() => setSupportNote(false)}
              aria-label="Browser support note"
            >
              <TriangleAlert size={12} />
              {BROWSER_LABEL[support.browser].toUpperCase()}: LIMITED
            </button>
          )}
          <span
            className="local-badge session-badge"
            data-sync="local"
            title="Projects are stored in this browser only. Export a bundle to keep a copy or move it."
          >
            <i />
            LOCAL ONLY
          </span>
          <span className="power-led" title="Power">
            <i />
            PWR
          </span>
        </div>
      </header>
      <div className="workspace">
        <aside className="sidebar files-rail" aria-label="Files">
          <div className="workspace-label">
            FILES
            <div className="export-container">
              <IconButton title="Project actions" onClick={() => setProjectMenu(!projectMenu)}>
                <FolderOpen size={14} />
              </IconButton>
              {projectMenu && (
                <div className="export-menu project-menu" role="menu">
                  <button
                    role="menuitem"
                    onClick={() => {
                      setProjectMenu(false)
                      void createProject()
                    }}
                  >
                    <Plus size={14} />
                    New project
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => {
                      setProjectMenu(false)
                      setStarter('picker')
                    }}
                  >
                    <Sparkles size={14} />
                    New from a starter
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => {
                      setProjectMenu(false)
                      void duplicateProject()
                    }}
                  >
                    <Copy size={14} />
                    Duplicate project
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => {
                      setProjectMenu(false)
                      importInput.current?.click()
                    }}
                  >
                    <Upload size={14} />
                    Import JSON / ZIP
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => {
                      setProjectMenu(false)
                      if (confirm(`Delete "${state.project.name}"? This cannot be undone.`))
                        void deleteProject(state.project.id)
                    }}
                  >
                    <Trash2 size={14} />
                    Delete project
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="project-label">
            <span className="project-art">
              <Music2 size={23} />
            </span>
            <strong>
              {state.project.name}
              <small>STUDIO PROJECT</small>
            </strong>
          </div>
          {state.projects.length > 1 && (
            <>
              <div className="library-heading">
                PROJECTS <span>{String(state.projects.length).padStart(2, '0')}</span>
              </div>
              <div className="project-library">
                {state.projects.map(item => (
                  <button
                    key={item.id}
                    className={item.id === state.project.id ? 'active' : ''}
                    onClick={() => item.id !== state.project.id && void openProject(item.id)}
                  >
                    <span>
                      {item.name}
                      <small>
                        {item.bpm} BPM / {item.trackCount} tracks
                      </small>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
          <LibraryPanel onOpenLab={() => navigate('/lab')} />
          <div className="library-heading">
            PATTERNS <span>{String(state.project.patterns.length).padStart(2, '0')}</span>
          </div>
          <div className="pattern-library">
            {state.project.patterns.map(pattern => (
              <button
                key={pattern.id}
                className={state.patternId === pattern.id ? 'active' : ''}
                onClick={() => {
                  if (state.songMode) stop()
                  useStudio.setState({ patternId: pattern.id, editor: 'auto', selectedClipId: '' })
                }}
                onDoubleClick={() =>
                  addClip('pattern', state.selectedLaneId, Math.max(0, state.positionBeats), { patternId: pattern.id })
                }
                title="Double-click to add to the arrangement at the playhead"
              >
                <Layers size={14} />
                {pattern.name}
                <span>
                  {pattern.bars} bar{pattern.bars > 1 ? 's' : ''}
                </span>
              </button>
            ))}
          </div>
          <div className="sidebar-footer">
            <div>
              <span className="local-dot" />
              ALL SYSTEMS LOCAL
            </div>
            <span>La La La La / Studio 03</span>
          </div>
        </aside>
        {state.drawer && <div className="drawer-scrim" onClick={() => useStudio.setState({ drawer: false })} />}
        <main>
          <div className="project-toolbar">
            <div className="main-lcd lcd" aria-live="polite">
              <div className="lcd-boot" aria-hidden="true">
                <span>LA LA LA LA</span>
                <span>STUDIO 03 / WEB AUDIO</span>
                <span>LOADING SESSION ...</span>
                <span>READY</span>
              </div>
              <div className="lcd-live">
                <div className="eyebrow">
                  {jamMode ? 'JAM ROOM' : labMode ? 'SOUND LAB' : 'STUDIO'} <span>/</span> {state.projects.length}{' '}
                  PROJECT
                  {state.projects.length === 1 ? '' : 'S'} <span>/</span> {keyName(state.project.key).toUpperCase()}{' '}
                  <span>/</span> {state.project.bpm} BPM
                </div>
                <input
                  className="project-name"
                  aria-label="Project name"
                  value={state.project.name}
                  maxLength={60}
                  onChange={event =>
                    state.edit(
                      'Rename project',
                      draft => {
                        draft.name = event.target.value
                      },
                      'name',
                    )
                  }
                />
                <span className="save-status">
                  <Check size={12} />
                  {state.saveStatus}
                </span>
              </div>
            </div>
            <div className="project-actions">
              <button
                className="drawer-button"
                onClick={() => useStudio.setState({ drawer: !state.drawer })}
                aria-expanded={state.drawer}
                title="Projects, library and patterns"
              >
                <FolderOpen size={15} />
                Files
              </button>
              <IconButton
                title="Undo"
                disabled={!state.past.length}
                onClick={() => {
                  state.undo()
                }}
              >
                <Undo2 size={17} />
              </IconButton>
              <IconButton
                title="Redo"
                disabled={!state.future.length}
                onClick={() => {
                  state.redo()
                }}
              >
                <Redo2 size={17} />
              </IconButton>
              <input
                ref={importInput}
                type="file"
                accept=".json,.zip,application/json,application/zip"
                hidden
                aria-label="Import project file"
                onChange={event => void importFile(event.target.files?.[0])}
              />
              <button className="import-button" disabled={!state.ready} onClick={() => importInput.current?.click()}>
                <Upload size={15} />
                Import
              </button>
              <div className="export-container">
                <button
                  className="export-button"
                  disabled={!state.ready || Boolean(exporting)}
                  onClick={() => setExportMenu(!exportMenu)}
                  aria-expanded={exportMenu}
                >
                  <Download size={15} />
                  {exporting || 'Export'}
                  <ChevronDown size={13} />
                </button>
                {exportMenu && (
                  <div className="export-menu" role="menu">
                    <button role="menuitem" onClick={() => void exportMp3()}>
                      <Download size={15} />
                      <span>
                        Render song as MP3 <small>share it anywhere</small>
                      </span>
                    </button>
                    <button role="menuitem" onClick={() => void exportWav()}>
                      <Download size={15} />
                      <span>
                        Render song as WAV <small>best quality</small>
                      </span>
                    </button>
                    <button role="menuitem" onClick={() => void exportStems()}>
                      <Layers size={15} />
                      <span>
                        Export stems (ZIP of WAVs) <small>one file per track</small>
                      </span>
                    </button>
                    <button role="menuitem" onClick={() => void exportBundleZip()}>
                      <Package size={15} />
                      <span>
                        Export project bundle (ZIP with audio) <small>a full backup</small>
                      </span>
                    </button>
                    <button role="menuitem" onClick={exportJson}>
                      <FileJson size={15} />
                      <span>
                        Export project JSON <small>settings only</small>
                      </span>
                    </button>
                    <small>JSON holds settings only; the bundle includes your samples and recordings.</small>
                  </div>
                )}
              </div>
            </div>
          </div>
          {state.error && (
            <div className="error-banner" role="alert">
              {state.error}
              <IconButton title="Dismiss error" onClick={() => useStudio.setState({ error: '' })}>
                <X size={15} />
              </IconButton>
            </div>
          )}
          {state.notice && (
            <div className="notice-toast" role="status">
              {state.notice}
            </div>
          )}
          {state.backupDue && state.ready && (
            <div className="backup-banner" role="status">
              <HardDriveDownload size={15} />
              <span>
                Your projects live only in this browser. You have made a lot of changes since the last backup: download
                a bundle so clearing site data or switching device does not lose them.
              </span>
              <button className="export-button" disabled={Boolean(exporting)} onClick={() => void exportBundleZip()}>
                <Download size={14} />
                Download backup
              </button>
              <button onClick={() => snoozeBackup()}>Later</button>
            </div>
          )}
          {view === 'lab' && state.ready && <SoundLab openJam={() => navigate('/jam')} />}
          {learnMode && state.ready && <Tutorials navigate={navigate} />}
          {jamMode && state.ready && <JamPanel openStudio={() => navigate('/')} />}
          {!labMode && (
            <>
              <div className="track-strip-wrap">
                <div className="track-library track-strip" role="group" aria-label="Tracks">
                  {state.project.tracks.map((item, index) => {
                    const TrackIcon = KIND_ICON[item.kind]
                    const buffer = engine.buffers.get(item.sampleBufferId)
                    return (
                      <button
                        className={state.selectedTrackId === item.id ? 'active' : ''}
                        onClick={() => selectTrack(item)}
                        key={item.id}
                        style={{ '--track-color': item.color } as React.CSSProperties}
                        title={`${KIND_NAME[item.kind]}: ${KIND_BLURB[item.kind]}`}
                      >
                        <i className="track-led" />
                        <b>{String(index + 1).padStart(2, '0')}</b>
                        <TrackIcon size={15} />
                        <span>
                          {item.name}
                          <small>
                            {item.kind === 'drums'
                              ? buffer
                                ? `${buffer.duration.toFixed(2)}s / 16 pads`
                                : 'Loading audio'
                              : item.kind === 'keys'
                                ? buffer
                                  ? `${buffer.duration.toFixed(2)}s sample`
                                  : 'Loading audio'
                                : item.kind.toUpperCase()}
                          </small>
                        </span>
                      </button>
                    )
                  })}
                </div>
                <div className="export-container">
                  <button className="add-track" onClick={() => setAddMenu(!addMenu)} aria-expanded={addMenu}>
                    <Plus size={14} />
                    Add track
                  </button>
                  {addMenu && (
                    <div className="export-menu add-menu" role="menu" aria-label="Track kinds">
                      {(['drums', 'keys', 'synth', 'audio', 'bus'] as TrackKind[]).map(kind => {
                        const KindIcon = KIND_ICON[kind]
                        return (
                          <button
                            key={kind}
                            role="menuitem"
                            onClick={() => {
                              addTrack(kind)
                              setAddMenu(false)
                              setScreen('play')
                            }}
                          >
                            <KindIcon size={14} />
                            <span>
                              {KIND_NAME[kind]} <small>{KIND_BLURB[kind]}</small>
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
              <nav className="mode-strip" aria-label="Screens">
                {SCREENS.map((id, index) => {
                  const info = SCREEN_INFO[id]
                  const ModeIcon = info.icon
                  return (
                    <button
                      key={id}
                      className={`mode-button ${screen === id ? 'lit' : ''}`}
                      aria-pressed={screen === id}
                      onClick={() => setScreen(id)}
                      title={`${info.label}: ${info.blurb} (Shift+${index + 1})`}
                    >
                      <i className="mode-led" />
                      <ModeIcon size={16} />
                      <span>
                        {info.label}
                        <small>{info.blurb}</small>
                      </span>
                    </button>
                  )
                })}
                <div className="help-lcd lcd" role="note">
                  <Sparkle size={12} />
                  <span key={screen + track.kind}>{hint}</span>
                </div>
              </nav>
              <div className="screen" key={screen} data-screen={screen}>
                {screenBody}
              </div>
              <div className="transport-dock">
                <Transport />
                <footer className="studio-footer">
                  <span>
                    <i />
                    {state.ready ? 'SESSION READY' : 'LOADING SESSION'}
                  </span>
                  <span>
                    {keyName(state.project.key).toUpperCase()} <b>/</b> {state.project.bpm} BPM
                  </span>
                  <span>
                    CLIENT-SIDE AUDIO <b>/</b> NO CLOUD
                  </span>
                  <span>LA LA LA LA v0.3</span>
                </footer>
              </div>
            </>
          )}
        </main>
      </div>
      {state.showShortcuts && <Shortcuts onClose={() => useStudio.setState({ showShortcuts: false })} />}
      {starter && state.ready && <StarterPicker mode={starter} onClose={() => setStarter('')} />}
      {!starter && view === 'studio' && <Coach navigate={navigate} onExport={() => setExportMenu(true)} />}
    </div>
  )
}

function Shortcuts({ onClose }: { onClose: () => void }) {
  const rows: [string, string][] = [
    ['Space', 'Play / stop (Shift+Space plays the song)'],
    ['Enter', 'Play song from the playhead'],
    ['R', 'Toggle record (count-in applies)'],
    ['L / M', 'Toggle loop region / metronome'],
    ['Home', 'Playhead to start'],
    ['1-4 Q-R A-F Z-V', 'Drum pads on the selected drum track'],
    ['A S D F G H J K L', 'White keys on keys / synth tracks'],
    ['W E T Y U O P', 'Black keys; Z / X shift octave'],
    ['Delete', 'Delete selected clip or note'],
    ['Ctrl/Cmd+Z, Shift+Z', 'Undo / redo'],
    ['+ / -', 'Zoom timeline'],
    ['Shift+1 2 3 4', 'Screens: Play, Sound, Song, Mix'],
    ['Shift+drag ruler', 'Set loop region'],
    ['Double-click lane', 'Add the current pattern as a clip'],
    ['Key / In key', 'Set the song key in the transport; In key snaps notes to it'],
    ['Chord', 'On the keyboard or piano roll: one key plays a chord'],
    ['?', 'This panel'],
  ]
  const terms: [string, string][] = [
    ['Pattern', 'A loop of 1 to 16 bars of steps and notes. The step sequencer edits the current one.'],
    ['Clip', 'A block on the timeline: a pattern, a MIDI clip, a recording or automation.'],
    ['Lane', 'A row of the timeline. Any clip can sit on any lane.'],
    ['Track', 'An instrument or channel: drums, keys, synth, audio or bus. Tracks live in the mixer.'],
    ['Kit', 'A drum track: one sample sliced across 16 pads.'],
    ['Take', 'A Jam-room recording. Add to song turns it into a pattern clip.'],
    ['Bus', 'A track other tracks route into or send to, for shared reverb or group compression.'],
    ['Bundle', 'A ZIP with the project and all its audio. Import it anywhere.'],
  ]
  return (
    <div className="shortcuts-overlay" role="dialog" aria-label="Keyboard shortcuts" onClick={onClose}>
      <div className="shortcuts-panel" onClick={event => event.stopPropagation()}>
        <div className="section-heading">
          <h2>
            <Keyboard size={15} />
            Keyboard shortcuts
          </h2>
          <IconButton title="Close shortcuts" onClick={onClose}>
            <X size={15} />
          </IconButton>
        </div>
        <dl>
          {rows.map(([keys, action]) => (
            <div key={keys}>
              <dt>
                <kbd>{keys}</kbd>
              </dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
        <div className="section-heading glossary-heading">
          <h2>Terms</h2>
        </div>
        <dl className="glossary">
          {terms.map(([term, meaning]) => (
            <div key={term}>
              <dt>
                <kbd>{term}</kbd>
              </dt>
              <dd>{meaning}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

export default function App() {
  // paths inside the app are root-relative ('/jam'); the browser sees them under BASE
  const inApp = (pathname: string) => pathname.replace(/\/$/, '').replace(BASE, '') || '/'
  const [path, setPath] = useState(() => inApp(window.location.pathname))
  useEffect(() => {
    const popstate = () => {
      stop()
      setPath(inApp(window.location.pathname))
    }
    window.addEventListener('popstate', popstate)
    return () => window.removeEventListener('popstate', popstate)
  }, [])
  const navigate = (next: string) => {
    stop()
    window.history.pushState({}, '', next === '/' ? `${BASE}/` : BASE + next)
    setPath(next)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    if (jamFirstVisit) {
      jamFirstVisit = false
      notify('Tip: press ? for keyboard shortcuts.')
    }
  }, [])
  const clean = path.replace(/\/$/, '')
  return (
    <Studio
      view={clean === '/jam' ? 'jam' : clean === '/lab' ? 'lab' : clean === '/learn' ? 'learn' : 'studio'}
      navigate={navigate}
    />
  )
}
let jamFirstVisit = true
