import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { build } from 'vite'

const ROUND = '/#/practice?team=roso-gc&round=74961e69' // Pearl, from Fade's seat on the site they hit: every clue is within earshot

interface Heard { left: number; right: number; peak: number; end: number; bright: number }
interface Wanted { kind: string; own: boolean; metres: number; right: number; up: number }

/** The app's own sound module, bundled as it ships and given to an empty page. */
let code = ''
test.beforeAll(async () => {
  const out = await build({ configFile: false, logLevel: 'silent', build: { write: false, lib: { entry: join(import.meta.dirname, '../../src/sound.ts'), name: 'sound', formats: ['iife'] } } })
  const [first] = Array.isArray(out) ? out : [out]
  if (!first || !('output' in first)) throw new Error('nothing was built')
  code = first.output[0].code
})

/** Renders one clue without a loudspeaker, and measures what reaches each ear. */
async function render(page: Page, wanted: Partial<Wanted>): Promise<Heard> {
  return page.evaluate(async (w) => {
    const { Ears } = (window as unknown as { sound: typeof import('../../src/sound.ts') }).sound
    const ctx = new OfflineAudioContext(2, 44100 * 5, 44100)
    new Ears(ctx).play({ index: 0, at: 0, kind: 'steps', own: true, metres: 0, right: 0, up: 0, ...w }, 0.01)
    const buffer = await ctx.startRendering()
    const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)]
    const power = (d: Float32Array) => Math.sqrt(d.reduce((a, v) => a + v * v, 0) / 44100)
    let peak = 0, end = 0, turns = 0, loud = 0
    for (let i = 1; i < l.length; i++) {
      const v = Math.max(Math.abs(l[i]!), Math.abs(r[i]!))
      peak = Math.max(peak, v)
      if (v > 0.002) end = i / 44100
      if (Math.abs(l[i]! + r[i]!) > 0.004) { loud++; if (Math.sign(l[i]! + r[i]!) !== Math.sign(l[i - 1]! + r[i - 1]!)) turns++ }
    }
    return { left: power(l), right: power(r), peak, end, bright: turns / Math.max(loud, 1) }
  }, wanted)
}

test.describe('the sounds', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('about:blank')
    await page.addScriptTag({ content: code })
    // the direction tables load on a thread of their own: rendering starts once they are there, as a round does
    await page.evaluate(async () => {
      const { Ears } = (window as unknown as { sound: typeof import('../../src/sound.ts') }).sound
      ;(window as unknown as { warm: unknown }).warm = new Ears(new OfflineAudioContext(2, 128, 44100))
      await new Promise((done) => setTimeout(done, 400))
    })
  })

  test('every kind of clue has a sound that can be heard, stays below the ceiling and ends', async ({ page }) => {
    const kinds = await page.evaluate(() => Object.keys((window as unknown as { sound: typeof import('../../src/sound.ts') }).sound.VOICES))
    expect(kinds.sort()).toEqual(['boost', 'damage', 'decoy', 'fight', 'flash', 'lost', 'move', 'scan', 'smoke', 'star', 'steps', 'stun', 'trap', 'wall', 'won'])
    for (const kind of kinds)
      for (const own of [true, false]) {
        const heard = await render(page, { kind, own, metres: own ? 10 : 0, up: own ? 10 : 0 })
        expect(heard.left + heard.right, `${kind} can be heard`).toBeGreaterThan(0.008)
        expect(heard.peak, `${kind} does not clip`).toBeLessThan(1)
        expect(heard.end, `${kind} ends`).toBeLessThan(3.6)
      }
  })

  test('a sound on the right is louder in the right ear, and one on the left in the left', async ({ page }) => {
    for (const kind of ['steps', 'fight', 'smoke']) {
      const [right, left] = [await render(page, { kind, metres: 12, right: 12 }), await render(page, { kind, metres: 12, right: -12 })]
      expect(right.right / right.left, kind).toBeGreaterThan(1.3)
      expect(left.left / left.right, kind).toBeGreaterThan(1.3)
    }
  })

  test('a far sound is quieter and duller than a near one', async ({ page }) => {
    for (const kind of ['steps', 'fight']) {
      const [near, far] = [await render(page, { kind, metres: 4, up: 4 }), await render(page, { kind, metres: 28, up: 28 })]
      expect(far.left + far.right, kind).toBeLessThan((near.left + near.right) / 2)
      expect(far.bright, kind).toBeLessThan(near.bright)
    }
  })

  test('ten clues in one second stay below the ceiling', async ({ page }) => {
    const peak = await page.evaluate(async () => {
      const { Ears } = (window as unknown as { sound: typeof import('../../src/sound.ts') }).sound
      const ctx = new OfflineAudioContext(2, 44100 * 4, 44100)
      const ears = new Ears(ctx)
      for (let i = 0; i < 10; i++) ears.play({ index: i, at: 0, kind: i % 2 ? 'fight' : 'lost', own: true, metres: 0, right: 0, up: 0 }, 0.1 * i)
      const buffer = await ctx.startRendering()
      return [0, 1].reduce((top, ear) => buffer.getChannelData(ear).reduce((a, v) => Math.max(a, Math.abs(v)), top), 0)
    })
    expect(peak).toBeLessThan(1)
  })

  test('the radio sounds the same in both ears', async ({ page }) => {
    const heard = await render(page, { kind: 'fight', own: false })
    expect(heard.left / heard.right).toBeGreaterThan(0.9)
    expect(heard.left / heard.right).toBeLessThan(1.1)
  })
})

