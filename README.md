# La La La La Studio

A local-first browser DAW. Everything runs client-side with Web Audio: drum sampler, pitched sampler, polyphonic synth, step sequencer, piano roll, audio recording, clip arrangement, buses and sends, automation, and WAV / MP3 / stem export. No backend, no uploads. `/jam` adds YouTube backing-video embeds and pad takes that drop straight into the arrangement.

## The site

prakhardwivedi.in is one Vercel project with a few rooms:

| Path | What | Where it lives |
| --- | --- | --- |
| `/` | a plain landing page with the three doors | `site/index.html` |
| `/music` | this studio (and `/music/jam`, `/music/lab`, `/music/learn`) | `src/`, built by Vite into `dist/music` with `base: '/music/'` |
| `/movie` | Subtitled | `site/movie/` |
| `/poetry` | the poetry shelf | `site/poetry/`, data in `api/poetry.ts` |
| `/roadies` | the Roadies Fantasy scoreboard | `site/roadies/`, data in `api/roadies.ts` |
| `/teaser` | the Kochi teaser, a 40 s film | `site/teaser/` (H.264 MP4 transcoded from the ProRes master with ffmpeg, plus a poster frame) |

`npm run build` type-checks, builds the studio into `dist/music`, then lays `site/` over `dist/` (see `scripts/site.mjs`); `npm run preview` serves the result. The studio's service worker is scoped to `/music/`; `site/sw.js` is a self-removing worker for browsers that still hold the old root-scoped one. `api/_lib.ts` holds the shared account (ROADIES_USER / ROADIES_PASSWORD), token signing and the Blob-backed document store that both APIs use.

## Run

Requires Node.js 22.12+ and a Chromium-based browser (tested). Serve on localhost or HTTPS; do not open through `file://`.

```sh
npm install
./dev.sh          # split terminal: FRONTEND (Vite) | BACKEND (typecheck + unit tests, watch mode)
./dev.sh --no-split   # same, interleaved in one terminal with [frontend] / [backend] prefixes
npm run dev       # plain Vite only
```

`dev.sh` uses tmux when installed (`brew install tmux`), otherwise opens two Terminal windows on macOS. The app is browser-only, so the "backend" pane runs the engine toolchain rather than a server. A click or key press unlocks the audio context.

## The device

The studio is laid out like one piece of hardware. The header LCD shows the project; the row of track keys picks the instrument; four lit mode keys choose what the screen shows, and the transport sits in a dock at the bottom of the window, always within reach.

| Screen | What is on it |
| --- | --- |
| **Play** (Shift+1) | the step sequencer or piano roll, plus the pads or the keyboard for the selected track |
| **Sound** (Shift+2) | the sample editor or synth panel with the pads or keys beside it, and the track's effect rack |
| **Song** (Shift+3) | the arrangement timeline and the editor for whatever clip is selected |
| **Mix** (Shift+4) | the mixer and the effect rack |

A help LCD next to the mode keys says, in one sentence, what to do on the current screen. **Files** (the left rail on wide windows, a drawer on narrow ones) holds projects, the sound library, packs and patterns.

**Transport.** STOP, LOOP (play the pattern), SONG (play the arrangement) and REC are real keys with LEDs. The tempo LCD has - and + nudges, a TAP key, and a beat LED that flashes amber on every beat and red on the downbeat. On phones the dock folds to the keys and the two readouts; **More** opens the rest.

**Feel.** Every press has a response: keys depress, pads light up with a ripple, steps pop, knobs turn with a detent click, and screens light up when switched. Knobs are grabbed and dragged up or down (hold Shift for fine control, double-click to centre, or use the scroll wheel); the slider underneath still works for the keyboard. The **Feel** menu in the header switches three channels: *Vibration* (the Vibration API, on phones and some laptops), *Click sounds* (tiny synthesized clicks on the live output, never part of an export), and *Animations* (also honours a system reduced-motion setting).

## What it does

**Starters.** The first visit powers the device on with a starter picker: seven genre templates (trap, boom bap, house, lo-fi, drill, afrobeats, pop) that each build a kit, drums, chords, a bass line and a short arrangement in a key, plus **Surprise me**. A three-step coach then walks through play, edit and tweak and ends on the two moves that finish a track: Build song and Export. **New from a starter** in the project menu does the same later.

