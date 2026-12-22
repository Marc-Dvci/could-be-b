# Could Be B

[![CI](https://github.com/Marc-Dvci/could-be-b/actions/workflows/ci.yml/badge.svg)](https://github.com/Marc-Dvci/could-be-b/actions/workflows/ci.yml) [![CodeQL](https://github.com/Marc-Dvci/could-be-b/actions/workflows/codeql.yml/badge.svg)](https://github.com/Marc-Dvci/could-be-b/actions/workflows/codeql.yml) [![Qodana](https://github.com/Marc-Dvci/could-be-b/actions/workflows/qodana.yml/badge.svg)](https://github.com/Marc-Dvci/could-be-b/actions/workflows/qodana.yml) [![427 tests](https://img.shields.io/badge/tests-427-1d55f0)](#tests) [![Decision core: 100% of lines](https://img.shields.io/badge/decision%20core-100%25%20lines-1d55f0)](#tests) [![MIT licence](https://img.shields.io/badge/licence-MIT-16202e)](LICENSE)

**VALORANT scouting and practice on the next opponent's real rounds. The coach sees what repeats, and the players train on what doesn't.**

[![The reveal after a round: the attack in red, the rotation the call made possible in blue, and the clues that gave C away](docs/reveal.png)](docs/reveal.png)

"Could be B" is what a team says on comms when the signs point to a site and nobody has seen the attack yet. I tested which parts of an
opponent come back from one match to the next, and built the app on the answer:

- **Set-ups repeat.** Where a team has its own spot for a trap, turret or wall, it used it again in **40%** of its next match's rounds. The
  league's usual spot came up in 22%. The **Scout** page counts these.
- **Attacks don't.** An opponent's favourite site was right 47% of the time, the same as the map's usual site. So the **Practice** page puts
  each player in a defender's seat in that opponent's real attacks, with the attackers hidden, and trains the read.

| | |
|---|---|
| Track | Sky's The Limit 2026, Category 1: VALORANT |
| Try it | [marc-dvci.github.io/could-be-b](https://marc-dvci.github.io/could-be-b/), or [run it](#run-it) in two commands. No account and no key |
| Data | Official GRID match data, 857 series from January 2025 to September 2026 |
| Result | Seven seconds before the attack, the clues had the right site 72.7% of the time. 39% of the living defenders were at that site |
| Built with | TypeScript, React, Web Audio, Vite, Python, NumPy, SciPy; built and checked with [JetBrains Junie, PyCharm and Qodana](AI_SHOWCASE.md) |

[For judges](#for-judges) · [Scout](#scout-what-repeats) · [Practice](#practise-what-doesnt) · [How good is the read?](#how-good-is-the-read) · [Run it](#run-it) · [Tests](#tests)

## For judges

| Criterion | Where to look |
|---|---|
| Technological implementation | [What counts as a clue](pipeline/clues.py), [the read](pipeline/read.py) and its [browser twin](src/core/read.ts), held to nine decimals by [a parity test](tests/unit/read.test.ts); [the maps](pipeline/ink.py), drawn from three million runs; [the sound](src/sound.ts). [What Junie, PyCharm and Qodana did](AI_SHOWCASE.md), session by session |
| Design | Play one round with headphones: one key says "Could be C", the same key again says "It's C" |
| Potential impact | [The gap](#the-gap-it-trains): the clues had the site 73% of the time while 39% of the defenders were there. Cloud9 GC's own 57 attacks are on the first page |
| Quality of the idea | The opponent's own rounds become the exercise, and a [test](docs/METHOD.md#do-set-ups-repeat) decides what is scouted and what is practised |
| Presentation | The first page plays a whole attack before you click anything |

## Scout what repeats

![SEN Otters on Haven: a Cypher Trapwire from C Site in 57% of rounds, and what an attack on each site would meet](docs/scout.png)

The Scout page counts every round of 64 teams from May to September 2026. Every share comes with the rounds behind it.

| Question | Example from the page |
|---|---|
| Where do they set up? | On Haven, SEN Otters set a Cypher Trapwire from C Site in 26 of the 46 rounds their Cypher played: 57% |
| What would an attack meet? | On Lotus, SEN Otters had a set-up near A in 4 of 28 rounds. They won none of the 7 rounds in which A was attacked |
| Where is the Operator? | SEN Otters held it in front of the site 20 times of 35 in the first 20 seconds, then 12 of 35. All teams: 59%, then 41% |
| Who carries it? | On defence, `oasis` in 18 rounds, `battison` and `invert` in 8 each, `may2` in 1. Across the league, the usual player had it again in 67% of the next match's Operator rounds that they played |
| What gives their attacks away? | Running steps in 12 of 39 clear attacks, smokes in 9 more. One click opens a set on running steps |

Choose Cloud9 GC and the page becomes a self-scout: what the next opponent can count about you.

## Practise what doesn't

1. **Listen.** The round plays in real time. What happens within 30 metres of your seat, you hear from its direction. The rest your teammates
   call over the radio. Every clue also appears on the map where it happened, and fades.
2. **Call it.** Press a site once for "Could be B" and twice for "It's B".
3. **See it.** The attack is drawn in red. The app lists the clues that gave the site away, with the points each one added.
4. **Race the real defence.** Dotted lines show the players your call would have sent, from where they stood at that moment. The app
   compares their arrival with the moment the real team was there.
5. **Send it to the coach.** The result travels inside a link. The team page shows who misses which clue, and how often each player's "could
   be" and "it's" turn out right. One click builds the next set around the clue the team misses most.

![A round in play: the clues so far and the call](docs/practice.png)

![The team page: who misses which clue, and the rounds to go over together](docs/team.png)

A set mixes rounds where moving was right, rounds where staying was right and rounds that first pointed to the wrong site. Calling A in every
round of the demo set is right 4 times in 10. A call made before the clues counts as a guess, and the coach sees it as one. A teammate is drawn
where a clue last placed them, so nobody can follow a rotation to the answer.

## The gap it trains

![From fifteen seconds to one second before the attack: the clues rise from 56% to 88% right, the defenders at the site from 38% to 45%](docs/gap.png)

I took 4,417 attacks from professional matches and kept only what a living defender could notice: abilities and running steps within 30 metres,
fights and kills. Between fifteen and seven seconds before the attack arrived, those clues went from 56% right to **73%** right. The share of
living defenders at that site, meaning closer to it on foot than to any other, went from 38% to **39%**. The defenders' share comes from the 3,723 attacks with a recent
position for them. On those attacks the clues were right 76.4% of the time.

- **Cloud9 GC.** The clues gave the site away 57 times at least seven seconds early. Most of the team was there in time for 23. The first page
  draws all 57, and the dark lines open the round behind them.
- **Every team leaves time on the table.** Most of the team was there in 40% of these attacks for Cloud9 GC, 43% across all teams and 65% for
  the best team.
- **Being there goes with holding the round.** With all ten players alive, defences held 23 of 85 rounds with at most one player at the site
  and 159 of 307 with three or more. This is an association, measured three seconds before the hit.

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
| The opponent's favourite site on the map | 46.7% |
| The map's usual site | 46.8% |
| Gradient boosting on the same clues | 74.7% |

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

427 tests: 243 unit tests and 50 browser tests for the app, 134 tests for the pipeline. The app's decision core has 100% line and 94% branch
coverage, and the pipeline's modules that decide what a player or a coach sees have 91%.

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
| "Ahead of" the real defence counts the run to the site | `counts the run to the site, not only the call` |
| Sound stops when it is muted, after "It's" and on another page | `what is still sounding stops` |
| 56% to 73%, 38% to 39%, 23 of 57, 43%, 27% and 52% | `the figures on the first page` |
| One answer for every round does not pay | `the same call every round is right four times in ten at most` |
| The link carries the whole result | `brings back exactly what was sent, whatever the name` |
| Scouting counts match the attacks the read was tested on | `the shipped totals` |
| The Scout page lists every way an attack gave itself away | `every way an attack gave itself away is listed, so the counts add up to the attacks` |
| Result links opened together are all kept | `result links opened all at once are all kept` |
| Every page passes axe | `has no accessibility violations` |

```sh
npm test && npm run build && npm run test:browser
pip install -r requirements-dev.txt && pytest --cov
```

## Licence

Code under the [MIT licence](LICENSE). The match data belongs to its owners: see [DATA_NOTICE.md](DATA_NOTICE.md).
