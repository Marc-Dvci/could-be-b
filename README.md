# Could Be B

[![CI](https://github.com/Marc-Dvci/could-be-b/actions/workflows/ci.yml/badge.svg)](https://github.com/Marc-Dvci/could-be-b/actions/workflows/ci.yml) [![CodeQL](https://github.com/Marc-Dvci/could-be-b/actions/workflows/codeql.yml/badge.svg)](https://github.com/Marc-Dvci/could-be-b/actions/workflows/codeql.yml) [![Qodana](https://github.com/Marc-Dvci/could-be-b/actions/workflows/qodana.yml/badge.svg)](https://github.com/Marc-Dvci/could-be-b/actions/workflows/qodana.yml) [![MIT licence](https://img.shields.io/badge/licence-MIT-16202e)](LICENSE)

**VALORANT practice on the next opponent's real rounds: hear what the defence could hear, call the site, see the clue you missed.**

[![The reveal after a round: three clues gave C away 15.5 seconds before the hit](docs/reveal.png)](docs/reveal.png)

"Could be B" is what a team says on comms when it is not sure. I took 4,417 attacks from professional matches and kept only what a living
defender could notice: abilities and running steps within 30 metres, fights and kills. Between fifteen and seven seconds before the attack
arrived, those clues went from 56% right to **73%** right. The share of living defenders at that site went from 38% to **39%**.

Could Be B trains that gap. A coach scouts the next opponent, then sends the team one link. Each player sits in a defender's chair in ten of
that opponent's real attacks, with the attackers hidden, and makes the call. The coach sees who misses what.

| | |
|---|---|
| Track | Sky's The Limit 2026, Category 1: VALORANT |
| Try it | [marc-dvci.github.io/could-be-b](https://marc-dvci.github.io/could-be-b/), or [run it](#run-it) in two commands. No account and no key |
| Data | Official GRID match data, 857 series from January 2025 to September 2026 |
| Built with | TypeScript, React, Vite, Python, NumPy, SciPy; checked with [JetBrains Junie, PyCharm and Qodana](AI_SHOWCASE.md) |

## For judges

| Criterion | Where to look |
|---|---|
| Technological implementation | [What counts as a clue](pipeline/clues.py), [the read](pipeline/read.py) and its [browser twin](src/core/read.ts), held to nine decimals by [a parity test](tests/unit/read.test.ts). [What Junie, PyCharm and Qodana did](AI_SHOWCASE.md), session by session |
| Design | Play one round: one key says "Could be B", the same key again says "It's B" |
| Potential impact | [The gap](docs/gap.png): Cloud9 GC had most of its team there in time in 23 of 57 attacks that the clues gave away. [Scouting](#scouting-the-opponent): what 64 teams repeat, Cloud9 GC included |
| Quality of the idea | [How it works](#how-it-works): the opponent's own rounds become the exercise |
| Presentation | The first page opens on the finding, and every playable line of its chart opens the round behind it |

## The finding

![57 attacks on Cloud9 GC: when the clues were enough, and when most of the team was there](docs/gap.png)

Each line is one attack on Cloud9 GC. It starts when the clues were enough and ends when most of the living defenders were at the site.

- **Every team leaves time on the table.** Three seconds before the hit, most of the team was there in 40% of these attacks for Cloud9 GC, 43%
  across all teams and 65% for the best team.
- **Being there goes with holding the round.** With all ten players alive, defences held 23 of 85 rounds with at most one player at the site
  and 159 of 307 with three or more. This is an association, measured three seconds before the hit.

## How it works

1. **Listen.** The round plays in real time on the map. Clues appear where they happened and fade like ink half wiped off a whiteboard. A
   teammate is drawn where a clue last placed them, so nobody can follow a rotation to the answer.
2. **Call it.** Press a site once for "Could be B" and twice for "It's B".
3. **See it.** The attack is drawn in red. The app lists the clues that gave the site away, with the points each one added.
4. **Was it in time?** A call is in time when three defenders could still reach the site, at running speed, from where they stood.
5. **Send it to the coach.** The result travels inside a link. The team page shows who misses which clue, and how often each player's "could
   be" and "it's" turn out right. One click builds the next set around the clue the team misses most.

![A round in play: the clues so far and the call](docs/practice.png)

![The team page: who misses which clue, and the rounds to go over together](docs/team.png)

A set mixes rounds where moving was right, rounds where staying was right and rounds that first pointed to the wrong site. No site gets more
than its share: calling A in every round of the demo set is right 4 times in 10. A call made before the clues counts as a guess, and the
coach sees it as one.

## Scouting the opponent

![SEN Otters on Haven: a Cypher Trapwire set from C Site in 26 of 46 rounds](docs/scout.png)

The Scout page is for the coach. It counts every round of 64 teams from May to September 2026, and every count shows the rounds behind it.

| Question | Example from the page |
|---|---|
| Where do they set up? | On Haven, SEN Otters set a Cypher Trapwire from C Site in 26 of the 46 rounds their Cypher played |
| Where is the Operator? | SEN Otters held it in front of the site 20 times of 35 in the first 20 seconds, then 12 of 35. All teams: 59%, then 41% |
| Who carries it? | On defence, `oasis` in 18 rounds, `battison` and `invert` in 8 each |
| What do they use before a hit? | Before 14 attacks on Haven's A site, Omen cast Dark Cover from A Lobby in 6 |
| What gives them away? | Running steps in 12 of 39 clear attacks, smokes in 9 more. One click opens a set on running steps |

Choose Cloud9 GC and the page becomes a self-scout: what the next opponent can count about you.

The page counts and makes no forecast. Guessing the opponent's favourite site on the map was right 46.7% of the time, against 46.8% for the
map's usual site. How easy a team was to read from January to April 2026 also told little about May to September.
[The method](docs/METHOD.md#does-knowing-the-opponents-habits-help) has both tests.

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
python -m pipeline.grid && python -m pipeline.ground && python -m pipeline.study --save && python -m pipeline.pack && python -m pipeline.scout
npm run dev:full
```

## Architecture

```text
GRID feeds ─ grid.py ─ compact rounds ┬ ground.py ─ walkable ground, distances, map outlines
                                      ├ clues.py ── what a living defender could notice
                                      ├ read.py ─── chance of each site ── study.py, value.py (tests and figures)
                                      ├ scout.py ── what every team repeats, as totals
                                      └ pack.py ─── practice rounds as JSON
                                                          │
                   browser: src/core (read, call, set, result, team, agenda, scout) ─ src/board (SVG) ─ src/views
```

There is no server. The app is static files, and results stay in the browser or in the link a player sends.

## Tests

333 tests: 188 unit tests and 37 browser tests for the app, 108 tests for the pipeline. The app's decision core has 100% line and 94% branch
coverage, and the pipeline's modules that decide what a player or a coach sees have 92%.

| Claim | Test that fails if it stops being true |
|---|---|
| No call to make once the spike is down | `test_a_hit_after_the_plant_is_no_hit` |
| Teleporters and the passages players use count as routes | `test_a_teleporter_is_a_one_way_shortcut`, `test_a_gap_opens_once_three_players_ran_across_it` |
| A clue needs a living defender within 30 m | `test_an_ability_is_a_clue_only_within_earshot_of_a_defender`, `test_a_dead_defender_hears_nothing` |
| Walking is not heard | `test_running_is_heard_and_walking_or_dashing_is_not` |
| Browser and pipeline give the same chances | `gives the same chances as the Python pipeline on every shipped round` |
| Attackers stay hidden during the round | `attackers stay hidden until the round is over` |
| Teammates give nothing away | `teammates do not move on the live board until a clue places them` |
| 56% to 73%, 38% to 39%, 23 of 57, 43%, 27% and 52% | `the figures on the first page` |
| A set mixes moving, staying and false leads | `mixes moving, staying and rounds that first pointed elsewhere` |
| One answer for every round does not pay | `the same call every round is right four times in ten at most` |
| The link carries the whole result | `brings back exactly what was sent, whatever the name` |
| Scouting counts match the attacks the read was tested on | `the shipped totals` |
| A habit counts once for each round | `test_a_defence_round_counts_each_habit_once` |
| Two players with one name stay two players | `two players with the same name stay two players` |
| Results opened together are all kept | `result links opened all at once are all kept` |
| Every page passes axe | `has no accessibility violations` |

```sh
npm test && npm run build && npm run test:browser
pip install -r requirements-dev.txt && pytest --cov
```

## Licence

Code under the [MIT licence](LICENSE). The match data belongs to its owners: see [DATA_NOTICE.md](DATA_NOTICE.md).
