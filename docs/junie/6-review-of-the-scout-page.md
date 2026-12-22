# Brief for Junie, session 6

Review the Scout page and the fixes around it. Do not change repository files except for new tests.

Read .junie/AGENTS.md first. The last commit added src/core/scout.ts, src/views/Scout.tsx, src/views/Opponent.tsx, a print style for the team page, and
carries() and noticed() in pipeline/habits.py. Earlier today your review findings were fixed in src/store.ts, src/core/round.ts, src/core/result.ts,
src/views/Gap.tsx and src/board/Strip.tsx.

1. Use the app with Playwright on the shipped data, desktop and 390 px wide, mouse and keyboard. Compare every count and time on the Scout page with values
   you compute yourself from public/data. Try to make the page say something false, stale or misleading: change opponent, map and site in every order.
2. Check that each earlier finding is really gone: two tabs filing results, a call exactly at the needed seconds, a fight hidden before its kill, a link
   with broken flags, Enter on a menu link, chart lines from the keyboard, the slider's spoken value.
3. Check carries() and noticed() against a slow independent computation on small made-up rows.

Write tests/unit/scout.review.test.ts for anything in src/core/scout.ts that is not covered yet. Keep it short. Use temporary files for the rest and delete
them. For Python use `venv/Scripts/python.exe` with PYTHONUTF8=1. For browsers PLAYWRIGHT_BROWSERS_PATH is set. Serve
on port 4177 and stop your server when you are done.

Report only what you confirmed: file and line, how to reproduce it, what happens, what should happen. Then list what you checked and found sound.

# Junie's answer

As written at the end of the session. Line numbers are those of the code it was given.

Review found six reproducible defects; production code was not changed.

#### Changes
- `src/store.ts:49–52`: Submit different results simultaneously in two Team tabs. Both report success, but only one persists; both should remain.
- `src/core/round.ts:57–60`: With kills at 10 and 12 seconds and a fight at 11, the earlier kill hides the fight. It should remain visible until 12 seconds.
- `src/board/Strip.tsx:55,62,101`: In round `06961a18`, move the reveal slider to 19.0 seconds. It announces A 49%, B 51%; the actual read is A 32%, B 68%. `src/views/Gap.tsx:69–78`: Tab cannot reach 47 non-playable chart lines whose details appear on hover; keyboard users should reach them too.
- `pipeline/habits.py:75`: Give three teams identical 8/40 averages before and after the split. `carries()` returns correlation 1.0 instead of undefined.
- `src/core/scout.ts:49`: `apart()` on 50 points `[i, 0]` with gap 40 leaves marks 13.23 apart instead of approximately 40. Added `tests/unit/scout.review.test.ts`.

#### Verification
- Scout figures, labels, links and filters matched independent calculations across all shipped opponents at desktop and mobile widths. Earlier-fix checks included 61 unit and five browser tests.
- The new tests have four passes and one failure: the dense-layout regression above.

#### Notes
- The historical claim covering 24 teams could not be independently verified from the shipped excerpt.

# What I changed

- Two tabs: each tab now puts back what it filed if another tab writes over it ([d3d57e3](https://github.com/Marc-Dvci/could-be-b/commit/d3d57e3)). Eight result links opened together keep every
  result in 12 runs of 12.
- A kill hides only a fight that came before it, within 1.5 seconds ([880f76d](https://github.com/Marc-Dvci/could-be-b/commit/880f76d), `tests/unit/round.test.ts`).
- The slider under the reveal reads the chances at its own time ([880f76d](https://github.com/Marc-Dvci/could-be-b/commit/880f76d)).
- Every line of the first page's chart is reached with the arrow keys ([880f76d](https://github.com/Marc-Dvci/could-be-b/commit/880f76d), `tests/browser/app.spec.ts`).
- `carries()` returns no correlation when one side has no spread ([880f76d](https://github.com/Marc-Dvci/could-be-b/commit/880f76d), `tests/python/test_habits.py`).
- `apart()` takes up to 3,000 turns to settle instead of 200. On Junie's 50 marks the closest pair is now 39.99 apart, and the property test `end up a mark apart, even from the same spot` covers any set of up to nine ([880f76d](https://github.com/Marc-Dvci/could-be-b/commit/880f76d)).
- The comparison of easy reads over time is stated on 22 teams in [the method](../METHOD.md), with the rule that selects them.
