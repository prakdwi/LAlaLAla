import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'

const youtubeFixture = readFileSync(new URL('./fixtures/youtube-api.js', import.meta.url), 'utf8')

/** light one of the device screens: Play, Sound, Song or Mix */
const openScreen = (page: Page, name: 'Play' | 'Sound' | 'Song' | 'Mix') =>
  page.locator('.mode-button', { hasText: new RegExp(`^${name}`) }).click()

test.beforeEach(async ({ page }) => {
  // the first-run starter picker is covered by its own test; every other test starts on the demo loop
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('lalala-test-first-run')) localStorage.setItem('lalala-welcome', 'done')
  })
  await page.goto('/music/')
  await expect(page.getByRole('button', { name: 'Play pattern', exact: true })).toBeEnabled()
})

test('real audio playback, visual clock, undo and redo', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.getByRole('button', { name: 'Play pattern', exact: true }).click()
  await page.waitForFunction(
    () => Number(document.querySelector<HTMLCanvasElement>('[aria-label="Live master level"]')?.dataset.level) > 0.001,
  )
  await expect(page.locator('.playhead')).toHaveCount(4)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  const step = page.getByRole('button', { name: 'Kick step 2', exact: true })
  await step.click()
  await expect(step).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+z')
  await expect(step).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Control+Shift+z')
  await expect(step).toHaveAttribute('aria-pressed', 'true')
  await step.click({ button: 'right' })
  await expect(page.getByRole('slider', { name: 'Velocity', exact: true })).toBeVisible()
  await expect(page.getByRole('slider', { name: 'Microtiming', exact: true })).toBeVisible()
  expect(errors).toEqual([])
})

