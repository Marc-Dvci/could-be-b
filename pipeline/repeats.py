"""Does what an opponent sets up repeat? Earlier matches name the spot, the next match says how often it came back.

A case is one team, one match since May 2026, and one agent's placed ability on that map. The team's own spot is the place it
used in most of its earlier rounds since January. The spot to beat is the one all other teams used most before that day.
"""

from __future__ import annotations

import gzip
import json
import pickle
import time
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from typing import Any

import numpy as np

from .clues import DEFENDERS, map_of
from .grid import CACHE, Round, index, short_name
from .habits import interval
from .scout import REPEATS_FILE, place, set_ups
from .study import SPLIT

SINCE = "2026-01"
EARLIER = 10  # rounds of the agent in the team's earlier matches
AGAIN = 8  # rounds of the agent in the match that is tested
LEAGUE = 30  # rounds of the agent in the other teams' earlier matches

Thing = tuple[str, str]  # agent, ability


@dataclass(frozen=True)
class Defence:
    """What one team had in place by the twentieth second of one round, and who carried the Operator."""

    day: str
    match: str
    team: str
    map: str
    agents: frozenset[str]
    placed: frozenset[tuple[str, str, str]]  # agent, ability, callout
    players: frozenset[str] = frozenset()
    operator: frozenset[str] = frozenset()


@dataclass(frozen=True)
class Case:
    """How often a spot was used: by the team before, by the team in its next match, and the league's spot in that match."""

    team: str
    thing: Thing
    before: float
    again: float
    league: float
    own: bool  # the team's spot is not the league's


def share(rounds: list[Defence], thing: Thing, spot: str) -> float:
    return sum((*thing, spot) in r.placed for r in rounds) / len(rounds)


def favourite(rounds: list[Defence], thing: Thing) -> str | None:
    """The callout a thing was placed from in the most rounds. A tie goes to the first name in the alphabet."""
    count = Counter(where for r in rounds for agent, what, where in r.placed if (agent, what) == thing)
    return min(count, key=lambda where: (-count[where], where)) if count else None


def cases(rounds: list[Defence], split: str = SPLIT) -> list[Case]:
    """Every match since ``split`` against the days before it."""
    by_map: dict[str, list[Defence]] = defaultdict(list)
    matches: dict[tuple[str, str], dict[tuple[str, str], list[Defence]]] = defaultdict(lambda: defaultdict(list))
    for r in rounds:
        by_map[r.map].append(r)
        matches[r.team, r.map][r.day, r.match].append(r)
    out = []
    for (team, key), played in sorted(matches.items()):
        for (day, _), now in sorted(played.items()):
            if day < split:
                continue
            before = [r for (earlier, _), part in played.items() if earlier < day for r in part]
            others = [r for r in by_map[key] if r.team != team and r.day < day]
            for thing in sorted({(agent, what) for r in before for agent, what, _ in r.placed}):
                own, again, league = ([r for r in part if thing[0] in r.agents] for part in (before, now, others))
                mine, theirs = favourite(own, thing), favourite(league, thing)
                if len(own) < EARLIER or len(again) < AGAIN or len(league) < LEAGUE or mine is None or theirs is None:
                    continue
                out.append(
                    Case(team, thing, share(own, thing, mine), share(again, thing, mine), share(again, thing, theirs), mine != theirs)
                )
    return out


def carriers(rounds: list[Defence], split: str = SPLIT) -> list[tuple[str, float]]:
    """For each match since ``split``: how often the team's usual carrier had the Operator, over the rounds with one that they played.

    A case needs ten earlier rounds with an Operator, and three such rounds of the usual carrier in the match.
    """
    matches: dict[str, dict[tuple[str, str], list[Defence]]] = defaultdict(lambda: defaultdict(list))
    for r in rounds:
        if r.operator:
            matches[r.team][r.day, r.match].append(r)
    out = []
    for team, played in sorted(matches.items()):
        for (day, _), now in sorted(played.items()):
            earlier = [r for (d, _), part in played.items() if d < day for r in part]
            if day < split or len(earlier) < EARLIER:
                continue
            before = Counter(p for r in earlier for p in r.operator)
            usual = min(before, key=lambda p: (-before[p], p))
            on = [r for r in now if usual in r.players]
            if len(on) >= 3:
                out.append((team, sum(usual in r.operator for r in on) / len(on)))
    return out


def defence_of(r: Round) -> Defence | None:
    m = map_of(r)
    if m is None:
        return None
    placed = frozenset((r.players[who].agent, what, place(m, at)) for who, what, at in set_ups(r))
    on = [r.players[i] for i in DEFENDERS]
    return Defence(r.date[:10], r.series, short_name(r.defence), r.map, frozenset(p.agent for p in on), placed,
                   frozenset(p.id for p in on), frozenset(p.id for p in on if p.weapon == "operator"))  # fmt: skip


def read_series(series: str) -> list[Defence]:
    with gzip.open(CACHE / f"{series}.pkl.gz", "rb") as f:
        return [d for r in pickle.load(f) if (d := defence_of(r)) is not None]


def average(values: list[float], teams: list[str]) -> tuple[float, float, float]:
    """The mean of the cases with its 95% interval, resampling whole teams."""
    low, high = interval(np.array(values), np.array(teams))
    return round(float(np.mean(values)), 4), round(low, 4), round(high, 4)


def group(found: list[Case]) -> dict[str, Any]:
    teams = [c.team for c in found]
    return {
        "cases": len(found),
        "teams": len(set(teams)),
        "before": average([c.before for c in found], teams)[0],
        "again": average([c.again for c in found], teams)[0],
        "league": average([c.league for c in found], teams)[0],
        "gain": list(average([c.again - c.league for c in found], teams)),
    }


def figures(found: list[Case], carried: list[tuple[str, float]]) -> dict[str, dict[str, Any]]:
    """What the pages quote: every case, the cases in which the team has a spot of its own, and the Operator's carrier."""
    share_of, low, high = average([s for _, s in carried], [t for t, _ in carried])
    operator = {"matches": len(carried), "teams": len({t for t, _ in carried}), "share": share_of, "from": low, "to": high}
    return {"all": group(found), "own": group([c for c in found if c.own]), "operator": operator}


def main() -> None:
    start = time.perf_counter()
    series = [r["series_id"] for r in index(SINCE) if (CACHE / f"{r['series_id']}.pkl.gz").exists()]
    with ProcessPoolExecutor(4) as pool:
        rounds = [d for part in pool.map(read_series, series, chunksize=8) for d in part]
    body = figures(cases(rounds), carriers(rounds))
    REPEATS_FILE.write_text(json.dumps(body, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(rounds)} defence rounds since {SINCE}, {time.perf_counter() - start:.0f} s")
    for name, row in body.items():
        print(f"  {name:9s}", row)


if __name__ == "__main__":
    # noinspection PyUnresolvedReferences
    from pipeline.repeats import main as run

    run()
