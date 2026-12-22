import { describe, expect, it } from 'vitest'
import { average, columns, everyone, ladder } from '../../src/core/gap.ts'
import type { TeamGap } from '../../src/core/types.ts'
import { between, clueLine, day, percent, period, plural, seconds, standing, thatDay, worthOf } from '../../src/core/words.ts'
import { spreadOut, stack } from '../../src/board/Strip.tsx'
import { link, parse } from '../../src/route.ts'
import { clue, gaps, model, round, shipped, teams } from './helpers.ts'

describe('the figures on the first page', () => {
  const c9 = gaps.teams['Cloud9 GC']!
  const { test } = gaps.all
  const shares = (lead: number) => test.curve.find((c) => c[0] === lead)!.slice(1).map((v) => Math.round(v * 100))
  it('at the moment the clues were enough, 3.2 Cloud9 GC players could still get there, and 0.8 were on the site in the end, over 57 attacks', () => {
    const { clear, could, on } = average(c9)
    expect([clear, could.toFixed(1), on.toFixed(1), c9.hits.length]).toEqual([57, '3.2', '0.8', 57])
  })
  it('for all teams together it is 3.3 and 0.9', () => {
    const { could, on } = everyone(gaps)
    expect([could.toFixed(1), on.toFixed(1)]).toEqual(['3.3', '0.9'])
  })
  it('the columns of the chart add up to the averages of the headline', () => {
    const add = (i: 4 | 5) => c9.hits.reduce((sum, h) => sum + h[i], 0)
    expect([add(4), add(5)]).toEqual([c9.could, c9.on])
    for (const h of c9.hits) for (const n of [h[4], h[5]]) expect(n >= 0 && n <= 5).toBe(true)
  })
  it('defences held 38% with nobody on the site and 51% with three or more, and more players never went with fewer rounds held', () => {
    const line = ['0', '1', '2', '3'].map((k) => test.held[k]!)
    expect([percent(...line[0]!), percent(...line[3]!)]).toEqual(['38%', '51%'])
    const rates = line.map(([kept, of]) => kept / of)
    expect(rates).toEqual([...rates].sort((a, b) => a - b))
  })
  it('ranks only teams with enough attacks, the most players on the site first', () => {
    const l = ladder(gaps)
    expect(l.every((t) => t.clear >= 25)).toBe(true)
    expect(l.map((t) => t.on)).toEqual(l.map((t) => t.on).sort((a, b) => b - a))
    expect(l.find((t) => t.team === 'Cloud9 GC')!.on).toBe(average(c9).on)
  })
  it('fifteen seconds ahead the clues are 56% right and 84% can still get there, seven seconds ahead 73% and 43%, one second ahead 88% and 21%', () => {
    expect([shares(15), shares(7), shares(1)].map((v) => v.slice(0, 2))).toEqual([[56, 84], [73, 43], [88, 21]])
    expect(test.curve.find((c) => c[0] === test.lead)![1]).toBe(test.clues)
  })
  it('second by second the clues only get better, fewer can still get there until only those on the site are left, and that share stays at one in five', () => {
    expect(test.curve.map((c) => c[0])).toEqual([15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1])
    for (const [i, now] of test.curve.entries()) {
      const next = test.curve[i + 1]
      if (next) expect(next[1], `${now[0]} s`).toBeGreaterThan(now[1])
      if (next && now[0] > 2) expect(next[2], `${now[0]} s`).toBeLessThan(now[2])
      expect(Math.abs(now[3] - 0.2), `${now[0]} s`).toBeLessThan(0.02)
      expect(now[2]).toBeGreaterThanOrEqual(now[3])
    }
    expect(Math.round(test.arrived * 100)).toBe(21)
  })
  it('the two lines cross eleven seconds out, as the page says', () => {
    const near = test.curve.toSorted((a, b) => Math.abs(a[1] - a[2]) - Math.abs(b[1] - b[2]))[0]!
    expect([near[0], shares(12)[1]! > shares(12)[0]!, shares(10)[1]! < shares(10)[0]!]).toEqual([11, true, true])
  })
  it('the favourite site is no better a guess in any kind of round: every interval holds zero', () => {
    expect(test.situations.map((s) => s.name).toSorted()).toEqual(['ahead', 'behind', 'eco', 'first half', 'full buy', 'half buy', 'level', 'pistol round', 'second half'])
    for (const { name, gain: [, low, high] } of test.situations) expect(low < 0 && high > 0, name).toBe(true)
  })
  it('orders the columns from the best guarded attack to the least', () => {
    const hits: TeamGap['hits'] = [['a', 'split', 'X', 10, 3, 0, true, true], ['b', 'split', 'X', 9, 3, 2, false, true], ['c', 'split', 'X', 7, 5, 0, true, false], ['d', 'split', 'X', 8, 5, 0, true, false]]
    expect(columns({ hits }).map((h) => h[0])).toEqual(['b', 'd', 'c', 'a'])
  })
  it('a team without a clear attack has averages of zero', () => expect(average({ clear: 0, could: 0, on: 0 })).toEqual({ clear: 0, could: 0, on: 0 }))
  it('every column marked playable has its round in the pack', () => {
    const ids = new Set(shipped.map((r) => r.id))
    for (const h of c9.hits.filter((x) => x[7])) expect(ids.has(h[0])).toBe(true)
  })
  it('the opponent list matches the rounds that ship', () => {
    for (const t of teams) expect(Object.values(t.maps).reduce((a, b) => a + b, 0)).toBe(shipped.filter((r) => r.attack === t.name).length)
  })
})

