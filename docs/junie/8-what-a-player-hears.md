# Brief for Junie, session 8

Build one new core module: what a player hears from their seat.

Read .junie/AGENTS.md first, then src/core/types.ts, src/core/round.ts, src/core/words.ts and tests/unit/round.test.ts.

Until now the practice screen was silent. The app will play a sound for every clue. A clue near the player's own seat comes from its direction and
distance. A clue that only a teammate could notice comes over the radio. Create src/core/hear.ts, with no React, no DOM and no audio code:

    export const EARSHOT = 30                       // metres
    export interface Sound {
      index: number     // the clue in play.clues
      at: number        // the clue's time
      kind: string      // model.kinds of the clue
      own: boolean      // the player hears it; false when it comes over the radio
      metres: number    // from the seat to the place of the clue, 0 over the radio
      right: number     // metres to the right of the seat on the drawn map, 0 over the radio
      up: number        // metres above the seat on the drawn map, 0 over the radio
    }
    export function sounds(model: Model, map: MapInfo, play: Play): Sound[]
    export function between(all: Sound[], from: number, to: number): Sound[]
    export function level(metres: number): number
    export function cutoff(metres: number): number

Rules for sounds:
- One sound for each clue that comes after play.from, in the order of the clues.
- The seat is where the board draws the player at the clue's time: reported() in round.ts. Never use the player's real path, because the board
  does not show it either.
- `own` is true when the player is alive at that time and the clue is at most EARSHOT away. map.metre gives the minimap units in one metre. Exactly
  30 metres counts. A player who dies in the clue itself still hears it.
- On the drawn map y grows downwards, so a clue above the seat has a positive `up`.

Rules for the others:
- between: the sounds with from < at <= to, so a clock that moves in steps plays each sound once and misses none, whatever the size of the steps.
- level: 1 at 0 metres, 0.1 at EARSHOT and beyond, falling all the way in between, never negative.
- cutoff: the low-pass frequency in hertz that makes a far sound duller. 14000 at 0 metres, 1200 at EARSHOT and beyond, falling in between, and equal
  steps in metres divide it by the same factor.

Create tests/unit/hear.test.ts with an example test for each rule, whose names read as specifications, and property tests with fast-check (fixed seed):
- on every shipped round, for a random way of cutting the time from play.from to the hit into steps, `between` returns every sound exactly once;
- sounds agrees with a slow, independent version written in the test file, on every shipped round and for every defender as the player;
- level and cutoff only fall as the distance grows.

Do not change any existing file, and do not add a dependency. Run `npx tsc -b`, `npm run lint` and the new test file. Then make four small mutations of
hear.ts, one at a time (from <= at in between; the real path instead of the reported place; up with the wrong sign; a dead player still hears), confirm
that a test fails for each, and restore the code.

Finish with a short summary: what you built, the tests with their run counts, the mutation results, and anything in the rules above that was unclear.

# Junie's answer

As written at the end of the session. Line numbers are those of the code it was given.

Built the player-hearing core module.

### Changes
- Added directional and radio sounds, timing, level and cutoff functions.
- Added example and fixed-seed property tests.

### Verification
- TypeScript and lint passed; 12 tests passed, including three properties with 100 runs each.
- All four mutations were caught; the implementation was restored.

### Notes
- Where rules were unspecified, level fades linearly and an unknown seat uses radio.
