"""What does an opponent repeat? Earlier matches name the habit, the next match says how often it came back.

A case is one team, one match since May 2026, and one habit on that map: where an agent places an ability, where the Operator is held,
or which site is attacked. The team's own choice is the one of most of its earlier rounds since January. The one to beat is the choice
all other teams made most before that day. The game plan of the Scout page uses only what passes.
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

from .clues import DEFENDERS, alive_by_row, find_hit, map_of
from .grid import CACHE, Round, index, short_name
from .ground import ground_of
from .habits import interval
from .scout import REPEATS_FILE, WINDOWS, held_from, near_site, place, set_ups
from .study import SPLIT

SINCE = "2026-01"
EARLIER = 10  # rounds of the agent in the team's earlier matches
AGAIN = 8  # rounds of the agent in the match that is tested
LEAGUE = 30  # rounds of the agent in the other teams' earlier matches
FEW = 4  # attacks on a site, or rounds with an Operator, in the match that is tested: a match has fewer of them
PAIRS = 6  # attacks on one site in both halves of the season
HALF = 20  # rounds on defence in both halves of the season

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
    held: tuple[str, ...] = ()  # where each Operator spent most of the first twenty seconds
    near: frozenset[str] = frozenset()  # sites with a set-up near them
    met: bool = False  # one of them was near the site that was hit, and there before the attack
    sites: tuple[str, ...] = ()
    attack: str = ""  # the other team
    hit: str | None = None  # the site it attacked
    won: bool = False  # by the defence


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


@dataclass(frozen=True)
class Choice:
    """One pick among the places of a map: the site a team attacked, or the callout it held the Operator from."""

    day: str
    match: str
    team: str
    map: str
    where: str


def attacks(rounds: list[Defence]) -> list[Choice]:
    return [Choice(r.day, r.match, r.attack, r.map, r.hit) for r in rounds if r.hit]


def operator_spots(rounds: list[Defence]) -> list[Choice]:
    return [Choice(r.day, r.match, r.team, r.map, where) for r in rounds for where in r.held]


def usual(choices: list[Choice]) -> str:
    """The most frequent place. A tie goes to the first name in the alphabet, as it does for set-ups."""
    count = Counter(c.where for c in choices)
    return min(count, key=lambda where: (-count[where], where))


def choice_cases(choices: list[Choice], what: str, split: str = SPLIT) -> list[Case]:
    """The test of the set-ups, for a choice made once a round."""
    by_map: dict[str, list[Choice]] = defaultdict(list)
    matches: dict[tuple[str, str], dict[tuple[str, str], list[Choice]]] = defaultdict(lambda: defaultdict(list))
    for c in choices:
        by_map[c.map].append(c)
        matches[c.team, c.map][c.day, c.match].append(c)
    out = []
    for (team, key), played in sorted(matches.items()):
        for (day, _), now in sorted(played.items()):
            own = [c for (earlier, _), part in played.items() if earlier < day for c in part]
            others = [c for c in by_map[key] if c.team != team and c.day < day]
            if day < split or len(own) < EARLIER or len(now) < FEW or len(others) < LEAGUE:
                continue
            mine, theirs = usual(own), usual(others)
            before, again, league = (sum(c.where == w for c in part) / len(part) for part, w in ((own, mine), (now, mine), (now, theirs)))
            out.append(Case(team, (what, key), before, again, league, mine != theirs))
    return out


def lasts(lines: list[tuple[str, tuple[str, ...], str, float]], least: int, split: str = SPLIT) -> dict[str, Any]:
    """Whether a team's share stays above or below the other teams': the correlation between January to April and May onwards.

    Each half of the season has its own baseline, without the team itself.

    A line is the day, the pair (a team, then the map and the site), the place the league is compared on, and one round's 0 or 1.
    """
    league: dict[tuple[bool, str], list[float]] = defaultdict(lambda: [0.0, 0.0])
    own: dict[tuple[bool, str, str], list[float]] = defaultdict(lambda: [0.0, 0.0])
    for day, pair, where, v in lines:
        for total in (league[day >= split, where], own[day >= split, pair[0], where]):
            total[0] += v
            total[1] += 1
    sides: tuple[dict[tuple[str, ...], list[float]], ...] = (defaultdict(list), defaultdict(list))
    for day, pair, where, v in lines:
        (all_sum, all_n), (sum_, n) = league[day >= split, where], own[day >= split, pair[0], where]
        if all_n > n:
            sides[day >= split][pair].append(v - (all_sum - sum_) / (all_n - n))
    pairs = sorted(p for p in sides[0] if min(len(sides[0][p]), len(sides[1].get(p, []))) >= least)
    values = np.array([[np.mean(side[p]) for side in sides] for p in pairs])
    teams = np.array([p[0] for p in pairs])
    names = np.unique(teams)
    rng = np.random.default_rng(1)
    draws = [np.concatenate([np.flatnonzero(teams == t) for t in rng.choice(names, len(names))]) for _ in range(2000)]
    spread = [values[d].T for d in draws if values[d].std(axis=0).min() > 0]
    low, high = np.quantile([np.corrcoef(v)[0, 1] for v in spread], [0.025, 0.975])
    return {
        "pairs": len(pairs),
        "teams": len(names),
        "r": round(float(np.corrcoef(values.T)[0, 1]), 2),
        "from": round(float(low), 2),
        "to": round(float(high), 2),
    }


def guarded(rounds: list[Defence]) -> dict[str, Any]:
    """How often each site is set up, against the league: does it last? And how attacks go where nothing is."""
    return lasts([(r.day, (r.team, r.map, s), f"{r.map} {s}", float(s in r.near)) for r in rounds for s in r.sites], HALF)


def kept(rounds: list[Defence]) -> dict[str, Any]:
    """How often a team holds one site once it is attacked, against the league: does it last?"""
    return lasts([(r.day, (r.team, r.map, r.hit), f"{r.map} {r.hit}", float(r.won)) for r in rounds if r.hit], PAIRS)


def attackers_won(rounds: list[Defence]) -> dict[str, list[int]]:
    """Rounds the attackers won, and rounds, by whether the site they hit had a set-up near it when they came."""
    out = {"open": [0, 0], "set up": [0, 0]}
    for r in rounds:
        if r.hit:
            line = out["set up" if r.met else "open"]
            line[0] += not r.won
            line[1] += 1
    return out


def same_site(rounds: list[Defence]) -> float:
    """The same difference between attacks on one site of one map, averaged over the sites by their thinner side."""
    sites: dict[tuple[str, str], tuple[list[bool], list[bool]]] = defaultdict(lambda: ([], []))
    for r in rounds:
        if r.hit:
            sites[r.map, r.hit][r.met].append(not r.won)
    thin = {k: min(map(len, v)) for k, v in sites.items()}
    return round(
        float(
            sum((np.mean(sites[k][0]) - np.mean(sites[k][1])) * n for k, n in thin.items() if n >= 10)
            / max(1, sum(n for n in thin.values() if n >= 10))
        ),
        3,
    )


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
    alive, found = alive_by_row(r), set_ups(r)
    hit = find_hit(r, m, alive)
    start, end = WINDOWS[0]
    stood = [held_from(r, m, alive, i, start, end) for i in DEFENDERS if r.players[i].weapon == "operator"]
    on = [r.players[i] for i in DEFENDERS]
    before = [] if hit is None else [near_site(m, ground_of(r.map), at) for _, _, at in set_ups(r, hit.t)]
    return Defence(
        day=r.date[:10], match=r.series, team=short_name(r.defence), map=r.map, agents=frozenset(p.agent for p in on),
        placed=frozenset((r.players[who].agent, what, place(m, at)) for who, what, at in found),
        players=frozenset(p.id for p in on), operator=frozenset(p.id for p in on if p.weapon == "operator"),
        held=tuple(place(m, at) for at in stood if at is not None),
        near=frozenset(s for _, _, at in found if (s := near_site(m, ground_of(r.map), at)) is not None), sites=tuple(sorted(m.sites)),
        met=hit is not None and hit.site in before,
        attack=short_name(r.attack), hit=hit.site if hit is not None and hit.t >= 15 else None, won=not r.attack_won,
    )  # fmt: skip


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


def differs(found: list[Case]) -> list[Case]:
    return [c for c in found if c.own]


def figures(rounds: list[Defence]) -> dict[str, dict[str, Any]]:
    """What the pages quote. ``own`` keeps the cases in which the team's choice is not the league's."""
    found, carried = cases(rounds), carriers(rounds)
    share_of, low, high = average([s for _, s in carried], [t for t, _ in carried])
    return {
        "all": group(found),
        "own": group(differs(found)),
        "operator": {"matches": len(carried), "teams": len({t for t, _ in carried}), "share": share_of, "from": low, "to": high},
        "attacks": group(differs(choice_cases(attacks(rounds), "attack"))),
        "spots": group(differs(choice_cases(operator_spots(rounds), "operator"))),
        "guarded": guarded(rounds),
        "kept": kept(rounds),
        "won": {**attackers_won(rounds), "same site": same_site(rounds)},
    }


def main() -> None:
    start = time.perf_counter()
    series = [r["series_id"] for r in index(SINCE) if (CACHE / f"{r['series_id']}.pkl.gz").exists()]
    with ProcessPoolExecutor(4) as pool:
        rounds = [d for part in pool.map(read_series, series, chunksize=8) for d in part]
    body = figures(rounds)
    REPEATS_FILE.write_text(json.dumps(body, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(rounds)} defence rounds since {SINCE}, {time.perf_counter() - start:.0f} s")
    for name, row in body.items():
        print(f"  {name:9s}", row)


if __name__ == "__main__":
    # noinspection PyUnresolvedReferences
    from pipeline.repeats import main as run

    run()
