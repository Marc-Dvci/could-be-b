"""What an opponent repeats, counted over all its rounds.

On attack: which clue gave each site away, and which utility a defence noticed before a hit. On defence: what is set up by
the twentieth second, who carries the Operator and where it is held. Every count comes with the number of rounds behind it.
The file holds totals only, no round and no position of a player at a time.
"""

from __future__ import annotations

import argparse
import gzip
import json
import pickle
import time
from collections import Counter, defaultdict
from collections.abc import Iterable
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass, field
from functools import cache
from pathlib import Path
from typing import Any

import numpy as np
from scipy import ndimage
from scipy.sparse.csgraph import dijkstra

from .abilities import ability_type
from .clues import ATTACKERS, DEFENDERS, EARSHOT, alive_by_row, all_clues, find_hit, map_of
from .geometry import METRE, Map, Point, maps
from .grid import CACHE, NO_POSITION, Round, index, short_name
from .ground import GROUND, Ground, ground_of
from .pack import CLEAR, DEMO, FULL, ability_name, agent_name, file_name, units, write
from .read import KINDS, Read, Track, track
from .study import SPLIT
from .value import tell

# Utility that stays where it is put. Cypher's camera is left out: the feed logs him looking through it, wherever he stands.
PLACED = frozenset(
    "trapwire turret alarmbot nanoswarm trademark sonic-sensor barrier-mesh shear razorvine arc-rose chokehold interceptor "
    "toxic-screen poison-cloud barrier-orb".split()
)
SET_UP = 20.0  # seconds after the barriers drop
WINDOWS = ((0, 20), (20, 40))
AHEAD = 5.0  # metres closer to the attackers' spawn than the site is
BOTH_SIDES = {"fracture"}  # attackers reach the sites from two sides: nothing is in front
TWICE = 2  # a habit needs two rounds to be listed
REPEATS_FILE = Path(__file__).parent / "data" / "repeats.json"  # written by pipeline.repeats


def carried_by(t: Track, read: Read, at: float, site: str) -> str:
    """The kind of clue whose absence would cost the right site most, or "silence" when no single clue carried it."""
    s = t.sites.index(site)
    whole = read.chances(t, at)[s]
    best, kind = 0.005, "silence"
    for i in np.flatnonzero(t.t <= at):
        keep = np.arange(len(t.t)) != i
        rest = Track(t.sites, t.map, t.t[keep], t.kind[keep], t.near[keep], t.watch_t, t.watched)
        gain = float(whole - read.chances(rest, at)[s])
        if gain > best:
            best, kind = gain, KINDS[t.kind[i]]
    return kind


def set_ups(r: Round, until: float = SET_UP) -> list[tuple[int, str, Point]]:
    """Utility the defence had placed by the twentieth second, or by ``until`` when that is earlier: who, what and from where."""
    return [
        (m.actor, m.what, (float(r.positions[row, m.actor, 0]), float(r.positions[row, m.actor, 1])))
        for row, m in enumerate(r.moments)
        if m.kind == "cast"
        and m.actor in DEFENDERS
        and m.what in PLACED
        and m.t < min(until, SET_UP)
        and r.positions[row, m.actor, 0] != NO_POSITION
    ]


def near_site(m: Map, ground: Ground, at: Point) -> str | None:
    """The site a set-up belongs to, when its centre is within 30 m, as far as a player hears.

    The callout's own letter decides, as it does for players: C Window belongs to C. A callout without one goes to the closest site on foot.
    """
    region = m.callout(at).region
    site = region if region in m.sites else min(m.sites, key=lambda s: ground.walk(at, s))
    far = float(np.hypot(at[0] - m.sites[site][0], at[1] - m.sites[site][1])) / METRE
    return site if far <= EARSHOT else None


def held_from(r: Round, m: Map, alive: np.ndarray, slot: int, start: int, end: int) -> Point | None:
    """Where a player spent most of a stretch of the round: the callout they were seen at in most of its seconds."""
    times = np.array([x.t for x in r.moments])
    seen: dict[str, list[Point]] = defaultdict(list)
    for second in range(start, end):
        row = int(np.searchsorted(times, second, side="right")) - 1
        if row < 0 or not alive[row, slot]:
            continue
        while row >= 0 and r.positions[row, slot, 0] == NO_POSITION:
            row -= 1
        if row >= 0:
            at = (float(r.positions[row, slot, 0]), float(r.positions[row, slot, 1]))
            seen[place(m, at)].append(at)
    if not seen:
        return None
    longest = max(seen.values(), key=len)
    return middle(longest)


