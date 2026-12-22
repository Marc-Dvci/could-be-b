# Brief for Junie, session 3

Build one new core module: the rounds a team should go over together.

Read .junie/AGENTS.md first, then src/core/result.ts, team.ts, set.ts, example.ts and tests/unit/result.test.ts.

After five players have played sets, the coach wants to know which rounds to open on the big screen. Create src/core/agenda.ts, with no React and
no DOM:

    export interface AgendaItem {
      id: string        // the round
      opponent: string  // Result.team of the result it came from
      by: string        // the clue kind that gave the round away
      missed: number    // players who missed it, using missed() from result.ts
      of: number        // players who played it
      who: string[]     // the players who missed it, in alphabetical order
    }
    export function agenda(results: Result[], size?: number): AgendaItem[]      // size is 5 by default
    export function opponentIn(names: readonly string[], team: string): string | null

Rules for agenda:
- One item per round. Each player counts once per round, with their first attempt, because the reveal gives the answer away. The first attempt is the one
  with the earliest `day`; on the same day, the one that comes first in `results`; inside one result, the first rep.
- Leave out rounds nobody missed.
- When at least two players have results, leave out rounds only one player has played. When there is a single player, keep that player's rounds.
- Order: highest share missed first, then most players, then id, so the same results always give the same list.
- `opponent` and `by` come from the first attempt of the first player, in alphabetical order, who played the round.

Rules for opponentIn: Result.team is either an opponent's name or that name followed by ", " and a map ("SEN Otters, Haven"). Return the entry of
`names` it stands for, or null. When two names fit, the longer one wins, since a name may itself contain a comma.

Create tests/unit/agenda.test.ts with example tests for each rule above, whose names read as specifications, and property tests with fast-check (fixed
seed) that compare agenda with a slow, independent version written in the test file. Also check that shuffling results of different days, with one
result per player and day, changes nothing.

Do not change any existing file, and do not add a dependency. Run `npx tsc -b`, `npm run lint` and the new test file. Then make four small mutations of
agenda.ts, one at a time (count the last attempt; keep rounds nobody missed; order by the number missed; keep rounds only one of several players played),
confirm that a test fails for each, and restore the code.

Finish with a short summary: what you built, the tests with their run counts, the mutation results, and anything in the rules above that was unclear.

# Junie's answer

As written at the end of the session. Line numbers are those of the code it was given.

Built the team review agenda and opponent-name matcher.

#### Changes
- Added first-attempt aggregation, ranking and opponent matching.
- Added 15 examples and two independent fixed-seed properties, 2,000 runs each.

#### Verification
- TypeScript, lint and all 17 tests passed.
- All four mutations were detected: 5, 5, 2 and 2 failing tests respectively; code restored.

#### Notes
- Treated negative sizes as zero and required a non-empty map suffix; these cases were unspecified.
- The requested `src/core/example.ts` was absent; read `src/example.ts` instead.
