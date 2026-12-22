"""From every step of a defender's way: how long a run to the site would take, and round which corners."""

from __future__ import annotations

import pytest

from pipeline.geometry import Map
from pipeline.ground import Ground
from pipeline.pack import RUN_SPEED, SCALE, Router, to_site, units


@pytest.fixture(scope="module")
def router(field: Map, ground: Ground) -> Router:
    return Router(field, ground)


def step(field: Map, t: float, x: float, y: float = 0.0) -> list[float]:
    return [t, *units(field, (x, y))]


def test_a_place_on_the_drawing_goes_back_to_the_same_place_in_the_game(field: Map):
    for at in ((0.0, 0.0), (6000.0, -150.0), (-950.0, 420.0)):
        assert field.from_minimap(field.to_minimap(at)) == pytest.approx(at)


def test_the_seconds_are_the_walk_at_running_speed_and_fall_on_the_way(field: Map, ground: Ground, router: Router):
    steps = [step(field, 0, 0), step(field, 4, 3000), step(field, 9, 6000)]
    found = to_site(steps, field, ground, router, "B", since=0)
    assert [t for t, _, _ in found] == [0, 4, 9]
    assert [s for _, s, _ in found] == pytest.approx([60 / RUN_SPEED, 30 / RUN_SPEED, 0], abs=0.6)


def test_the_corners_end_at_the_site_and_stay_on_the_ground(field: Map, ground: Ground, router: Router):
    ((_, _, corners),) = to_site([step(field, 0, -900, 900)], field, ground, router, "B", since=0)
    assert corners[-1] == units(field, field.sites["B"])
    assert len(corners) > 1, "the corridor is not in sight of the corner of the room"
    for u, v in corners:
        assert ground.mask[ground.cell(field.from_minimap((u / SCALE, v / SCALE)))]


def test_steps_before_the_clip_are_left_out_but_for_the_one_it_begins_on(field: Map, ground: Ground, router: Router):
    steps = [step(field, t, 500.0 * t) for t in range(6)]
    assert [t for t, _, _ in to_site(steps, field, ground, router, "B", since=3.5)] == [3, 4, 5]
    assert [t for t, _, _ in to_site(steps, field, ground, router, "B", since=-1)] == [0, 1, 2, 3, 4, 5]
