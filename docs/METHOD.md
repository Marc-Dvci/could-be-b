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
site. Every figure on this page counts the hits from fifteen seconds into the round on, so that there was time for a clue. A round hit earlier is left
out.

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
| Living defenders who could still get there | 84.5% | 58.6% | **42.7%** | 32.5% | 21.4% |
| Living defenders on the site | 19.7% | 19.8% | **19.5%** | 19.6% | 20.1% |

At seven seconds the 95% interval of the clues is 71.1% to 74.3%, resampling whole series. At fifteen seconds the table counts 3,828 attacks, because the
others arrived within the first twenty seconds of the round.

## Who is on the site, and who could still get there

Both counts are made in one place, [`pipeline/presence.py`](../pipeline/presence.py), and everything uses them: the study, the first page, the
reveal and the team figures.

- **On the site** means within 18 m of its centre. The same circle says when an attack has arrived.
- **Could still get there** means on the site already, or near enough to run to its centre at 6.75 m/s before the attack arrives. The same run
  judges a player's call.

Positions come with events, so a defender counts at a given second only when they were seen in the six seconds before. That leaves 3,723 of the
4,417 attacks at seven seconds. An old sighting changes little: placing each defender between the sighting before and the one after moves the share
on the site at seven seconds from 19.5% to 19.9%.

The clues and the defenders who can still move cross about eleven seconds before the attack: 63.1% right, 62.9% still able to get there. A call at
that moment is a "could be". The clues are counted on every attack. On the attacks with a recent position for the defenders alone, they do a little
better, 59.8% right at fifteen seconds and 76.4% at seven, and the two lines cross between twelve and eleven seconds.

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

## Do attacks repeat?

Scouting reports often list an opponent's favourite site. I tested that guess on the same 4,417 attacks: for each one, the site that opponent had
chosen most on that map in the 240 days before, using earlier days only. Short histories are blended with 20 league rounds, a value chosen on
January to April 2026.

| Seven seconds before the hit | Right site | 95% interval |
|---|---:|---:|
| The clues | 72.7% | 71.1% to 74.3% |
| The opponent's favourite site on the map | 46.7% | 45.1% to 48.3% |
| The map's usual site | 46.8% | 45.0% to 48.4% |

The favourite site does no better than the map's usual site, with an interval from 1.2 points below to 1.2 above. A team could still favour one site
in one kind of round, so I ran the test again inside each kind: the opponent's favourite site in such rounds, against everybody's favourite in such
rounds.

| Kind of round | Attacks | Opponent's favourite | Everybody's favourite | Difference, 95% interval |
|---|---:|---:|---:|---:|
| Full buy | 3,176 | 46.2% | 46.7% | -2.0 to +1.1 points |
| Half buy | 564 | 45.0% | 44.7% | -2.3 to +3.0 |
| Pistol round | 421 | 47.3% | 48.9% | -4.2 to +0.9 |
| Eco | 256 | 48.0% | 46.5% | -1.8 to +4.9 |
| First half | 2,586 | 47.0% | 47.7% | -1.8 to +0.5 |
| Second half | 1,739 | 46.5% | 45.8% | -0.5 to +2.1 |
| Ahead | 1,990 | 46.4% | 45.9% | -1.3 to +2.2 |
| Behind | 1,807 | 48.4% | 47.9% | -1.7 to +2.5 |
| Level | 620 | 46.0% | 46.9% | -4.0 to +1.8 |

Every interval holds zero, so no kind of round gave the favourite a clear edge. An eco is under 10,000 credits of gear for the team and a full buy starts at 20,000. So the app makes no forecast from the
favourite site, and practises reading the round instead.

Being easy to read does not last either. For the 22 teams with at least 40 attacks in both periods, I compared January to April 2026 with May to
September. The share of a team's attacks that were clear seven seconds ahead has a correlation of 0.12 between the two. By kind of clue, flashes
(0.51), movement abilities (0.47) and walls (0.35) carried over best; running steps (0.00), fights (0.03), scouting (-0.14) and smokes (-0.17)
did not. With 22 teams, a correlation under 0.4 cannot be told from zero. So the page on attacks counts what happened and makes no forecast.
Code: [`pipeline/habits.py`](../pipeline/habits.py).

