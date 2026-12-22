"""Small hand-made rounds on a hand-made map: two sites 60 m apart, joined by a corridor."""

from __future__ import annotations

import numpy as np
import pytest

from pipeline.geometry import Callout, Map
from pipeline.grid import NO_POSITION, Moment, Player, Round
from pipeline.ground import Ground, learn


@pytest.fixture(scope="session")
def field() -> Map:
    calls = (Callout("A", "Site", (0.0, 0.0)), Callout("B", "Site", (6000.0, 0.0)), Callout("Mid", "Top", (3000.0, 0.0)))
    return Map("field", "Field", calls, (0.0001, 0.0001, 0.5, 0.5), {"A": (0.0, 0.0), "B": (6000.0, 0.0)})


@pytest.fixture(scope="session")
def ground(field: Map) -> Ground:
    """Two rooms of 20 by 20 m and a corridor 4 m wide between them."""
    room = np.stack(np.meshgrid(np.arange(-950, 1000, 100), np.arange(-950, 1000, 100)), -1).reshape(-1, 2)
    hall = np.stack(np.meshgrid(np.arange(1050, 5000, 100), np.arange(-150, 200, 100)), -1).reshape(-1, 2)
    points = np.concatenate([room, hall, room + np.array([6000, 0])])
    return learn(np.repeat(points, 3, axis=0).astype(float), field.sites)


def make_round(
    moments: list[tuple[float, str, int, int, str]],
    spots: dict[int, tuple[float, float]],
    moves: dict[int, dict[int, tuple[float, float]]] | None = None,
) -> Round:
    """``spots`` places players for the whole round; ``moves[row][player]`` places one player from that row on."""
    players = [Player(str(i), f"p{i}", "sova", "att" if i < 5 else "def", i < 5, "vandal", 3900) for i in range(10)]
    positions = np.full((len(moments), 10, 2), NO_POSITION, dtype=np.int16)
    for row in range(len(moments)):
        for p, at in spots.items():
            positions[row, p] = at
        for later, changed in (moves or {}).items():
            if row >= later:
                for p, at in changed.items():
                    positions[row, p] = at
    return Round("s1", "2026-08-01T00:00:00Z", "Event", "game1234", 3, "field", "Them", "Us", "att", "def",
                 players, [Moment(*m) for m in moments], positions, False)  # fmt: skip
