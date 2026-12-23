# Could Be B

[![CI](https://github.com/Marc-Dvci/could-be-b/actions/workflows/ci.yml/badge.svg)](https://github.com/Marc-Dvci/could-be-b/actions/workflows/ci.yml) [![CodeQL](https://github.com/Marc-Dvci/could-be-b/actions/workflows/codeql.yml/badge.svg)](https://github.com/Marc-Dvci/could-be-b/actions/workflows/codeql.yml) [![Qodana](https://github.com/Marc-Dvci/could-be-b/actions/workflows/qodana.yml/badge.svg)](https://github.com/Marc-Dvci/could-be-b/actions/workflows/qodana.yml) [![512 tests](https://img.shields.io/badge/tests-512-1d55f0)](#tests) [![Decision core: 100% of lines](https://img.shields.io/badge/decision%20core-100%25%20lines-1d55f0)](#tests) [![MIT licence](https://img.shields.io/badge/licence-MIT-16202e)](LICENSE)

**VALORANT scouting and practice on the next opponent's real rounds. The coach sees what repeats, and the players train on what doesn't.**

[![The reveal after a round: the attack in red, the rotation the call made possible in blue, and the clues that gave C away](docs/reveal.png)](docs/reveal.png)

"Could be B" is what a team says on comms when the signs point to a site and nobody has seen the attack yet. I tested which parts of an
opponent come back from one match to the next, and built the app on the answer:

- **Set-ups repeat.** Where a team has its own spot for a trap, turret or wall, it used it again in **40%** of its next match's rounds. The
  league's usual spot came up in 22% (475 cases; over all 972, it is 50% against 41%). The **Scout** page counts them and turns them into a game plan: where to attack, what to clear first, whom to
  watch.
- **Attacks don't.** By the same test, a team's own favourite site came back in 39% of its next match's attacks, against 45% for the site everybody
  attacks most (122 cases). So the **Practice** page puts each player in a defender's seat in that opponent's real attacks, with the attackers hidden, and trains
  the read.

| | |
|---|---|
| Track | Sky's The Limit 2026, Category 1: VALORANT |
| Try it | [marc-dvci.github.io/could-be-b](https://marc-dvci.github.io/could-be-b/), or [run it](#run-it) in two commands. No account and no key |
| Data | Official GRID match data, 857 series from January 2025 to September 2026 |
| Result | Fifteen seconds before the attack, the clues are 56% right and 84% of the defenders can still get to the site. Seven seconds before: 73% and 43% |
| Built with | TypeScript, React, Web Audio, Vite, Python, NumPy, SciPy; built and checked with [JetBrains Junie, PyCharm and Qodana](AI_SHOWCASE.md) |

[For judges](#for-judges) · [Scout](#scout-what-repeats) · [Practice](#practise-what-doesnt) · [The window it trains](#the-window-it-trains) · [How good is the read?](#how-good-is-the-read) · [Run it](#run-it) · [Tests](#tests)

## For judges

| Criterion | Where to look |
|---|---|
| Technological implementation | [What counts as a clue](pipeline/clues.py), [the read](pipeline/read.py) and its [browser twin](src/core/read.ts), held to nine decimals by [a parity test](tests/unit/read.test.ts); [the maps](pipeline/ink.py), drawn from 3.1 million runs; [the sound](src/sound.ts). [What Junie, PyCharm and Qodana did](AI_SHOWCASE.md), session by session |
| Design | Play one round with headphones: one key says "Could be C", the same key again says "It's C" |
| Potential impact | [The window](#the-window-it-trains): the surer the clues, the fewer defenders can still get there. 57 attacks on Cloud9 GC are on the first page, and every opponent has a [game plan](#scout-what-repeats) |
| Quality of the idea | The opponent's own rounds become the exercise, and [one test](docs/METHOD.md#what-comes-back-in-the-next-match) decides what goes in the plan and what is practised |
| Presentation | The first page plays a whole attack before you click anything |

## Scout what repeats

![The game plan against SEN Otters on Haven: attack A, clear one trapwire first, expect set-ups at C and B, watch their Jett and Chamber](docs/scout.png)

The Scout page counts every round of 64 teams from May to September 2026, and starts with what to do about it. Every line comes with the rounds
behind it.

| The plan says | On Haven, against SEN Otters |
|---|---|
| Where to attack | A. They had a set-up near it in 6 of 58 rounds, 10%. All teams: 24% |
| What to clear first | A Cypher Trapwire from A Site, in 5 of the 46 rounds their Cypher played |
| What to expect elsewhere | C is set up in 36 of 58 rounds, B in 20. From C Site, the Trapwire came in 26 of 46 |
| Whom to watch | Their Jett and Chamber. `oasis` on Jett had the Operator in 18 of 18 rounds with one, `invert` on Chamber in 8 of 8 |
| What to read live | Which site they attack and where their Operator stands: a team's past says no more about either than the league's |

A line is in the plan only if it [came back in the next match](docs/METHOD.md#what-the-game-plan-may-use). How often a team holds a site once it is
attacked did not, so the plan leaves it out. The Operator goes with the agent: in the next match, the agent other teams give it to most named its holder in 89%
of the rounds with one, and the player who had it most before in 66%. Going where nothing is set up also pays: since January 2026 the attackers won 65% of those rounds, and 59%
of the others, over 8,225 attacks.

Below the plan are all the set-ups on the map, the Operator's places in the first and the next twenty seconds, and what gives the team's own attacks
away. Each of these can be narrowed to one agent or one player: `oasis` held the Operator in front of the site 12 times out of 18 in the first twenty
seconds, then 8 of 18. Choose Cloud9 GC and the page becomes a self-scout: the plan your next opponent can make.

## Practise what doesn't

1. **Listen.** The round plays in real time. What happens within 30 metres of your seat, you hear from its direction. The rest your teammates
   call over the radio. Every clue also appears on the map where it happened, and fades.
2. **Call it.** Press a site once for "Could be B" and twice for "It's B".
3. **See it.** The attack is drawn in red. The app lists the clues that gave the site away, with the points each one added.
4. **Race the real defence.** Dotted lines show the players your call would have sent, from where they stood at that moment. The app compares
   them with the players the real team had on the site when the attack arrived, and marks the last moment a call would have been in time.
5. **Send it to the coach.** The result travels inside a link. The team page shows who misses which clue, and how often each player's "could
   be" and "it's" turn out right. One click builds the next set around the clue the team misses most.

![A round in play: the clues so far and the call](docs/practice.png)

![The team page: who misses which clue, and the rounds to go over together](docs/team.png)

A set mixes rounds where moving was right, rounds where staying was right and rounds that first pointed to the wrong site. Calling A in every
round of the demo set is right 4 times in 10. A call made before the clues counts as a guess, and the coach sees it as one. A teammate is drawn
where a clue last placed them, so nobody can follow a rotation to the answer.

## The window it trains

![The clues rise from 56% to 88% right over the last fifteen seconds, while the defenders who can still get to the site fall from 84% to 21%. The lines cross eleven seconds before the attack.](docs/gap.png)

I took 4,417 attacks from professional matches and kept only what a living defender could notice: abilities and running steps within 30 metres,
fights and kills. The clues get better every second. The number of defenders who can still use them goes down.

| Before the attack arrives | 15 s | 11 s | 7 s | 3 s |
|---|---:|---:|---:|---:|
| The clues have the right site | 56% | 63% | **73%** | 83% |
| Defenders who can still get there | 84% | 63% | **43%** | 21% |
| Defenders on the site | 20% | 20% | 20% | 20% |

"On the site" is the 18-metre circle that also says when an attack has arrived. "Can still get there" means on it already, or near enough to run to its
centre in time, the same run that judges a player's call. Waiting to be sure means arriving late, so the app trains the early call: "could be B".

- **Cloud9 GC.** The clues gave the site away 57 times at least seven seconds early. On average, 3.2 players could still get there, and 0.8 were on the
  site when the attack arrived. The first page draws all 57, and the underlined columns open the round.
- **Every team leaves time on the table.** Across all teams it is 3.3 and 0.9. The best team had 1.3 on the site.
- **Being there goes with holding the round.** Five against five, defences held 38% of 2,776 rounds with nobody on the site and 51% of 799 with three
  or more. This is an association.

## The maps

![Haven after 10, 124, 6,575 and 614,309 runs](docs/map.png)

No game artwork is used. Each map is the sum of the short runs players made on it in two seasons, 3.1 million in all. The lanes, the doorways and
the boxes nobody can stand in appear on their own. In the app, a place shows once three different players ran there. Code: [`pipeline/ink.py`](pipeline/ink.py).

## How good is the read?

The weights were fitted on 20,231 attacks up to April 2026 and tested on 4,417 later ones. All practice rounds come from the test period.

| Seven seconds before the hit | Right site |
|---|---:|
| **Clues within 30 m** | **72.7%** (95% interval 71.1 to 74.3) |
| Clues within 20 m | 64.4% |
| Clues within 15 m | 61.6% |
| The opponent's favourite site on the map, blended with the league's | 46.7% |
| The map's usual site | 46.8% |
| Gradient boosting on the same clues | 74.7% |

No kind of round gave the favourite site a clear edge: pistols, ecos, half and full buys, either half, ahead, behind or level.

The read is a sum of points per clue, which is what lets the app show the worth of each one. [Method](docs/METHOD.md) covers every
definition, every game value and its source, the other lead times and how to rebuild the figures.

## Run it

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Marc-Dvci/could-be-b?quickstart=1)

The codespace starts the app and opens it in a browser tab. On your own machine, with Node 24:

```sh
npm ci
npm run build && npm run preview     # http://127.0.0.1:4173
```

Or with Docker: `docker compose up`, then the same address.

This runs on the 20 rounds and the scouting totals that ship with the app. With the hackathon's dataset you can build the full pack: 1,982
rounds from 64 opponents.

```sh
pip install -r requirements.txt
export STL_DATA_DIR=/path/to/stl-hackathon-2026-grid-starter
python -m pipeline.grid && python -m pipeline.ground && python -m pipeline.study --save && python -m pipeline.habits && python -m pipeline.repeats
python -m pipeline.pack && python -m pipeline.scout && python -m pipeline.ink
npm run dev:full
```

## Architecture

![Official GRID feeds go through a Python pipeline (rounds, walkable ground, clues, the read, the repeat tests, scouting totals, maps, practice rounds) into static files that the TypeScript app reads in the browser: Scout, Practice, the reveal and the team page. The read runs on both sides and a test holds them to the same chances.](docs/architecture.png)

There is no server. The app is static files, and results stay in the browser or in the link a player sends.

## Tests

512 tests: 278 unit tests and 54 browser tests for the app, 180 tests for the pipeline. The app's decision core has 100% line and 94% branch
coverage, and the pipeline's modules that decide what a player or a coach sees have 92%.

| Claim | Test that fails if it stops being true |
|---|---|
| Set-ups come back in 40% of the next match's rounds, 22% for the league's spot | `is a team’s own trap spot in 40% of the next match’s rounds` |
| The match that is counted never names the spot | `test_the_match_that_is_counted_never_names_the_spot` |
| A place on a map shows only where three different players ran | `test_a_place_needs_three_different_players_however_often_one_of_them_ran_there` |
| A near sound comes from its direction | `a sound on the right is louder in the right ear, and one on the left in the left` |
| Every clue is heard exactly once | `plays every sound exactly once for random steps in every shipped round` |
| No call to make once the spike is down | `test_a_hit_after_the_plant_is_no_hit` |
| Teleporters and the passages players use count as routes | `test_a_teleporter_is_a_one_way_shortcut`, `test_a_gap_opens_once_three_players_ran_across_it` |
| A clue needs a living defender within 30 m | `test_an_ability_is_a_clue_only_within_earshot_of_a_defender`, `test_a_dead_defender_hears_nothing` |
| Browser and pipeline give the same chances | `gives the same chances as the Python pipeline on every shipped round` |
| Attackers stay hidden during the round | `attackers stay hidden until the round is over` |
| Teammates give nothing away | `teammates do not move on the live board until a clue places them` |
| A call sends the quickest living players, enough to be most of the defence | `agree with a slow count on every shipped round, second by second` |
| A right call is never late for having come earlier, on every shipped round | `never make a right call late because it came earlier` |
| "Ahead of" the real defence means more players than it had on the site | `is ahead when it sends more players than were on the site` |
| The mark "last call in time" is where the verdict turns | `divides every shipped round: a right call is in time up to it, and late from the next tenth of a second on` |
| On the site is the circle that says an attack has arrived | `test_on_the_site_is_the_circle_that_says_an_attack_has_arrived` |
| Sound stops when it is muted, after "It's" and on another page | `what is still sounding stops` |
| 56%, 73% and 88% right; 84%, 43% and 21% can still get there; 3.2 and 0.8; 38% and 51% | `the figures on the first page` |
| The Operator goes with the agent: 89% against 66% | `is the agent the Operator goes with` |
| On the same sites, a team's set-ups last and its attacks don't | `is how often a team sets up a site, and not how often it attacks one` |
| A trapwire from C Window counts for C | `test_the_callouts_own_letter_decides_before_the_way_on_foot` |
| Attacks don't come back: 39% against 45%, and no clear edge in any kind of round | `is not the site a team attacks`, `the favourite site is no better a guess in any kind of round` |
| The game plan leaves out what does not come back | `is not how often a site is held once attacked` |
| The plan agrees with a slow second version on every team and map | `agrees on every shipped team and map, with each site exactly once and bounded counts` |
| One answer for every round does not pay | `the same call every round is right four times in ten at most` |
| The link carries the whole result | `brings back exactly what was sent, whatever the name` |
| Scouting counts match the attacks the read was tested on | `the shipped totals` |
| One player's Operator adds up to the team's | `each player’s share in front of the site adds up to the team’s` |
| The Scout page lists every way an attack gave itself away | `every way an attack gave itself away is listed, so the counts add up to the attacks` |
| Result links opened together are all kept | `result links opened all at once are all kept` |
| Every page passes axe | `has no accessibility violations` |

```sh
npm test && npm run build && npm run test:browser
pip install -r requirements-dev.txt && pytest --cov
```

## Licence

Code under the [MIT licence](LICENSE). The match data belongs to its owners: see [DATA_NOTICE.md](DATA_NOTICE.md).
