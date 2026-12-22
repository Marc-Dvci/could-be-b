# A call that was right, marked late

A player hears the clues, says "It's B" with 6.4 seconds left, and three defenders need exactly 6.4 seconds to get there. Could Be B told
that player they were late. The seconds were right. The subtraction gave 6.399999999999999.

I didn't find that one. Junie did, by playing the shipped rounds against the rules I had written down. This page is the record of the
JetBrains tools on this project: what I asked for, what came back, and how I checked it.

| Session | Tool | Time | Cost | Result |
|---|---|---:|---:|---|
| [Review of the app](docs/junie/1-review-of-the-app.md) | Junie | 12.4 min | USD 0.99 | 15 findings, all acted on |
| [Property tests for the app](docs/junie/2-property-tests-app.md) | Junie | 5.6 min | USD 0.30 | 14 properties, 2 bugs found, 5 of 5 planted bugs caught |
| [Rounds to go over together](docs/junie/3-rounds-to-go-over.md) | Junie | 4.8 min | USD 0.20 | A new module, 17 tests, 4 of 4 planted bugs caught |
| [Property tests for the pipeline](docs/junie/4-property-tests-pipeline.md) | Junie | 8.7 min | USD 0.52 | 10 properties and a review |
| [PyCharm's naming findings](docs/junie/5-pycharm-findings.md) | Junie | 1.6 min | USD 0.09 | 17 fixed, every result unchanged |
| [Review of the Scout page](docs/junie/6-review-of-the-scout-page.md) | Junie | 7.8 min | USD 0.75 | 6 findings, all fixed |
| [Review of the scouting totals](docs/junie/7-review-of-the-scouting-totals.md) | Junie | 15.0 min | USD 0.93 | 7 findings, all acted on, 2 properties, 3 of 3 planted bugs caught |
| [What a player hears](docs/junie/8-what-a-player-hears.md) | Junie | 3.0 min | USD 0.13 | A new module, 12 tests, 4 of 4 planted bugs caught |
| [Review of the sound, the race and the maps](docs/junie/9-review-of-sound-race-and-maps.md) | Junie | 10.5 min | USD 1.24 | 6 findings, all acted on |
| [The game plan](docs/junie/10-the-game-plan.md) | Junie | 8.1 min | USD 0.38 | A new module, 13 tests, 5 of 5 planted bugs caught |
| [Review of the new measure and the plan](docs/junie/11-review-of-the-plan-and-the-window.md) | Junie | 8.2 min | USD 1.02 | 5 findings, all acted on |
| Inspections of the Python pipeline | PyCharm 2026.3 | | | Naming and shadowing findings from 17 to 0 |
| [Every push](qodana.yaml) | Qodana for Python 2026.3 | | | 25 findings on the first run, 0 now |
| **Eleven Junie sessions** | | **85.7 min** | **USD 6.53** | |

Costs are rounded to the cent. Their exact sum is USD 6.53.

## The setup

- [`.junie/AGENTS.md`](.junie/AGENTS.md) holds the rules Junie reads first: attackers stay hidden until the round is over, one file decides
  what counts as a clue, generated data is never edited by hand.
- Each session ran in its own clone with a written brief. The table links each brief, with Junie's answer below it. The clones held only the
  shipped excerpt, and Junie's statistics sharing was off, because the full dataset must stay private.
- PyCharm's inspections ran from the command line with [the profile in the repository](.idea/inspectionProfiles/CouldBeB.xml).

## The coach who opens five links at once

Players send their results as links, and the coach opens them. In its first review, Junie opened the team page in two tabs, added a different
result in each, and lost one. I fixed it by reading what was stored before each write, and wrote a test.

In the sixth session I asked Junie to check that its earlier findings were really gone. This one wasn't: two results filed at the same moment
could still overwrite each other. I wrote the case a coach would hit, eight result links opened together. It lost results in 8 of 12 runs.
Each tab now puts back what it filed if another tab writes over it, and the same test passed 12 times out of 12.

The seventh session went after that fix. When one player sent two sets, the page took either set as proof that the other one was there. Now it
compares the rounds as well, and that case has its own test.

## The review that changed the race

The reveal compares your call with the defence that really played the round. In the ninth session I asked Junie whether "ahead of" was fair. It
wasn't. A team that arrived two seconds before the hit was filed as never there, because the page looked three seconds before it. In 367 of the
1,982 practice rounds the real defence came in those last three seconds. The same review found a round where a late call would have sent two
players who were already dead: the three runners were chosen when the clues were enough, and never again.

A call now sends most of the living defenders, from where they stand at that moment ([`rotation.ts`](src/core/rotation.ts)). The reveal sets them
beside the players the real team had on the site when the attack arrived, a count that is known in every round. A second, slower count checks the
players a call sends on every shipped round, second by second.

## From a label to a measurement

The ninth session also questioned one word. A defender counted as "there" when the site was the closest one on foot, and Junie found one standing 44
metres from its centre. "Use a site boundary or label the measure as nearest site", it wrote.

I measured it before choosing. Seven seconds before an attack, 49% of the defenders counted that way stood outside the site. So
[`presence.py`](pipeline/presence.py) now counts two things in one place: who is on the site, inside the same 18-metre circle that says an attack has
arrived, and who could still get there, by the same run that judges a player's call.

Drawn beside the clues, the second count became the main chart of the first page. The clues get surer while fewer defenders can still use them, and the
lines cross eleven seconds before the attack. That is the reason to train "could be B".

## The fight you die in

Junie wrote [`hear.ts`](src/core/hear.ts), which decides what a player hears from their seat, from one page of rules. One rule says that a
player who dies in a fight still hears that fight. Junie's code compared the two times exactly, and its tests passed. The pack stores a death to
the tenth of a second and a clue to the hundredth, so on the real rounds the rule held for 217 deaths out of 2,047. Junie's independent check had
made the same assumption. I added a test that takes every death in the shipped rounds, and a tolerance.

## A word that said too much

The match feed records where an ability was cast from. It does not record where it landed. The new Scout page wrote "set a Shear at C Site",
and Junie compared the sentence with the data behind it: Vyse stood at C Site when she cast it, and nothing says where the Shear went. Every
line of the app now says "from". A coach plans an attack around that word.

The ninth session caught the same slip in new clothes. The page called a site "the least guarded" when few set-ups were cast near it. It now gives the
count itself: a set-up near it in 6 of 58 rounds.

## Tests that could prove me wrong

I asked for properties with an independent answer inside the test: the verdict on any sequence of key presses, for any shipped round, worked
out a second way. Four of the 14 failed on my code. Two were bugs: a right call in a round the clues never gave away had no timing, and a
long name could be cut through the middle of an emoji. One was the order of two names that look the same and are spelled with different
characters, which I fixed too. The last was a length limit that is meant to be there.

Five briefs also asked Junie to plant bugs and confirm that a test turned red. All 21 were caught.

In the pipeline, five properties failed because the brief and [the method](docs/METHOD.md) defined things slightly differently, such as "from
ten seconds" against "after ten seconds". I aligned the tests with the method. Junie also asked what happens when a defender's position is
unknown. I measured it: 0.08% of the sampled moments, and none of the test attacks at the moment of the hit, so the published figures stand.

## A feature from one page of rules

The team page lists the rounds most players missed, ready to open on the big screen. I wrote the rules: one item for each round, the first
attempt only because the reveal gives the answer away, the highest share missed first. Junie wrote
[`agenda.ts`](src/core/agenda.ts), a slow second version to compare it with, and 2,000 random sets of results for each of its two
properties. It is the module the app ships.

## The plan a coach reads

The Scout page counted what an opponent did, and left the coach to decide what to do about it. I wrote the rules of a plan on one page, from nothing but
what the pipeline had found to come back in the next match. Junie wrote [`plan.ts`](src/core/plan.ts), a slow second version to compare it with, and
ran both on every team and map of the shipped totals: 327 pairs. It then planted five bugs, and a test caught each one.

I also asked it to read five of the plans as a coach would. One note was about a word: an Operator player's 12 of 16 rounds cover every map, and the page now
says so. Another was about a place. On Haven, a trapwire from C Garage was filed under B, because B is closer on foot. No player would call it that. The
callout's own letter now decides, and the plan expects set-ups at C, where the trapwires are.

The eleventh session read the finished plans again and found advice the numbers did not carry. Five teams were told that a site was open although they set
it up more often than other teams do. A site now counts as open only when the opponent sets it up no more often than the league.

## PyCharm, then Junie

PyCharm reported 17 names in the pipeline that hid another name or broke Python's naming rules. Junie renamed them and changed no
calculation. I ran the inspections again: 17 before, none after, and the same accuracy on the same attacks. PyCharm run this way does not
see the project's interpreter, so I left its import findings aside.

Qodana runs the same profile on every push, with the interpreter and every dependency installed. Its first run listed 25 typing and import
findings that PyCharm alone could not see. I fixed 20 and marked five as intended: modules that import themselves on purpose. The build now
fails on the first new one.

## What worked

- Give the reviewer the shipped data and ask for the exact round and second. "In `06961a18`, a B call at 35.5 s" takes a minute to confirm.
- Ask for the second answer inside the test, so the test does not repeat the code's mistake.
- Send the same reviewer back to its own findings after the fixes.
