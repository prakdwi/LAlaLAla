import { useEffect, useState } from 'react'
import { Dices, Download, GraduationCap, Headphones, LayoutTemplate, Play, Power, Sparkles, X } from 'lucide-react'
import { notify, reportError, setScreen, useStudio } from '../state/store'
import { applyTemplate, randomTemplate, TEMPLATES, type Template } from '../templates'
import { keyName } from '../state/scale'
import { markWelcome } from '../state/welcome'
import { haptic } from '../ui/feel'
import { IconButton } from './Controls'

/** a little glyph per starter so the cards read at a glance */
const GENRE_GLYPH: Record<string, string> = {
  Trap: '808',
  'Hip-hop': 'BOOM',
  House: '4/4',
  'Lo-fi hip-hop': 'TAPE',
  'UK drill': 'SLIDE',
  Afrobeats: 'SUN',
  Pop: 'HOOK',
}

/**
 * Starter picker, styled as the device powering on. On first run it is the welcome screen and
 * hands over to the coach; from the project menu it just builds the chosen starter as a new project.
 */
export function StarterPicker({ mode, onClose }: { mode: 'welcome' | 'picker'; onClose: () => void }) {
  const [busy, setBusy] = useState('')
  const [lit, setLit] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLit(true), 60)
    return () => clearTimeout(timer)
  }, [])
  const finish = (tour: boolean) => {
    if (mode === 'welcome') {
      markWelcome()
      if (tour) useStudio.setState({ tourStep: 0 })
    }
    onClose()
  }
  const build = async (template: Template) => {
    setBusy(template.id)
    haptic('press')
    try {
      await applyTemplate(template)
      setScreen('play')
      haptic('success')
      notify(`Built the ${template.name} starter in ${keyName(template.key)}. Press Space to play.`)
      finish(true)
    } catch (error) {
      reportError(error)
      setBusy('')
    }
  }
  return (
    <div className="shortcuts-overlay welcome-overlay" role="dialog" aria-label="Choose a starter">
      <div className={`shortcuts-panel welcome-panel device-panel ${lit ? 'lit' : ''}`}>
        <div className="welcome-lcd lcd">
          <span className="welcome-power">
            <Power size={12} /> {mode === 'welcome' ? 'POWER ON' : 'NEW PROJECT'}
          </span>
          <h2>{mode === 'welcome' ? 'What are we making today?' : 'Start from a style'}</h2>
          <p>
            Pick a style and a whole loop is ready: drums, chords, a bass line, a short song. Everything can be changed
            afterwards. Nothing leaves this browser.
          </p>
        </div>
        <IconButton title="Close" className="icon-button welcome-close" onClick={() => finish(false)}>
          <X size={15} />
        </IconButton>
        <div className="starter-grid">
          {TEMPLATES.map((template, index) => (
            <button
              key={template.id}
              className={`starter-card ${busy === template.id ? 'building' : ''}`}
              style={{ '--delay': `${index * 45}ms` } as React.CSSProperties}
              disabled={Boolean(busy)}
              onClick={() => void build(template)}
              aria-label={`Build the ${template.name} starter`}
            >
              <span className="starter-glyph">{GENRE_GLYPH[template.genre] ?? template.genre.slice(0, 4)}</span>
              <strong>{busy === template.id ? 'Building…' : template.name}</strong>
              <span className="eyebrow">
                {template.bpm} BPM · {keyName(template.key)}
              </span>
              <small>{template.blurb}</small>
              <i className="starter-led" />
            </button>
          ))}
          <button
            className="surprise-card"
            disabled={Boolean(busy)}
            onClick={() => void build(randomTemplate())}
            aria-label="Build a random starter"
          >
            <span className="starter-glyph">
              <Dices size={22} />
            </span>
            <strong>Surprise me</strong>
            <span className="eyebrow">ANY STYLE</span>
            <small>Let the device pick. You can always start over from the project menu.</small>
            <i className="starter-led" />
          </button>
        </div>
        <div className="welcome-actions">
          {mode === 'welcome' ? (
            <button disabled={Boolean(busy)} onClick={() => finish(true)}>
              <Play size={14} />
              Keep the demo loop
            </button>
          ) : (
            <button disabled={Boolean(busy)} onClick={() => finish(false)}>
              Cancel
            </button>
          )}
          <span className="welcome-hint">
            <Sparkles size={12} /> Space plays. Pads: 1-4 Q-R A-F Z-V. Press ? any time for help.
          </span>
        </div>
      </div>
    </div>
  )
}