def middle(points: list[Point]) -> Point:
    x, y = np.median(np.array(points), axis=0)
    return float(x), float(y)


def place(m: Map, at: Point) -> str:
    c = m.callout(at)
    side = {"Attacker Side": "Attacker", "Defender Side": "Defender"}.get(c.region, c.region)
    return f"{side} {c.name}"


@cache
def from_spawn(key: str) -> np.ndarray:
    """Walking distance from the attackers' spawn to every cell of a map, in metres."""
    m, ground = maps()[key], ground_of(key)
    return spread(ground, next(c.at for c in m.callouts if c.region == "Attacker Side" and c.name == "Spawn"))


def spread(ground: Ground, start: Point) -> np.ndarray:
    graph, ids = ground.graph()
    nearest = ndimage.distance_transform_edt(~ground.mask, return_indices=True)[1]
    i, j = ground.cell(start)
    far = np.full(ground.mask.shape, np.inf)
    far[ground.mask] = dijkstra(graph, indices=int(ids[nearest[0][i, j], nearest[1][i, j]]))
    return far[nearest[0], nearest[1]]


def ahead(m: Map, ground: Ground, far: np.ndarray, at: Point) -> bool:
    """In front of the site they defend: nearer the attackers' spawn, on foot, than the closest site is."""
    site = min(m.sites, key=lambda s: ground.walk(at, s))
    return bool(far[ground.cell(at)] < far[ground.cell(m.sites[site])] - AHEAD)


@dataclass
class Habit:
    """One thing a team did in the same place: the rounds it happened in and where."""

    rounds: int = 0
    at: list[Point] = field(default_factory=list)


Key = tuple[str, ...]


@dataclass
class Team:
    """Counts for one team on one map. Pickled between processes, merged at the end."""

    hits: Counter[str] = field(default_factory=Counter)
    clear: int = 0
    ways: dict[str, list[float]] = field(default_factory=lambda: defaultdict(list))
    casts: dict[Key, Habit] = field(default_factory=lambda: defaultdict(Habit))
    attacks: int = 0
    carried: Counter[Key] = field(default_factory=Counter)  # attack rounds with an Operator, by player and agent
    carried_rounds: int = 0
    defences: int = 0
    played: Counter[str] = field(default_factory=Counter)  # defence rounds by agent
    placed: dict[Key, Habit] = field(default_factory=lambda: defaultdict(Habit))
    held: Counter[Key] = field(default_factory=Counter)  # defence rounds with an Operator, by player and agent
    held_rounds: int = 0
    beside: Counter[Key] = field(default_factory=Counter)  # the same rounds, by every player and the agent they played
    spots: list[dict[str, Habit]] = field(default_factory=lambda: [defaultdict(Habit) for _ in WINDOWS])
    in_front: list[list[int]] = field(default_factory=lambda: [[0, 0] for _ in WINDOWS])
    spots_of: list[dict[Key, Habit]] = field(default_factory=lambda: [defaultdict(Habit) for _ in WINDOWS])  # by player and callout
    front_of: list[Counter[str]] = field(default_factory=lambda: [Counter() for _ in WINDOWS])  # in front of the site, by player
    seen_of: list[Counter[str]] = field(default_factory=lambda: [Counter() for _ in WINDOWS])  # of all, by player
    wired: Counter[str] = field(default_factory=Counter)  # defence rounds with a set-up near each site


def note(into: dict[Any, Habit], found: Iterable[tuple[Any, Point]]) -> None:
    """Counts each key once for the round, whatever the number of times it happened."""
    seen = set()
    for key, at in found:
        into[key].at.append(at)
        if key not in seen:
            seen.add(key)
            into[key].rounds += 1


def attack(team: Team, r: Round, m: Map, ground: Ground, alive: np.ndarray, read: Read) -> None:
    team.attacks += 1
    on = [r.players[i] for i in ATTACKERS if r.players[i].weapon == "operator"]
    team.carried_rounds += bool(on)
    team.carried.update((p.name, agent_name(p.agent)) for p in on)
    hit = find_hit(r, m, alive)
    if hit is None or hit.t < 15:
        return
    team.hits[hit.site] += 1
    found = [c for c in all_clues(r, m, alive) if c.t <= hit.t]
    note(team.casts, (((hit.site, agent_name(r.players[c.actor].agent), c.what, place(m, c.at)), c.at) for c in found if c.kind == "cast"))
    t = track(r, m, ground, alive, found)
    since = tell({"track": t, "hit": hit.t, "site": hit.site}, read)
    # rounded like the pack, so both count the same attacks as clear
    lead = 0.0 if since is None else round(hit.t, 1) - round(since, 1)
    if since is not None and lead >= CLEAR:
        team.clear += 1
        team.ways[carried_by(t, read, since, hit.site)].append(lead)


