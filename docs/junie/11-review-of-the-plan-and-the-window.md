# Brief for Junie, session 11

Review the newest part of this app. Read .junie/AGENTS.md first.

In your ninth session you found that a defender counted as "there" could stand 44 metres away, and asked for a site boundary. New since then:
1. pipeline/presence.py counts the living defenders on a site (within 18 m of its centre) and those who could still get there (on it already, or near
   enough to run to its centre in the time left). pipeline/study.py, habits.py and pack.py use it.
2. The first page (src/views/Home.tsx) draws both shares second by second beside the clues, and one column of dots for each clear attack on a team.
3. The reveal (src/core/race.ts, call.ts, words.ts, src/board/Strip.tsx) compares the players a call would send with the players the real defence had on
   the site when the attack arrived, and marks the last moment at which a call would have been in time.
4. pipeline/repeats.py puts three more habits through the test of the set-ups: the site a team attacks, the callout its Operator is held from, how often
   each site is set up or held. pipeline/habits.py repeats the favourite-site test inside each kind of round.
5. src/core/plan.ts and src/views/Scout.tsx turn what came back into a game plan.

Look for wrong results first, then for sentences on a page, in README.md or in docs/METHOD.md that say more than the data behind them, then for ways a
coach or a player could be misled. Use the shipped data in public/data and pipeline/data: give the round, team or map and the exact number, so that each
finding can be confirmed in a minute. Questions worth asking:
- Is the comparison of the two sides fair in presence.py and race.ts, and does the text say which side has the harder test?
- Can a later match leak into a choice it is tested on in choice_cases()? Does lasts() compare a team with a league that includes the team itself, and
  how much does that matter?
- For five teams, does the game plan recommend something its own numbers do not support?
- Do README.md, docs/METHOD.md and the pages give the same numbers as pipeline/data/test.json, pipeline/data/repeats.json and public/data?

Do not change any file. Run what you need (npm test, node with --experimental-strip-types, pytest).

Finish with a list of findings, the most serious first: file and line, what happens, how to see it, and what you would change. Say plainly which of the
questions above you checked and found in order. At most 12 findings, and no style remarks.

# Junie's answer

As written at the end of the session. Line numbers are those of the code it was given.

Reviewed the newest work without changing files. Findings are ordered by impact.

### Changes
- **Race comparison** — `src/core/race.ts:20–21`: in Pearl round 11 (`cab7713a`), a call at 8 s sends three hypothetical players against Ghost Gaming’s one on site, although only two defenders survived to the 19.3 s hit. The result says “ahead” despite assuming the runners survive. Qualify it as a hypothetical; the caller must also reach the centre while the real team only needs the 18 m circle. `docs/METHOD.md:210–212` discloses the latter; the reveal does not.
- **Repeat-study baseline and timing** — `pipeline/repeats.py:156–162` includes the subject team and both periods in its league baseline. In shipped Summit totals, Cloud9 GC’s A rate is 34/34: the inclusive baseline is 41/65 (63.08%), versus 7/31 (22.58%) for other teams. Use other teams separately in each period; the effect on the published 0.37 correlation cannot be calculated from shipped aggregates. Separately, `:244–255` counts set-ups through 20 s even after a hit: SEN Otters’ Fracture round `f57dc8fa` hits at 15.2 s. Count only pre-hit casts for the 2,667/4,074 versus 2,434/4,151 comparison; shipped data does not establish how many classifications changed.
- **Game-plan advice** — `src/core/plan.ts:26–41` and `src/views/Scout.tsx:153–155,210–213` call the least-set-up site open even when its rate exceeds the league’s. In Scout: Ninetails Haven A 4/12 versus 24%; Team Liquid Visa Haven A 9/27 versus 24%; ZennIT Orange Haven A 8/26 versus 24%; Wadadaa Split B 4/12 versus 27%; G2 Gozen Breeze A 9/35 versus 20%. Describe recorded set-ups, not openness. G2’s plan also says “Clear first” for a Viper Toxic Screen: it cannot be cleared like a trap, and the recorded place is the cast origin. Use ability-specific wording.
- **Repeat claims overstate evidence** — `README.md:12–16` omits that 40% versus 22% uses only 475 cases where choices differ; all 972 cases give 49.89% versus 41.22%. State the selection and case averaging. `src/views/Scout.tsx:240` and `README.md:52` say Operator locations did not come back, although the next-match share was 15.02% and its gain interval is −12.22 to +0.52 points. Say no reliable advantage was demonstrated.
- **Home-page figures and wording** — `src/views/Home.tsx:65,95–96` says the favourite was “no better” in every situation, but ecos were 48.05% versus 46.48%, with an interval spanning zero; say there was no clear evidence of an advantage. The 15-second curve also excludes attacks arriving by 20 s, including SEN Otters’ Fracture `f57dc8fa` at 15.2 s, despite the 4,417-attack introduction. Label the changing samples and recent-position restriction. `README.md:35` calls Cloud9 GC’s 57 attacks its own; they were attacks **against** Cloud9 GC, including ROSO GC’s Pearl round `6f7daba1`.

### Verification
- `npm test`: 269 passed. Targeted Python presence, habits and repeats tests: 55 passed.

### Notes
- `choice_cases()` selects favourites strictly from earlier days; no later-match choice leakage was found. The full feed is unavailable, so the baseline’s effect on published correlations and post-hit misclassifications remain unquantified.
- The 4,417 hits, 72.74% seven-second read, 1,856 clear hits and published repeat percentages agree with shipped aggregates after rounding.

# What I changed

- [The method](../METHOD.md#the-verdict-on-a-call) says that the race shows what a call made possible, and which side has the harder test.
- Each team is compared with the other teams only, in the same months, and a set-up cast after the attack arrived no longer counts against it. The correlation
  is 0.35 over 295 pairs of a team and a site, and the attackers won 65% and 59%.
- A site is open only when the team sets it up no more often than all teams do. "Clear first" is kept for traps; a wall or a smoke is "on the way in".
- The first page and the README give the 475 cases as those in which the two spots differ, and say that no kind of round gave the favourite site a clear edge.
- The method gives the number of attacks behind the fifteen-second figures.
