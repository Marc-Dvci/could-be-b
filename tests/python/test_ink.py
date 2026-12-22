"""The maps are drawn from many players' ways, and never show the way of one."""

from __future__ import annotations

import numpy as np
import pytest

from pipeline.geometry import Map
from pipeline.ground import Ground
from pipeline.ink import BROAD, FINE, MANY, TONES, lay, pen, shade, shared, strokes, wash
from tests.python.conftest import make_round

SIZE = 200


def way(times: int, at: float = 0.0) -> np.ndarray:
    """The same 20 m run, laid ``times`` times over itself."""
    return np.repeat(np.array([[at, -1000.0, at, 1000.0, 0]], dtype=np.float32), times, axis=0)


def test_a_stroke_joins_two_near_sightings_of_a_living_player():
    moments = [(1.0, "cast", 0, -1, "x"), (2.0, "cast", 0, -1, "x"), (2.5, "cast", 0, -1, "x")]
    r = make_round(moments, {0: (0, 0), 5: (900, 0)}, {1: {0: (300, 0)}, 2: {0: (600, 0)}})
    assert strokes(r).tolist() == [[0, 0, 300, 0, 0], [300, 0, 600, 0, 0]]


@pytest.mark.parametrize(
    ("seconds", "to"),
    [(4.0, (300, 0)), (1.0, (750, 0)), (0.2, (400, 0)), (1.0, (0, 0))],
    ids=["too long between them", "too far apart", "faster than anybody runs", "the player stood still"],
)
def test_what_may_not_be_a_straight_run_leaves_no_stroke(seconds, to):
    r = make_round([(1.0, "cast", 0, -1, "x"), (1.0 + seconds, "cast", 0, -1, "x")], {0: (0, 0)}, {1: {0: to}})
    assert len(strokes(r)) == 0


def test_a_dead_player_leaves_no_stroke():
    moments = [(1.0, "cast", 0, -1, "x"), (1.5, "kill", 5, 0, "vandal"), (2.0, "cast", 5, -1, "x"), (2.5, "cast", 5, -1, "x")]
    r = make_round(moments, {0: (0, 0)}, {2: {0: (200, 0)}, 3: {0: (400, 0)}})
    assert len(strokes(r)) == 0


def test_one_way_and_two_stay_white_and_the_third_one_shows(field: Map):
    pictures = [shade(lay(field, way(n), SIZE)) for n in (1, 2, 4)]
    assert [(p < 250).any() for p in pictures] == [False, False, True]


def test_a_place_needs_three_different_players_however_often_one_of_them_ran_there(field: Map):
    count = lay(field, way(400), SIZE)
    for players, shows in ((1, False), (2, False), (3, True)):
        who = np.arange(400) % players
        picture = shade(count, only=shared(field, way(400), who, SIZE))
        assert (picture < 250).any() == shows, players


def test_busy_lanes_are_darker(field: Map):
    ways = np.concatenate([way(4, -2000), way(400, 2000)])
    count = lay(field, ways, SIZE)
    picture = shade(count).astype(float).mean(axis=2)
    quiet, busy = (picture[row].min() for row in np.flatnonzero(count.sum(axis=1))[[0, -1]])
    assert busy < quiet < 255
    assert picture.min() >= TONES.mean(axis=1).min() - 1


def test_the_pen_is_fine_on_a_map_played_often_and_broad_on_a_new_one():
    assert pen(MANY) == pen(MANY * 4) == FINE
    assert pen(100) == pen(0) == BROAD
    assert FINE < pen(MANY // 4) < BROAD


def test_only_a_map_played_little_gets_the_wash_of_its_ground(field: Map, ground: Ground):
    new, old = wash(field, ground, 0, SIZE), wash(field, ground, MANY, SIZE)
    row, column = int((0.5) * SIZE), int((0.5) * SIZE)
    assert new[row, column] > 0.3
    assert new[0, 0] == 0
    assert not old.any()