type CoachStep = { title: string; body: string; done: (labels: string[], playing: boolean) => boolean }

const STEPS: CoachStep[] = [
  {
    title: 'Press LOOP (or Space) to play',
    body: 'The LOOP key plays the current pattern round and round. STOP or Space again stops it.',
    done: (_labels, playing) => playing,
  },
  {
    title: 'Change the drums',
    body: 'Click any square in the grid to add or remove a hit. Right-click a square for how hard it hits.',
    done: labels => labels.includes('Toggle step'),
  },
  {
    title: 'Turn something',
    body: 'Nudge the tempo with - and +, or drag a knob up and down. Every change can be undone with Ctrl+Z.',
    done: labels =>
      labels.some(label =>
        /tempo|swing|volume|pan\b|filter|delay|reverb|bitcrush|\beq\b|compressor|chorus|saturation|limiter|synth|pad (gain|pitch|pan)/i.test(
          label,
        ),
      ),
  },
]

/** The first-run coach: a help strip on the device. Steps complete themselves by watching the store. */
export function Coach({ navigate, onExport }: { navigate: (path: string) => void; onExport: () => void }) {
  const { tourStep, past, playing } = useStudio()
  const labels = past.map(command => command.label)
  const stepDone = tourStep >= 0 && tourStep < STEPS.length && STEPS[tourStep].done(labels, playing)
  useEffect(() => {
    if (!stepDone) return
    haptic('success')
    const timer = setTimeout(() => useStudio.setState(state => ({ tourStep: state.tourStep + 1 })), 500)
    return () => clearTimeout(timer)
  }, [stepDone, tourStep])
  if (tourStep < 0) return null
  const close = () => useStudio.setState({ tourStep: -1 })
  const finished = tourStep >= STEPS.length
  return (
    <aside className={`coach ${stepDone ? 'done' : ''}`} role="status" aria-label="Getting started">
      <div className="coach-head">
        <span className="eyebrow">
          <i className="coach-led" />
          {finished ? 'YOU ARE SET' : `STEP ${tourStep + 1} OF ${STEPS.length}`}
        </span>
        <IconButton title="Close the guide" onClick={close}>
          <X size={13} />
        </IconButton>
      </div>
      {finished ? (
        <>
          <strong>That is the whole loop: play, change, listen.</strong>
          <span>
            To finish a track: open SONG and press Build song, then Export it as an MP3. Learn more in Tutorials, or
            sample something in the Jam room.
          </span>
          <div className="coach-actions">
            <button
              onClick={() => {
                close()
                setScreen('song')
              }}
            >
              <LayoutTemplate size={13} />
              Build a song
            </button>
            <button
              onClick={() => {
                close()
                onExport()
              }}
            >
              <Download size={13} />
              Export
            </button>
            <button
              onClick={() => {
                close()
                navigate('/learn')
              }}
            >
              <GraduationCap size={13} />
              Tutorials
            </button>
            <button
              onClick={() => {
                close()
                navigate('/jam')
              }}
            >
              <Headphones size={13} />
              Jam room
            </button>
            <button onClick={close}>Done</button>
          </div>
        </>
      ) : (
        <>
          <strong>{STEPS[tourStep].title}</strong>
          <span>{STEPS[tourStep].body}</span>
          <div className="coach-actions">
            <button onClick={() => useStudio.setState({ tourStep: tourStep + 1 })}>Skip</button>
          </div>
        </>
      )}
    </aside>
  )
}
