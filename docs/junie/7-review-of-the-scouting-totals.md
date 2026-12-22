# Brief for Junie, session 7

Review the new Scout page, its totals and four rule changes. Do not change repository files except for the one new test file named below.

Read .junie/AGENTS.md first. The last four commits added pipeline/scout.py, public/data/scout.json, src/core/scout.ts and a new src/views/Scout.tsx, and changed
src/core/set.ts, src/core/round.ts (reported), src/core/result.ts (decodeAll, guess), src/core/team.ts (names) and src/store.ts.

1. Totals: check pipeline/scout.py against a slow, independent computation on small made-up rounds (use tests/python/conftest.py). Look for a round counted
   twice or left out, a denominator that does not match its count, a wrong tie order, and a wrong answer at an edge: exactly 20 s, a dead player, an unknown
   position, a player with no Operator, a map with no hit.
2. Page: use it with Playwright on the shipped data, desktop and 390 px wide, mouse and keyboard. Compare every headline, count and share with values you
   compute yourself from public/data/scout.json. Change team, side, map, site and Operator view in every order and try to make it say something false or stale.
3. Rules: try to break each of these on the shipped rounds. No site gets more than its share of a set (also with a map, a clue to work on, and sizes 1 to 20).
   Before the reveal, no blue dot and no text for screen readers gives a position that a clue on the board has not given. Two players with the same name stay two
   players, in any order of arrival and with several sets. decodeAll finds every link in a pasted chat and reports only broken links.

Write tests/python/test_scout_review.py with two or three Hypothesis properties for pipeline/scout.py that compare it with your independent computation. Fixed seed,
no network, under ten seconds. Then plant three bugs in pipeline/scout.py, one at a time, check that a test turns red for each, and restore the file.
Use temporary files for everything else and delete them. For Python use `venv/Scripts/python.exe` with PYTHONUTF8=1.
For browsers PLAYWRIGHT_BROWSERS_PATH is set. Serve on port 4177 and stop your server when you are done.

Report only what you confirmed: file and line, how to reproduce it, what happens, what should happen. Then list what you checked and found sound.

# Junie's answer

As written at the end of the session. Line numbers are those of the code it was given.

Review found seven issues; added `tests/python/test_scout_review.py` with two independent properties.

#### Changes
- **P1 — lost results:** `src/store.ts:40–53`, `src/core/team.ts:56–57`: concurrent sets from the same browser can overwrite one another because either is treated as proof the other survived.
- **P1 — site quota:** `src/core/set.ts:63–80`: SEN Otters, seed `review`, size 14 yields A:6/B:4/C:4, exceeding the share of five; only 13 rounds fit the quota.
- **P2 — split player:** `src/core/team.ts:47–63`: file Alex from two browsers, remove Alex, then file another set from the second browser; its sets appear under two names.
- **P2 — misleading cast:** `src/views/Scout.tsx:133–137`: :3’s Lotus headline says a Shear was set *at* C Site, although the data only records its cast location.
- **P2 — Scout navigation and marker:** `src/views/Scout.tsx:25–50` leaves `map=haven` in the URL after selecting Ascent; reload returns to Haven. `src/core/scout.ts:94–108` places Karmine Corp GC’s Split B Guided Salvo marker partly outside the board, preventing a centre click.
- **P2 — pasted link:** `src/core/result.ts:139–149` rejects an otherwise valid result URL wrapped in literal `**` as broken.

#### Verification
- 21 Python tests passed in 0.81 seconds; Ruff passed. Three planted pipeline mutations were caught and reverted. Chromium checks covered shipped Scout counts and controls; shipped-round position checks matched visible clues.

#### Notes
- The storage race was reproduced with a simulated storage event, not forced in two real tabs; screen-reader wiring was inspected without an actual screen reader.

# What I changed

I acted on the seven findings in [561c4f8](https://github.com/Marc-Dvci/could-be-b/commit/561c4f8), with tests in `tests/unit/result.test.ts`, `tests/unit/scout.test.ts` and
`tests/browser/app.spec.ts`. Every line of the Scout page now says where an ability was cast from.
