"""The ground learned from positions, and the read built on it."""

from __future__ import annotations

import numpy as np
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from pipeline.clues import alive_by_row, all_clues
from pipeline.grid import short_name
from pipeline.pack import Router, ability_name, agent_name, file_name, path_of, simplify, spans
from pipeline.read import KINDS, N_FEATURES, Read, fit, track
from pipeline.value import bait, last_bait, tell
from tests.python.conftest import make_round


def test_walking_distance_follows_the_corridor(field, ground):
    assert ground.walk((0, 0), "B") == pytest.approx(60, abs=1)
    corner = ground.walk((-900, 900), "B")
    assert corner > np.hypot(69, 9) + 1  # the straight line would cross a wall


def test_a_spot_off_the_ground_uses_the_nearest_ground(ground):
    assert np.isfinite(ground.walk((3000, 5000), "A"))


def test_a_route_between_two_sightings_stays_on_the_ground(field, ground):
    router = Router(field, ground)
    stops = [(-900.0, 900.0), *router.between((-900, 900), (6900, 900)), (6900.0, 900.0)]
    assert len(stops) > 2
    for a, b in zip(stops, stops[1:], strict=False):
        for k in np.linspace(0, 1, 40):
            at = (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)
            cell = ground.cell(at)
            assert ground.mask[max(0, cell[0] - 1) : cell[0] + 2, max(0, cell[1] - 1) : cell[1] + 2].any()


def test_a_player_with_time_to_spare_waits_before_walking(field, ground):
    r = make_round([(0.0, "cast", 0, -1, "x"), (30.0, "cast", 0, -1, "x")], {0: (0, 0)}, {1: {0: (3600, 0)}})
    path = path_of(r, field, Router(field, ground), 0, alive_by_row(r), 40)
    assert path[0][0] == 0.0
    assert path[1][0] == pytest.approx(20, abs=0.5)  # 36 m at walking pace, arriving at 30 s
    assert path[0][1:] == path[1][1:]


def read_with(**weights: float) -> Read:
    w = np.zeros(N_FEATURES)
    for name, value in weights.items():
        w[KINDS.index(name) * 2] = value
    return Read(w, {})


def test_a_clue_pulls_the_read_to_the_nearer_site_and_fades(field, ground):
    r = make_round([(10, "cast", 0, -1, "recon-bolt"), (40, "cast", 6, -1, "x")], {0: (5500, 0), 5: (5000, 0)})
    alive = alive_by_row(r)
    t = track(r, field, ground, alive, all_clues(r, field, alive))
    read = read_with(scan=3.0)
    assert read.chances(t, 9.9).tolist() == [0.5, 0.5]
    assert read.chances(t, 10)[1] > 0.85
    assert read.chances(t, 38)[1] == pytest.approx(0.5, abs=0.01)


def test_the_tell_is_the_last_time_the_read_settles(field, ground):
    clues = [(10, "cast", 0, -1, "recon-bolt"), (24, "cast", 1, -1, "recon-bolt"), (26, "cast", 1, -1, "shock-bolt")]
    r = make_round(clues, {0: (0, 0), 1: (6000, 0), 5: (0, 0), 6: (6000, 0)})
    alive = alive_by_row(r)
    row = {"track": track(r, field, ground, alive, all_clues(r, field, alive)), "hit": 27.0, "site": "B"}
    read = read_with(scan=4.0, damage=4.0)
    assert tell(row, read) == pytest.approx(24, abs=0.5)
    assert bait(row, read) == pytest.approx(10, abs=0.5)
    assert last_bait(row, read, 24.0) == pytest.approx(10, abs=0.5)


def test_an_unclear_round_has_no_tell(field, ground):
    r = make_round([(10, "cast", 6, -1, "x")], {5: (0, 0), 6: (6000, 0)})
    alive = alive_by_row(r)
    row = {"track": track(r, field, ground, alive, []), "hit": 30.0, "site": "B"}
    assert tell(row, read_with()) is None
    assert bait(row, read_with()) is None


def test_the_fit_recovers_which_clue_matters():
    rng = np.random.default_rng(7)
    x = rng.normal(size=(3000, 3, 4)).astype(np.float32)
    sites = np.ones((3000, 3), dtype=bool)
    sites[::2, 2] = False
    z = np.where(sites, 2 * x[:, :, 0] - x[:, :, 1], -np.inf)
    y = (z + rng.gumbel(size=z.shape)).argmax(axis=1)
    read = fit(x, sites, y, np.ones(3000), np.zeros((3000, 3), dtype=int), [("field", "A")])
    assert read.weights == pytest.approx([2, -1, 0, 0], abs=0.15)


def test_a_saved_read_comes_back_the_same(tmp_path):
    read = Read(np.linspace(-1, 1, N_FEATURES).round(5), {"field": {"A": 0.25, "B": -0.25}})
    read.save(tmp_path / "read.json")
    again = Read.load(tmp_path / "read.json")
    assert again.weights.tolist() == read.weights.tolist()
    assert again.usual == read.usual


@given(st.lists(st.booleans(), min_size=1, max_size=30))
@settings(max_examples=60, deadline=None)
def test_spans_say_exactly_when_a_site_was_watched(on):
    out = spans(np.arange(len(on), dtype=float), np.array(on), 99.0)
    assert [any(a <= t < b for a, b in out) for t in range(len(on))] == on


def test_a_simplified_outline_stays_within_its_slack():
    angle = np.linspace(0, 2 * np.pi, 400)
    ring = np.stack([100 * np.cos(angle), 100 * np.sin(angle)], 1)
    short = simplify(ring, 1.0)
    assert len(short) < 40
    assert np.hypot(short[:, 0], short[:, 1]) == pytest.approx(100, abs=1e-6)


@pytest.mark.parametrize(
    ("slug", "name"), [("dark-cover", "Dark Cover"), ("frag-ment", "FRAG/ment"), ("hunter's-fury", "Hunter's Fury"), ("stars", "Star")]
)
def test_abilities_are_named_as_in_the_game(slug, name):
    assert ability_name(slug) == name


def test_names_and_files():
    assert (agent_name("kay/o"), agent_name("omen")) == ("KAY/O", "Omen")
    assert short_name("GIANTX (2)") == "GIANTX"
    assert file_name("VISA KRÜ Blaze") == "visa-kr-blaze"
    assert file_name("(!)").startswith("team-")
