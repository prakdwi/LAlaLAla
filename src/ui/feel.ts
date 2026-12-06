/**
 * "Feel": the tactile layer of the device. Three channels, each a user preference:
 *  - vibration through the Vibration API (phones and some laptops; silently ignored elsewhere)
 *  - tiny synthesized click sounds through the live AudioContext (never part of exports)
 *  - press animations (a reduced-motion request or the preference turns them off)
 * One delegated pointer listener covers every button, pad, step and fader so components do not
 * have to remember to call anything; the few strong hits (pads, transport) call `haptic` directly.
 */
import { engine } from '../audio/engine'

export type Haptic = 'tap' | 'tick' | 'press' | 'hit' | 'thud' | 'click' | 'buzz' | 'success'
export type FeelPrefs = { vibrate: boolean; clicks: boolean; motion: boolean }

const KEY = 'lalala-feel'
const VIBRATION: Record<Haptic, number | number[]> = {
  tap: 6,
  tick: 4,
  press: 10,
  hit: 14,
  thud: 22,
  click: 8,
  buzz: [30, 40, 30],
  success: [12, 40, 12, 40, 24],
}

function read(): FeelPrefs {
  const reduced =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? false : true
  const fallback: FeelPrefs = { vibrate: true, clicks: true, motion: reduced }
  try {
    const stored = localStorage.getItem(KEY)
    return stored ? { ...fallback, ...(JSON.parse(stored) as Partial<FeelPrefs>) } : fallback
  } catch {
    return fallback
  }
}

export const feel: FeelPrefs = read()
const listeners = new Set<() => void>()

export function setFeel(patch: Partial<FeelPrefs>) {
  Object.assign(feel, patch)
  try {
    localStorage.setItem(KEY, JSON.stringify(feel))
  } catch {
    /* preference is per-session only */
  }
  applyMotion()
  for (const listener of listeners) listener()
}
export function watchFeel(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export function applyMotion() {
  if (typeof document !== 'undefined') document.documentElement.dataset.motion = feel.motion ? 'on' : 'off'
}

let clickGain: GainNode | undefined
let noise: AudioBuffer | undefined
/** a short synthesized mechanical sound: a filtered noise burst for clicks, a sine thump for thuds */
function sound(kind: Haptic) {
  const context = engine.context
  if (!context || context.state !== 'running') return
  if (!clickGain) {
    clickGain = context.createGain()
    clickGain.gain.value = 0.11
    clickGain.connect(context.destination)
  }
  const now = context.currentTime
  if (kind === 'thud' || kind === 'hit') {
    const osc = context.createOscillator()
    const gain = context.createGain()
    osc.frequency.setValueAtTime(kind === 'thud' ? 140 : 190, now)
    osc.frequency.exponentialRampToValueAtTime(50, now + 0.05)
    gain.gain.setValueAtTime(kind === 'thud' ? 0.9 : 0.5, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06)
    osc.connect(gain).connect(clickGain)
    osc.start(now)
    osc.stop(now + 0.07)
    if (kind === 'hit') return
  }
  if (!noise) {
    noise = context.createBuffer(1, 2048, context.sampleRate)
    const data = noise.getChannelData(0)
    for (let index = 0; index < data.length; index++) data[index] = (Math.random() * 2 - 1) * (1 - index / data.length)
  }
  const source = context.createBufferSource()
  source.buffer = noise
  const filter = context.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = kind === 'tick' ? 5200 : kind === 'buzz' ? 900 : kind === 'success' ? 3200 : 2400
  filter.Q.value = kind === 'tick' ? 4 : 1.2
  const gain = context.createGain()
  const level = kind === 'tick' ? 0.35 : kind === 'buzz' ? 1 : kind === 'press' || kind === 'thud' ? 0.8 : 0.55
  gain.gain.setValueAtTime(level, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + (kind === 'buzz' ? 0.18 : kind === 'tick' ? 0.015 : 0.035))
  source.connect(filter).connect(gain).connect(clickGain)
  source.start(now)
  if (kind === 'success') {
    const second = context.createBufferSource()
    second.buffer = noise
    const gain2 = context.createGain()
    gain2.gain.setValueAtTime(0.5, now + 0.09)
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.13)
    second.connect(filter).connect(gain2).connect(clickGain)
    second.start(now + 0.09)
  }
}

/** fire one tactile event: vibration where available, a click where enabled */
export function haptic(kind: Haptic = 'tap') {
  if (feel.vibrate && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(VIBRATION[kind])
    } catch {
      /* some browsers throw without a user gesture */
    }
  }
  if (feel.clicks) sound(kind)
}

const FEEL_SELECTOR = 'button, [role="tab"], [role="menuitem"], .pad, .step-cell, input[type="range"], select, a.mode'
/** which sound a control makes, from what it is */
function kindOf(element: Element): Haptic | null {
  if (element.closest('.pad')) return null // pads sound themselves with velocity
  if (element.closest('.step-cell, .piano-key, .piano-grid')) return 'tick'
  if (element.closest('.transport-buttons, .play-button')) return 'thud'
  if (element.closest('.mode-button, .track-strip button, .nav-rocker a')) return 'press'
  if (element.matches('input[type="range"]')) return 'tick'
  if (element.matches('select')) return 'click'
  return 'tap'
}

/** delegate every press on an interactive element to the feel layer; returns the cleanup */
export function installFeel() {
  applyMotion()
  const down = (event: PointerEvent) => {
    const target = event.target as Element | null
    if (!target || event.button > 0) return
    const control = target.closest(FEEL_SELECTOR)
    if (!control || (control as HTMLButtonElement).disabled) return
    const kind = kindOf(control)
    if (kind) haptic(kind)
    control.classList.add('pressed')
    const release = () => {
      control.classList.remove('pressed')
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
  }
  const key = (event: KeyboardEvent) => {
    if (event.repeat) return
    const target = event.target as Element | null
    if (!target || !(event.key === 'Enter' || event.key === ' ')) return
    const control = target.closest('button, [role="tab"]')
    if (control && !(control as HTMLButtonElement).disabled) {
      const kind = kindOf(control)
      if (kind) haptic(kind)
    }
  }
  window.addEventListener('pointerdown', down, { passive: true })
  window.addEventListener('keydown', key)
  return () => {
    window.removeEventListener('pointerdown', down)
    window.removeEventListener('keydown', key)
  }
}
