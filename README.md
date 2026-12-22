# Could Be B

**VALORANT practice on the next opponent's real rounds: hear what the defence could hear, call the site, see the clue you missed.**

[![The reveal after a round: three clues gave C away 15.5 seconds before the hit](docs/reveal.png)](docs/reveal.png)

"Could be B" is what a team says on comms when it is not sure. I took 4,553 attacks from professional matches and kept only what a living
defender could notice: abilities and running steps within 30 metres, fights and kills. Seven seconds before the attack arrived, those clues
pointed to the right site **73%** of the time. Only **40%** of the living defenders were there.

Could Be B trains that gap. A coach picks the next opponent. Each player sits in a defender's chair in ten of that opponent's real attacks,
with the attackers hidden, and makes the call. The coach sees who misses what.

| | |
|---|---|
| Track | Sky's The Limit 2026, Category 1: VALORANT |
| Try it | [marc-dvci.github.io/could-be-b](https://marc-dvci.github.io/could-be-b/), or [run it](#run-it) in two commands. No account and no key |
| Data | Official GRID match data, 857 series from January 2025 to September 2026 |
| Built with | TypeScript, React, Vite, Python, NumPy, SciPy; checked with [JetBrains Junie and PyCharm](AI_SHOWCASE.md) |

## For judges

| Criterion | Where to look |
|---|---|
| Technological implementation | [What counts as a clue](pipeline/clues.py), [the read](pipeline/read.py) and its [browser twin](src/core/read.ts), held to nine decimals by [a parity test](tests/unit/read.test.ts). [What Junie and PyCharm did](AI_SHOWCASE.md), session by session |
| Design | Play one round: one key says "Could be B", the same key again says "It's B" |
| Potential impact | [The gap](docs/gap.png): Cloud9 GC had most of its team at the site in 23 of 58 attacks that the clues gave away |
| Quality of the idea | [How it works](#how-it-works): the opponent's own rounds become the exercise |
| Presentation | The first page opens on the finding, and every playable line of its chart opens the round behind it |

## The finding

![58 attacks on Cloud9 GC: when the clues were enough, and when most of the team was there](docs/gap.png)

Each line is one attack on Cloud9 GC. It starts when the clues were enough and ends when most of the living defenders were at the site.

- **Every team leaves time on the table.** Most of the team was there in 40% of these attacks for Cloud9 GC, 44% across all teams and 67% for
  the best team.
- **Being there goes with holding the round.** With all ten players alive, defences held 24 of 85 rounds with at most one player at the site
  and 159 of 306 with three or more. This is an association, measured three seconds before the hit.

## How it works

1. **Listen.** The round plays in real time on the map. Clues appear where they happened and fade like ink half wiped off a whiteboard.
2. **Call it.** Press a site once for "Could be B" and twice for "It's B".
3. **See it.** The attack is drawn in red. The app lists the clues that gave the site away, with the points each one added.
4. **Was it in time?** A call is in time when three defenders could still reach the site, at running speed, from where they stood.
5. **Send it to the coach.** The result travels inside a link. The team page shows who misses which clue, and how often each player's "could
   be" and "it's" turn out right. One click builds the next set around the clue the team misses most.

![A round in play: the clues so far and the call](docs/practice.png)

![The team page: who misses which clue, and the rounds to go over together](docs/team.png)

A set mixes rounds where moving was right, rounds where staying was right and rounds that first pointed to the wrong site, so no single
answer pays.

## Scouting the opponent

![The Scout page for SEN Otters: what gave the site away, and where the utility was cast](docs/scout.png)

The Scout page is for the coach. For the opponent's rounds in the pack, it shows:

- which clue gave the site away, how often and how early, with a set to practise each one;
- where the abilities a defence could notice were cast, by map and by site;
- which rounds had an Operator in the attack, and who carried it.

It describes rounds and makes no forecast, because the data gave no support for one. Guessing the opponent's favourite site on the map was
right 47.2% of the time, against 47.0% for the map's usual site. How easy a team was to read from January to April 2026 also told little
about May to September. [The method](docs/METHOD.md#does-knowing-the-opponents-habits-help) has both tests.

## How good is the read?

The weights were fitted on 20,803 attacks up to April 2026 and tested on 4,553 later ones. All practice rounds come from the test period.

| Seven seconds before the hit | Right site |
|---|---:|
| **Clues within 30 m** | **73.1%** (95% interval 71.5 to 74.6) |
| Clues within 20 m | 65.0% |
| Clues within 15 m | 62.2% |
| The opponent's favourite site on the map | 47.2% |
| The map's usual site | 47.0% |
| Gradient boosting on the same clues | 74.7% |

The read is a sum of points per clue, which is what lets the app show the worth of each one. [Method](docs/METHOD.md) covers every
definition, the other lead times and how to rebuild the figures.

## Run it

```sh
npm ci
npm run build && npm run preview     # http://127.0.0.1:4173
```

Or with Docker: `docker compose up`, then the same address.

This runs on the 20 rounds that ship with the app. With the hackathon's dataset you can build the full pack: 2,056 rounds from 64 opponents.

```sh
pip install -r requirements.txt
export STL_DATA_DIR=/path/to/stl-hackathon-2026-grid-starter
python -m pipeline.grid && python -m pipeline.ground && python -m pipeline.study --save && python -m pipeline.pack
npm run dev:full
```

## Architecture

```text
GRID feeds ─ grid.py ─ compact rounds ┬ ground.py ─ walkable ground, distances, map outlines
                                      ├ clues.py ── what a living defender could notice
                                      ├ read.py ─── chance of each site ── study.py, value.py (tests and figures)
                                      └ pack.py ─── practice rounds as JSON
                                                          │
                   browser: src/core (read, call, set, result, team, agenda, scout) ─ src/board (SVG) ─ src/views
```

There is no server. The app is static files, and results stay in the browser or in the link a player sends.

## Tests

243 tests: 147 unit tests and 29 browser tests for the app, 67 tests for the pipeline. The app's decision core has 100% line and 94% branch
coverage, and the pipeline's modules that decide what a player sees have 93%.

| Claim | Test that fails if it stops being true |
|---|---|
| A clue needs a living defender within 30 m | `test_an_ability_is_a_clue_only_within_earshot_of_a_defender`, `test_a_dead_defender_hears_nothing` |
| Walking is not heard | `test_running_is_heard_and_walking_or_dashing_is_not` |
| Browser and pipeline give the same chances | `gives the same chances as the Python pipeline on every shipped round` |
| Attackers stay hidden during the round | `attackers stay hidden until the round is over` |
| 23 of 58, 44%, 28% and 52% | `the figures on the first page` |
| A set mixes moving, staying and false leads | `mixes moving, staying and rounds that first pointed elsewhere` |
| The link carries the whole result | `brings back exactly what was sent, whatever the name` |
| Every scouting count and mark leads to its round | `the scout page ties every count and every mark to a round` |
| Results opened together are all kept | `result links opened all at once are all kept` |
| Every page passes axe | `has no accessibility violations` |

```sh
npm test && npm run build && npm run test:browser
pip install -r requirements-dev.txt && pytest --cov
```

## Licence

Code under the [MIT licence](LICENSE). The match data belongs to its owners: see [DATA_NOTICE.md](DATA_NOTICE.md).
