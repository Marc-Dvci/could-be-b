/** Every clue makes a sound of its own, built from noise and tones. A near one comes from its direction, the others over the radio. */
import { cutoff, EARSHOT, level, type Sound } from './core/hear.ts'
import { rng } from './core/set.ts'

type Ctx = BaseAudioContext
/** Writes one sound into `out`, starting at `t`. */
type Voice = (ctx: Ctx, out: AudioNode, t: number, noise: AudioBuffer) => void

const LOUD = 0.9
const MASTER = 0.5

function hiss(ctx: Ctx, seconds: number): AudioBuffer {
  const next = rng('hiss')
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = next() * 2 - 1
  return buffer
}

/** The echo of a stone hall, nine tenths of a second long, different in each ear. */
function hall(ctx: Ctx): AudioBuffer {
  const next = rng('hall')
  const buffer = ctx.createBuffer(2, Math.round(ctx.sampleRate * 0.9), ctx.sampleRate)
  for (const ear of [0, 1]) {
    const data = buffer.getChannelData(ear)
    let low = 0
    for (let i = 0; i < data.length; i++) {
      const at = i / data.length
      low += (next() * 2 - 1 - low) * (0.5 - 0.4 * at) // the end of the echo is darker than its start
      data[i] = low * (1 - at) ** 3
    }
  }
  return buffer
}

/** A level that jumps up and dies away. */
function fade(ctx: Ctx, out: AudioNode, t: number, peak: number, seconds: number, rise = 0.002): GainNode {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(peak, t + rise)
  g.gain.exponentialRampToValueAtTime(0.0001, t + rise + seconds)
  g.connect(out)
  return g
}

interface Burst { at: number; type: BiquadFilterType; from: number; to?: number; q?: number; peak: number; seconds: number; rise?: number; skip?: number }

function burst(ctx: Ctx, out: AudioNode, noise: AudioBuffer, { at, type, from, to = from, q = 0.8, peak, seconds, rise = 0.002, skip = 0 }: Burst): void {
  const source = ctx.createBufferSource()
  source.buffer = noise
  const filter = ctx.createBiquadFilter()
  filter.type = type
  filter.Q.value = q
  filter.frequency.setValueAtTime(from, at)
  filter.frequency.exponentialRampToValueAtTime(to, at + rise + seconds)
  source.connect(filter).connect(fade(ctx, out, at, peak, seconds, rise))
  source.start(at, skip % 1.2, rise + seconds + 0.05)
}

function tone(ctx: Ctx, out: AudioNode, at: number, from: number, to: number, peak: number, seconds: number, rise = 0.004, type: OscillatorType = 'sine'): void {
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(from, at)
  osc.frequency.exponentialRampToValueAtTime(to, at + rise + seconds)
  osc.connect(fade(ctx, out, at, peak, seconds, rise))
  osc.start(at)
  osc.stop(at + rise + seconds + 0.05)
}

const footfall: Voice = (ctx, out, t, noise) => {
  const next = rng(`step ${Math.round(t * 1000)}`)
  const force = 0.8 + next() * 0.4
  burst(ctx, out, noise, { at: t, type: 'bandpass', from: 170 + next() * 50, to: 90, q: 1.1, peak: 2.4 * force, seconds: 0.085, skip: next() })
  burst(ctx, out, noise, { at: t + 0.016 + next() * 0.01, type: 'bandpass', from: 1500 + next() * 900, q: 0.7, peak: 0.24 * force, seconds: 0.05, rise: 0.006, skip: next() })
}

const shots = (count: number, every: number, bright: number): Voice => (ctx, out, t, noise) => {
  for (let i = 0; i < count; i++) {
    const at = t + i * every
    burst(ctx, out, noise, { at, type: 'highpass', from: 2200 * bright, peak: 0.5, seconds: 0.014, rise: 0.0005, skip: i * 0.13 })
    burst(ctx, out, noise, { at, type: 'lowpass', from: 3000 * bright, to: 380, peak: 0.75, seconds: 0.15, rise: 0.001, skip: 0.3 + i * 0.11 })
    tone(ctx, out, at, 165 * bright, 46, 0.8, 0.12, 0.001)
  }
}

