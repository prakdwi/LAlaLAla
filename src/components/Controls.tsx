import { useEffect, useId, useRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import { knobHelp } from './knobHelp'
import { haptic } from '../ui/feel'

export function IconButton({
  title,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { title: string; children: ReactNode }) {
  return (
    <button type="button" className="icon-button" title={title} aria-label={title} {...props}>
      {children}
    </button>
  )
}

/** how many detents a knob clicks through across its travel */
const DETENTS = 24

/**
 * A parameter with a real knob: drag the dial up or down (or use the wheel) and it turns with a
 * click at every detent, while the slider underneath stays the keyboard and screen-reader control.
 */
export function Range({
  label,
  value,
  min,
  max,
  step = 0.01,
  onChange,
  format,
  context,
}: {
  /** disambiguates tooltips where a label means different things (e.g. "compressor", "drum", "clip") */
  context?: string
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
  format?: string
}) {
  const tipId = useId()
  const help = knobHelp(label, context)
  const drag = useRef<{ y: number; value: number; detent: number } | null>(null)
  const dial = useRef<HTMLSpanElement>(null)
  const latest = useRef({ value, min, max, step, onChange })
  const span = max - min
  useEffect(() => {
    latest.current = { value, min, max, step, onChange }
  })
  useEffect(() => {
    // the wheel needs a non-passive listener to stop the page scrolling under the knob
    const element = dial.current
    if (!element) return
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const current = latest.current
      const range = current.max - current.min
      const next = current.value - Math.sign(event.deltaY) * Math.max(current.step, range / DETENTS)
      const snapped = Math.round((next - current.min) / current.step) * current.step + current.min
      const clamped = Math.max(current.min, Math.min(current.max, Number(snapped.toFixed(6))))
      if (clamped !== current.value) {
        haptic('tick')
        current.onChange(clamped)
      }
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [])
  const clamp = (next: number) => {
    const snapped = Math.round((next - min) / step) * step + min
    return Math.max(min, Math.min(max, Number(snapped.toFixed(6))))
  }
  const turn = (next: number) => {
    const clamped = clamp(next)
    if (clamped === value) return
    const detent = Math.round(((clamped - min) / span) * DETENTS)
    if (drag.current && detent !== drag.current.detent) {
      drag.current.detent = detent
      haptic('tick')
    }
    onChange(clamped)
  }
  return (
    <label
      className={`range-control ${help ? 'has-tip' : ''}`}
      style={{ '--dial-angle': `${-135 + ((value - min) / span) * 270}deg` } as CSSProperties}
    >
      <span
        className="parameter-dial"
        aria-hidden="true"
        onPointerDown={event => {
          if (event.button !== 0) return
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = { y: event.clientY, value, detent: Math.round(((value - min) / span) * DETENTS) }
          haptic('press')
        }}
        onPointerMove={event => {
          if (!drag.current) return
          const pixels = event.shiftKey ? 900 : 180
          turn(drag.current.value + ((drag.current.y - event.clientY) / pixels) * span)
        }}
        onPointerUp={event => {
          drag.current = null
          event.currentTarget.releasePointerCapture(event.pointerId)
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
        onDoubleClick={() => turn(min + span / 2)}
        ref={dial}
      >
        <i />
      </span>
      <span className="parameter-label">
        {label}
        <output>{format ?? value.toFixed(2)}</output>
      </span>
      <input
        aria-label={label}
        aria-describedby={help ? tipId : undefined}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={event => onChange(Number(event.target.value))}
      />
      {help && (
        <span className="knob-tip" role="tooltip" id={tipId}>
          <span className="knob-tip-tech">{help.tech}</span>
          <span className="knob-tip-plain">({help.plain})</span>
        </span>
      )}
    </label>
  )
}
