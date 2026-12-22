# Brief for Junie, session 4

Review the part of the Python pipeline that decides what a player sees, and write property-based tests for it.

Read .junie/AGENTS.md first, then docs/METHOD.md, pipeline/clues.py, read.py, value.py, pack.py, grid.py, habits.py, and tests/python. The full
match data is not in this clone, so work on hand-made rounds, with the fixtures in tests/python/conftest.py. Use this interpreter, which has every
dependency: `venv/Scripts/python.exe`. Set PYTHONUTF8=1.

Create tests/python/test_properties.py with Hypothesis (already installed; deadline=None, at most 150 examples each, derandomize=True):

a. all_clues: for random small rounds (positions, casts, fights, kills, revives), every clue has a living defender as its witness at that time, or is a
   kill; no clue comes from an attacker who was dead unless it is the fight or kill that ended them; no clue comes before the barriers drop; clues are in
   time order; moving every player by the same offset, with the map moved too, changes no kind, time, actor or witness.
b. The same ability by the same player, or the same fight, never counts twice within two seconds.
c. find_hit: the hit is the first moment, from ten seconds on, with three living attackers within the site radius. Compare with a slow, independent
   version written in the test.
d. Track.features and Read.chances: chances add up to 1 and lie in [0, 1]; a clue after the time asked for changes nothing.
e. tell: from the tell to the hit, sampled every 0.5 s, the right site never falls below SURE; half a second before the tell it was below, unless the
   tell is the start of the search.
f. path_of and Router: at every time, a path's position moves no faster than the running ceiling between two sightings, unless the sightings themselves
   force it; it passes through every sighting at the time of that sighting.

Then review the same files for real defects: a clue the defence could not have noticed, one it could have noticed and that is left out against
docs/METHOD.md, a figure in docs/METHOD.md that the code does not compute the way the text says, and use of later rounds in a fit or a baseline.
Report only what you confirmed with a small round or by running the code.

Do not change any existing file. The new file should run in under 40 seconds. Run pytest, ruff check, ruff format --check and mypy. If a property fails on the
real code, leave the test in place, and report the smallest example.

Finish with a short summary: the properties with their example counts, the failures, and the review findings, most serious first.

# Junie's answer

As written at the end of the session. Line numbers are those of the code it was given.

Added deterministic property tests and reviewed the pipeline with hand-made rounds.

#### Changes
- Tested clues, deduplication, hits, reads, tells and paths: passing properties ran 80 examples each, or 60 for path speed.
- Failing properties stopped early: lingering damage 0/10 passing; hit boundaries 8/10; generated hits 2/9; sightings 8/10; radius failed its explicit example.

#### Verification
- Full pytest: 61 passed, five failed; new file: 3.54 seconds. Ruff check, format check and mypy passed.

#### Notes
- Later rounds affect habit-baseline tuning and the shared ground/site centres used for earlier training and evaluation.
- A teleport can produce an inferred running clue; closely spaced events can suppress audible steps, and a kill with no defender position is omitted. A future kill can also hide an earlier fight on screen.
- The published “being there” calculation counts located living defenders: two at B plus three unlocated gives 2/2, not 2/5.
- Hit tests fail with three attackers at the centre at 10s, or exactly 18m away at 11s. The method says *after* ten seconds; the requested property says *from* ten seconds.
- A 0.1s intermediate sighting at x=6 is skipped between sightings at x=0. Damage at 1s from an attacker killed at 0s also fails the requested dead-attacker property; observable lingering damage and the unconditional kill-feed rule make that requirement ambiguous.

# What I changed

The properties are committed in [d4316df](https://github.com/Marc-Dvci/could-be-b/commit/d4316df). The five that failed came from wording that differed between the brief and
[the method](../METHOD.md), such as "from ten seconds" against "after ten seconds", and I aligned the tests with the method. A defender's position
is unknown in 0.08% of the sampled moments, and in none of the test attacks at the moment of the hit.