const notes = (pitches: number[], every: number, peak: number, seconds: number, type: OscillatorType = 'triangle', delay = 0): Voice => (ctx, out, t) =>
  pitches.forEach((hz, i) => tone(ctx, out, t + delay + i * every, hz, hz, peak, seconds, 0.008, type))

const both = (...voices: Voice[]): Voice => (ctx, out, t, noise) => voices.forEach((v) => v(ctx, out, t, noise))
const later = (delay: number, voice: Voice): Voice => (ctx, out, t, noise) => voice(ctx, out, t + delay, noise)
const air = (b: Omit<Burst, 'at'>): Voice => (ctx, out, t, noise) => burst(ctx, out, noise, { ...b, at: t })

/** What each kind of clue sounds like. A run is seven steps at the pace of a player with the knife out. */
export const VOICES: Record<string, Voice> = {
  steps: (ctx, out, t, noise) => { for (let i = 0; i < 7; i++) footfall(ctx, out, t + i * 0.29, noise) },
  fight: both(shots(4, 0.103, 1), later(0.5, shots(3, 0.09, 1.35))),
  lost: both(shots(3, 0.103, 1.2), notes([311, 208], 0.17, 0.3, 0.4, 'triangle', 0.36)),
  won: both(shots(2, 0.103, 1), notes([415, 622], 0.13, 0.26, 0.34, 'triangle', 0.28)),
  smoke: both(air({ type: 'bandpass', from: 1100, to: 240, q: 0.7, peak: 0.9, seconds: 1, rise: 0.07 }), (ctx, out, t) => tone(ctx, out, t, 130, 62, 0.5, 0.35, 0.03)),
  star: notes([988, 1480, 1976], 0.07, 0.13, 0.9, 'sine'),
  flash: both((ctx, out, t) => tone(ctx, out, t, 1500, 4600, 0.16, 0.34, 0.16), later(0.42, air({ type: 'highpass', from: 1800, peak: 0.7, seconds: 0.09, rise: 0.001 }))),
  scan: both(...[0, 0.36, 0.72].map((at, i) => later(at, (ctx, out, t) => tone(ctx, out, t, 1320, 1250, 0.3 - i * 0.08, 0.42, 0.005)))),
  stun: both((ctx, out, t) => tone(ctx, out, t, 74, 58, 0.42, 0.7, 0.03, 'sawtooth'), (ctx, out, t) => tone(ctx, out, t, 79, 61, 0.42, 0.7, 0.03, 'sawtooth')),
  damage: both(...[0, 0.06, 0.15, 0.21, 0.33, 0.4, 0.55].map((at, i) => later(at, air({ type: 'bandpass', from: 900 - i * 70, q: 1.6, peak: 0.95 - i * 0.09, seconds: 0.13, rise: 0.004, skip: i * 0.17 })))),
  wall: both(air({ type: 'lowpass', from: 170, to: 90, peak: 2.6, seconds: 1.1, rise: 0.14 }), air({ type: 'bandpass', from: 900, to: 520, q: 0.8, peak: 0.55, seconds: 0.8, rise: 0.12 }), (ctx, out, t) => tone(ctx, out, t, 58, 44, 0.45, 0.9, 0.12)),
  trap: both(...[0, 0.11].map((at) => later(at, both(air({ type: 'highpass', from: 2600, peak: 0.55, seconds: 0.018, rise: 0.0005 }), (ctx, out, t) => tone(ctx, out, t, 820, 640, 0.25, 0.05))))),
  move: air({ type: 'bandpass', from: 420, to: 2700, q: 1.8, peak: 1.3, seconds: 0.24, rise: 0.09 }),
  boost: notes([523, 659, 784], 0.09, 0.15, 0.3, 'sine'),
  decoy: both(...[0, 0.33, 0.64].map((at) => later(at, footfall))),
}

/** Decibels that bring the kinds close together, near and over the radio. Fights stay the loudest and steps come next, because they say the most. */
const TRIM: Record<string, [number, number]> = {
  steps: [11, 13], fight: [-2, 2], lost: [-2, 3], won: [-1, 1], smoke: [-3, -1], star: [5, -2], flash: [4, 0], scan: [10, 0], stun: [-2, 5], damage: [13, 8],
  wall: [-6, 6], trap: [10, 5], move: [8, 3], boost: [7, 2], decoy: [9, 14],
}

