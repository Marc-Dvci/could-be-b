# Brief for Junie, session 9

Review the newest part of this app. Read .junie/AGENTS.md first.

New since your last review:
1. pipeline/repeats.py asks whether a team's set-ups come back in its next match, and whether the same player carries the Operator again. The first page
   and the Scout page quote its results from pipeline/data/repeats.json.
2. pipeline/ink.py draws each map from the ways players took. It promises that no single player's way can be read from a drawing.
3. src/core/race.ts compares a call with the defence that really played the round, and the reveal draws the way of every player the call would send
   (`play.ways`, written by `rotation` in pipeline/pack.py).
4. src/core/hear.ts and src/sound.ts play every clue, from its direction when it is near the player's seat, over the radio when it is not.
5. src/views/Home.tsx, Preview.tsx and Scout.tsx: a new first page, and what each site looks like to a team that attacks it.

Look for wrong results first, then for sentences on a page that say more than the data behind them, then for ways a coach or a player could get stuck.
Use the shipped data in public/data: give the round, team or map, and the exact time or number, so that each finding can be confirmed in a minute.
Questions worth asking:
- repeats.py: can a later match leak into the spot it is tested on? Is the comparison with the league fair? Does the interval match what is resampled?
- Do the words on the pages match the definitions in the code, for "held", "set-up", "own spot", "in time", "ahead of"?
- Does anything on the live screen or in the sound tell the player more than the clues do?
- Does the sound stop when it should: muted, after "It's", when the page is left in the middle of a round?

Do not change any file. Run what you need (npm test, npx tsx or node with --experimental-strip-types, pytest).

Finish with a list of findings, the most serious first: file and line, what happens, how to see it, and what you would change. Say plainly which of the
questions above you checked and found in order. At most 12 findings, and no style remarks.

# Junie's answer

As written at the end of the session. Line numbers are those of the code it was given.

Review complete; no files were changed.

### Changes
- **Rotation verdicts — `pipeline/pack.py:168–194`, `src/core/race.ts:17–21`:** In ROSO GC v Cloud9 GC, Pearl round 9 (`6f7daba1`), call A at 35.0 s: it is “in time”, although two of the three selected defenders died at 26.1 and 31.2 s. A call at 36.3 s is also called “ahead” although the real majority’s arrival after 39.3 s is unknown. Recalculate from the call-time roster and compare against an observed, matching deadline.
- **Scout site claims — `pipeline/scout.py:192–198`, `src/views/Scout.tsx:185–196`:** SEN Otters on Lotus says B had a set-up in 25/28 rounds and A was least guarded. The code assigns a cast to the site nearest the caster, not where the utility landed; “attacks held” also means rounds won, including possible retakes. Describe these as cast-origin and round-win figures, not site protection or holds.
- **Defenders “there” — `pipeline/pack.py:220–225`, `src/views/Home.tsx:154–172`:** Cloud9 v SEN Otters, Split round 4 (`40cdf0b5`), is counted as a majority at A 6.7 s early. Three seconds before the hit, the three nearest-A defenders were roughly 20, 39 and 44 metres from its centre. Use a site boundary or label the measure as nearest site.
- **Repeat percentages — `pipeline/repeats.py:127–149`, `src/views/Home.tsx:58–59`:** The displayed 40%, 22% and 67% are averages of 475 cases or 197 matches, not shares pooled over rounds; cases and matches have different lengths. Also, the set-up sample includes walls and other placed abilities, not just traps. Pool round counts or label the case-weighted estimates and their population accurately.
- **Audio lifecycle — `src/views/Drill.tsx:45–72`, `src/sound.ts:93–95,141–189`:** In Pearl `6f7daba1`, immediately mute, commit, or leave after the 25.49 s steps clue: scheduled footfalls continue for up to 1.74 s plus tails. Cancel session audio and reverb on each transition; retain mute in memory if storage is unavailable.
- **Ink privacy — `pipeline/ink.py:39–52,60–68,88–100`:** The threshold counts strokes, not distinct players. For the Summit series containing shipped round `0da94c5a`, one player’s strokes alone pass the fine threshold at four pixels. Preserve contributor identity and gate all layers by a defensible privacy rule; this demonstrates a failed guarantee, not a confirmed uniquely attributable path in the shipped image.

### Verification
- Inspected shipped data and source; the ink review’s 10 tests passed. Audio and verdict reproductions are based on data and code inspection, not browser playback.

### Notes
- Earlier-match histories exclude the tested day, but map callout construction can use later plant data; its effect on shipped repeat figures is unquantified. The league baseline is round-weighted across teams and events; intervals resample teams while holding selected spots fixed. Live-board and audio inspection found no additional clue leak.

# What I changed

- A call sends players who are alive at the moment of the call ([5d428ab](https://github.com/Marc-Dvci/could-be-b/commit/5d428ab)), and enough of them to be most of the living
  defence ([bc14a1d](https://github.com/Marc-Dvci/could-be-b/commit/bc14a1d)). The reveal compares them with the players the real defence had on the site when the attack arrived,
  a count that is known in every round.
- The Scout page says where each ability was cast from, and a set-up counts for a site only when it was cast within 30 m of it.
- On the site now means within 18 m of its centre, the circle that also says when an attack has arrived. It is counted in one place,
  [`pipeline/presence.py`](../../pipeline/presence.py), beside the defenders who could still get there.
- The first page gives the repeat figures as averages over 475 cases, for a trap, turret or wall.
- Sound stops when it is muted, after "It's" and on another page ([27cd427](https://github.com/Marc-Dvci/could-be-b/commit/27cd427), browser test `what is still sounding stops`).
- A place shows on a map only where three different players ran ([8448354](https://github.com/Marc-Dvci/could-be-b/commit/8448354),
  `test_a_place_needs_three_different_players_however_often_one_of_them_ran_there`). All 13 maps were drawn again.
- Callouts and later plants: [the method](../METHOD.md#what-comes-back-in-the-next-match) runs the repeat test again with the game's own callouts only. The gain
  is 18.6 points instead of 17.7.
