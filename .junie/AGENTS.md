# Could Be B: project guidelines

Could Be B is VALORANT practice on the next opponent's real rounds. A player takes a defender's chair, gets only the clues that defence could
notice, and calls the site: once for "Could be B", twice for "It's B". The reveal shows which clues gave the site away and whether the call was
in time. A Python pipeline turns GRID event feeds into rounds; a static React app plays them. There is no server.

## Layout

| Path | What |
|---|---|
| `pipeline/` | Python 3.12: feed reader (`grid.py`), walkable ground (`ground.py`), clues (`clues.py`), the read (`read.py`), its test (`study.py`), when a site became clear (`value.py`), who is on a site and who could still get there (`presence.py`), the pack (`pack.py`), what every team repeats (`scout.py`) and whether any of it comes back (`repeats.py`), the drawn maps (`ink.py`) |
| `src/core/` | TypeScript, no React and no DOM: the read (`read.ts`), a round at a moment (`round.ts`), calls and verdicts (`call.ts`), a practice set (`set.ts`), results and links (`result.ts`), the coach's view (`team.ts`), the first page's figures (`gap.ts`), an opponent's totals (`scout.ts`), the game plan built from them (`plan.ts`), the players a call sends (`rotation.ts`), a call against the real defence (`race.ts`), what the player hears (`hear.ts`), wording (`words.ts`) |
| `src/sound.ts` | Web Audio: one sound for each kind of clue, near or over the radio |
| `src/board/`, `src/views/` | The SVG board and the pages |
| `tests/unit/` | vitest; `tests/browser/` Playwright with axe; `tests/python/` pytest on hand-made rounds |
| `public/data/`, `public/ink/` | The 20-round excerpt, `scout.json` with totals over every round, and the maps. Generated: never edit by hand |

## Commands

```sh
npm ci
npm test                                  # vitest, shuffled
npm run lint && npx tsc -b
npm run build && npm run test:browser     # Playwright on the production build
pytest && ruff check pipeline tests/python && ruff format --check pipeline tests/python && mypy
```

## Rules

- A clue is something a living defender could notice. `pipeline/clues.py` is the only place that decides it.
- On the site means within 18 m of its centre, the circle that also says when an attack has arrived. Could still get there means on the site already, or
  near enough to run to its centre in the time left. `pipeline/presence.py` is the only place that decides both.
- The game plan uses only what came back in the next match (`pipeline/repeats.py`): set-ups, how often a site is set up, the agent the Operator goes with.
- Attackers stay hidden until the round is over. Nothing on the live screen may tell the player more than the clues do: a teammate is
  drawn where a clue last placed them, never on the move.
- An ability is placed where it was cast from. The feed does not say where it landed, and no text may suggest it does.
- A hit comes before the plant: once the spike is down there is nothing to call. A revived player is alive again.
- No site gets more than its share of a practice set, unless the pack has too few rounds to fill it.
- `src/core/read.ts` is the browser twin of `pipeline/read.py`. `tests/unit/read.test.ts` holds both to the same chances to nine decimals.
- Never change `public/data/`, `pipeline/data/` or `tests/fixtures/` by hand. Every number in `README.md` and `docs/` comes from a run.
- Result links already sent must keep opening: a change to the format needs a new version number and a reader for the old one.
- Tests are deterministic: a fixed seed, no real clock, no network. Their names read as specifications.
- TypeScript is strict. Wording is plain and short, in British spelling.
- Never commit match data (`*.zst`, `*.jsonl`, `.cache/`).
