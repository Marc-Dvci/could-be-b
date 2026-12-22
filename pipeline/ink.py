"""Draw each map from the ways players took, and nothing else.

Two sightings of a living player less than ``STEP`` seconds apart make one short stroke. Two seasons of strokes, laid over
each other, show the lanes, the doorways and the boxes nobody can stand in. A place shows once ``CROSSED`` strokes of as many
different players met there, so no single player's way can be read from the drawing. A map played too little for its lanes to fill gets a pale wash of its known ground.
"""

from __future__ import annotations

import argparse
import gzip
import pickle
import time
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy import ndimage

from .clues import alive_by_row
from .geometry import METRE, Map, maps
from .grid import CACHE, NO_POSITION, ROOT, Round, index
from .ground import GROUND, Ground, ground_of

INK = ROOT / "public" / "ink"
SIZE = 2000  # pixels across the minimap, two for each unit of the app
STEP = 1.6  # seconds between two sightings
LONGEST = 7.0  # metres
FASTEST = 8.0  # metres per second: a dash is no walk
CROSSED = 3
BLOCK = 8  # pixels: the side of the squares in which different players are counted, half a metre or so
WASH = 0.34
FINE, BROAD = 1.1, 7.0  # pixels: the width of the pen, for a map with many strokes and for one with few
MANY = 250_000  # strokes from which the fine pen shows every corner
# from bare paper to the busiest lane
TONES = np.array([[255, 255, 255], [226, 234, 243], [176, 192, 210], [112, 133, 158], [58, 77, 104]], dtype=float)


def strokes(r: Round) -> np.ndarray:
    """Short straight ways between two sightings of one living player: x, y, to x, y, and the slot of the player."""
    times = np.array([m.t for m in r.moments])
    alive = alive_by_row(r)
    out = []
    for slot in range(10):
        seen = np.flatnonzero((times > 0) & alive[:, slot] & (r.positions[:, slot, 0] != NO_POSITION))
        if len(seen) < 2:
            continue
        at, dt = r.positions[seen, slot].astype(np.float32), np.diff(times[seen])
        far = np.hypot(*np.diff(at, axis=0).T) / METRE
        ok = (far > 0.05) & (far < LONGEST) & (dt < STEP) & (far < FASTEST * np.maximum(dt, 0.05))
        out.append(np.hstack([at[:-1][ok], at[1:][ok], np.full((int(ok.sum()), 1), slot, dtype=np.float32)]))
    return np.concatenate(out) if out else np.zeros((0, 5), dtype=np.float32)


def pixels(m: Map, points: np.ndarray, size: int) -> np.ndarray:
    xm, ym, xa, ya = m.transform
    across, down = (points[:, 1] * xm + xa) * size, (points[:, 0] * ym + ya) * size
    return np.stack([across, down], axis=1)


def touched(m: Map, ways: np.ndarray, size: int) -> tuple[np.ndarray, np.ndarray]:
    """Every pixel under every stroke, and the stroke it belongs to."""
    a, b = pixels(m, ways[:, :2], size), pixels(m, ways[:, 2:4], size)
    steps = np.maximum(np.abs(b - a).max(axis=1).astype(int), 1)
    which = np.repeat(np.arange(len(ways)), steps)
    along = (np.arange(len(which)) - np.repeat(np.cumsum(steps) - steps, steps) + 0.5) / steps[which]
    at = (a[which] + (b - a)[which] * along[:, None]).astype(int)
    inside = ((at >= 0) & (at < size)).all(axis=1)
    return at[inside], which[inside]


def lay(m: Map, ways: np.ndarray, size: int = SIZE) -> np.ndarray:
    """How many strokes crossed each pixel, one count for every pixel of a stroke's length."""
    at, _ = touched(m, ways, size)
    return np.bincount(at[:, 1] * size + at[:, 0], minlength=size * size).reshape(size, size).astype(np.float32)