test('uploaded file is sliced, playable and restored from IndexedDB', async ({ page }) => {
  await openScreen(page, 'Sound')
  await page.evaluate(async () => {
    const { encodeWav } = await import('/music/src/audio/wav.ts')
    const sampleRate = 44100
    const data = new Float32Array(sampleRate)
    for (const start of [0, 0.25, 0.6]) {
      for (let offset = 0; offset < 2205; offset++)
        data[Math.floor(start * sampleRate) + offset] = Math.sin(offset * 0.2) * Math.exp(-offset / 600) * 0.8
    }
    const blob = encodeWav({ numberOfChannels: 1, length: data.length, sampleRate, getChannelData: () => data })
    const transfer = new DataTransfer()
    transfer.items.add(new File([blob], 'test-transients.wav', { type: 'audio/wav' }))
    const input = document.querySelector<HTMLInputElement>('.sample-section input[type=file]')!
    input.files = transfer.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await expect(page.locator('.sample-info')).toContainText('1.000 s')
  await page.getByRole('button', { name: 'Pad 2', exact: true }).click()
  expect(Number(await page.getByRole('spinbutton', { name: 'Slice start', exact: true }).inputValue())).toBeGreaterThan(
    0.2,
  )
  await expect(page.locator('.save-status')).toContainText('Saved locally')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Play pattern', exact: true })).toBeEnabled()
  await expect(page.locator('.sample-info')).toContainText('1.000 s')
  await page.getByRole('button', { name: 'Pad 2', exact: true }).click()
  expect(Number(await page.getByRole('spinbutton', { name: 'Slice start', exact: true }).inputValue())).toBeGreaterThan(
    0.2,
  )
  await page.waitForFunction(
    () => Number(document.querySelector<HTMLCanvasElement>('[aria-label="Live master level"]')?.dataset.level) > 0.001,
  )
})

test('arrangement clips: select, resize, loop region, play song, downloadable WAV/JSON', async ({ page }) => {
  await openScreen(page, 'Song')
  await expect(page.locator('.clip')).toHaveCount(2)
  await page.locator('.clip').first().click()
  await expect(page.getByRole('spinbutton', { name: 'Clip length' })).toHaveValue('8')
  await page.getByRole('spinbutton', { name: 'Clip length' }).fill('4')
  await expect(page.locator('.clip').first()).toContainText('Intro')
  await page.getByRole('button', { name: 'Duplicate clip' }).click()
  await expect(page.locator('.clip')).toHaveCount(3)
  await page.getByTitle('Loop region').first().click()
  await expect(page.locator('.loop-region')).toBeVisible()
  await page.getByRole('button', { name: 'Play song', exact: true }).click()
  await expect(page.locator('.playhead-line')).toBeVisible()
  await page.waitForFunction(
    () => Number(document.querySelector<HTMLCanvasElement>('[aria-label="Live master level"]')?.dataset.level) > 0.001,
  )
  // live tempo change must not stop playback
  await page.getByLabel('BPM').fill('120')
  await expect(page.getByRole('button', { name: 'Stop playback', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const wavPromise = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Render song as WAV' }).click()
  expect((await wavPromise).suggestedFilename()).toMatch(/\.wav$/)
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByText('JSON holds settings only')).toBeVisible()
  const jsonPromise = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Export project JSON' }).click()
  expect((await jsonPromise).suggestedFilename()).toMatch(/\.json$/)
})

test('synth track, piano roll notes, keyboard playing, multi-bar pattern and undo', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.getByRole('button', { name: 'Add track' }).click()
  await page.getByRole('menuitem', { name: 'Synthesizer' }).click()
  await expect(page.locator('.track-library button')).toHaveCount(5)
  await expect(page.getByRole('button', { name: 'Key C4', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /New MIDI clip for Synth 1/ }).click()
  await expect(page.getByRole('tab', { name: 'Piano roll' })).toHaveAttribute('aria-selected', 'true')
  const grid = page.locator('.piano-grid')
  await page.locator('.piano-scroll').scrollIntoViewIfNeeded()
  const box = (await page.locator('.piano-scroll').boundingBox())!
  await page.mouse.click(box.x + 120, box.y + 150)
  await page.mouse.click(box.x + 260, box.y + 190)
  await expect(grid.locator('.piano-note')).toHaveCount(2)
  await page.keyboard.press('Control+z')
  await expect(grid.locator('.piano-note')).toHaveCount(1)
  await page.getByRole('button', { name: 'Play song', exact: true }).click()
  await expect(page.locator('.piano-key.hit').first()).toBeVisible({ timeout: 8000 })
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  // keyboard plays the synth
  await page.keyboard.down('a')
  await page.waitForFunction(
    () => Number(document.querySelector<HTMLCanvasElement>('[aria-label="Live master level"]')?.dataset.level) > 0.0005,
  )
  await page.keyboard.up('a')
  // multi-bar pattern paging
  await page.getByRole('tab', { name: 'Step sequencer' }).click()
  await page.getByRole('combobox', { name: 'Pattern bars' }).selectOption('2')
  await expect(page.getByRole('button', { name: 'Bar 2', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Bar 2', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Kick step 17', exact: true })).toBeVisible()
  expect(errors).toEqual([])
})

test('audio track records microphone input into a clip after a count-in', async ({ page }) => {
  await page.getByRole('button', { name: 'Add track' }).click()
  await page.getByRole('menuitem', { name: 'Audio track' }).click()
  await page.getByRole('button', { name: 'Arm microphone', exact: true }).click()
  await expect(page.locator('.notice-toast')).toContainText('Input armed')
  await page.getByLabel('Count-in bars').selectOption('1')
  await page.getByRole('button', { name: 'Record pads into pattern' }).click()
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await page.getByRole('button', { name: 'Record pads into pattern' }).click()
  await page.getByRole('button', { name: 'Play song', exact: true }).click()
  await expect(page.locator('.position small')).toContainText('COUNT-IN')
  await expect(page.locator('.position small')).toContainText('AUDIO RECORDING', { timeout: 10000 })
  await page.waitForTimeout(1200)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await openScreen(page, 'Song')
  await expect(page.locator('.clip-audio')).toHaveCount(1)
  await page.locator('.clip-audio').click()
  await expect(page.getByRole('tab', { name: 'Audio clip' })).toHaveAttribute('aria-selected', 'true')
  expect(Number(await page.getByRole('spinbutton', { name: 'Clip start' }).inputValue())).toBe(0)
  await expect(page.locator('.save-status')).toContainText('Saved locally')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Play pattern', exact: true })).toBeEnabled()
  await expect(page.locator('.clip-audio')).toHaveCount(1)
  await expect(page.locator('.error-banner')).toHaveCount(0)
})

test('bus send, sidechain compressor, automation clip and project library', async ({ page }) => {
  await page.getByRole('button', { name: 'Add track' }).click()
  await page.getByRole('menuitem', { name: /Bus/ }).click()
  await page.locator('.track-library button').first().click()
  await openScreen(page, 'Mix')
  await page.getByRole('slider', { name: 'Kick send to Bus 1' }).fill('0.8')
  await page.getByRole('combobox', { name: 'Kick output' }).selectOption({ label: '→ Bus 1' })
  await page.getByRole('combobox', { name: 'Add effect' }).selectOption('compressor')
  await page.getByRole('combobox', { name: 'Sidechain source' }).selectOption({ label: 'Snare' })
  await page.getByRole('tab', { name: 'filter' }).click()
  await page.locator('.automate-button').first().click()
  await expect(page.getByRole('tab', { name: 'Automation' })).toHaveAttribute('aria-selected', 'true')
  const canvas = page.locator('.automation-canvas')
  await canvas.scrollIntoViewIfNeeded()
  const box = (await canvas.boundingBox())!
  await page.mouse.click(box.x + 30, box.y + 30)
  await page.mouse.click(box.x + box.width - 30, box.y + box.height - 30)
  await expect(page.locator('.automation-point')).toHaveCount(2)
  await page.getByRole('button', { name: 'Play song', exact: true }).click()
  await page.waitForFunction(
    () => Number(document.querySelector<HTMLCanvasElement>('[aria-label="Live master level"]')?.dataset.level) > 0.001,
  )
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await page.getByRole('button', { name: 'Project actions' }).click()
  await page.getByRole('menuitem', { name: 'New project' }).click()
  await expect(page.locator('.project-library button')).toHaveCount(2)
  await expect(page.locator('.track-library button')).toHaveCount(4)
  await page.locator('.project-library button').nth(1).click()
  await expect(page.locator('.track-library button')).toHaveCount(5)
  await expect(page.locator('.clip-automation')).toHaveCount(1)
})

test('offline filter attenuation, delay tail, voice polyphony and WAV samples', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { AudioGraph } = await import('/music/src/audio/engine.ts')
    const { makeProject } = await import('/music/src/state/defaults.ts')
    const render = async (type: 'dry' | 'filter' | 'delay') => {
      const context = new OfflineAudioContext(2, 44100, 44100)
      const buffer = context.createBuffer(1, 4410, 44100)
      const data = buffer.getChannelData(0)
      for (let index = 0; index < data.length; index++)
        data[index] = Math.sin((index * 2 * Math.PI * 6000) / 44100) * 0.5
      const project = makeProject()
      project.masterVolume = 1
      const track = project.tracks[0]
      track.sampleBufferId = 'test'
      track.volume = 1
      const pad = track.pads[0]
      pad.endTime = 0.1
      pad.gain = 1
      for (const effect of track.effects) {
        effect.enabled = effect.type === type
        effect.params.cutoff = 200
        effect.params.mix = 0.5
        effect.params.division = 0.5
      }
      const graph = new AudioGraph(context, new Map([['test', buffer]]))
      graph.sync(project)
      let sources = 0
      const create = context.createBufferSource.bind(context)
      context.createBufferSource = () => {
        sources++
        return create()
      }
      graph.trigger(track, pad, 0.1, 1, 120)
      graph.trigger(track, pad, 0.11, 0.5, 120)
      const output = (await context.startRendering()).getChannelData(0)
      const energy = (start: number, end: number) =>
        output.slice(start * 44100, end * 44100).reduce((sum: number, value: number) => sum + value * value, 0)
      return { early: energy(0.1, 0.22), tail: energy(0.3, 0.8), sources }
    }
    const dry = await render('dry')
    const filter = await render('filter')
    const delay = await render('delay')
    return { dry, filter, delay }
  })
  expect(result.dry.sources).toBe(2)
  expect(result.filter.early).toBeLessThan(result.dry.early * 0.05)
  expect(result.delay.tail).toBeGreaterThan(0.1)
  expect(result.dry.tail).toBeLessThan(0.001)
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Render song as WAV' }).click()
  const bytes = await readFile((await (await downloadPromise).path())!)
  let peak = 0
  for (let offset = 44; offset < bytes.length; offset += 2) peak = Math.max(peak, Math.abs(bytes.readInt16LE(offset)))
  expect(peak).toBeGreaterThan(1000)
  expect(bytes.toString('ascii', 0, 4)).toBe('RIFF')
  expect(bytes.readUInt16LE(22)).toBe(2)
})

test('trim, pitch, loop gating and future-scheduled choke groups', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { AudioGraph } = await import('/music/src/audio/engine.ts')
    const { makeProject } = await import('/music/src/state/defaults.ts')
    const context = new OfflineAudioContext(2, 44100, 44100)
    const buffer = context.createBuffer(1, 44100, 44100)
    buffer.getChannelData(0).fill(0.1)
    const project = makeProject()
    const track = project.tracks[0]
    track.sampleBufferId = 'test'
    const graph = new AudioGraph(context, new Map([['test', buffer]]))
    graph.sync(project)
    const records: { start?: number; offset?: number; stops: number[]; rate?: number; loop?: boolean }[] = []
    const create = context.createBufferSource.bind(context)
    context.createBufferSource = () => {
      const source = create()
      const record: (typeof records)[number] = { stops: [] }
      records.push(record)
      const start = source.start.bind(source)
      const stop = source.stop.bind(source)
      source.start = (when = 0, offset = 0) => {
        record.start = when
        record.offset = offset
        record.rate = source.playbackRate.value
        record.loop = source.loop
        start(when, offset)
      }
      source.stop = (when = 0) => {
        record.stops.push(when)
        stop(when)
      }
      return source
    }
    const pad = { ...track.pads[0], startTime: 0.2, endTime: 0.6, pitchSemitones: 12, chokeGroup: 1 }
    graph.trigger(track, pad, 0.3, 1, 120)
    graph.trigger(track, { ...pad, pitchSemitones: 0 }, 0.1, 1, 120)
    graph.trigger(track, { ...pad, chokeGroup: 0, loop: true }, 0.6, 1, 120, 0.125)
    await context.startRendering()
    return records
  })
  expect(result).toHaveLength(3)
  expect(result[0].offset).toBeCloseTo(0.2)
  expect(result[0].rate).toBe(2)
  expect(result[0].stops.at(-1)).toBeCloseTo(0.5)
  expect(result[1].stops.at(-1)).toBeCloseTo(0.305)
  expect(result[2].loop).toBe(true)
  expect(result[2].stops.at(-1)).toBeCloseTo(0.725)
})

