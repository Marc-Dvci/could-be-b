"""Where things are: sites, callouts and the minimap transform of each map."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from functools import cache
from pathlib import Path

METRE = 100.0
MAPS_FILE = Path(__file__).parent / "data" / "maps.json"
SITES_FILE = MAPS_FILE.with_name("sites.json")  # centres measured from real plants, written by pipeline.ground
PLANTS_FILE = MAPS_FILE.with_name("plants.json")  # where the spike gets planted, written by pipeline.ground
PATCH = 2.0  # metres: the side of one square of plant ground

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
    planted: dict[str, frozenset[tuple[int, int]]] = field(default_factory=dict)

    def callout(self, at: Point) -> Callout:
        """The callout a player standing here would say: the site where spikes get planted, else the closest name on the map."""
        for site, ground in self.planted.items():
            if patch(at) in ground:
                return Callout(site, "Site", self.sites[site])
        return min(self.callouts, key=lambda c: (c.at[0] - at[0]) ** 2 + (c.at[1] - at[1]) ** 2)

    def teleporters(self) -> list[tuple[Point, Point]]:
        """One-way doors, entrance and exit. Bind has two: each one leads to the exit in the other site's region."""
        doors = {(c.region, c.name): c.at for c in self.callouts if c.name in ("Teleporter", "Exit")}
        return [(at, doors[other, "Exit"]) for (region, name), at in doors.items() if name == "Teleporter"
                for other in self.sites if other != region and (other, "Exit") in doors]  # fmt: skip

    def nearest_site(self, at: Point) -> tuple[str, float]:
        """The closest site and the distance to its centre, in metres."""
        return min(((s, distance(p, at)) for s, p in self.sites.items()), key=lambda x: x[1])

    def to_minimap(self, at: Point) -> Point:
        """Position on the square minimap, 0 to 1 from the top left. The game swaps the axes."""
        xm, ym, xa, ya = self.transform
        return at[1] * xm + xa, at[0] * ym + ya

    def from_minimap(self, at: Point) -> Point:
        """The way back from :meth:`to_minimap`."""
        xm, ym, xa, ya = self.transform
        return (at[1] - ya) / ym, (at[0] - xa) / xm


def patch(at: Point) -> tuple[int, int]:
    return math.floor(at[0] / METRE / PATCH), math.floor(at[1] / METRE / PATCH)


def distance(a: Point, b: Point) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1]) / METRE


@cache
def maps() -> dict[str, Map]:
    raw = json.loads(MAPS_FILE.read_text(encoding="utf-8"))
    centres = json.loads(SITES_FILE.read_text(encoding="utf-8")) if SITES_FILE.exists() else {}
    plants = json.loads(PLANTS_FILE.read_text(encoding="utf-8")) if PLANTS_FILE.exists() else {}

    def sites(key: str) -> dict[str, Point]:
        named = {r: (float(x), float(y)) for r, n, x, y in raw[key]["callouts"] if n == "Site"}
        return named | {s: (at[0], at[1]) for s, at in centres.get(key, {}).items()}

    return {
        key: Map(
            key,
            m["name"],
            tuple(Callout(r, n, (float(x), float(y))) for r, n, x, y in m["callouts"]),
            (m["xMultiplier"], m["yMultiplier"], m["xScalarToAdd"], m["yScalarToAdd"]),
            sites(key),
            {s: frozenset((i, j) for i, j in cells) for s, cells in plants.get(key, {}).items()},
        )
        for key, m in raw.items()
    }