def shared(m: Map, ways: np.ndarray, who: np.ndarray, size: int = SIZE) -> np.ndarray:
    """Where ``CROSSED`` different players ran, as a soft mask from 0 to 1. ``who`` numbers the player of every stroke."""
    at, which = touched(m, ways, size)
    side = -(-size // BLOCK)
    square = (at[:, 1] // BLOCK) * side + at[:, 0] // BLOCK
    met = np.unique(square.astype(np.int64) * (int(who.max(initial=0)) + 1) + who[which])
    players = np.bincount(met // (int(who.max(initial=0)) + 1), minlength=side * side).reshape(side, side)
    mask = np.repeat(np.repeat(players >= CROSSED, BLOCK, axis=0), BLOCK, axis=1)[:size, :size]
    # softened inwards only: nothing shows outside a shared square
    return np.asarray(np.minimum(ndimage.gaussian_filter(mask.astype(np.float32), BLOCK / 3), mask))


def pen(strokes_laid: int) -> float:
    """A map played less often gets a broader pen, so that three strokes still meet along its lanes."""
    return float(np.clip(FINE * np.sqrt(MANY / max(strokes_laid, 1)), FINE, BROAD))


def wash(m: Map, ground: Ground, strokes_laid: int, size: int = SIZE) -> np.ndarray:
    """The known ground as a pale tone, strong on a new map and gone at two fifths of ``MANY``."""
    strength = WASH * max(0.0, 1 - strokes_laid / (0.4 * MANY))
    if not strength:
        return np.zeros((size, size), dtype=np.float32)
    xm, ym, xa, ya = m.transform
    down, across = np.mgrid[0:size, 0:size].astype(np.float32) / size
    cells = [((down - ya) / ym) / METRE - ground.origin[0] - 0.5, ((across - xa) / xm) / METRE - ground.origin[1] - 0.5]
    flat = ndimage.map_coordinates(ndimage.gaussian_filter(ground.mask.astype(np.float32), 0.7), cells, order=1)
    return np.asarray(np.clip((flat - 0.4) / 0.2, 0, 1) * strength)


def shade(count: np.ndarray, width: float = FINE, under: np.ndarray | None = None, only: np.ndarray | None = None) -> np.ndarray:
    """The picture, height x width x 3. Tone follows the logarithm of the count, because lanes are a thousand times busier than corners."""
    wet = ndimage.gaussian_filter(count, width)
    alone = 1 / (width * np.sqrt(2 * np.pi))  # what one straight stroke leaves at its middle
    inked = wet >= CROSSED * alone
    tone = np.zeros(count.shape, dtype=np.float32)
    if inked.any():
        depth = np.log(wet[inked])
        low, high = depth.min(), np.quantile(depth, 0.997)
        tone[inked] = np.power(np.clip((depth - low) / max(high - low, 1e-6), 0, 1), 1.35) * 0.88 + 0.12
    if only is not None:
        tone = tone * only
    if under is not None:
        tone = under + tone * (1 - under)
    tone = ndimage.gaussian_filter(tone, 0.6)
    stops = np.linspace(0, 1, len(TONES))
    return np.stack([np.interp(tone, stops, TONES[:, c]) for c in range(3)], axis=-1).round().astype(np.uint8)


def one_part(series: list[str]) -> dict[str, tuple[np.ndarray, list[str]]]:
    """The strokes of some matches by map, and the player of each stroke."""
    ways: dict[str, list[np.ndarray]] = defaultdict(list)
    who: dict[str, list[str]] = defaultdict(list)
    for s in series:
        with gzip.open(CACHE / f"{s}.pkl.gz", "rb") as f:
            for r in pickle.load(f):
                if r.map in maps() and (GROUND / f"{r.map}.npz").exists():
                    found = strokes(r)
                    ways[r.map].append(found)
                    who[r.map] += [r.players[int(slot)].id for slot in found[:, 4]]
    return {key: (np.concatenate(parts), who[key]) for key, parts in ways.items()}


def draw(job: tuple[str, np.ndarray, np.ndarray, Path]) -> tuple[str, int, int]:
    from PIL import Image

    key, ways, who, folder = job
    out = folder / f"{key}.webp"
    m = maps()[key]
    picture = shade(lay(m, ways), pen(len(ways)), wash(m, ground_of(key), len(ways)), shared(m, ways, who))
    Image.fromarray(picture).save(out, quality=78, method=6)
    return key, len(ways), out.stat().st_size


def main() -> None:
    parser = argparse.ArgumentParser(description="Draw every map from the ways players took")
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    start = time.perf_counter()
    INK.mkdir(parents=True, exist_ok=True)
    series = [r["series_id"] for r in index() if (CACHE / f"{r['series_id']}.pkl.gz").exists()]
    ways: dict[str, list[np.ndarray]] = defaultdict(list)
    who: dict[str, list[str]] = defaultdict(list)
    with ProcessPoolExecutor(args.workers) as pool:
        for part in pool.map(one_part, [series[i :: args.workers * 4] for i in range(args.workers * 4)]):
            for key, (found, players) in part.items():
                ways[key].append(found)
                who[key] += players
        jobs = [(key, np.concatenate(parts), np.unique(who[key], return_inverse=True)[1], INK) for key, parts in sorted(ways.items())]
        for key, n, size in pool.map(draw, jobs):
            print(f"{key:9s}{n:>10,} strokes {size / 1e3:6.0f} KB")
    print(f"{sum(len(j[1]) for j in jobs):,} strokes, {time.perf_counter() - start:.0f} s")


if __name__ == "__main__":
    # noinspection PyUnresolvedReferences
    from pipeline.ink import main as run

    run()