def defend(team: Team, r: Round, m: Map, ground: Ground, alive: np.ndarray, far: np.ndarray) -> None:
    team.defences += 1
    team.played.update({agent_name(r.players[i].agent) for i in DEFENDERS})
    set_up = set_ups(r)
    note(team.placed, (((agent_name(r.players[who].agent), what, place(m, at)), at) for who, what, at in set_up))
    team.wired.update({s for _, _, at in set_up if (s := near_site(m, ground, at)) is not None})
    on = [i for i in DEFENDERS if r.players[i].weapon == "operator"]
    team.held_rounds += bool(on)
    team.held.update((r.players[i].name, agent_name(r.players[i].agent)) for i in on)
    team.beside.update((r.players[i].name, agent_name(r.players[i].agent)) for i in DEFENDERS if on)
    for w, (start, end) in enumerate(WINDOWS):
        stood = [(r.players[i].name, at) for i in on if (at := held_from(r, m, alive, i, start, end)) is not None]
        note(team.spots[w], ((place(m, at), at) for _, at in stood))
        note(team.spots_of[w], (((who, place(m, at)), at) for who, at in stood))
        if m.key not in BOTH_SIDES:
            front = [who for who, at in stood if ahead(m, ground, far, at)]
            team.front_of[w].update(front)
            team.seen_of[w].update(who for who, _ in stood)
            team.in_front[w][0] += len(front)
            team.in_front[w][1] += len(stood)


def one_map(job: tuple[str, list[str]]) -> tuple[str, dict[str, Team]]:
    key, series = job
    m, ground, read, far = maps()[key], ground_of(key), Read.load(), from_spawn(key)
    out: dict[str, Team] = defaultdict(Team)
    for s in series:
        with gzip.open(CACHE / f"{s}.pkl.gz", "rb") as f:
            for r in pickle.load(f):
                if r.map == key and map_of(r) is not None:
                    alive = alive_by_row(r)
                    attack(out[short_name(r.attack)], r, m, ground, alive, read)
                    defend(out[short_name(r.defence)], r, m, ground, alive, far)
    return key, dict(out)


def listed(habits: dict[Any, Habit]) -> list[tuple[Any, Habit]]:
    return sorted(((k, h) for k, h in habits.items() if h.rounds >= TWICE), key=lambda x: (-x[1].rounds, x[0]))


def people(who: Counter[Key]) -> list[list[Any]]:
    """Players with the agents they carried it on, the most frequent first."""
    by: dict[str, Counter[str]] = defaultdict(Counter)
    for (player, agent), n in who.items():
        by[player][agent] += n
    ranked = sorted(by.items(), key=lambda x: (-x[1].total(), x[0]))
    return [[player, sum(agents.values()), [a for a, _ in agents.most_common()]] for player, agents in ranked]