**Key and scale.** The transport holds the project key (root and scale). **In key** snaps the piano roll, the on-screen keyboard, the computer keyboard and MIDI input to the scale and dims the other notes. **Chord** turns one key or click into a triad, seventh, spread or power chord, and **Write chords** fills a MIDI clip with one of 20 progressions in the key.

**Generators.** The step sequencer toolbar writes drum parts for the selected track: genre presets per role (kick, snare, hat, perc), a density-driven random pattern, a fill, named grooves (MPC swing, late snares, pushed, shuffle) that set timing, accents and swing for the whole pattern, and humanize. The piano roll writes a melody or a bass line over the chords on the other tracks (or the picked progression), in key. Quantize strength (0 to 100 percent) applies to recorded notes and Jam takes.

**Mix assistant.** The mixer's **Assist** menu holds one-click moves that create ordinary effects and routing: sidechain the bass to the kick, high-pass everything but drums and bass, glue the drums through a bus, widen the chord tracks, and a streaming-loudness limiter. The transport shows short-term loudness in LUFS.

**Song builder.** **Build song** in the arrangement lays a structure (loop, pop, electronic, hip-hop, slow build) out from one pattern; each section keeps only some roles of the pattern, and sections become markers on the ruler (click to jump, shift-click to remove, double-click to rename).

**Tracks.** Add as many as you like from the mixer: drum sampler (16 pads, auto-sliced; any pad can also hold its own sample via **To pad** or the library), pitched sampler (one sample played chromatically from a root note), synthesizer (two oscillators, sub, noise, resonant filter, ADSR, unison, glide, presets), audio track (microphone / line-in recording), and bus (group or send return). Rename, recolor, reorder, remove.

**Patterns and step sequencer.** Patterns are 1 to 16 bars at sixteenth resolution in 2/4 through 7/4. Toggle steps, right-click or long-press for velocity and microtiming, record pad hits live. Melodic tracks trigger their root note from the grid.

**Arrangement.** Clips live on lanes along a zoomable bar ruler. Pattern clips loop their pattern for their length, MIDI clips hold notes for a track, audio clips play recordings, automation clips move a parameter. Drag to move, drag the right edge to resize, double-click a lane to drop the current pattern, shift-drag the ruler for a loop region, click the ruler to seek. Snap follows the zoom level.

**Piano roll.** Click to add notes, drag to move, drag the right edge to resize, alt-drag for velocity, double-click to delete. The on-screen keyboard and the computer keyboard (A-L white keys, W-P black keys, Z/X octave) play the selected keys or synth track and record into a MIDI clip at the playhead while recording in song mode. Web MIDI controllers work after clicking **MIDI**.

**Recording.** Select an audio track, **Arm**, press record, then play the song. A count-in of 0 to 2 bars runs first; the recording is trimmed so the clip starts exactly on the downbeat. Monitor toggles live input through the track. Clips can be trimmed, faded, gained, and pitched. **Follow tempo** time-stretches a clip from its source BPM (recorded, typed or detected) to the project tempo without changing pitch; stretched copies are rendered in a worker and used by exports too.

**Mixing.** Each channel has a live meter, fader, pan, mute, solo, two insert toggles, sends to every bus, and an output selector (master or a bus). The rack holds any number of effects per track, pad, or master: filter, 3-band EQ, compressor (with sidechain from another track), delay, reverb, chorus, saturation, bitcrush, and limiter. The small **+** beside a knob creates an automation clip for it.

**Transport.** Tempo and swing change live without stopping. Metronome, loop, count-in, and 2/4–7/4 time signatures. The clock runs in an AudioWorklet, so playback continues when the tab is hidden.

**Projects.** Several projects live in IndexedDB; switch from the sidebar. The header badge says LOCAL ONLY because nothing leaves the browser; after about 150 edits (or a week with 20) without a bundle export the app asks for a backup. Firefox and Safari show a LIMITED badge listing what they lack (tab-audio sampling needs Chrome or Edge). New, duplicate, delete, import (JSON or ZIP bundle), and export. Unused audio is garbage-collected when a project is deleted. Saved projects from the original one-bar version migrate automatically.

