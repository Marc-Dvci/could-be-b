"""When the clues gave the site away, and when they pointed elsewhere."""

from __future__ import annotations

from typing import Any

import numpy as np

from .read import Read

SURE = 0.6
GRID = 0.5


def tell(r: dict[str, Any], read: Read, sure: float = SURE) -> float | None:
    """The first moment from which the clues point to the right site, and keep doing so until the hit."""
    at, first, s = r["hit"], None, r["track"].sites.index(r["site"])
    while at >= 5 and read.chances(r["track"], at)[s] >= sure:
        first, at = at, at - GRID
    return first


def bait(r: dict[str, Any], read: Read, sure: float = SURE) -> float | None:
    """The first moment the clues pointed to a site that was not hit."""
    s = r["track"].sites.index(r["site"])
    for at in np.arange(5, r["hit"], GRID):
        c = read.chances(r["track"], at)
        if c.max() >= sure and int(c.argmax()) != s:
            return float(at)
    return None


def last_bait(r: dict[str, Any], read: Read, before: float, sure: float = SURE) -> float | None:
    """Where the last stretch of clues pointing elsewhere began, before the site became clear."""
    s, first = r["track"].sites.index(r["site"]), None
    for at in np.arange(before, 5, -GRID):
        c = read.chances(r["track"], float(at))
        wrong = c.max() >= sure and int(c.argmax()) != s
        if wrong:
            first = float(at)
        elif first is not None:
            break
    return first
