"""The ground of each map, learned from where players have stood.

Two seasons of positions give a one-metre grid of walkable ground, walking distances to every site, and the outline
the app draws. No game artwork is used.
"""

from __future__ import annotations

import argparse
import json
import time
from collections import defaultdict
from dataclasses import dataclass
from functools import cache
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix, csr_matrix
from scipy.sparse.csgraph import dijkstra

from .geometry import METRE, SITES_FILE, Point, maps
from .grid import NO_POSITION, ROOT, load

GROUND = ROOT / ".cache" / "ground"
PAD = 6
STEPS = [(1, 0, 1.0), (0, 1, 1.0), (1, 1, 2**0.5), (1, -1, 2**0.5)]


@dataclass
class Ground:
    """Walkable cells of one map. Cell ``(i, j)`` covers one square metre from ``origin``."""

    origin: tuple[int, int]
    mask: np.ndarray
    to_site: dict[str, np.ndarray]

    def cell(self, at: Point) -> tuple[int, int]:
        i = int(np.floor(at[0] / METRE)) - self.origin[0]
        j = int(np.floor(at[1] / METRE)) - self.origin[1]
        return min(max(i, 0), self.mask.shape[0] - 1), min(max(j, 0), self.mask.shape[1] - 1)

    def walk(self, at: Point, site: str) -> float:
        """Walking distance to a site centre, in metres."""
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
        r, c = np.concatenate(rows), np.concatenate(cols)
        return coo_matrix((np.concatenate(costs), (r, c)), shape=(n, n)).tocsr(), ids


def learn(points: np.ndarray, sites: dict[str, Point], share: float = 2e-6) -> Ground:
    """Ground from positions in game units: visited cells, small gaps closed, the part connected to the sites."""
    cells = np.floor(points / METRE).astype(int)
    low = np.quantile(cells, 0.0002, axis=0).astype(int) - PAD
    high = np.quantile(cells, 0.9998, axis=0).astype(int) + PAD
    cells = cells[((cells >= low) & (cells <= high)).all(axis=1)] - low
    visits = np.zeros(high - low + 1, dtype=np.int32)
    np.add.at(visits, (cells[:, 0], cells[:, 1]), 1)
    mask = visits >= max(2, share * len(points))
    mask = ndimage.binary_closing(mask, iterations=1) | mask
    mask = ndimage.binary_fill_holes(mask) & (ndimage.uniform_filter(mask.astype(float), 3) > 0.34) | mask
    labels, _ = ndimage.label(mask, structure=np.ones((3, 3)))
    mask = labels == np.bincount(labels[labels > 0]).argmax()
    ground = Ground((int(low[0]), int(low[1])), mask, {})
    graph, ids = ground.graph()
    nearest = ndimage.distance_transform_edt(~mask, return_indices=True)[1]
    for site, at in sites.items():
        i, j = ground.cell(at)
        source = ids[nearest[0][i, j], nearest[1][i, j]]
        flat = dijkstra(graph, directed=False, indices=int(source))
        far = np.full(mask.shape, np.inf, dtype=np.float32)
        far[mask] = flat
        ground.to_site[site] = far[nearest[0], nearest[1]]
    return ground


@cache
def ground_of(key: str) -> Ground:
    with np.load(GROUND / f"{key}.npz") as z:
        return Ground(
            (int(z["origin"][0]), int(z["origin"][1])),
            z["mask"],
            {k[5:]: z[k] for k in z.files if k.startswith("site_")},
        )


def main() -> None:
    parser = argparse.ArgumentParser(description="Learn the ground of every map")
    parser.add_argument("--since", default="")
    args = parser.parse_args()
    start, points, plants = time.perf_counter(), defaultdict(list), defaultdict(list)
    for r in load(args.since):
        if r.map in maps():
            p = r.positions[r.positions[:, :, 0] != NO_POSITION]
            points[r.map].append(p.reshape(-1, 2))
            for row, moment in enumerate(r.moments):
                x, y = r.positions[row, moment.actor]
                if moment.kind == "plant" and x != NO_POSITION:
                    plants[r.map, maps()[r.map].nearest_site((x, y))[0]].append((x, y))
    centres: dict[str, dict[str, list[int]]] = defaultdict(dict)
    for (key, site), at in sorted(plants.items()):
        if len(at) >= 20:
            centres[key][site] = [round(v) for v in np.median(np.array(at, dtype=float), axis=0)]
    SITES_FILE.write_text(json.dumps(centres, indent=1) + "\n", encoding="utf-8")
    maps.cache_clear()
    GROUND.mkdir(parents=True, exist_ok=True)
    for key, chunks in sorted(points.items()):
        p = np.concatenate(chunks).astype(float)
        ground = learn(p, maps()[key].sites)
        sites = {f"site_{s}": d for s, d in ground.to_site.items()}
        np.savez_compressed(GROUND / f"{key}.npz", origin=np.array(ground.origin), mask=ground.mask, **sites)  # type: ignore[arg-type]
        apart = [f"{a}{b} {ground.walk(maps()[key].sites[a], b):.0f} m" for a in ground.to_site for b in ground.to_site if a < b]
        print(f"{key:9s} {len(p):>9,} positions  {int(ground.mask.sum()):>6,} m2  {' '.join(apart)}")
    print(f"{time.perf_counter() - start:.0f} s", Path(GROUND).relative_to(ROOT))


if __name__ == "__main__":
    main()
