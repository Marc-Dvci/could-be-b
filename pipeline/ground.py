"""The ground of each map, learned from where players have stood.

Two seasons of positions give a one-metre grid of walkable ground, walking distances to every site, and the outline
the app draws. No game artwork is used.
"""

from __future__ import annotations

import argparse
import json
import time
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from functools import cache
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix, csr_matrix
from scipy.sparse.csgraph import dijkstra

from .clues import alive_by_row
from .geometry import METRE, PLANTS_FILE, SITES_FILE, Point, maps, patch
from .grid import NO_POSITION, ROOT, Round, load

GROUND = ROOT / ".cache" / "ground"
PAD = 6
STEPS = [(1, 0, 1.0), (0, 1, 1.0), (1, 1, 2**0.5), (1, -1, 2**0.5)]
DOOR = 7.0  # metres of running that one trip through a teleporter costs, about a second
CROSSED = 3  # players seen on both sides of a gap before it counts as a passage


@dataclass
class Ground:
    """Walkable cells of one map. Cell ``(i, j)`` covers one square metre from ``origin``."""

    origin: tuple[int, int]
    mask: np.ndarray
    to_site: dict[str, np.ndarray]
    doors: list[tuple[Point, Point]] = field(default_factory=list)

    def cell(self, at: Point) -> tuple[int, int]:
        i = int(np.floor(at[0] / METRE)) - self.origin[0]
        j = int(np.floor(at[1] / METRE)) - self.origin[1]
        return min(max(i, 0), self.mask.shape[0] - 1), min(max(j, 0), self.mask.shape[1] - 1)

    def walk(self, at: Point, site: str) -> float:
        """Distance to a site centre on foot, in metres, teleporters included."""
        return float(self.to_site[site][self.cell(at)])

    def graph(self) -> tuple[csr_matrix, np.ndarray]:
        ids = np.full(self.mask.shape, -1)
        ids[self.mask] = np.arange(int(self.mask.sum()))
        rows, cols, costs = [], [], []
        for di, dj, cost in STEPS:
            a = ids[: ids.shape[0] - di, max(0, -dj) : ids.shape[1] - max(0, dj)]
            b = ids[di:, max(0, dj) : ids.shape[1] + min(0, dj)]
            ok = (a >= 0) & (b >= 0)
            rows.append(a[ok])
            cols.append(b[ok])
            costs.append(np.full(int(ok.sum()), cost))
        n = int(self.mask.sum())
        r, c, w = np.concatenate(rows), np.concatenate(cols), np.concatenate(costs)
        r, c, w = np.concatenate([r, c]), np.concatenate([c, r]), np.concatenate([w, w])
        if self.doors:
            nearest = ndimage.distance_transform_edt(~self.mask, return_indices=True)[1]
            ends = [[int(ids[nearest[0][i, j], nearest[1][i, j]]) for i, j in map(self.cell, door)] for door in self.doors]
            r, c, w = np.append(r, [a for a, _ in ends]), np.append(c, [b for _, b in ends]), np.append(w, [DOOR] * len(ends))
        return coo_matrix((w, (r, c)), shape=(n, n)).tocsr(), ids


