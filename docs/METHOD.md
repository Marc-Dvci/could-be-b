# Method

## What counts as a clue

A clue is something a living defender could notice. The practice screen, the read and every figure use the same list.

| Clue | When it counts | Where it is placed |
|---|---|---|
| Ability | A living defender is within 30 m of the caster | Where it was cast from |
| Running steps | An attacker covered ground at 4.4 to 7.6 m/s and ended within 30 m of a living defender | Where the attacker was heard last |
| Fight | An attacker and a defender damaged each other | Where the defender stood |
| Kill | Always, the kill feed shows it | Where the defender stood |

The speed limits come from the data. In 120,148 ability casts, walking peaks near 3.6 m/s and running stops at 6.75 m/s. The same ability or
fight counts once every two seconds, because the feed logs every bullet. Code: [`pipeline/clues.py`](../pipeline/clues.py).

The feed records where an ability was cast from. It does not record where it landed. The app says "from C Long" for that reason, and a smoke
that lands in front of a defender from far away is left out.

Places carry the names of the game's own map data: the closest callout, and the site itself wherever spikes get planted. In 2026, 96% to 100%
of the plants on each map fall on ground the app calls by the site's name.

## What the player sees

The live board shows clues and nothing else. Attackers appear at the reveal. A teammate is drawn at their post, then wherever a fight or a
kill last placed them. Their real movement would give the site away: on the 1,982 practice rounds, the direction in which the four teammates
moved pointed to the right site 73.8% of the time at the last moment a call is in time. As drawn, that figure is 49.7%, and chance is 44.8%.

## What the player hears

Each clue makes one sound, at its own time. A clue within 30 metres of the player's seat is played through a head-related filter from its
direction, with the player facing the top of the map: it gets quieter and duller with distance. The others come over the radio, the same in both
ears. The seat is where the board draws the player, so the sound tells no more than the picture. After "It's", the rest of the round runs five
times faster and stays silent. Every sound is built in the browser from noise and tones. Code: [`src/core/hear.ts`](../src/core/hear.ts) and
[`src/sound.ts`](../src/sound.ts).

## What counts as a hit

The first moment, after the first ten seconds, when three living attackers stand within 18 m of the same site centre. Site centres are the
median plant position on each map. A round where the spike went down before that moment has no hit: once it is planted, everybody knows the
site.

## The read

Each clue adds points to each site. The points depend on the kind of clue, on the walking distance to the site and on the time since. A site
that a defender can hear also loses points for every quiet second. A softmax turns the totals into chances. Because the score is a sum, the
app can remove one clue and show what it was worth.

The weights were fitted on 20,231 hits from January 2025 to April 2026 and tested on 4,417 hits from May to September 2026. The practice
rounds all come from the test period.

| Seconds before the hit | 15 | 10 | 7 | 5 | 3 |
|---|---:|---:|---:|---:|---:|
| Right site from the clues | 56.5% | 65.1% | **72.7%** | 78.0% | 83.1% |
| The map's usual site | 47.1% | 46.7% | **46.8%** | 46.8% | 46.8% |
| Living defenders at that site | 37.6% | 38.1% | **39.0%** | 40.8% | 42.9% |

A living defender counts as at a site when that site is the closest one to them on foot.

At seven seconds the 95% interval is 71.1% to 74.3%, resampling whole series. The defenders' share is measured on the 3,723 attacks with a
recent position for them. On those attacks the clues are right 76.4% of the time.

| Seven seconds before the hit | Right site |
|---|---:|
| Defenders hear 15 m | 61.6% |
| Defenders hear 20 m | 64.4% |
| **Defenders hear 30 m** | **72.7%** |
| Defenders hear 40 m | 77.4% |
| 30 m, running steps left out | 71.2% |
| 30 m, gradient boosting on the same features | 74.7% |

The app uses the additive read. It gives up 2.0 points against gradient boosting and can explain every call. It is also cautious: when it gave
a site 70% to 80%, that site was right 90% of the time (445 hits).

## Does knowing the opponent's habits help?

