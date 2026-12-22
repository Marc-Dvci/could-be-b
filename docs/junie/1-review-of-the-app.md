# Brief for Junie, session 1

Review the decision core and the pages. Edit nothing in the repository.

Read .junie/AGENTS.md first, then every file in src/core, src/board, src/views, src/store.ts, src/route.ts and src/data.ts.

Look for real defects that a player or a coach can reach:
- a verdict, a count, a percentage or a sentence that is wrong for some round, some order of key presses, or some set of results;
- anything on the live screen that tells the player more than the clues do (the board, the counts, labels, accessible names, the DOM, the page address);
- result links: a link that decodes to something it should refuse, or a valid result that does not survive the trip;
- the team page: players with several sets, two players with the same name, the same set sent twice, sets against different opponents, sets on one map;
- state that is wrong after going back, reloading, changing the address, or pressing keys while a control has the focus;
- keyboard and screen reader use of the chart, the board, the timeline and the calls;
- differences between src/core/read.ts and pipeline/read.py that the parity fixture would not catch.

Confirm each finding before listing it, by running a temporary vitest file or a temporary Playwright script against the shipped data in public/data.
Delete every temporary file afterwards and check that `git status --short` shows nothing but JUNIE_TASK.md.

Finish with a list, most serious first. For each finding give: the file and line, what the person does, what they see, what they should see, and
how you confirmed it. Leave out style, naming and anything you could not confirm. Say what you checked and found sound.

# Junie's answer

As written at the end of the session. Line numbers are those of the code it was given.

Review complete; no repository files were changed. Every finding below was confirmed with a temporary Playwright script using shipped data.

#### Changes
- **Saved results:** 1. `src/store.ts:25-31`: open two team-page tabs and import a different result in each; the second overwrites the first. Both should remain. 2. `src/core/team.ts:20-21,39-41`: two Alexes sending the same round on the same day become one player and one result; both players should remain. Confirmed with `a899fd6a`.
- **Calls and clues:** 3. `src/core/round.ts:52,57-60`: in `cab7713a`, Phoenix’s 7.19 s fight is hidden before the 7.36 s kill; it should be visible until the kill. 4. `src/core/call.ts:41-42`: in `06961a18`, a B call at 35.5 s is judged late despite leaving the required 6.4 s; it should be in time. 5. `src/core/result.ts:31-48`: a call 3.044 s after the clues shows “0 missed of 1”; it should be one missed.
- **Coach results:** 6. `src/core/result.ts:124-130`: importing flags `sure=9`, `pulled=7` adds a result rather than refusing it. 7. `src/views/Team.tsx:28,39`: results against :3 on Split lead “Build the next set” to SEN Otters on Summit; the coach should be able to choose the opponent. 8. `src/views/Team.tsx:34-35`: three correct, in-time calls four seconds after the clues are described as wrong, late or absent; the sentence should name the missed clue threshold. 9. `src/views/Team.tsx:18-23`: importing one valid and one invalid link clears both and reports only success; the invalid link should be reported or retained.
- **Keyboard and screen reader:** 10. `src/views/Drill.tsx:52-59`: pressing Enter on “The gap” starts a ready round instead of following the link. 11. `src/views/Gap.tsx:59,71`: playable chart rows work by mouse but cannot be focused or activated by keyboard. 12. `src/board/Board.tsx:92-102` and `src/views/Drill.tsx:104-110`: at 25 s in `06961a18`, the board exposes no defender positions and its older visible clues are absent from the nine-item comms list; equivalent information should be available. 13. `src/board/Strip.tsx:70,98`: seeking to 6.4 s leaves the accessible chart label announcing final chances rather than the selected approximately 47%/53% chances.
- **Charts:** 14. `src/views/Gap.tsx:21-22,73-75`: Cloud9 GC’s 117.5 s and 41.3 s leads both appear at the 30 s tick without a clipping indication. 15. `src/board/Strip.tsx:20-29,80-86`: alternating calls 12 times makes labels cover the chart and extend outside it; they should remain legible.

#### Verification
- All 94 existing unit tests passed. Unicode link round trips, identical-link replacement, distinct-opponent aggregation, and hiding attacker markers and routes before reveal were checked and found sound.
- Temporary scripts were deleted; `git status --short` shows only `?? JUNIE_TASK.md`.

# What I changed

I acted on the findings in [8dea8f0](https://github.com/Marc-Dvci/could-be-b/commit/8dea8f0) and [f347753](https://github.com/Marc-Dvci/could-be-b/commit/f347753), with new tests in `tests/browser/app.spec.ts`,
`tests/unit/call.test.ts`, `tests/unit/result.test.ts` and `tests/unit/round.test.ts`. The result lost between two tabs came back in session 6 and
was closed in [d3d57e3](https://github.com/Marc-Dvci/could-be-b/commit/d3d57e3).
