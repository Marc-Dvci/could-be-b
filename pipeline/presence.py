"""Who is on a site, and who could still get there.

The study, the first page, the reveal and the team figures all count players with this one function:

- on the site: within 18 m of its centre, the circle that also says when an attack has arrived;
- could still be there: on the site already, or near enough to run to its centre in the seconds that are left. A player's call
  is judged by the same run.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from .clues import DEFENDERS, SITE_RADIUS
from .geometry import METRE, Map
from .grid import NO_POSITION, Round
from .ground import Ground

RUN_SPEED = 6.75  # metres per second, knife out: the ceiling in 120,148 measured casts


@dataclass(frozen=True, slots=True)
class Presence:
    on: int
    could: int
    living: int  # living defenders whose position is known


def presence(r: Round, m: Map, ground: Ground, alive: np.ndarray, row: int, site: str, left: float) -> Presence:
    """The living defenders at one moment, ``left`` seconds before the attack arrives."""
    on = could = living = 0
    for d in DEFENDERS:
        x, y = (float(v) for v in r.positions[row, d])
        if not alive[row, d] or x == NO_POSITION:
            continue
        inside = math.hypot(x - m.sites[site][0], y - m.sites[site][1]) / METRE < SITE_RADIUS
        living += 1
        on += inside
        could += inside or ground.walk((x, y), site) <= RUN_SPEED * left
    return Presence(on, could, living)


def row_at(times: np.ndarray, at: float) -> int:
    """The last moment of the round at or before a time, the first one when there is none."""
    return max(int(np.searchsorted(times, at, side="right")) - 1, 0)