test('desktop and mobile layouts and nonblank waveform', async ({ page }) => {
  await openScreen(page, 'Sound')
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(
      await page.locator('.pad-grid').evaluate(grid => {
        const pads = [...grid.children].map(element => element.getBoundingClientRect())
        return pads.every((pad, index) => index % 4 === 3 || pad.right <= pads[index + 1].left)
      }),
    ).toBe(true)
    await expect(page.getByRole('button', { name: 'Pad 16', exact: true })).toBeVisible()
    const colors = await page
      .locator('.waveform-wrap canvas')
      .evaluate(
        (canvas: HTMLCanvasElement) =>
          new Set(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data).size,
      )
    expect(colors).toBeGreaterThan(20)
    await page.screenshot({ path: `test-results/studio-${width}.png`, fullPage: true })
  }
})

test('YouTube links, Jam recording, independent song transfer, reload and WAV export', async ({ page }) => {
  await page.route('https://www.youtube-nocookie.com/**', route =>
    route.fulfill({ contentType: 'text/html', body: '<html><body>Embedded player test fixture</body></html>' }),
  )
  await page.route('https://www.youtube.com/iframe_api', route =>
    route.fulfill({ contentType: 'application/javascript', body: youtubeFixture }),
  )
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.getByRole('link', { name: 'Jam', exact: true }).click()
  await expect(page).toHaveURL(/\/jam$/)
  const url = page.getByRole('textbox', { name: 'YouTube video URL' })
  await url.fill('https://example.com/watch?v=jfKfPfyJRdk')
  await page.getByRole('button', { name: 'Load video' }).click()
  await expect(page.getByRole('alert')).toContainText('valid YouTube video URL')
  await url.fill('https://youtu.be/jfKfPfyJRdk?t=30')
  await page.getByRole('button', { name: 'Load video' }).click()
  await expect(page.locator('iframe[title="YouTube backing video"]')).toHaveAttribute(
    'src',
    /youtube-nocookie.com\/embed\/jfKfPfyJRdk\?start=30/,
  )
  // tab-audio sampling of the backing video, with a stubbed share dialog that returns a tone
  await page.evaluate(() => {
    const context = new AudioContext()
    const destination = context.createMediaStreamDestination()
    const osc = context.createOscillator()
    osc.frequency.value = 220
    osc.connect(destination)
    osc.start()
    Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
      value: async () => destination.stream,
      configurable: true,
    })
  })
  await page.getByRole('button', { name: 'Connect tab audio' }).click()
  await expect(page.locator('.notice-toast')).toContainText('Tab audio connected')
  await page.getByLabel('Cue in seconds').fill('30')
  await page.getByLabel('Cue out seconds').fill('30.8')
  await page.getByRole('button', { name: 'Sample IN → OUT' }).click()
  await expect(page.locator('.notice-toast')).toContainText(/Sampled 0\.[6-9]\d s into Kick/, { timeout: 10000 })
  await expect(page.locator('.sample-info')).not.toContainText('0.600 s')
  await expect(page.locator('.youtube-limit')).toContainText('excluded from WAV exports')
  await page.getByRole('button', { name: 'Record take', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Recording', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Pad 3', exact: true }).click()
  await expect(page.locator('.jam-take .section-heading')).toContainText('1 NOTES')
  await page.getByRole('button', { name: 'Stop Jam recording' }).click()
  await page.getByRole('textbox', { name: 'Jam section name' }).fill('YouTube pad take')
  await page.getByRole('spinbutton', { name: 'Jam repeat count' }).fill('3')
  await page.getByRole('button', { name: 'Add to song', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Added' })).toContainText('YouTube pad take')
  await page.getByRole('button', { name: 'New take', exact: true }).click()
  await expect(page.locator('.jam-take .section-heading')).toContainText('0 NOTES')
  await expect(page.getByRole('button', { name: 'Add to song', exact: true })).toBeDisabled()
  await page.getByRole('link', { name: 'Studio', exact: true }).click()
  await openScreen(page, 'Song')
  await expect(page.locator('.clip').last()).toContainText('YouTube pad take')
  await page.locator('.clip').last().click()
  await expect(page.getByRole('spinbutton', { name: 'Clip length', exact: true })).toHaveValue('12')
  await page.getByRole('combobox', { name: 'Pattern', exact: true }).selectOption({ label: 'YouTube pad take' })
  await expect(page.locator('.step-cell.active')).toHaveCount(1)
  await expect(page.locator('.save-status')).toContainText('Saved locally')
  await page.reload()
  await expect(page.locator('.clip').last()).toContainText('YouTube pad take')
  await page.getByRole('link', { name: 'Jam', exact: true }).click()
  await expect(page.locator('iframe[title="YouTube backing video"]')).toHaveAttribute('src', /start=30/)
  await expect(page.locator('.take-pattern')).toHaveText('Jam 2')
  await page.getByRole('link', { name: 'Studio', exact: true }).click()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Render song as WAV' }).click()
  const bytes = await readFile((await (await downloadPromise).path())!)
  const sampleRate = bytes.readUInt32LE(24)
  const tailStart = Math.floor(((6 * 240) / 92) * sampleRate)
  let peak = 0
  for (let offset = 44 + tailStart * 4; offset < bytes.length; offset += 2)
    peak = Math.max(peak, Math.abs(bytes.readInt16LE(offset)))
  expect(peak).toBeGreaterThan(1000)
  expect(errors).toEqual([])
})