## What comes back in the next match?

A Scout page is worth reading only if what it counts comes back. [`pipeline/repeats.py`](../pipeline/repeats.py) tests that on 14,713 defence
rounds since January 2026. A case is one team, one match since May and one agent's placed ability on that map. The team's own spot is the place
it used in most of its earlier rounds, from earlier days only. The spot to beat is the one all other teams had used most before that day. A case
needs 10 earlier rounds with the agent, 8 in the match and 30 in the league.

| Share of the match's rounds in which the spot was used | The team's own spot | The league's usual spot | Gain, 95% interval |
|---|---:|---:|---:|
| All 972 cases, 53 teams | 49.9% | 41.2% | 5.6 to 11.9 points |
| **The 475 cases where the two spots differ** | **39.6%** | **21.9%** | 11.7 to 23.6 points |

The same test on two other choices, again where the team's own differs from the league's. A case needs ten earlier attacks, or ten earlier rounds with
an Operator, and four in the match.

| Share of the next match | The team's own choice | The league's usual one | Gain, 95% interval |
|---|---:|---:|---:|
| The site attacked, 122 cases, 35 teams | 38.9% | 45.2% | -12.3 to -0.5 points |
| The callout the Operator is held from, 58 cases, 19 teams | 15.0% | 20.4% | -12.2 to +0.5 points |

A match has few attacks on a site, so I checked the first row with six in the match instead of four: 40.1% against 42.2%, over 88 cases.

Each figure is the average of the cases, and the intervals resample whole teams. For the set-ups, two choices could have made the result, so I ran it without
them. With the game's own callouts only, where no plant of a later match can move a name, the gain in the second row is 18.6 points instead of
17.7. With every team weighing the same in the league's spot, it is 16.8.

### The same sites, seen from both halves

A set-up spot is one callout among many, and a site is one of two or three. So I also asked one question about the same sites on both sides of the ball: when a
team leans towards a site more than the league does from January to April, does it still from May to September? A pair is one team and one site with ten
rounds in both periods, set against the other teams of the same months.

| A team's lean towards a site | Pairs, teams | Correlation, 95% interval |
|---|---:|---:|
| How often it sets the site up | 295, 43 | 0.35 (0.20 to 0.48) |
| How often it attacks the site | 139, 27 | 0.09 (-0.14 to 0.32) |

Attacks are fewer than rounds on defence. With twenty attacks in both periods the correlation is 0.37, but only nine teams are left to say so.

### Who has the Operator

The Operator goes with the agent. For each of 214 matches of 50 teams, over all rounds with an Operator on defence, I set two guesses beside each other. One names
the player on the agent that other teams had given it to most, as a share of the rounds in which it was played: Chamber, then Jett. The other names the player of
the five who had held it most in the team's earlier matches. Both use earlier days only.

| Who has the Operator in the next match | Right |
|---|---:|
| **The player on the agent it goes with** | **89.4%** |
| The player who had it most before | 66.0% |

The gain is 23.4 points, 14.0 to 32.7. A match counts with three rounds with an Operator, after ten in earlier matches. So the plan names a player together with the
agent, and the coach reads it once the agents are locked in.

## What the game plan may use

The plan on the Scout page keeps to what lasts. For two more figures I compared January to April 2026 with May to September, each against the other teams on
the same map and site in the same months.

| A team's own figure | Pairs of team and site | Correlation, 95% interval | In the plan |
|---|---:|---:|---|
| How often a site is set up | 295 | 0.35 (0.20 to 0.48) | Yes: where to attack |
| Its set-up spots | see above | 40% against 22% | Yes: what to clear first |
| The agent the Operator goes with | see above | 89% against 66% | Yes: whom to watch |
| How often it holds a site once attacked | 83 | -0.10 (-0.30 to 0.18) | No |
| Where the Operator stands, and which site it attacks | see above | below the league's usual choice | No: read them live |

Attacking where nothing is set up also paid. Since January 2026 the attackers won 2,635 of 4,048 rounds (65%) after a hit on a site with nothing set up
near it when they came, and 2,466 of 4,177 (59%) otherwise. Comparing each site of each map only with itself, the difference is 6.4 points. This is an association.

