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