def learn(
    points: np.ndarray,
    sites: dict[str, Point],
    share: float = 2e-6,
    doors: list[tuple[Point, Point]] | None = None,
    crossings: np.ndarray | None = None,
) -> Ground:
    """Ground from positions in game units: visited cells, small gaps closed, the part connected to the sites.

    ``crossings`` holds pairs of points a player ran between in a straight line's time: where several cross the same gap, it opens.
    """
    cells = np.floor(points / METRE).astype(int)
    low = np.quantile(cells, 0.0002, axis=0).astype(int) - PAD
    high = np.quantile(cells, 0.9998, axis=0).astype(int) + PAD
    cells = cells[((cells >= low) & (cells <= high)).all(axis=1)] - low
    visits = np.zeros(high - low + 1, dtype=np.int32)
    np.add.at(visits, (cells[:, 0], cells[:, 1]), 1)
    mask = visits >= max(2, share * len(points))
    mask = ndimage.binary_closing(mask, iterations=1) | mask
    mask = ndimage.binary_fill_holes(mask) & (ndimage.uniform_filter(mask.astype(float), 3) > 0.34) | mask
    if crossings is not None and len(crossings):
        mask |= passages(mask, np.floor(crossings / METRE).astype(int) - low)
    labels, _ = ndimage.label(mask, structure=np.ones((3, 3)))
    mask = labels == np.bincount(labels[labels > 0]).argmax()
    ground = Ground((int(low[0]), int(low[1])), mask, {}, doors or [])
    graph, ids = ground.graph()
    nearest = ndimage.distance_transform_edt(~mask, return_indices=True)[1]
    for site, at in sites.items():
        i, j = ground.cell(at)
        source = ids[nearest[0][i, j], nearest[1][i, j]]
        flat = dijkstra(graph.T, indices=int(source))  # against the arrows: from everywhere to the site
        far = np.full(mask.shape, np.inf, dtype=np.float32)
        far[mask] = flat
        ground.to_site[site] = far[nearest[0], nearest[1]]
    return ground


def passages(mask: np.ndarray, ends: np.ndarray) -> np.ndarray:
    """Cells of the gaps that enough players ran across. ``ends`` is crossings x 2 x 2, in cells."""
    votes = np.zeros(mask.shape, dtype=np.int32)
    size = np.array(mask.shape)
    for a, b in ends:
        if (a < 0).any() or (b < 0).any() or (a >= size).any() or (b >= size).any():
            continue
        line = np.round(a + (b - a) * np.linspace(0, 1, int(np.abs(b - a).max()) * 2 + 1)[:, None]).astype(int)
        gap = np.zeros(mask.shape, dtype=bool)
        gap[line[:, 0], line[:, 1]] = True
        votes += ndimage.binary_dilation(gap, iterations=1) & ~mask
    return votes >= CROSSED


def detours(ground: Ground, runs: np.ndarray, seconds: np.ndarray) -> np.ndarray:
    """The runs that would take longer than anybody runs if the player had kept to the known ground."""
    if not len(runs):
        return runs
    graph, ids = ground.graph()
    nearest = ndimage.distance_transform_edt(~ground.mask, return_indices=True)[1]
    cells = np.array([[ground.cell((float(x), float(y))) for x, y in run] for run in runs])
    nodes = ids[nearest[0][cells[..., 0], cells[..., 1]], nearest[1][cells[..., 0], cells[..., 1]]]
    starts, at = np.unique(nodes[:, 0], return_inverse=True)
    table = np.asarray(dijkstra(graph, indices=starts))
    far = table[at, nodes[:, 1]]
    straight = np.hypot(*(runs[:, 1] - runs[:, 0]).T) / METRE
    return runs[(far > 9 * seconds) & (far > 2 * straight + 8)]


def plant_ground(points: list[Point]) -> list[list[int]]:
    """Squares where the spike was planted often enough to be part of the site."""
    often = max(3.0, 0.002 * len(points))
    return sorted([i, j] for (i, j), n in Counter(patch(p) for p in points).items() if n >= often)


@cache
def ground_of(key: str) -> Ground:
    with np.load(GROUND / f"{key}.npz") as z:
        return Ground(
            (int(z["origin"][0]), int(z["origin"][1])),
            z["mask"],
            {k[5:]: z[k] for k in z.files if k.startswith("site_")},
            maps()[key].teleporters(),
        )


# abilities of these agents carry them faster than anybody runs
DASHERS = {"jett", "neon", "raze", "omen", "yoru", "chamber", "waylay", "veto"}


