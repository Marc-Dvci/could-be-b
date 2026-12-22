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
