"""Build what the app loads: map outlines, practice rounds, and how early each team moved.

The full pack stays in ``.cache/pack``. ``--demo`` writes the small excerpt that ships with the app.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import pickle
import re
import shutil
import time
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import contourpy
import numpy as np
from scipy import ndimage
from scipy.sparse.csgraph import dijkstra

from .clues import ATTACKERS, DEFENDERS, Clue, alive_by_row, all_clues, find_hit, map_of
from .geometry import METRE, Map, Point, maps
from .grid import CACHE, NO_POSITION, ROOT, Round, index, short_name
from .ground import GROUND, Ground, ground_of
from .habits import TEST_FILE
from .read import FADES, KINDS, QUIET, REACH, Read, clue_kind, track
from .study import SPLIT
from .value import SURE, bait, last_bait, tell

FULL = ROOT / ".cache" / "pack"
DEMO = ROOT / "public" / "data"
RUN_SPEED = 6.75  # metres per second, knife out: the ceiling in 120,148 measured casts
CROWD = 3  # defenders at the site: rounds with three or more were held most often
LEAD = 5.0  # a practice round is clear at least this long before the hit
LONGEST = 38.0  # seconds: no practice round runs longer
CLEAR = 7.0  # the head start used for team figures
IN_TIME = 3.0  # seconds before the hit at which a team is counted as there or not
SCALE = 1000  # the minimap is 1000 units wide

SPECIAL = {"frag-ment": "FRAG/ment", "flash-drive": "FLASH/drive", "zero-point": "ZERO/point", "null-cmd": "NULL/cmd", "m-pulse": "M-pulse",
           "stars": "Star", "nebula-dissipate": "Nebula", "pick-me-up": "Pick-me-up", "light-speed": "Lightspeed", "tour-de-force": "Tour De Force"}  # fmt: skip


def ability_name(slug: str) -> str:
    return SPECIAL.get(slug) or " ".join(w[:1].upper() + w[1:] for w in slug.split("-"))


def agent_name(slug: str) -> str:
    return "KAY/O" if slug == "kay/o" else slug[:1].upper() + slug[1:]


def file_name(team: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", team.lower()).strip("-")
    return slug or "team-" + hashlib.sha1(team.encode()).hexdigest()[:6]


def place(c: Clue) -> str:
    side = {"Attacker Side": "Attacker", "Defender Side": "Defender"}.get(c.region, c.region)
    return f"{side} {c.callout}"


class Router:
    """Walks between two sightings along the map's ground."""

    def __init__(self, m: Map, ground: Ground) -> None:
        self.m, self.ground = m, ground
        graph, self.ids = ground.graph()
        self.cells = np.argwhere(ground.mask)
        self.nearest = ndimage.distance_transform_edt(~ground.mask, return_indices=True)[1]
        self.back = dijkstra(graph, return_predecessors=True)[1].astype(np.int32)

    def node(self, at: Point) -> int:
        i, j = self.ground.cell(at)
        return int(self.ids[self.nearest[0][i, j], self.nearest[1][i, j]])

    def clear(self, a: np.ndarray, b: np.ndarray) -> bool:
        n = int(np.abs(b - a).max() * 2) + 1
        line = np.round(a + (b - a) * np.linspace(0, 1, n + 1)[:, None]).astype(int)
        return bool(self.ground.mask[line[:, 0], line[:, 1]].all())

    def between(self, a: Point, b: Point) -> list[Point]:
        """Corners to walk around, both ends left out."""
        start, end = self.node(a), self.node(b)
        path = [end]
        while path[-1] != start and self.back[start, path[-1]] >= 0:
            path.append(int(self.back[start, path[-1]]))
        cells = self.cells[path[::-1]]
        corners, i = [], 0
        while i < len(cells) - 1:
            j = len(cells) - 1
            while j > i + 1 and not self.clear(cells[i], cells[j]):
                j -= max(1, (j - i) // 8)
            corners.append(cells[j])
            i = j
        ox, oy = self.ground.origin
        return [((c[0] + ox + 0.5) * METRE, (c[1] + oy + 0.5) * METRE) for c in corners[:-1]]


def units(m: Map, at: Point) -> list[int]:
    u, v = m.to_minimap(at)
    return [round(u * SCALE), round(v * SCALE)]


def path_of(r: Round, m: Map, router: Router, slot: int, alive: np.ndarray, until: float) -> list[list[float]]:
    """``[time, x, y]`` along the way a player took, from the barriers to ``until`` or their last death."""
    seen: list[tuple[float, Point]] = []
    for row, moment in enumerate(r.moments):
        x, y = r.positions[row, slot]
        if moment.t > until:
            break
        if row and not alive[row - 1, slot] and not alive[row, slot]:
            continue  # dead: the way goes on from where a revive puts them back
        if x == NO_POSITION:
            continue
        here = (float(x), float(y))
        if moment.t < 0:
            seen = [(0.0, here)]
        elif not seen or moment.t - seen[-1][0] >= 0.8 or not alive[row, slot]:
            seen.append((moment.t, here))
    out: list[list[float]] = []
    for i, (t, at) in enumerate(seen):
        if i and np.hypot(at[0] - seen[i - 1][1][0], at[1] - seen[i - 1][1][1]) > 3 * METRE:
            before_t, before = seen[i - 1]
            stops = [before, *router.between(before, at), at]
            legs = np.cumsum([0.0, *(np.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(stops, stops[1:], strict=False))])
            # someone who had time to spare waited first, then moved: the pace never drops below a walk
            pace = max(float(legs[-1]) / METRE / max(t - before_t, 0.1), 3.6)
            leave = max(before_t, t - float(legs[-1]) / METRE / pace)
            if leave > before_t + 0.2:
                out.append([round(leave, 1), *units(m, before)])
            for stop, leg in zip(stops[1:-1], legs[1:-1], strict=True):
                out.append([round(leave + float(leg) / METRE / pace, 1), *units(m, stop)])
        out.append([round(t, 1), *units(m, at)])
    return out


def spans(times: np.ndarray, on: np.ndarray, until: float) -> list[list[float]]:
    """Stretches of time during which a site is within a living defender's earshot."""
    out: list[list[float]] = []
    for i, t in enumerate(times):
        if t > until:
            break
        if on[i] and (not out or out[-1][1] >= 0):
            out.append([round(max(float(t), 0.0), 2), -1.0])
        elif not on[i] and out and out[-1][1] < 0:
            out[-1][1] = round(float(t), 2)
    return [[a, b if b >= 0 else 999.0] for a, b in out if b < 0 or b > 0]


@dataclass(frozen=True)
class Seat:
    """The player's chair, and how many defenders could make it when the site became clear."""

    you: int
    stay: bool  # the chair is already at the site that was hit
    crowd: int  # three defenders, or two when a third could not make it


def seat(r: Round, m: Map, ground: Ground, alive: np.ndarray, at: float, hit: float, site: str, wants_stay: bool) -> Seat | None:
    row = max(int(np.searchsorted([x.t for x in r.moments], at, side="right")) - 1, 0)
    runs: list[tuple[float, int, bool]] = []
    for d in DEFENDERS:
        x, y = r.positions[row, d]
        if alive[row, d] and x != NO_POSITION:
            walks = {s: ground.walk((float(x), float(y)), s) for s in m.sites}
            runs.append((walks[site] / RUN_SPEED, d, min(walks, key=lambda s: walks[s]) == site))
    runs.sort()
    defenders_needed = next((n for n in range(CROWD, 1, -1) if n <= len(runs) and runs[n - 1][0] <= hit - at), None)
    if defenders_needed is None:
        return None
    last = runs[defenders_needed - 1][1]
    home = [d for _, d, here in runs if here]
    away = [last, *(d for _, d, here in runs if not here)] if last not in home else [d for _, d, here in runs if not here]
    you = home[0] if home and (wants_stay or not away) else away[0]
    return Seat(you, you in home, defenders_needed)


def to_site(steps: list[list[float]], m: Map, ground: Ground, router: Router, site: str, since: float) -> list[list[Any]]:
    """From every step of a defender's way: the time, the seconds a run to the site would take, and its corners.

    Steps before ``since`` are left out, apart from the last one, which says where the player stood when it began.
    """
    first = max((i for i, (t, _, _) in enumerate(steps) if t <= since), default=0)
    out = []
    for t, u, v in steps[first:]:
        here = m.from_minimap((u / SCALE, v / SCALE))
        out.append(
            [
                t,
                round(ground.walk(here, site) / RUN_SPEED, 1),
                [units(m, stop) for stop in (*router.between(here, m.sites[site]), m.sites[site])],
            ]
        )
    return out


def arrival(posts: list[tuple[float, int, int]], by: float) -> float | None:
    """Since when more than half of the living defenders had been at the site, or ``None`` if they were not there at that time."""
    since = None
    for t, there, living in posts:
        if t > by:
            break
        if living and there * 2 > living:
            since = t if since is None else since
        else:
            since = None
    return since


def build(r: Round, m: Map, ground: Ground, router: Router | None, read: Read) -> dict[str, Any] | None:
    """One hit: its team figures, plus everything a practice round needs when it makes a good one."""
    alive = alive_by_row(r)
    hit = find_hit(r, m, alive)
    if hit is None or hit.t < 15:
        return None
    found = all_clues(r, m, alive)
    tr = track(r, m, ground, alive, found)
    base = {"track": tr, "hit": hit.t, "site": hit.site}
    clear, pulled = tell(base, read), bait(base, read)
    posts = []
    for row, moment in enumerate(r.moments):
        here = [d for d in DEFENDERS if alive[row, d] and r.positions[row, d, 0] != NO_POSITION]
        near = [min(m.sites, key=lambda s: ground.walk((float(r.positions[row, d, 0]), float(r.positions[row, d, 1])), s)) for d in here]  # noqa: B023
        posts.append((moment.t, near.count(hit.site), len(here)))
    came, arrived = arrival(posts, hit.t - IN_TIME), arrival(posts, hit.t)
    out: dict[str, Any] = {
        "id": hashlib.sha1(r.key.encode()).hexdigest()[:8], "map": r.map, "date": r.date[:10], "attack": short_name(r.attack),
        "defence": short_name(r.defence), "round": r.number, "score": [r.score[1], r.score[0]], "site": hit.site, "hit": round(hit.t, 1),
        "tell": None if clear is None else round(clear, 1), "bait": None if pulled is None else round(pulled, 1),
        "came": None if came is None else round(came, 1), "arrived": None if arrived is None else round(arrived, 1), "held": not r.attack_won,
        "before": next(((a, b) for t, a, b in reversed(posts) if t <= hit.t - IN_TIME), None),
        "full": bool(alive[max(int(np.searchsorted(tr.watch_t, hit.t - IN_TIME, side="right")) - 1, 0)].all()),
    }  # fmt: skip
    if router is None or clear is None or hit.t - clear < LEAD:
        return out
    kind = "bait" if pulled is not None and pulled < clear - 3 else "clear"
    chosen = seat(r, m, ground, alive, clear, hit.t, hit.site, wants_stay=int(out["id"][:2], 16) % 5 < 2)
    if chosen is None:
        return out
    key_moment = (last_bait(base, read, clear) if kind == "bait" else None) or clear
    lead_in = 10 + int(out["id"][2:4], 16) % 7
    end = hit.t + 4
    start = round(max(0.0, key_moment - lead_in, hit.t - LONGEST), 1)
    paths = [path_of(r, m, router, p, alive, end) for p in range(10)]
    deaths, revived = [], []
    for row, moment in enumerate(r.moments):
        if moment.t > end:
            break
        for p in range(10):
            if not alive[row, p] and (alive[row - 1, p] if row else True):
                deaths.append([round(max(moment.t, 0.0), 1), p])
            elif row and alive[row, p] and not alive[row - 1, p]:
                revived.append([round(moment.t, 1), p])
    out["play"] = {
        "kind": kind,
        "you": chosen.you,
        "stay": chosen.stay,
        "crowd": chosen.crowd,
        "from": start,
        "agents": [agent_name(p.agent) for p in r.players],
        "operator": [i for i in ATTACKERS if r.players[i].weapon == "operator"],
        "paths": paths,
        "runs": [to_site(paths[d], m, ground, router, hit.site, start) for d in DEFENDERS],
        "deaths": deaths,
        "revived": revived,
        "clues": [
            [round(c.t, 2), KINDS.index(clue_kind(c)), ability_name(c.what) if c.kind == "cast" else "", c.actor, c.witness,
             *units(m, c.at), place(c), [round(float(v), 4) for v in tr.near[i]]]
            for i, c in enumerate(found) if c.t <= round(hit.t, 1)
        ],
        "watch": [spans(tr.watch_t, tr.watched[:, s], hit.t) for s in range(len(tr.sites))],
    }  # fmt: skip
    return out


def one_map(job: tuple[str, list[str], bool]) -> list[dict[str, Any]]:
    key, series, plays = job
    m, ground, read = maps()[key], ground_of(key), Read.load()
    router = Router(m, ground) if plays else None
    out = []
    for s in series:
        with gzip.open(CACHE / f"{s}.pkl.gz", "rb") as f:
            for r in pickle.load(f):
                if r.map == key and map_of(r) is not None and (row := build(r, m, ground, router, read)):
                    out.append(row)
    return out


def outline(m: Map, ground: Ground) -> str:
    """The ground as one SVG path, holes included."""
    fine = ndimage.zoom(np.pad(ground.mask, 2).astype(float), 4, order=1)
    fine = ndimage.gaussian_filter(fine, 3.2)
    size = np.array([s + 4 for s in ground.mask.shape])
    rings = contourpy.contour_generator(z=fine.T, name="serial").lines(0.5)
    parts = []
    for ring in rings:
        cells = ring / (np.array(fine.shape) - 1) * (size - 1) - 2 + 0.5
        if len(ring) < 20 or np.ptp(cells, axis=0).max() < 2.2:
            continue
        pts = [m.to_minimap(((i + ground.origin[0]) * METRE, (j + ground.origin[1]) * METRE)) for i, j in cells]
        line = simplify(np.multiply(np.array(pts, dtype=float), SCALE), 0.9)
        parts.append("M" + "L".join(f"{x:.0f} {y:.0f}" for x, y in line[:-1]) + "Z")
    return "".join(parts)


def simplify(p: np.ndarray, slack: float) -> np.ndarray:
    """Ramer-Douglas-Peucker."""
    keep = np.zeros(len(p), dtype=bool)
    keep[[0, -1]] = True
    half = len(p) // 2
    keep[half] = True
    todo = [(0, half), (half, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2:
            continue
        d, q = p[b] - p[a], p[a + 1 : b] - p[a]
        long = float(np.hypot(*d))
        off = np.abs(d[0] * q[:, 1] - d[1] * q[:, 0]) / long if long else np.hypot(q[:, 0], q[:, 1])
        i = int(off.argmax())
        if off[i] > slack:
            keep[a + 1 + i] = True
            todo += [(a, a + 1 + i), (a + 1 + i, b)]
    return p[keep]


def map_file(keys: list[str]) -> dict[str, Any]:
    out = {}
    for key in keys:
        m, ground = maps()[key], ground_of(key)
        drawn = outline(m, ground)
        xy = np.array([[float(v) for v in p.split()] for p in re.split("[MLZ]+", drawn) if p])
        low, high = xy.min(axis=0), xy.max(axis=0)
        names = [c for c in m.callouts if c.name not in ("Site", "Spawn")]
        out[key] = {
            "name": m.name, "outline": drawn, "box": [int(low[0]), int(low[1]), int(high[0] - low[0]), int(high[1] - low[1])],
            "metre": round(abs(m.transform[0]) * METRE * SCALE, 3), "sites": {s: units(m, at) for s, at in sorted(m.sites.items())},
            "walk": {f"{a}{b}": round(ground.walk(m.sites[a], b)) for a in sorted(m.sites) for b in sorted(m.sites) if a < b},
            "callouts": [[f"{c.region} {c.name}", *units(m, c.at)] for c in names],
        }  # fmt: skip
    return out


def model_file(read: Read) -> dict[str, Any]:
    return {"kinds": KINDS, "fades": FADES, "quiet": QUIET, "reach": REACH, "sure": SURE,
            "weights": [round(float(w), 5) for w in read.weights], "usual": {m: {s: round(v, 5) for s, v in x.items()} for m, x in read.usual.items()}}  # fmt: skip


def write(path: Path, body: Any) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(body, ensure_ascii=False, separators=(",", ":"))
    path.write_text(text + "\n", encoding="utf-8")
    return len(text)


def gaps(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Per defending team: its clear hits, how often most of the team was there, and what followed.

    ``hits`` lists ``[id, map, attack, seconds the clues led by, seconds the team led by or null, held, practice round exists]``.
    """
    teams: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in rows:
        if r["tell"] is not None and r["hit"] - r["tell"] >= CLEAR and r["before"] and r["before"][1]:
            teams[r["defence"]].append(r)
    out = {}
    for team, hits in teams.items():
        there = [r["before"][0] * 2 > r["before"][1] for r in hits]
        out[team] = {
            "clear": len(hits), "there": sum(there),
            "held": [sum(r["held"] for r, x in zip(hits, there, strict=True) if x == side) for side in (True, False)],
            "hits": [[r["id"], r["map"], r["attack"], round(r["hit"] - r["tell"], 1),
                      None if r["came"] is None else round(r["hit"] - r["came"], 1), r["held"], "play" in r] for r in hits],
        }  # fmt: skip
    return out


def crowd(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """All teams together: rounds held by how many defenders were at the site, all ten players alive."""
    held: dict[int, list[bool]] = defaultdict(list)
    clear = [r for r in rows if r["tell"] is not None and r["hit"] - r["tell"] >= CLEAR]
    for r in clear:
        if r["full"]:
            held[min(r["before"][0], 3)].append(r["held"])
    return {"hits": len(rows), "clear": len(clear), "since": rows[0]["date"], "until": rows[-1]["date"],
            "held": {str(k): [sum(v), len(v)] for k, v in sorted(held.items())},
            "test": json.loads(TEST_FILE.read_text(encoding="utf-8"))}  # fmt: skip


def team_line(team: str, plays: list[dict[str, Any]]) -> dict[str, Any]:
    count: dict[str, int] = defaultdict(int)
    for r in plays:
        count[r["map"]] += 1
    return {"name": team, "file": file_name(team), "maps": dict(sorted(count.items())), "last": max(r["date"] for r in plays)}


def full_defence(r: dict[str, Any]) -> bool:
    return sum(1 for t, p in r["play"]["deaths"] if p in DEFENDERS and t <= r["tell"]) <= 1


def pick(plays: list[dict[str, Any]], size: int) -> list[dict[str, Any]]:
    """A varied excerpt: full defences, a clear lead, no map more than three times, sites taking turns."""
    left = [r for r in plays if full_defence(r) and CLEAR <= r["hit"] - r["tell"] <= 25]
    left.sort(key=lambda r: (r["play"]["crowd"] < CROWD, r["play"]["kind"] != "bait", r["play"]["stay"], r["id"]))
    out: list[dict[str, Any]] = []
    while left and len(out) < size:
        maps_used, sites_used = [r["map"] for r in out], [r["site"] for r in out]
        left = [r for r in left if maps_used.count(r["map"]) < 3]
        if left:
            turns = [sites_used.count(str(r["site"])) for r in left]
            best = turns.index(min(turns))
            out.append(left.pop(best))
    return out


def demo(attack: str, size: int, defence: str, late: int) -> None:
    """The excerpt that ships with the app: a varied set of one opponent, and a few late rounds of one defence."""

    def load(name: str) -> Any:
        return json.loads((FULL / name).read_text(encoding="utf-8"))

    teams, all_gaps, all_maps, scouting, read = (load(f"{name}.json") for name in ("teams", "gaps", "maps", "scout", "read"))
    by_name = {t["name"]: t for t in teams}
    chosen = {r["id"]: r for r in pick(load(f"rounds/{by_name[attack]['file']}.json"), size)}
    waits = sorted(all_gaps["teams"][defence]["hits"], key=lambda h: -(h[3] if h[4] is None else h[3] - h[4]))
    for hit in waits:
        if late and hit[6] and hit[0] not in chosen and hit[3] <= 20:
            r = next(x for x in load(f"rounds/{by_name[hit[2]]['file']}.json") if x["id"] == hit[0])
            if full_defence(r):
                chosen[r["id"]] = r
                late -= 1
    if DEMO.exists():
        shutil.rmtree(DEMO)
    write(DEMO / "scout.json", scouting)
    by_team: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in sorted(chosen.values(), key=lambda r: (r["date"], r["id"])):
        by_team[r["attack"]].append(r)
    for team, plays in by_team.items():
        write(DEMO / "rounds" / f"{file_name(team)}.json", plays)
    for team, g in all_gaps["teams"].items():
        g["hits"] = [[*h[:6], h[0] in chosen] for h in g["hits"]] if team == defence else []
    write(DEMO / "gaps.json", all_gaps)
    write(DEMO / "teams.json", [team_line(t, p) for t, p in by_team.items()])
    write(DEMO / "maps.json", all_maps)
    write(DEMO / "read.json", read)
    print(f"excerpt: {len(chosen)} rounds, {sum(p.stat().st_size for p in DEMO.rglob('*.json')) / 1e3:.0f} KB")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the practice pack")
    parser.add_argument("--since", default=SPLIT, help="only rounds the read was not fitted on")
    parser.add_argument("--workers", type=int, default=5)
    parser.add_argument("--maps", default="")
    parser.add_argument(
        "--demo", nargs=4, metavar=("ATTACK", "ROUNDS", "DEFENCE", "LATE"), help="only write the excerpt that ships with the app"
    )
    args = parser.parse_args()
    if args.demo:
        demo(args.demo[0], int(args.demo[1]), args.demo[2], int(args.demo[3]))
        return
    start = time.perf_counter()
    series: dict[str, set[str]] = defaultdict(set)
    for row in index(args.since):
        with gzip.open(CACHE / f"{row['series_id']}.pkl.gz", "rb") as f:
            for r in pickle.load(f):
                if (GROUND / f"{r.map}.npz").exists():
                    series[r.map].add(row["series_id"])
    wanted = [k for k in series if not args.maps or k in args.maps.split(",")]
    jobs = [(k, sorted(series[k]), True) for k in sorted(wanted, key=lambda k: -len(series[k]))]
    with ProcessPoolExecutor(args.workers) as pool:
        rows = [x for part in pool.map(one_map, jobs) for x in part]
    rows.sort(key=lambda hit: (hit["date"], hit["id"]))
    if (FULL / "rounds").exists():
        shutil.rmtree(FULL / "rounds")
    size = write(FULL / "maps.json", map_file(sorted(wanted))) + write(FULL / "read.json", model_file(Read.load()))
    by_team: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in rows:
        if "play" in r:
            by_team[r["attack"]].append(r)
    for team, plays in by_team.items():
        size += write(FULL / "rounds" / f"{file_name(team)}.json", plays)
    write(FULL / "hits.json", [{k: v for k, v in r.items() if k != "play"} for r in rows])
    size += write(FULL / "gaps.json", {"all": crowd(rows), "teams": gaps(rows)})
    size += write(FULL / "teams.json", [team_line(t, p) for t, p in sorted(by_team.items(), key=lambda x: x[0].lower())])
    total = sum(map(len, by_team.values()))
    print(f"{len(rows)} hits, {total} practice rounds from {len(by_team)} teams, {size / 1e6:.1f} MB, {time.perf_counter() - start:.0f} s")


if __name__ == "__main__":
    # noinspection PyUnresolvedReferences
    from pipeline.pack import main as run

    run()