test('the round is heard as it plays, and M turns the sound off and on', async ({ page }) => {
  await page.addInitScript(() => {
    const counted = window as unknown as { near: number }
    counted.near = 0
    const panner = AudioContext.prototype.createPanner
    AudioContext.prototype.createPanner = function () { counted.near++; return panner.call(this) }
  })
  const near = () => page.evaluate(() => (window as unknown as { near: number }).near)
  await page.clock.install({ time: new Date('2026-12-22T10:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-22T10:00:01Z'))
  await page.goto(ROUND)
  await expect(page.getByRole('button', { name: 'Play the round' })).toBeVisible()
  expect(await near()).toBe(0)
  const tables = 1 // the panner that loads the direction tables, made with each pair of ears
  await page.keyboard.press('Enter')
  await page.clock.runFor(14_000)
  const heard = await near()
  expect(heard - tables).toBeGreaterThan(2)
  await expect(page.locator('.from-there').first()).toBeVisible()
  await page.keyboard.press('m')
  await expect(page.getByRole('button', { name: 'Sound off' })).toBeVisible()
  await page.clock.runFor(20_000)
  await page.locator('.worth button').first().click()
  expect(await near()).toBe(heard)
  await page.keyboard.press('m')
  await page.locator('.worth button').first().click()
  expect(await near()).toBe(heard + tables + 1)
})

test.describe('what is still sounding stops', () => {
  const stops: [string, (page: Page) => Promise<void>][] = [
    ['with the sound off', (page) => page.keyboard.press('m')],
    ['after “It’s”', async (page) => { await page.keyboard.press('a'); await page.keyboard.press('a') }],
    ['on another page', (page) => page.getByRole('link', { name: 'Scout', exact: true }).click()],
  ]
  for (const [name, stop] of stops)
    test(name, async ({ page }) => {
      await page.addInitScript(() => {
        const seen = window as unknown as { tap?: AnalyserNode }
        const connect = AudioNode.prototype.connect as (this: AudioNode, ...to: unknown[]) => AudioNode
        // everything that goes to the loudspeaker also goes to an analyser, kept running by a silent source
        AudioNode.prototype.connect = function (this: AudioNode, ...to: unknown[]) {
          if (to[0] === this.context.destination) {
            if (!seen.tap) {
              seen.tap = this.context.createAnalyser()
              const silence = this.context.createConstantSource()
              silence.offset.value = 0
              connect.call(silence, seen.tap)
              silence.start()
            }
            connect.call(this, seen.tap)
          }
          return connect.apply(this, to)
        } as typeof AudioNode.prototype.connect
      })
      const loud = () => page.evaluate(() => {
        const d = new Float32Array(2048)
        ;(window as unknown as { tap?: AnalyserNode }).tap?.getFloatTimeDomainData(d)
        return Math.max(...d.map(Math.abs))
      })
      // the page clock stops the round just after a run of seven steps has begun; the sound itself goes on in real time
      await page.clock.install({ time: new Date('2026-12-22T10:00:00Z') })
      await page.clock.pauseAt(new Date('2026-12-22T10:00:01Z'))
      await page.goto('/#/practice?team=roso-gc&round=6f7daba1')
      await page.getByRole('button', { name: 'Play the round' }).click()
      await page.clock.runFor(15_750)
      await expect.poll(loud, { timeout: 3000, intervals: [30] }).toBeGreaterThan(0.001)
      await stop(page)
      await page.clock.runFor(250)
      await page.waitForTimeout(150)
      const after: number[] = []
      for (let i = 0; i < 8; i++) { after.push(await loud()); await page.waitForTimeout(50) }
      expect(Math.max(...after)).toBeLessThan(0.0005)
    })
})
