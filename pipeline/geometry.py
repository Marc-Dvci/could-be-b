"""Where things are: sites, callouts and the minimap transform of each map."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from functools import cache
from pathlib import Path

METRE = 100.0
MAPS_FILE = Path(__file__).parent / "data" / "maps.json"
SITES_FILE = MAPS_FILE.with_name("sites.json")  # centres measured from real plants, written by pipeline.ground

Point = tuple[float, float]


@dataclass(frozen=True, slots=True)
class Callout:
    region: str
    name: str
    at: Point


@dataclass(frozen=True)
class Map:
    key: str
    name: str
    callouts: tuple[Callout, ...]
    transform: tuple[float, float, float, float]
    sites: dict[str, Point]

    def callout(self, at: Point) -> Callout:
        """The callout a player standing here would say."""
        return min(self.callouts, key=lambda c: (c.at[0] - at[0]) ** 2 + (c.at[1] - at[1]) ** 2)

    def nearest_site(self, at: Point) -> tuple[str, float]:
        """The closest site and the distance to its centre, in metres."""
        return min(((s, distance(p, at)) for s, p in self.sites.items()), key=lambda x: x[1])

    def to_minimap(self, at: Point) -> Point:
        """Position on the square minimap, 0 to 1 from the top left. The game swaps the axes."""
        xm, ym, xa, ya = self.transform
        return at[1] * xm + xa, at[0] * ym + ya


def distance(a: Point, b: Point) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1]) / METRE


@cache
def maps() -> dict[str, Map]:
    raw = json.loads(MAPS_FILE.read_text(encoding="utf-8"))
    planted = json.loads(SITES_FILE.read_text(encoding="utf-8")) if SITES_FILE.exists() else {}

    def sites(key: str) -> dict[str, Point]:
        named = {r: (float(x), float(y)) for r, n, x, y in raw[key]["callouts"] if n == "Site"}
        return named | {s: (at[0], at[1]) for s, at in planted.get(key, {}).items()}

    return {
        key: Map(
            key,
            m["name"],
            tuple(Callout(r, n, (float(x), float(y))) for r, n, x, y in m["callouts"]),
            (m["xMultiplier"], m["yMultiplier"], m["xScalarToAdd"], m["yScalarToAdd"]),
            sites(key),
        )
        for key, m in raw.items()
    }
