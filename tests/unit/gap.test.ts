import { describe, expect, it } from 'vitest'
import { everyone, ladder, lines, share } from '../../src/core/gap.ts'
import { between, clueLine, day, percent, period, plural, seconds, standing, thatDay, worthOf } from '../../src/core/words.ts'
import { spreadOut, stack } from '../../src/board/Strip.tsx'
import { link, parse } from '../../src/route.ts'
import { clue, gaps, model, round, shipped, teams } from './helpers.ts'

describe('the figures on the first page', () => {
  const c9 = gaps.teams['Cloud9 GC']!
  it('Cloud9 GC had most of its team there in 23 of 57 clear attacks', () => expect([c9.there, c9.clear, c9.hits.length]).toEqual([23, 57, 57]))
  it('all teams together were there in 43% of clear attacks', () => {
    const all = everyone(gaps)
    expect(Math.round((100 * all.there) / all.clear)).toBe(43)
  })
  it('defences held 27% with at most one player there and 52% with three or more', () => {
    const h = gaps.all.held
    expect(percent(h['0']![0] + h['1']![0], h['0']![1] + h['1']![1])).toBe('27%')
    expect(percent(...h['3']!)).toBe('52%')
  })
  it('ranks only teams with enough attacks, best first', () => {
    const l = ladder(gaps)
    expect(l.every((t) => t.clear >= 25)).toBe(true)
    expect(l.map((t) => t.share)).toEqual(l.map((t) => t.share).sort((a, b) => b - a))
    expect(l.find((t) => t.team === 'Cloud9 GC')!.share).toBe(share(c9))
  })
  it('the chart draws a team as there for the same 23 attacks as the headline, all three seconds ahead or more', () => {
    const there = c9.hits.map((h) => h[4]).filter((v) => v !== null)
    expect(there).toHaveLength(c9.there)
    expect(Math.min(...there)).toBeGreaterThanOrEqual(3)
  })
  it('from fifteen seconds to seven, the clues go from 56% to 73% and the defenders from 38% to 39%', () => {
    const { early, clues, there } = gaps.all.test
    expect([early.lead, early.clues, clues, early.there, there].map((v) => Math.round(v < 1 ? v * 100 : v))).toEqual([15, 56, 73, 38, 39])
  })
  it('the curve passes through the same figures and ends at 88% and 45%, one second before the hit', () => {
    const { curve, lead, clues, there, early } = gaps.all.test
    expect(curve.map((c) => c[0])).toEqual([15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1])
    expect(curve.find((c) => c[0] === lead)).toEqual([lead, clues, there])
    expect(curve[0]).toEqual([early.lead, early.clues, early.there])
    expect(curve.at(-1)!.slice(1).map((v) => Math.round(v * 100))).toEqual([88, 45])
  })
  it('puts the longest wait first and counts never arriving as the whole lead', () => {
    const l = lines({ clear: 3, there: 1, held: [0, 0], hits: [['a', 'split', 'X', 10, 8, true, true], ['b', 'split', 'X', 9, null, false, true], ['c', 'split', 'X', 7, 12, true, false]] })
    expect(l.map((x) => [x.row[0], x.late])).toEqual([['b', 9], ['a', 2], ['c', 0]])
  })
  it('every line marked playable has its round in the pack', () => {
    const ids = new Set(shipped.map((r) => r.id))
    for (const h of c9.hits.filter((x) => x[6])) expect(ids.has(h[0])).toBe(true)
  })
  it('the opponent list matches the rounds that ship', () => {
    for (const t of teams) expect(Object.values(t.maps).reduce((a, b) => a + b, 0)).toBe(shipped.filter((r) => r.attack === t.name).length)
  })
})

describe('words', () => {
  it.each([
    [{ came: 10, arrived: 10, held: true }, 'Us had most of its players there 5.0 s before the hit and held the round.'],
    [{ came: null, arrived: 13.4, held: false }, 'Us had most of its players there only 1.6 s before the hit and lost the round.'],
    [{ came: null, arrived: 15, held: false }, 'Us had most of its players there only when the attack arrived and lost the round.'],
    [{ came: null, arrived: null, held: false }, 'Us did not have most of its players there and lost the round.'],
  ])('says what the real defence did: %j', (did, text) => {
    expect(thatDay({ defence: 'Us', hit: 15, ...did })).toBe(text)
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