The rules, in [`src/core/plan.ts`](../src/core/plan.ts): attack the site with a set-up near it in the fewest rounds, over at least ten rounds on defence.
It is called open when that is a third of the rounds or fewer, and no more often than all teams have one there. A set-up is listed from three rounds up. A player
is listed with an agent on which they had the Operator in at least half of the rounds with one, from three rounds up, two at most.

The Scout page also counts one player at a time: where they held the Operator on a map, and how often in front of the site in the first and the next twenty
seconds. The players' counts in front of the site add up to the team's, and a test checks it for all 64 teams.

## What an opponent repeats

The Scout page counts every round from 4 May to 2 September 2026: 64 teams, 4,417 attacks on a site.

- **What gave a site away.** Among the attacks that were clear seven seconds ahead, the clue whose absence would cost the right site most.
  "Silence elsewhere" means that no single clue carried the round.
- **Utility before a hit.** An ability the defence could notice, counted once for each attack on that site, whatever the number of casts.
- **Set-ups.** Trapwires, turrets, sensors, walls and other placed utility, cast by the defence before the twentieth second. The count is over
  the rounds in which that agent played on defence.
- **Set up near a site.** A placed ability was cast within 30 m of the site's centre before the twentieth second. The callout's own letter names the site, as it
  does for players: a trapwire from C Window belongs to C. A callout without a letter goes to the closest site on foot. The page shows the same share for all teams
  beside it.
- **The Operator.** Whoever holds one when the barriers drop. Their place in the first twenty seconds, and in the next twenty, is the callout
  where they spent the most seconds. It is in front of the site when it is at least five metres nearer, on foot, to the attackers' spawn than
  the closest site is. Fracture is left out of this figure, because attackers come from both sides.

A habit is listed from two rounds up. The shipped file holds totals, with one average position for each habit. Code:
[`pipeline/scout.py`](../pipeline/scout.py).

## When a round is clear

A round is clear from the moment the right site reaches 60% and stays there until the hit. Of the 4,417 hits, 1,856 were clear at least seven
seconds ahead.

- **Being there.** When the clues were enough, 3.3 defenders on average could still get to the site. When the attack arrived, 0.9 were on it. For
  Cloud9 GC, over 57 attacks, it was 3.2 and 0.8. Eleven clear hits had no living defender to count.
- **Holding.** Over all attacks since January 2025 with all ten players alive on arrival, defences held 1,051 of 2,776 rounds (38%) with nobody on
  the site, 46% with one player, 48% with two and 409 of 799 (51%) with three or more. This is an association: teams that arrive early may also be
  better at other things.

## The verdict on a call

A call is in time when it leaves enough seconds for the players it sends to reach the site at 6.75 m/s. It sends the quickest living defenders
from where they stand at that moment, enough of them to be most of the living defence: three of four or five, two of three. When a third could
not be there by the hit, two are enough. The seconds count from the first right call that was never taken back. Code: [`src/core/rotation.ts`](../src/core/rotation.ts).

The strip under the reveal marks the last moment at which a call would still have been in time.

The dotted lines of the reveal are those players' ways along the ground. After a wrong call or none, they show what a call at the moment the
clues were enough would have sent. The reveal also says how many players the real defence had on the site when the attack arrived. A call is ahead of the
real defence when it is in time for more players than that. The call has the harder test: its players run all the way to the centre of the site, and a
real defender counts from 18 m. It says what the call made possible: the players it sends are alive at the moment of the call, and nobody can know how the
fight would have gone with them there.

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
python -m pipeline.habits                     # the opponent's favourite site in every kind of round, and the curves of the first page
python -m pipeline.repeats                    # what comes back in the next match
python -m pipeline.ink                        # the maps
python -m pipeline.study --earshot 20         # the same test with shorter hearing
python -m pipeline.study --black-box          # gradient boosting on the same features
python -m pipeline.pack                       # the full practice pack, kept in .cache/
python -m pipeline.scout                      # what every team repeats
python -m pipeline.pack --demo "SEN Otters" 12 "Cloud9 GC" 8 && python -m pipeline.parity
npm run dev:full                              # the app on the full pack
```
