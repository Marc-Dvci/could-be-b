# Brief for Junie, session 2

Write property-based tests for the decision core.

Read .junie/AGENTS.md first, then src/core/call.ts, result.ts, set.ts, team.ts, round.ts, gap.ts and the existing tests in tests/unit.

Create tests/unit/core.property.test.ts with fast-check (already a dependency), a fixed seed and the style of the existing tests:

a. press and judge: for any shipped round and any sequence of key presses at rising times, the verdict is 'no call' only without a call before the
   hit; 'wrong' exactly when the last site said before the hit is not the site hit; `bought` counts from the first press of the last unbroken run on the
   right site; 'in time' exactly when `bought` is at least the round's `need`; presses after the hit change nothing; `pulled` is true exactly when
   "it's" was said about another site before the hit. Write the expected value with an independent oracle in the test, not by calling the code under test.
b. behindClues is null exactly for a wrong or missing call, is never negative, and is 0 for a call made before the tell.
c. encode then decode gives back the same result for any player name (any Unicode, up to 40 characters), any team, and 0 to 20 reps. decode never throws
   on arbitrary text, and returns null or a result whose reps all have a known verdict. Changing one character of a valid code never throws.
d. summarise: counts add up; `missed` holds each clue kind once and its `of` values add up to the number of reps; the order of the reps does not matter.
e. teamView and addResult: the order in which results arrive does not change the table; sending the same result twice changes nothing; a player's cells add
   up to that player's number of reps.
f. buildSet: for any seed, size from 1 to 20, map and focus, the set has no duplicate, never more than `size` rounds, only rounds of the asked map, and is
   the same for the same seed.

The file should run in under 15 seconds. Do not change any existing file, and do not add a dependency.

Then check that the properties can fail. Make five small mutations of the source, one at a time: in `judge`, count from the last press; in `judge`, use >
in place of >=; in `encode`, drop the `pulled` flag; in `addResult`, keep both copies; in `buildSet`, ignore the map. Confirm that a property fails for
each, restore the code after each, and check that `git diff --stat src` is empty at the end.

Finish with a short summary: the properties with their run counts, the mutation results, and any property that failed on the real code, with the smallest
counterexample. If a property fails on the real code, leave that test in place as it is and report it; do not change the source.

# Junie's answer

As written at the end of the session. Line numbers are those of the code it was given.

Added fixed-seed decision-core property tests; four properties expose discrepancies in the existing code.

#### Changes
- Added 14 properties covering calls, results, summaries, teams and set selection.

#### Verification
- Ten properties passed 200 cases each; the four failures stopped after 1, 7, 1 and 1 cases respectively. The full suite had 104 passes; lint and TypeScript passed.
- All five requested mutations were caught and restored; the source diff is empty.

#### Notes
- With `tell: null`, site B hit at 40 and called at 20, `behindClues` returns null for a right call.
- Player `😀aaaa😀😀aaaaa😀😀😀aa😀😀😀😀😀a😀a😀😀` is truncated during decoding.
- A team name of `"a".repeat(61)` is truncated to 60 characters.
- Empty results for players `e\u0301` and `é` change table order when their arrival order is reversed.