Scouting reports often list an opponent's favourite site. I tested that guess on the same 4,417 attacks: for each one, the site that opponent had
chosen most on that map in the 240 days before, using earlier days only. Short histories are blended with 20 league rounds, a value chosen on
January to April 2026.

| Seven seconds before the hit | Right site | 95% interval |
|---|---:|---:|
| The clues | 72.7% | 71.1% to 74.3% |
| The opponent's favourite site on the map | 46.7% | 45.1% to 48.3% |
| The map's usual site | 46.8% | 45.0% to 48.4% |

The favourite site does no better than the map's usual site, with an interval from 1.2 points below to 1.2 above. So the app makes no
forecast from the favourite site, and practises reading the round instead.

Being easy to read does not last either. For the 22 teams with at least 40 attacks in both periods, I compared January to April 2026 with May to
September. The share of a team's attacks that were clear seven seconds ahead has a correlation of 0.12 between the two. By kind of clue, flashes
(0.51), movement abilities (0.47) and walls (0.35) carried over best; running steps (0.00), fights (0.03), scouting (-0.14) and smokes (-0.17)
did not. With 22 teams, a correlation under 0.4 cannot be told from zero. So the page on attacks counts what happened and makes no forecast.
Code: [`pipeline/habits.py`](../pipeline/habits.py).

## Do set-ups repeat?

A Scout page is worth reading only if what it counts comes back. [`pipeline/repeats.py`](../pipeline/repeats.py) tests that on 14,713 defence
rounds since January 2026. A case is one team, one match since May and one agent's placed ability on that map. The team's own spot is the place
it used in most of its earlier rounds, from earlier days only. The spot to beat is the one all other teams had used most before that day. A case
needs 10 earlier rounds with the agent, 8 in the match and 30 in the league.

| Share of the match's rounds in which the spot was used | The team's own spot | The league's usual spot | Gain, 95% interval |
|---|---:|---:|---:|
| All 972 cases, 53 teams | 49.9% | 41.2% | 5.6 to 11.9 points |
| **The 475 cases where the two spots differ** | **39.6%** | **21.9%** | 11.7 to 23.6 points |

Each figure is the average of the cases, and the intervals resample whole teams. Two choices could have made the result, so I ran it without
them. With the game's own callouts only, where no plant of a later match can move a name, the gain in the second row is 18.6 points instead of
17.7. With every team weighing the same in the league's spot, it is 16.8.

The Operator repeats too: in 197 matches of 46 teams, the player who had carried it in most rounds before had it in 66.8% of the rounds with one
that they played (57.5% to 76.0%). A match counts when that player played three such rounds, after ten in earlier matches.

## What an opponent repeats

The Scout page counts every round from 4 May to 2 September 2026: 64 teams, 4,417 attacks on a site.

- **What gave a site away.** Among the attacks that were clear seven seconds ahead, the clue whose absence would cost the right site most.
  "Silence elsewhere" means that no single clue carried the round.
- **Utility before a hit.** An ability the defence could notice, counted once for each attack on that site, whatever the number of casts.
- **Set-ups.** Trapwires, turrets, sensors, walls and other placed utility, cast by the defence before the twentieth second. The count is over
  the rounds in which that agent played on defence.
- **If you attack them.** A site is set up in a round when a placed ability was cast nearer to it, on foot, than to any other site before the
  twentieth second. The last figure is the rounds the defence won after a hit on that site. The page names the site with the fewest set-ups near
  it when that is a third of the rounds or less, over at least ten rounds.
- **The Operator.** Whoever holds one when the barriers drop. Their place in the first twenty seconds, and in the next twenty, is the callout
  where they spent the most seconds. It is in front of the site when it is at least five metres nearer, on foot, to the attackers' spawn than
  the closest site is. Fracture is left out of this figure, because attackers come from both sides.

A habit is listed from two rounds up. The shipped file holds totals, with one average position for each habit. Code:
[`pipeline/scout.py`](../pipeline/scout.py).

## When a round is clear

A round is clear from the moment the right site reaches 60% and stays there until the hit. Of the 4,417 hits, 1,856 were clear at least seven
seconds ahead.

