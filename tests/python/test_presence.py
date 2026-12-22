"""On the site, and who could still get there: the two counts every figure and every reveal rests on."""

from __future__ import annotations

import numpy as np
import pytest

from pipeline.clues import alive_by_row, find_hit
from pipeline.geometry import Map
from pipeline.ground import Ground
from pipeline.pack import everyone, gaps
from pipeline.presence import RUN_SPEED, Presence, presence, row_at
from tests.python.conftest import make_round

B = 6000.0


def at_b(field: Map, ground: Ground, spots: dict[int, tuple[float, float]], left: float, dead: int | None = None) -> Presence:
    moments = [(1.0, "cast", 9, -1, "flash")] if dead is None else [(1.0, "kill", 0, dead, "vandal")]
    r = make_round(moments, spots)
    return presence(r, field, ground, alive_by_row(r), 0, "B", left)


@pytest.mark.parametrize(("metres", "on"), [(0, 1), (17.9, 1), (18, 0), (30, 0)])
def test_on_the_site_is_the_circle_that_says_an_attack_has_arrived(field: Map, ground: Ground, metres: float, on: int):
    assert at_b(field, ground, {5: (B - metres * 100, 0.0)}, 0).on == on
    attack = {a: (B - metres * 100, 0.0) for a in range(3)}
    r = make_round([(20.0, "cast", 9, -1, "flash")], attack)
    assert (find_hit(r, field, alive_by_row(r)) is not None) == bool(on)


@pytest.mark.parametrize(("left", "could"), [(0, 0), (4.0, 0), (5.2, 1), (60, 1)])
def test_a_player_could_still_be_there_when_the_run_to_the_centre_fits_in_the_time_left(
    field: Map, ground: Ground, left: float, could: int
):
    """33 m on foot is 4.9 s of running."""
    found = at_b(field, ground, {5: (B - 3300, 0.0)}, left)
    assert (found.on, found.could) == (0, could)


def test_a_player_on_the_site_counts_as_there_with_no_time_left(field: Map, ground: Ground):
    assert at_b(field, ground, {5: (B - 1500, 0.0), 6: (0.0, 0.0)}, 0) == Presence(1, 1, 2)


def test_the_dead_attackers_and_players_nobody_has_seen_are_not_counted(field: Map, ground: Ground):
    spots = {0: (B, 0.0), 5: (B, 0.0), 6: (B, 0.0)}
    assert at_b(field, ground, spots, 9) == Presence(2, 2, 2)
    assert at_b(field, ground, spots, 9, dead=6) == Presence(1, 1, 1)


def test_the_run_is_measured_along_the_ground_not_through_walls(field: Map, ground: Ground):
    """From a corner of the other room the way leads back to the corridor."""
    corner = (900.0, 900.0)
    straight = float(np.hypot(B - corner[0], corner[1])) / 100 / RUN_SPEED
    assert at_b(field, ground, {5: corner}, straight).could == 0
    assert at_b(field, ground, {5: corner}, straight + 1.5).could == 1


def test_a_moment_is_the_last_one_before_a_time():
    times = np.array([-3.0, 5.0, 5.0, 9.0])
    assert [row_at(times, t) for t in (-9, -3, 5, 8.9, 99)] == [0, 0, 2, 2, 3]


def hit(**changes: object) -> dict:
    row = {
        "id": "x",
        "map": "field",
        "attack": "Them",
        "defence": "Us",
        "tell": 20.0,
        "hit": 30.0,
        "on": 1,
        "living": 4,
        "could": 3,
        "held": True,
    }
    return {**row, "date": "2026-06-01", **changes}


def test_a_teams_figures_count_attacks_that_were_clear_seven_seconds_ahead():
    rows = [hit(), hit(tell=23.0, on=0, could=2, play={}), hit(tell=23.1), hit(tell=None), hit(living=0), hit(defence="Other")]
    found = gaps(rows)
    assert {k: v for k, v in found["Us"].items() if k != "hits"} == {"clear": 2, "could": 5, "on": 1}
    assert found["Us"]["hits"] == [["x", "field", "Them", 10.0, 3, 1, True, False], ["x", "field", "Them", 7.0, 2, 0, True, True]]
    assert found["Other"]["clear"] == 1


def test_all_teams_together_count_every_attack_and_the_clear_ones():
    body = everyone([hit(date="2026-05-04"), hit(tell=None), hit(date="2026-09-02", tell=29.0)])
    assert (body["hits"], body["clear"], body["since"], body["until"]) == (3, 1, "2026-05-04", "2026-09-02")