/** Plays clues into any audio context, live or offline. */
export class Ears {
  private readonly ctx: Ctx
  private readonly out: DynamicsCompressorNode
  private readonly room: ConvolverNode
  private readonly noise: AudioBuffer
  private readonly master: GainNode
  /** Held so that the browser loads its direction tables at the first key, before the first clue needs them. */
  readonly ready: PannerNode

  constructor(ctx: Ctx, to: AudioNode = ctx.destination) {
    this.ctx = ctx
    this.noise = hiss(ctx, 2)
    this.out = ctx.createDynamicsCompressor() // two fights at once stay below the ceiling
    this.out.threshold.value = -14
    this.out.ratio.value = 6
    this.out.attack.value = 0.002
    this.out.release.value = 0.18
    this.room = ctx.createConvolver()
    this.room.buffer = hall(ctx)
    this.room.connect(this.out)
    this.ready = ctx.createPanner()
    this.ready.panningModel = 'HRTF'
    this.master = ctx.createGain()
    this.master.gain.value = MASTER // a browser's compressor makes up for what it takes away
    this.out.connect(this.master).connect(to)
  }

  /** Fades out everything already started or planned, echo included. These ears stay deaf afterwards. */
  stop(): void {
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02)
    setTimeout(() => this.master.disconnect(), 200)
  }

  play(sound: Sound, at = this.ctx.currentTime): void {
    const voice = VOICES[sound.kind]
    if (!voice) return
    const { ctx } = this
    const from = ctx.createGain()
    const loud = LOUD * 10 ** ((TRIM[sound.kind]?.[sound.own ? 0 : 1] ?? 0) / 20)
    if (sound.own) {
      const dull = ctx.createBiquadFilter()
      dull.type = 'lowpass'
      dull.Q.value = 0.4
      dull.frequency.value = cutoff(sound.metres)
      from.gain.value = loud * level(sound.metres)
      const ear = ctx.createPanner()
      ear.panningModel = 'HRTF'
      ear.rolloffFactor = 0 // level() decides how loud a distance is
      // the player faces the top of the map; a sound on top of them comes from straight ahead
      const far = Math.max(sound.metres, 1)
      ear.positionX.value = sound.right / far
      ear.positionZ.value = sound.metres < 1 ? -1 : -sound.up / far
      const echo = ctx.createGain()
      echo.gain.value = 0.1 + 0.42 * (sound.metres / EARSHOT)
      from.connect(dull).connect(ear).connect(this.out)
      dull.connect(echo).connect(this.room)
    } else {
      from.gain.value = loud * 0.5
      const low = ctx.createBiquadFilter()
      const high = ctx.createBiquadFilter()
      low.type = 'highpass'
      low.frequency.value = 520
      high.type = 'lowpass'
      high.frequency.value = 2600
      from.connect(low).connect(high).connect(this.out)
      burst(ctx, high, this.noise, { at, type: 'bandpass', from: 1800, q: 0.9, peak: 0.1, seconds: 0.05, rise: 0.004 }) // the key of the radio
    }
    voice(ctx, from, sound.own ? at : at + 0.06, this.noise)
  }
}

let live: { ctx: AudioContext; ears: Ears | null } | null = null

/** The page's ears, made at the first key or click because browsers keep a page silent before one. */
export function ears(): Ears | null {
  if (typeof AudioContext === 'undefined') return null
  live ??= { ctx: new AudioContext(), ears: null }
  if (live.ctx.state === 'suspended') void live.ctx.resume()
  return (live.ears ??= new Ears(live.ctx))
}

/** Silence now, whatever was still sounding. The next clue starts afresh. */
export function hush(): void {
  live?.ears?.stop()
  if (live) live.ears = null
}

const MUTED = 'could-be-b/muted'
let muted: boolean | null = null

export function isMuted(): boolean {
  if (muted === null)
    try {
      muted = localStorage.getItem(MUTED) === '1'
    } catch {
      muted = false
    }
  return muted
}

export function setMuted(to: boolean): void {
  muted = to
  try {
    if (to) localStorage.setItem(MUTED, '1')
    else localStorage.removeItem(MUTED)
  } catch {
    // private windows may refuse storage: the choice then lasts as long as the page
  }
}