test('Jam room MPC modes: banks, 16 levels, quantized recording, note repeat, erase, pad mute, chop, resample', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Jam', exact: true }).click()
  await expect(page.getByRole('toolbar', { name: 'Pad modes' })).toBeVisible()
  // banks
  await page.getByRole('button', { name: 'Add pad bank' }).click()
  await page.getByRole('button', { name: 'Bank B', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pad 17', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Bank A', exact: true }).click()
  // 16 levels
  await page.getByLabel('16 levels mode').selectOption('velocity')
  await expect(page.getByText('100%', { exact: true })).toBeVisible()
  await page.getByLabel('16 levels mode').selectOption('off')
  // quantized recording via keyboard
  await page.getByLabel('Jam count-in bars').selectOption('0')
  await page.getByRole('button', { name: 'Record take', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Recording', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.waitForTimeout(150)
  for (const key of ['1', 'q', 'a']) {
    await page.keyboard.press(key)
    await page.waitForTimeout(170)
  }
  await expect(page.locator('.jam-take .section-heading')).toContainText(/[3-9] NOTES/)
  // note repeat roll adds several steps
  await page.getByLabel('Note repeat rate').selectOption('0.125')
  const pad = page.getByRole('button', { name: 'Pad 5', exact: true })
  const box = (await pad.boundingBox())!
  await page.mouse.move(box.x + 20, box.y + 40)
  await page.mouse.down()
  await page.waitForTimeout(600)
  await page.mouse.up()
  await page.getByLabel('Note repeat rate').selectOption('0')
  await expect(page.locator('.jam-take .section-heading')).toContainText(/(1[0-9]|[6-9]) NOTES/)
  // erase removes that pad's steps
  await page.getByRole('button', { name: 'Erase' }).click()
  await page.getByRole('button', { name: 'Pad 5', exact: true }).click()
  await page.getByRole('button', { name: 'Erase' }).click()
  await expect(page.locator('.jam-take .section-heading')).toContainText(/[2-5] NOTES/)
  // pad mute flags the pad
  await page.getByRole('button', { name: 'Pad mute' }).click()
  await page.getByRole('button', { name: 'Pad 1', exact: true }).click()
  await page.getByRole('button', { name: 'Pad mute' }).click()
  await expect(page.locator('.pad-badge', { hasText: 'MUTE' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Stop Jam recording' }).click()
  // chop into equal regions
  await page.getByLabel('Chop mode').selectOption('equal')
  await page.getByLabel('Chop region count').selectOption('8')
  await page.getByRole('button', { name: 'Chop', exact: true }).click()
  await page.getByRole('button', { name: 'Pad 2', exact: true }).click()
  expect(Number(await page.getByRole('spinbutton', { name: 'Slice start' }).inputValue())).toBeCloseTo(0.075, 2)
  await page.getByLabel('Reverse').check()
  await expect(page.locator('.pad-badge', { hasText: 'REV' }).first()).toBeVisible()
  // resample the take onto a new kit
  await page.getByRole('button', { name: 'Resample' }).click()
  await expect(page.locator('.notice-toast')).toContainText('Resampled', { timeout: 15000 })
  await expect(page.locator('.track-library button')).toHaveCount(5)
  // sample from the (fake) microphone
  await page.getByRole('button', { name: 'Sample mic', exact: true }).click()
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Stop sampling' }).click()
  await expect(page.locator('.notice-toast')).toContainText('Sampled', { timeout: 8000 })
})

test('Jam layout fits desktop and mobile and returns to Studio without a reload', async ({ page }) => {
  await page.getByRole('link', { name: 'Jam', exact: true }).click()
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(page.getByRole('textbox', { name: 'YouTube video URL' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const boxes = await page.locator('.youtube-player, .jam-take').evaluateAll(elements =>
      elements.map(element => {
        const { left, right, top, bottom } = element.getBoundingClientRect()
        return { left, right, top, bottom }
      }),
    )
    expect(boxes[0].right <= boxes[1].left || boxes[0].bottom <= boxes[1].top).toBe(true)
    await page.screenshot({ path: `test-results/jam-${width}.png`, fullPage: true })
  }
  await page.getByRole('link', { name: 'Studio', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Jam room' })).toHaveCount(0)
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Jam room' })).toBeVisible()
})

test('Tutorials: tool lessons and song studies, demos build and play', async ({ page }) => {
  await page.getByRole('link', { name: 'Tutorials' }).click()
  await expect(page.locator('.tutorial-section > .eyebrow')).toHaveText(['Learn the tools', 'Song style studies'])
  await expect(page.locator('.tutorial-card')).toHaveCount(7)
  // piano roll lesson: create the demo, then draw chords; it opens the Jam room and plays
  await page.getByRole('tab', { name: /The piano roll/ }).click()
  await page.locator('.do-step').nth(0).click()
  await expect(page).toHaveURL(/\/jam$/)
  await expect(page.getByRole('heading', { name: /Piano roll/ })).toBeVisible()
  await page.getByRole('link', { name: 'Tutorials' }).click()
  await page.getByRole('tab', { name: /The piano roll/ }).click()
  await page.locator('.do-step').nth(1).click()
  await expect(page.locator('.mpc-center .piano-note')).toHaveCount(12)
  await expect(page.getByRole('button', { name: 'Stop playback', exact: true })).toBeVisible()
  // song lesson: build the whole beat
  await page.getByRole('link', { name: 'Tutorials' }).click()
  await page.getByRole('tab', { name: /1985/ }).click()
  await page.getByRole('button', { name: 'Build the whole beat' }).click()
  await expect(page.locator('.notice-toast')).toContainText('Built', { timeout: 20000 })
  await expect(page.getByLabel('Original song YouTube link')).toBeVisible()
})

test('first run: starter picker builds a playing project in key and the coach follows along', async ({ page }) => {
  await page.evaluate(() => {
    sessionStorage.setItem('lalala-test-first-run', '1')
    localStorage.removeItem('lalala-welcome')
  })
  await page.reload()
  const picker = page.getByRole('dialog', { name: 'Choose a starter' })
  await expect(picker).toBeVisible()
  await expect(picker.locator('.starter-card')).toHaveCount(7)
  await picker.getByRole('button', { name: 'Build the Lo-fi starter' }).click()
  await expect(page.locator('.notice-toast')).toContainText('Lo-fi starter', { timeout: 20000 })
  await expect(picker).toBeHidden()
  await expect(page.getByLabel('Project name')).toHaveValue('Lo-fi starter')
  await expect(page.getByLabel('BPM')).toHaveValue('78')
  await expect(page.getByLabel('Key root')).toHaveValue('10')
  await expect(page.getByLabel('Scale', { exact: true })).toHaveValue('major')
  await expect(page.locator('.track-library button')).toHaveCount(3)
  await openScreen(page, 'Song')
  await expect(page.locator('.clip')).toHaveCount(3)
  await openScreen(page, 'Play')
  // coach: play, toggle a step, change the tempo
  const coach = page.getByRole('status', { name: 'Getting started' })
  await expect(coach).toContainText('STEP 1 OF 3')
  await page.keyboard.press('Space')
  await expect(coach).toContainText('STEP 2 OF 3', { timeout: 5000 })
  await page.keyboard.press('Space')
  await page.getByRole('button', { name: 'Kit step 2', exact: true }).click()
  await expect(coach).toContainText('STEP 3 OF 3', { timeout: 5000 })
  await page.getByLabel('BPM').fill('80')
  await expect(coach).toContainText('YOU ARE SET', { timeout: 5000 })
  await coach.getByRole('button', { name: 'Done' }).click()
  await expect(coach).toBeHidden()
  // the flag persists: a reload starts straight in the studio
  await page.reload()
  await expect(page.getByRole('button', { name: 'Play pattern', exact: true })).toBeEnabled()
  await expect(page.getByRole('dialog', { name: 'Choose a starter' })).toHaveCount(0)
  await expect(page.getByLabel('Project name')).toHaveValue('Lo-fi starter')
  // a starter is also reachable from the project menu
  await page.getByRole('button', { name: 'Project actions' }).click()
  await page.getByRole('menuitem', { name: 'New from a starter' }).click()
  await expect(page.getByRole('dialog', { name: 'Choose a starter' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()
})

test('key, scale lock, chord mode and the progression writer in the piano roll', async ({ page }) => {
  await page.getByRole('button', { name: 'Add track' }).click()
  await page.getByRole('menuitem', { name: 'Synthesizer' }).click()
  await page.getByRole('button', { name: /New MIDI clip for Synth 1/ }).click()
  await expect(page.getByRole('heading', { name: /Piano roll/ })).toBeVisible()
  await page.getByLabel('Key root').selectOption('5')
  await page.getByLabel('Scale', { exact: true }).selectOption('major')
  await expect(page.locator('.studio-footer')).toContainText('F MAJOR')
  const scroll = page.locator('.piano-scroll')
  await scroll.scrollIntoViewIfNeeded()
  const clickPitch = async (pitch: number, x: number) => {
    // the transport sits below the editor; a click there scrolls the page, so bring the roll back
    await scroll.scrollIntoViewIfNeeded()
    const top = (108 - 1 - pitch) * 14
    await scroll.evaluate((element, value) => {
      element.scrollTop = value
    }, top - 40)
    const box = (await scroll.boundingBox())!
    await page.mouse.click(box.x + 56 + x, box.y + 40 + 7)
  }
  // scale lock is on by default: a click on B (not in F major) lands on Bb
  await clickPitch(71, 10)
  await expect(page.locator('.piano-note')).toHaveCount(1)
  await expect(page.locator('.piano-note')).toHaveAttribute('aria-label', /Note A#4/)
  await expect(page.locator('.piano-row.off-scale').first()).toBeAttached()
  // unlocked: the same click is a B
  await page.getByRole('button', { name: /Scale lock on/ }).click()
  await clickPitch(71, 80)
  await expect(page.locator('.piano-note')).toHaveCount(2)
  await expect(page.locator('.piano-note').nth(1)).toHaveAttribute('aria-label', /Note B4/)
  await page.getByRole('button', { name: /Scale lock off/ }).click()
  // chord mode: one click, three notes
  await page.getByLabel('Chord mode').first().selectOption('triad')
  await clickPitch(65, 160)
  await expect(page.locator('.piano-note')).toHaveCount(5)
  // the progression writer replaces the clip with held chords
  await page.getByLabel('Chord progression').selectOption({ index: 0 })
  await page.getByRole('button', { name: 'Write chords' }).click()
  await expect(page.locator('.piano-note')).toHaveCount(12)
  await expect(page.locator('.piano-note').first()).toHaveAttribute('aria-label', /Note F3 at beat 0/)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.piano-note')).toHaveCount(5)
  // the on-screen keyboard dims out-of-key keys and plays chords
  await page.getByRole('tab', { name: 'Step sequencer' }).click()
  await expect(page.locator('.piano-keyboard .off-scale').first()).toBeAttached()
})

test('backup reminder appears after many edits and resets on a bundle export', async ({ page }) => {
  await page.evaluate(() =>
    localStorage.setItem('lalala-backup', JSON.stringify({ editsSince: 149, lastBackup: Date.now(), snoozedUntil: 0 })),
  )
  await page.reload()
  await expect(page.getByRole('button', { name: 'Play pattern', exact: true })).toBeEnabled()
  await expect(page.locator('.backup-banner')).toHaveCount(0)
  await page.getByRole('button', { name: 'Kick step 2', exact: true }).click()
  await expect(page.locator('.backup-banner')).toBeVisible({ timeout: 5000 })
  const download = page.waitForEvent('download')
  await page.locator('.backup-banner').getByRole('button', { name: 'Download backup' }).click()
  expect((await download).suggestedFilename()).toMatch(/\.lalala\.zip$/)
  await expect(page.locator('.backup-banner')).toBeHidden()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lalala-backup')!).editsSince)).toBe(0)
  // the header says where the data lives and ? lists the terms
  await expect(page.locator('.session-badge')).toHaveText(/LOCAL ONLY/)
  await page.keyboard.press('?')
  await expect(page.locator('.glossary')).toContainText('Pattern')
})

test('generators: preset, random, fill, groove and humanize write into the pattern', async ({ page }) => {
  await page.getByLabel('Preset genre').selectOption('house')
  await page.getByRole('button', { name: 'Preset', exact: true }).click()
  for (const step of [1, 5, 9, 13])
    await expect(page.getByRole('button', { name: `Kick step ${step}`, exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  await expect(page.getByRole('button', { name: 'Kick step 2', exact: true })).toHaveAttribute('aria-pressed', 'false')
  // the snare row was not touched
  await expect(page.getByRole('button', { name: 'Snare step 5', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Random', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Kick step 1', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Fill', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Kick step 16', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('Groove').selectOption('dilla')
  await page.getByRole('button', { name: 'Groove', exact: true }).click()
  await expect(page.getByRole('slider', { name: 'Swing' })).toHaveValue('0.2')
  await page.getByRole('button', { name: 'Snare step 5', exact: true }).click({ button: 'right' })
  await expect(page.getByRole('slider', { name: 'Microtiming', exact: true })).toHaveValue('18')
  await page.getByRole('button', { name: 'Humanize', exact: true }).click()
  await page.keyboard.press('Control+z')
  await expect(page.getByRole('slider', { name: 'Microtiming', exact: true })).toHaveValue('18')
})

test('piano roll writes a melody and a bass line in key, quantize strength is adjustable', async ({ page }) => {
  await page.getByRole('button', { name: 'Add track' }).click()
  await page.getByRole('menuitem', { name: 'Synthesizer' }).click()
  await page.getByRole('button', { name: /New MIDI clip for Synth 1/ }).click()
  await page.getByLabel('Key root').selectOption('9')
  await page.getByLabel('Scale', { exact: true }).selectOption('minor')
  await page.getByRole('button', { name: 'Melody', exact: true }).click()
  const notes = page.locator('.piano-note')
  expect(await notes.count()).toBeGreaterThan(2)
  const labels = await notes.evaluateAll(elements => elements.map(element => element.getAttribute('aria-label') ?? ''))
  // A minor: no C#, D#, F#, G# and no A#
  expect(labels.every(label => !/Note (C#|D#|F#|G#|A#)/.test(label))).toBe(true)
  await page.getByRole('button', { name: 'Bass', exact: true }).click()
  const bass = await notes.evaluateAll(elements => elements.map(element => element.getAttribute('aria-label') ?? ''))
  expect(bass.length).toBeGreaterThan(0)
  expect(bass.every(label => /Note [A-G]#?[12] /.test(label))).toBe(true)
  await expect(page.locator('.notice-toast')).toContainText('Bass line written')
  const strength = page.getByRole('slider', { name: 'Quantize strength' })
  await strength.fill('0.5')
  await expect(strength).toHaveValue('0.5')
})

test('mix assistant glues the drums into a bus and the song builder lays out sections with markers', async ({
  page,
}) => {
  await openScreen(page, 'Mix')
  await page.getByRole('button', { name: 'Assist', exact: true }).click()
  await page.getByRole('menuitem', { name: /Glue the drums/ }).click()
  await expect(page.locator('.track-library button')).toHaveCount(5)
  await expect(page.locator('.track-library button').last()).toContainText('Drum bus')
  await expect(page.locator('.notice-toast')).toContainText('Drum bus')
  await page.getByRole('button', { name: 'Assist', exact: true }).click()
  await page.getByRole('menuitem', { name: /Loudness for streaming/ }).click()
  await expect(page.locator('.notice-toast')).toContainText('limiter')
  // song builder
  await openScreen(page, 'Song')
  await page.getByRole('button', { name: 'Build song' }).click()
  await page.getByLabel('Song structure').selectOption('pop')
  await page.getByRole('button', { name: 'Build', exact: true }).click()
  await expect(page.locator('.clip')).toHaveCount(8)
  await expect(page.locator('.ruler .marker')).toHaveCount(8)
  await expect(page.locator('.ruler .marker').nth(2)).toHaveText('Chorus')
  await page
    .locator('.ruler .marker')
    .nth(2)
    .click({ modifiers: ['Shift'] })
  await expect(page.locator('.ruler .marker')).toHaveCount(7)
  await page.getByRole('button', { name: 'Add marker at the playhead' }).click()
  await expect(page.locator('.ruler .marker')).toHaveCount(8)
  await page.getByRole('button', { name: 'Play song', exact: true }).click()
  await page.waitForFunction(() => {
    const value = document.querySelector<HTMLElement>('.lufs')?.dataset.lufs
    return value !== undefined && value !== '' && Number(value) > -60
  })
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
})

test('packs install kits and patches into the library, a file lands on one pad only', async ({ page }) => {
  await page.getByRole('button', { name: /PACKS/ }).click()
  await page.locator('.pack-item', { hasText: 'Lo-fi and soul' }).getByRole('button', { name: 'Install' }).click()
  await expect(page.locator('.pack-item', { hasText: 'Lo-fi and soul' }).getByRole('button')).toHaveText('Installed', {
    timeout: 30000,
  })
  await expect(page.locator('.library-item')).toHaveCount(5)
  await expect(page.locator('.library-item.kind-kit')).toHaveCount(2)
  await expect(page.locator('.library-item.kind-synth')).toHaveCount(3)
  // own sample on pad 2 of the Kick track
  await openScreen(page, 'Sound')
  await page.getByRole('button', { name: 'Pad 2', exact: true }).click()
  await page.evaluate(async () => {
    const { encodeWav } = await import('/music/src/audio/wav.ts')
    const sampleRate = 44100
    const data = new Float32Array(sampleRate / 2)
    for (let index = 0; index < 4000; index++) data[index] = Math.sin(index * 0.3) * Math.exp(-index / 900) * 0.8
    const blob = encodeWav({ numberOfChannels: 1, length: data.length, sampleRate, getChannelData: () => data })
    const transfer = new DataTransfer()
    transfer.items.add(new File([blob], 'my-snap.wav', { type: 'audio/wav' }))
    const input = document.querySelector<HTMLInputElement>('input[aria-label="Load sample onto pad"]')!
    input.files = transfer.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await expect(page.locator('.sample-info')).toContainText('own sample', { timeout: 10000 })
  await expect(page.locator('.sample-info')).toContainText('0.500 s')
  await expect(page.getByRole('button', { name: 'Pad 2', exact: true })).toContainText('my-snap')
  await page.getByRole('button', { name: 'Pad 2', exact: true }).click()
  await page.waitForFunction(
    () => Number(document.querySelector<HTMLCanvasElement>('[aria-label="Live master level"]')?.dataset.level) > 0.0005,
  )
  // the kit sample is untouched on pad 1
  await page.getByRole('button', { name: 'Pad 1', exact: true }).click()
  await expect(page.locator('.sample-info')).not.toContainText('own sample')
  await expect(page.locator('.sample-info')).toContainText('0.600 s')
  await expect(page.locator('.library-item')).toHaveCount(6)
  await page.getByRole('button', { name: 'Pad 2', exact: true }).click()
  await page.getByRole('button', { name: 'Use kit sample' }).click()
  await expect(page.locator('.sample-info')).not.toContainText('own sample')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Play pattern', exact: true })).toBeEnabled()
  await expect(page.locator('.library-item')).toHaveCount(6)
})

test('a recorded clip can follow the tempo and still exports', async ({ page }) => {
  await page.getByRole('button', { name: 'Add track' }).click()
  await page.getByRole('menuitem', { name: 'Audio track' }).click()
  await page.getByRole('button', { name: 'Arm microphone', exact: true }).click()
  await expect(page.locator('.notice-toast')).toContainText('Input armed')
  await page.getByRole('button', { name: 'Record pads into pattern' }).click()
  await page.getByRole('button', { name: 'Play song', exact: true }).click()
  await expect(page.locator('.position small')).toContainText('AUDIO RECORDING', { timeout: 10000 })
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await openScreen(page, 'Song')
  await page.locator('.clip-audio').click()
  await expect(page.getByRole('tab', { name: 'Audio clip' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('spinbutton', { name: 'Source BPM' })).toHaveValue('92')
  await page.getByRole('checkbox', { name: 'Follow tempo' }).check()
  await expect(page.locator('.clip-tempo .eyebrow')).toContainText('AT SOURCE TEMPO')
  await page.getByRole('spinbutton', { name: 'BPM', exact: true }).fill('120')
  await expect(page.locator('.clip-tempo .eyebrow')).toContainText('STRETCHED 77%')
  await page.getByRole('button', { name: 'Play song', exact: true }).click()
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await page.getByRole('button', { name: 'Export' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Render song as WAV' }).click()
  expect((await download).suggestedFilename()).toMatch(/\.wav$/)
  await expect(page.locator('.error-banner')).toHaveCount(0)
  await page.getByRole('button', { name: 'Detect', exact: true }).click()
  await expect(page.locator('.notice-toast, .error-banner').first()).toBeVisible()
})