describe('words', () => {
  it.each([
    [{ on: 2, living: 5, held: true }, 'When the attack arrived, Us had two of its five players on B. It held the round.'],
    [{ on: 1, living: 3, held: false }, 'When the attack arrived, Us had one of its three living players on B. It lost the round.'],
    [{ on: 0, living: 4, held: false }, 'When the attack arrived, Us had nobody on B. It lost the round.'],
    [{ on: 2, living: 2, held: true }, 'When the attack arrived, Us had all two of its living players on B. It held the round.'],
    [{ on: 1, living: 1, held: true }, 'When the attack arrived, Us had its last player on B. It held the round.'],
    [{ on: 0, living: 0, held: false }, 'When the attack arrived, Us had nobody left. It lost the round.'],
  ])('says who the real defence had on the site: %j', (did, text) => {
    expect(thatDay({ defence: 'Us', site: 'B', ...did })).toBe(text)
  })

  const sent = (...all: [number, number][]) => all.map(([slot, seconds]) => ({ slot, seconds, way: [] }))
  it.each([
    [8, sent([5, 2], [7, 4], [6, 6]), true, 'With your call, three players could be at B 2.0 s before the hit. Skye is the last to arrive.'],
    [8, sent([7, 2], [5, 6]), true, 'With your call, two players could be at B 2.0 s before the hit. You are the last to arrive.'],
    [8, sent([7, 2]), true, 'With your call, one player could be at B 6.0 s before the hit.'],
    [4, sent([5, 2], [7, 4], [6, 6]), true, 'Your call left 4.0 s. Three players need 6.0 s to be at B.'],
    [1, [], true, 'Your call left 1.0 s, with nobody alive to send.'],
    [10, sent([5, 2], [7, 4], [6, 6]), false, 'Called when the clues were enough, three players could have been there 4.0 s before the hit.'],
  ])('says what a call that left %s s was worth: %#', (bought, runners, made, text) => expect(worthOf(round(), bought, runners, made)).toBe(text))

  it.each([
    [{ round: 1, score: [0, 0] as [number, number] }, 'Round 1 of the map, a pistol round, level at 0.'],
    [{ round: 14, score: [5, 8] as [number, number] }, 'Round 14 of the map, your team trails 5 to 8.'],
    [{ round: 20, score: [11, 8] as [number, number] }, 'Round 20 of the map, your team leads 11 to 8.'],
    [{ round: 3, score: [1, 0] as [number, number] }, 'Your team leads 1 to 0.'],
  ])('says where the match stands: %j', (r, text) => expect(standing(r)).toBe(text))
  it('writes a stretch of one year with the year once', () => {
    expect(between('2026-05-04', '2026-09-02')).toBe('4 May to 2 September 2026')
    expect(between('2025-12-30', '2026-01-02')).toBe('30 December 2025 to 2 January 2026')
  })

  it('names one day once and two days as a range', () => {
    expect(period(['2026-05-06', '2026-05-06'])).toBe('played on 6 May 2026')
    expect(period(['2026-08-17', '2026-05-13'])).toBe('played between 13 May 2026 and 17 August 2026')
  })

  const { agents } = round().play
  it.each([
    [clue(1, 'smoke', [0, 1], { ability: 'Dark Cover', attacker: 0 }), 'Omen Dark Cover from B Main'],
    [clue(1, 'star', [0, 1], { ability: 'Star', attacker: 0 }), 'Omen Star from B Main'],
    [clue(1, 'steps', [0, 1], { attacker: 2 }), 'Running steps, B Main'],
    [clue(1, 'fight', [0, 1], { defender: 5 }), 'Viper is in a fight, B Main'],
    [clue(1, 'lost', [0, 1], { defender: 5 }), 'Viper is down, B Main'],
    [clue(1, 'won', [0, 1], { defender: 8 }), 'Jett gets a kill, B Main'],
  ])('a clue reads like comms: %#', (c, text) => expect(clueLine(model, c, agents)).toBe(text))
  it('formats', () => expect([seconds(3), percent(1, 3), percent(0, 0), plural(1, 'round'), plural(2, 'round'), day('2026-05-04')]).toEqual(['3.0 s', '33%', 'none', '1 round', '2 rounds', '4 May 2026']))
})

describe('labels on the strip', () => {
  it('two calls close together get rows of their own', () => {
    const rows = stack([{ at: 100, text: 'Could be B', className: '' }, { at: 104, text: 'It’s B', className: '' }, { at: 400, text: 'late', className: '' }], 560).map((f) => f.row)
    expect(rows).toEqual([0, 1, 0])
  })
  it('a label near the right edge turns round', () => expect(stack([{ at: 550, text: 'the clues were enough', className: '' }], 560)[0]!.end).toBe(true))
  it('site letters keep their distance', () => expect(spreadOut([184, 183, 80], 19)).toEqual([184, 165, 80]))
})

describe('links', () => {
  it.each([['', 'gap'], ['#/', 'gap'], ['#/practice?team=x', 'practice'], ['#r=abc', 'team']])('%s opens %s', (hash, page) => expect(parse(hash).page).toBe(page))
  it('a link reads back', () => expect(parse(link('practice', { team: 'sen-otters', map: '', seed: 'a+b' })).query.toString()).toBe('team=sen-otters&seed=a%2Bb'))
})
