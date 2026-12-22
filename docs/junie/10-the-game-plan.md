# Brief for Junie, session 10

Build one new core module: the game plan against one opponent on one map.

Read .junie/AGENTS.md first, then src/core/scout.ts, src/core/types.ts, src/core/words.ts and tests/unit/scout.test.ts.

The Scout page counts what an opponent did. A coach also wants to know what to do about it. The plan may use only what the pipeline found to come back
in the next match: how often a site is set up, the set-ups themselves, and the player who carries the Operator. Create src/core/plan.ts, with no React
and no DOM:

    export interface Guard {
      site: Site
      wired: Share              // rounds on defence with a set-up near this site, rounds on defence
      expect: Spotted | null    // the set-up near this site seen in the most rounds
    }
    export interface Plan {
      go: Site                  // the site to attack
      open: boolean             // set up near in a third of the rounds or fewer
      wired: Share              // the same count as in Guard, for the site to attack
      league: Share             // all teams on the same map and site
      first: Spotted[]          // what to clear on the way in, at most two
      elsewhere: Guard[]        // every other site of the map
      operator: { player: string; n: number; of: number } | null
    }
    export function gamePlan(map: ScoutMap, league: League, operator: [number, Carrier[]]): Plan | null

Rules:
- There is no plan (null) on fewer than ten rounds on defence.
- `go` is the site with a set-up near it in the fewest rounds. A tie goes to the site all teams set up near in the smaller share of their rounds, then
  to the first letter.
- `open` compares whole numbers: wired times three is at most the rounds on defence.
- A set-up belongs to the site in the last field of its row in `placed`. It is listed only when it was seen in at least three rounds. Rows with an
  empty site belong to none.
- `first` holds the set-ups near `go`, most rounds first. A tie goes to the higher share of the rounds its agent played, then to the key in dictionary
  order (alphabetically() in words.ts).
- `expect` follows the same order and takes the first, or null.
- `elsewhere` is sorted by wired rounds, most first, then by letter.
- `operator` is the player who carried it in the most rounds, with those rounds and the rounds with an Operator (the first number of the argument). A tie
  goes to the first name in dictionary order. Null when that player had it in fewer than three rounds.
- Every Spotted equals the one setUps() in scout.ts gives for the same row, but the plan must look at every row of `placed`: setUps() stops after
  fourteen.

Create tests/unit/plan.test.ts with an example test for each rule, whose names read as specifications, and property tests with fast-check (fixed seed):
- gamePlan agrees with a slow, independent version written in the test file, on random maps with two or three sites;
- on every team and map of the shipped public/data/scout.json, the same agreement; every site of the map appears exactly once in `go` and `elsewhere`;
  and no count is larger than the rounds it is out of;
- shuffling the rows of `placed` and the order of the sites changes nothing.

Do not change any existing file, and do not add a dependency. Run `npx tsc -b`, `npm run lint` and the new test file. Then make five small mutations of
plan.ts, one at a time (a tie broken by letter only; `open` below a third instead of at most a third; a set-up seen twice is listed; rows with an empty
site counted for `go`; the Operator's rounds over the rounds on defence), confirm that a test fails for each, and restore the code.

Finish with a short summary: what you built, the tests with their run counts, the mutation results, and anything in the rules above that was unclear or
would mislead a VALORANT coach. For the last point, look at the plans the shipped data gives for five teams of your choice and name team and map.

# Junie's answer

As written at the end of the session. Line numbers are those of the code it was given.

Built the opponent game-plan module and its tests.

### Changes
- Selects sites, recurring set-ups and Operator carriers without modifying inputs.
- Added examples and fixed-seed property tests.

### Verification
- TypeScript and lint passed; 13 tests passed, including 500 cases per property and 327 shipped team/maps. All five mutations were caught and restored.

### Notes
- SEN Otters, Haven: A is “open” at 6/58, not necessarily undefended.
- AB3 Esports, Lotus: A Stairs Razorvine marks where it was cast, not where it landed.
- Akave Esports, Bind: A’s empty list does not mean no set-ups; none met the recurrence threshold.
- ALTERNATE aTTaX Ruby, Haven: a C Garage cast is attributed near B, not proof of a B defender.
- Angels of Delusion, Ascent: Crona’s 12/16 Operator figure covers all maps, not Ascent alone.

# What I changed

- The module and its tests ship as Junie wrote them, with one rule added after [session 11](11-review-of-the-plan-and-the-window.md): a site is open only when the
  team sets it up no more often than all teams do. See [`src/core/plan.ts`](../../src/core/plan.ts) and [`tests/unit/plan.test.ts`](../../tests/unit/plan.test.ts).
- The page follows the notes. It says "from" for every set-up, gives the Operator's rounds "on every map", and says "no set-up there came back three
  times" when the list is empty.
- The note on C Garage changed the count behind the plan: the callout's own letter now says which site a set-up belongs to, so C Garage and C Window
  belong to C ([`near_site`](../../pipeline/scout.py)).
- The Operator line names a player together with the agent. Tested against the league like every other line, the agent names the holder in 89% of the next
  match's rounds with one, and the usual player in 66% ([the method](../METHOD.md#who-has-the-operator)). The oracle in the test follows the new rule.
