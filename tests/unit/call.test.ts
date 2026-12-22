import { describe, expect, it } from 'vitest'
import { ahead, behindClues, judge, press, spoken, type Call } from '../../src/core/call.ts'
import { round, still } from './helpers.ts'

const said = (t: number, site: string, sure = false): Call => ({ t, site, sure })

describe('pressing a site', () => {
  it('once says could be, twice says it’s', () => {
    const twice = press(press([], 'B', 10), 'B', 12)
    expect(twice.map(spoken)).toEqual(['Could be B', 'It’s B'])
  })
  it('a third time changes nothing', () => {
    const calls = [said(1, 'B'), said(2, 'B', true)]
    expect(press(calls, 'B', 3)).toBe(calls)
  })
  it('on another site starts over with could be', () => expect(press([said(1, 'B', true)], 'A', 3).at(-1)).toEqual(said(3, 'A')))
})

describe('the verdict', () => {
  it('is in time when the seconds shown are the seconds needed, whatever the binary fraction', () => {
    const r = round({ hit: 41.9 }, { runs: still(8.4) }) // two need 6.4 s, and 41.9 - 35.5 is 6.3999999... in floating point
    expect(judge(r, [said(35.5, 'B')]).verdict).toBe('in time')
  })
  const r = round() // B is hit at 40 s, clear at 30 s, three players need 6 s and two need 4 s
  it.each([
    ['in time with exactly enough seconds for three', [said(34, 'B')], 'in time', 6],
    ['in time with exactly enough seconds for two', [said(36, 'B')], 'in time', 4],
    ['late one tenth of a second after that', [said(36.1, 'B')], 'late', 3.9],
    ['wrong when the last call is another site', [said(20, 'B'), said(35, 'A')], 'wrong', 0],
    ['no call when nothing was said', [], 'no call', 0],
    ['no call when the only call came after the hit', [said(41, 'B')], 'no call', 0],
  ] as const)('is %s', (_, calls, verdict, bought) => {
    const o = judge(r, [...calls])
    expect(o.verdict).toBe(verdict)
    expect(o.bought).toBeCloseTo(bought, 9)
  })
  it('counts from the first call that was never taken back', () => {
    expect(judge(r, [said(18, 'B'), said(20, 'A'), said(25, 'B'), said(30, 'B', true)]).bought).toBe(15)
  })
  it('remembers an it’s that sent the team the wrong way, even when corrected', () => {
    expect(judge(r, [said(18, 'A', true), said(25, 'B')])).toMatchObject({ verdict: 'in time', pulled: true })
    expect(judge(r, [said(18, 'A'), said(25, 'B')]).pulled).toBe(false)
  })
})

describe('against the clues', () => {
  const r = round()
  it('a call after the tell is behind by that much', () => expect(behindClues(r, judge(r, [said(32.5, 'B')]))).toBe(2.5))
  it('a call before the tell is not behind, and more than a second early is a guess', () => {
    const early = judge(r, [said(20, 'B')])
    expect(behindClues(r, early)).toBe(0)
    expect(ahead(r, early)).toBe(true)
    expect(ahead(r, judge(r, [said(29.5, 'B')]))).toBe(false)
  })
  it('a wrong call has no delay to measure', () => expect(behindClues(r, judge(r, [said(32, 'A')]))).toBeNull())
})