- **Being there in time.** In 800 of 1,846 clear hits, more than half of the living defenders were at the site three seconds before the hit.
  The first page's chart and the reveal use the same rule. Ten clear hits had no living defender to count.
- **Holding.** With all ten players alive, defences held 23 of 85 rounds with at most one defender there and 159 of 307 with three or more.
  This is an association: teams that arrive early may also be better at other things.

## The verdict on a call

A call is in time when it leaves enough seconds for the players it sends to reach the site at 6.75 m/s. It sends the quickest living defenders
from where they stand at that moment, enough of them to be most of the living defence: three of four or five, two of three. When a third could
not be there by the hit, two are enough. The seconds count from the first right call that was never taken back. Code: [`src/core/rotation.ts`](../src/core/rotation.ts).

The dotted lines of the reveal are those players' ways along the ground. After a wrong call or none, they show what a call at the moment the
clues were enough would have sent. A call is ahead of the real defence when its players would be at the site before most of the living defenders
were. Both are timed up to the hit. The call has the harder test: its players run all the way to the centre of the site, and a real defender counts
as there once that site is the closest one on foot.

## The ground

Two seasons of positions, counted on a one-metre grid, give the walkable ground, the walking distances and the outlines in the app. The ground
and the site centres use every match, the test period included. They hold positions only, never which site was hit. Players
are only located when something happens, so routes between two sightings follow that ground. Bind's two one-way teleporters count as a
shortcut of seven metres. Where at least three players ran across a gap in the known ground, the gap opens.

I checked the distances against real movement in 2026, for agents without a dash or a teleport of their own. On each of the twelve maps played,
97% to 100% of their moves over five to nine seconds fit a running speed of 6.75 m/s along this ground. Code: [`pipeline/ground.py`](../pipeline/ground.py).

## The maps

The drawings come from the feed alone. Two sightings of a living player less than 1.6 seconds and 7 metres apart make one short stroke. The
strokes of two seasons, 3.1 million, are laid over each other, and the tone follows the logarithm of their number. A place stays white until
three strokes of three different players met there, so no single player's way can be read. Maps with fewer strokes get a broader pen, and the newest one, Summit, a pale
wash of its known ground. Code: [`pipeline/ink.py`](../pipeline/ink.py).

## Game values

| Value | Used for | Where it comes from |
|---|---|---|
| Round of 1:40 | The clock on the board | The feed: 99% of plants come within 98.2 seconds |
| Pistol rounds 1 and 13, sides swap after round 12 | The line before a round | The feed: mean loadout 831 and 858 credits, against more than 2,000 elsewhere |
| Knife out, 6.75 m/s | Whether three defenders can still arrive | The feed: the ceiling in 120,148 ability casts |
| 4.4 to 7.6 m/s | Running steps | Above any walk, which makes no sound, and below a dash |
| 30 m | Hearing | My choice. The game draws this radius on the minimap, and I found no published figure in metres. The table above shows 15 to 40 m |
| Agents, abilities, callouts, minimap | Every name and position on screen | The game's data, compared name by name. "Nebula" stands for both ways Astra ends a star |
| Revives | Who is alive | The feed. Sage and Clove bring players back, and the board shows them again |

## Rebuild it

You need the hackathon's dataset. Point `STL_DATA_DIR` at your clone.

```sh
pip install -r requirements.txt
python -m pipeline.grid                       # every feed to compact rounds, about 4 minutes on 7 cores
python -m pipeline.ground                     # ground and site centres
python -m pipeline.study --save               # fit, test and save the read
python -m pipeline.habits                     # the opponent's favourite site against the clues, and the curve of the first page
python -m pipeline.repeats                    # do set-ups and the Operator's carrier come back?
python -m pipeline.ink                        # the maps
python -m pipeline.study --earshot 20         # the same test with shorter hearing
python -m pipeline.study --black-box          # gradient boosting on the same features
python -m pipeline.pack                       # the full practice pack, kept in .cache/
python -m pipeline.scout                      # what every team repeats
python -m pipeline.pack --demo "SEN Otters" 12 "Cloud9 GC" 8 && python -m pipeline.parity
npm run dev:full                              # the app on the full pack
```