**Library and packs.** Samples, kits and synth patches saved from the Sound Lab or the sample editor live in a cross-project library. **Packs** installs factory content: four packs of synthesized kits and patches (trap, house and club, lo-fi and soul, afro and pop).

**Export.** Render the song to WAV or MP3, export per-track stems as a ZIP of WAVs, export a project bundle (ZIP with project JSON plus every sample and recording) that re-imports anywhere, or export settings-only JSON. The app installs as a PWA and works offline after the first load.

Press **?** for the keyboard shortcut list and a glossary of terms (pattern, clip, lane, take, bus).

## Jam room (MPC mode)

The Jam page is a complete MPC-style sampler workflow built around the 4x4 pads, with an optional YouTube backing video.

- **Pads.** Up to four banks (A–D, 64 pads) per kit. Strike low on a pad for full velocity, high for soft; **Full level** forces maximum. Pads show MUTE / REV badges. The computer keys `1234 qwer asdf zxcv` play the current bank; MIDI notes 36–51 do too.
- **16 levels.** Spread the selected pad across all 16 pads by velocity or by tune (-8 to +7 semitones).
- **Note repeat.** Choose 1/4, 1/8, 1/16 or 1/32 and hold a pad for tempo-synced rolls, recorded like any other hit.
- **Recording.** **Record take** starts a looping take (1, 2, 4 or 8 bars) with count-in and metronome options; hits overdub pass after pass. **Quantize** snaps to 1/4, 1/8 or 1/16, or **Off** keeps your timing as microtiming. **Undo last hit**, **Erase** mode (tap a pad to remove its steps), **Clear kit**, **Clear take**. **Tap** sets the tempo.
- **Pad mute** mode mutes a pad in playback while you keep hitting it live.
- **Sample.** Record your microphone straight into the kit (or a new kit): it is auto-chopped onto the pads. **Resample** renders the current take to a sample on a new kit for layering and re-chopping.
- **Chop.** Threshold chopping with a sensitivity slider, equal regions (4–32), or **Slice here** to turn the selected pad's IN point into a new slice. Pads have trim, gain, tune, pan, attack, release, loop, choke group, reverse, mute, a name, and their own effects.
- **Add to song** copies the take into an independent pattern clip at the end of the arrangement.

### Sampling the backing video

Paste a YouTube watch, share, Shorts, or live URL and **Load video**. The embed never hands its audio to the page, so sampling goes through the browser's tab-audio share:

1. **Connect tab audio.** Chrome (or Edge) asks you to share this tab; tick **Share tab audio**. This happens once per session.
2. Scrub the video and **set** IN and OUT at the current time, or type them. **Play IN** previews the region.
3. **Sample IN → OUT** seeks, plays, captures exactly that region, pauses, and auto-chops it onto the current kit (or a new kit). **Sample video live** records whatever plays until you stop. Your pads are muted during capture so only the video lands in the sample.

The result is an ordinary sample: chop it, trim pads, tune, reverse, and it plays back and exports like anything else. The embedded player itself is still excluded from exports. Tab-audio capture needs a desktop Chromium browser; Safari and Firefox fall back to loading audio files. Only sample material you have the right to use.

## Architecture

```text
src/audio/     engine (shared live/offline step scheduler), graph (buses, sends, voices, meters,
               automation, loudness tap), effects, synth, clock (AudioWorklet ticker), recorder
               (worklet capture), midi, timing (lookahead scheduler with live tempo, seek, loop),
               slicing, stretch (WSOLA time-stretch + worker), tempo (BPM detection), wav
src/state/     types (schema v5), migrate (v0 -> v5), defaults, arrangement (clip math), automation,
               actions, mpc (pad modes, note repeat, sampling, resample), sampling (pad banks,
               chop assignment), store (Zustand + Immer patches), jam, scale (keys, chords,
               progressions), performance (scale lock + chord mode for live input), backup,
               generate (drum presets, Euclidean and density patterns, grooves, humanize, melody
               and bass), mixAssistant, songBuilder
src/templates/ genre starters built through the tutorial helpers
src/content/   factory packs (kits rendered with the drum synth, synth patches)
src/db/        IndexedDB: multiple projects, audio blobs, garbage collection, import
src/export/    MP3 (lamejs in a worker), ZIP bundles (fflate)
src/components Timeline, PianoRoll, AudioClipEditor, AutomationEditor, SynthPanel, KeyboardPiano,
               StepSequencer, PadGrid, WaveformEditor, Mixer, EffectRack, Transport, JamPanel, Welcome
src/ui/        feel (vibration, click sounds, press animations, preferences)
src/device.css the hardware skin: chassis, LCDs, LEDs, keys, pads, knobs, screens, motion
tests/         Chromium Web Audio and UI integration tests
```