def short_runs(r: Round) -> np.ndarray:
    """Straight stretches of 4 to 16 m between two sightings of a living player: from x, y, to x, y, seconds."""
    out = []
    times = np.array([m.t for m in r.moments])
    alive = alive_by_row(r)
    for slot, player in enumerate(r.players):
        seen = np.flatnonzero((times > 0) & alive[:, slot] & (r.positions[:, slot, 0] != NO_POSITION))
        if player.agent in DASHERS or len(seen) < 2:
            continue
        at, t = r.positions[seen, slot].astype(float), times[seen]
        far, dt = np.hypot(*np.diff(at, axis=0).T) / METRE, np.diff(t)
        ok = (far > 4) & (far < 16) & (dt > 0.3) & (far / np.maximum(dt, 0.1) < 7.5) & (far / np.maximum(dt, 0.1) > 2)
        out.append(np.column_stack([at[:-1][ok], at[1:][ok], dt[ok]]))
    return np.concatenate(out) if out else np.zeros((0, 5))


def leaves_ground(ground: Ground, runs: np.ndarray) -> np.ndarray:
    """Which straight runs cross a place nobody has stood on. Looks every half metre of the longest run."""
    along = np.linspace(0, 1, 33)[None, :, None]
    points = runs[:, None, 0] + (runs[:, None, 1] - runs[:, None, 0]) * along
    cells = np.floor(points / METRE).astype(int) - np.array(ground.origin)
    cells = np.clip(cells, 0, np.array(ground.mask.shape) - 1)
    return np.asarray((~ground.mask[cells[..., 0], cells[..., 1]]).any(axis=1))


def main() -> None:
    parser = argparse.ArgumentParser(description="Learn the ground of every map")
    parser.add_argument("--since", default="")
    args = parser.parse_args()
    start, points, plants, runs = time.perf_counter(), defaultdict(list), defaultdict(list), defaultdict(list)
    for r in load(args.since):
        if r.map in maps():
            p = r.positions[r.positions[:, :, 0] != NO_POSITION]
            points[r.map].append(p.reshape(-1, 2))
            runs[r.map].append(short_runs(r))
            for row, moment in enumerate(r.moments):
                x, y = r.positions[row, moment.actor]
                if moment.kind == "plant" and x != NO_POSITION:
                    plants[r.map, maps()[r.map].nearest_site((x, y))[0]].append((x, y))
    centres: dict[str, dict[str, list[int]]] = defaultdict(dict)
    squares: dict[str, dict[str, list[list[int]]]] = defaultdict(dict)
    for (key, site), at in sorted(plants.items()):
        if len(at) >= 20:
            centres[key][site] = [round(v) for v in np.median(np.array(at, dtype=float), axis=0)]
            squares[key][site] = plant_ground([(float(x), float(y)) for x, y in at])
    SITES_FILE.write_text(json.dumps(centres, indent=1) + "\n", encoding="utf-8")
    PLANTS_FILE.write_text(json.dumps(squares, separators=(",", ":")) + "\n", encoding="utf-8")
    maps.cache_clear()
    GROUND.mkdir(parents=True, exist_ok=True)
    for key, chunks in sorted(points.items()):
        p = np.concatenate(chunks).astype(float)
        m = maps()[key]
        ground = learn(p, m.sites, doors=m.teleporters())
        before = int(ground.mask.sum())
        run = np.concatenate(runs[key])
        ends = run[:, :4].reshape(-1, 2, 2)
        off = leaves_ground(ground, ends)
        found = detours(ground, ends[off], run[off, 4])
        if len(found):
            ground = learn(p, m.sites, doors=m.teleporters(), crossings=found)
        sites = {f"site_{s}": d for s, d in ground.to_site.items()}
        np.savez_compressed(GROUND / f"{key}.npz", origin=np.array(ground.origin), mask=ground.mask, **sites)  # type: ignore[arg-type]
        opened = int((ground.mask.sum()) - before)
        apart = [f"{a}{b} {ground.walk(maps()[key].sites[a], b):.0f} m" for a in ground.to_site for b in ground.to_site if a < b]
        print(f"{key:9s} {len(p):>9,} positions  {int(ground.mask.sum()):>6,} m2 ({opened} opened)  {' '.join(apart)}")
    print(f"{time.perf_counter() - start:.0f} s", Path(GROUND).relative_to(ROOT))


if __name__ == "__main__":
    main()