def team_file(name: str, by_map: dict[str, Team]) -> dict[str, Any]:
    """What the Scout page reads for one team."""
    order = sorted(by_map, key=lambda k: (-by_map[k].attacks - by_map[k].defences, k))
    teams = [by_map[k] for k in order]
    ways: dict[str, list[float]] = defaultdict(list)
    for t in teams:
        for kind, leads in t.ways.items():
            ways[kind] += leads
    total: Counter[Key] = sum((t.held for t in teams), Counter())
    beside: Counter[Key] = sum((t.beside for t in teams), Counter())
    carried: Counter[Key] = sum((t.carried for t in teams), Counter())
    return {
        "file": file_name(name),
        "attack": {
            "rounds": sum(t.attacks for t in teams),
            "hits": sum(t.hits.total() for t in teams),
            "clear": sum(t.clear for t in teams),
            "ways": [[k, len(v), round(float(np.median(v)), 1)] for k, v in sorted(ways.items(), key=lambda x: (-len(x[1]), x[0]))],
            "operator": [sum(t.carried_rounds for t in teams), people(carried)],
        },
        "defence": {
            "rounds": sum(t.defences for t in teams),
            "operator": [sum(t.held_rounds for t in teams), people(total)],
            "holders": [[*who, n, beside[who]] for who, n in sorted(total.items(), key=lambda x: (-x[1], x[0]))],
            "ahead": [[sum(t.in_front[w][i] for t in teams) for i in (0, 1)] for w in range(len(WINDOWS))],
            "each": {who: [[sum(t.front_of[w][who] for t in teams), sum(t.seen_of[w][who] for t in teams)] for w in range(len(WINDOWS))]
                     for who, *_ in people(total)},
        },
        "maps": {
            k: {
                "hits": dict(sorted(t.hits.items())),
                "casts": [
                    [site, agent, ability_name(what), ability_type(what), where, *units(maps()[k], middle(h.at)), h.rounds]
                    for (site, agent, what, where), h in listed(t.casts)
                ],
                "defences": t.defences,
                "sites": {s: t.wired[s] for s in sorted(maps()[k].sites)},
                "placed": [
                    [agent, ability_name(what), ability_type(what), where, *units(maps()[k], middle(h.at)), h.rounds, t.played[agent],
                     near_site(maps()[k], ground_of(k), middle(h.at)) or ""]
                    for (agent, what, where), h in listed(t.placed)
                ],
                "operator": [t.held_rounds, *([[where, *units(maps()[k], middle(h.at)), h.rounds] for where, h in
                                               sorted(s.items(), key=lambda x: (-x[1].rounds, x[0]))] for s in t.spots)],
                "carriers": carriers(k, t),
            }
            for k, t in zip(order, teams, strict=True)
        },
    }  # fmt: skip


def carriers(key: str, t: Team) -> dict[str, list[list[Any]]]:
    """Where each player held the Operator on one map, in the first twenty seconds and in the next twenty."""
    names = sorted({who for s in t.spots_of for who, _ in s})
    return {
        name: [
            [[where, *units(maps()[key], middle(h.at)), h.rounds]
             for (who, where), h in sorted(s.items(), key=lambda x: (-x[1].rounds, x[0])) if who == name]
            for s in t.spots_of
        ]
        for name in names
    }  # fmt: skip


def everybody(by_team: dict[str, dict[str, Team]]) -> dict[str, dict[str, Any]]:
    """All teams together on each map: the rounds on defence, and those with a set-up near each site."""
    out: dict[str, dict[str, Any]] = {}
    for by_map in by_team.values():
        for key, t in by_map.items():
            line = out.setdefault(key, {"defences": 0, "sites": dict.fromkeys(sorted(maps()[key].sites), 0)})
            line["defences"] += t.defences
            for site, n in t.wired.items():
                line["sites"][site] += n
    return dict(sorted(out.items()))


def main() -> None:
    parser = argparse.ArgumentParser(description="Count what every team repeats")
    parser.add_argument("--since", default=SPLIT, help="only rounds the read was not fitted on")
    parser.add_argument("--workers", type=int, default=5)
    args = parser.parse_args()
    start = time.perf_counter()
    series: dict[str, set[str]] = defaultdict(set)
    dates = []
    for row in index(args.since):
        with gzip.open(CACHE / f"{row['series_id']}.pkl.gz", "rb") as f:
            for r in pickle.load(f):
                if (GROUND / f"{r.map}.npz").exists():
                    series[r.map].add(row["series_id"])
                    dates.append(r.date[:10])
    jobs = [(k, sorted(v)) for k, v in sorted(series.items(), key=lambda x: -len(x[1]))]
    by_team: dict[str, dict[str, Team]] = defaultdict(dict)
    with ProcessPoolExecutor(args.workers) as pool:
        for key, found in pool.map(one_map, jobs):
            for team, counts in found.items():
                by_team[team][key] = counts
    teams = {t: team_file(t, m) for t, m in sorted(by_team.items(), key=lambda x: x[0].lower())}
    everyone = [[sum(t["defence"]["ahead"][w][i] for t in teams.values()) for i in (0, 1)] for w in range(len(WINDOWS))]
    repeats = json.loads(REPEATS_FILE.read_text(encoding="utf-8"))
    body = {"since": min(dates), "until": max(dates), "ahead": everyone, "maps": everybody(by_team), "repeats": repeats, "teams": teams}
    size = write(FULL / "scout.json", body)
    write(DEMO / "scout.json", body)
    hits, clear = (sum(t["attack"][k] for t in teams.values()) for k in ("hits", "clear"))
    print(f"{len(teams)} teams, {hits} hits, {clear} clear, {size / 1e3:.0f} KB, {time.perf_counter() - start:.0f} s")


if __name__ == "__main__":
    # noinspection PyUnresolvedReferences
    from pipeline.scout import main as run

    run()