One `scheduleStep` function drives both live playback and offline rendering so exports match what you hear. Clip positions are in beats; steps are sixteenths. History stores Immer patches, bounded to 100 commands, and edits persist 500 ms after they stop.

## /poetry

`site/poetry/` is a gouache bookcase on cream paper: warm wood, a plant, a candle and a mug on the planks, each poem a spine in brick, salmon, ochre, sage or navy with a painted band, dots or stripes (colour, width and height come from the poem). Only as many planks as the poems need are drawn. A click opens the poem as a ruled, foxed notebook page written in blue-black ink (a handwriting face with a touch of bleed), the text exactly as typed, and arrow keys page through the shelf. The author can lay a book flat (⟳ on the spine, or from the open page); flat books stack on whatever flat books are under them. The poems live on the server (`api/poetry.ts`, the same private Blob store and the same account as the scoreboard). **Sign in** turns on **New poem**, Edit and Delete, and lets you drag any spine to any spot on any plank (the spot is saved with the poem); everyone else just reads. New poems take the first free gap from the top plank down.

## /roadies

`public/roadies/` is a separate static page, the Roadies Fantasy scoreboard, served at `/roadies` beside the studio (its own Vercel rewrite; the service worker leaves it alone). The scores are shared: `api/roadies.ts` keeps one copy in a private Vercel Blob (`roadies/state.json`) and every open page polls it, so a change shows up for everyone within a few seconds.

One scorer account can change it. **Sign in to score** on the page asks for the username and password held in the `ROADIES_USER` and `ROADIES_PASSWORD` environment variables (set with `vercel env add`); the sign-in lasts a year on that device, and changing the password signs every device out. Anyone else sees a read-only board. Writes carry the revision they were based on, so two scorers editing at once get a reload instead of a lost change. `public/roadies/state.json` (refreshed with `npm run roadies` from an Export) is only the fallback shown while the server is empty or unreachable.

## /movie

`public/movie/` is Subtitled: drop, choose or paste a photo (or press **Try the sample still**), type a line and an optional reply, then pick a look. Sixteen subtitle styles in four groups: cinema and discs (Cinema, DVD yellow, Arthouse, Hong Kong '90s, Silent film intertitle), television (VHS with timecode, Closed caption, Teletext 888, Karaoke), streaming and fansubs (Streaming, Anime, Fansub), titles and internet (Trailer, Lyric, Social caption, Impact). Twelve colour moods, six frames (original, 16:9, 2.39:1, 1:1, 4:5, 9:16), letterbox bars, grain, a corner credit, and a mood-strength slider. Drag on the picture to move the subtitle. Download as PNG or JPG, copy to the clipboard, or share from a phone. Everything is drawn on a canvas in the browser; nothing is uploaded.

## Tests

```sh
npm test            # unit: scheduler, migration, arrangement, automation, slicing, WAV, history, Jam
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e    # real Chromium audio and UI flows
npm run check       # lint + format check + unit + build
```

## Limits

- Audio clips follow tempo by position only; they are not time-stretched.
- Sidechain ducking is triggered by the source track's notes rather than by its audio level.
- Offline export is limited to 10 minutes of arrangement plus a tail.
- Chromium is tested. Safari and Firefox need manual checks for codec and worklet behavior.
- No collaboration or cloud sync; storage is the browser's IndexedDB, so keep bundle exports as backups.
