"""Properties of the information available to a defender, on small made-up rounds."""

from __future__ import annotations

import math
from dataclasses import replace

import numpy as np
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from pipeline.clues import SITE_RADIUS, Clue, alive_by_row, all_clues, find_hit
from pipeline.geometry import METRE, Callout
from pipeline.grid import NO_POSITION
from pipeline.pack import RUN_SPEED, Router, path_of, units
from pipeline.read import N_FEATURES, Read, track
from pipeline.value import GRID, SURE, tell
from tests.python.conftest import make_round

EXAMPLES = 80
PATH_EXAMPLES = 60
POSITION = st.tuples(st.sampled_from((0, 500, 1500, 3000, 4500, 6000)), st.integers(-5, 5).map(lambda n: n * 100))


@st.composite
def rounds(draw):
    """An ordered feed, including deaths and revivals."""
    times = sorted(draw(st.lists(st.integers(-4, 60), min_size=1, max_size=12, unique=True)))
    spots = {p: draw(POSITION) for p in range(10) if draw(st.booleans())}
    moves = {}
    moments = []
    living = set(range(10))
    for row, tick in enumerate(times):
        kind = draw(st.sampled_from(("cast", "damage", "kill", "revive", "selfkill", "selfrevive", "idle")))
        attackers = sorted(living.intersection(range(5)))
        defenders = sorted(living.intersection(range(5, 10)))
        dead = sorted(set(range(10)) - living)
        actor, target, what = 6, -1, ""
        if kind == "cast" and attackers:
            actor = draw(st.sampled_from(attackers))
            what = draw(st.sampled_from(("recon-bolt", "shock-bolt", "dark-cover")))
        elif kind in ("damage", "kill") and attackers and defenders:
            a, d = draw(st.sampled_from(attackers)), draw(st.sampled_from(defenders))
            actor, target = (a, d) if draw(st.booleans()) else (d, a)
            what = "vandal"
            if kind == "kill":
                living.remove(target)
        elif kind == "revive" and dead and living:
            target = draw(st.sampled_from(dead))
            teammates = sorted(p for p in living if (p < 5) == (target < 5))
            if teammates:
                actor = draw(st.sampled_from(teammates))
                living.add(target)
            else:
                kind, target = "idle", -1
        elif kind == "selfkill" and living:
            actor = draw(st.sampled_from(sorted(living)))
            living.remove(actor)
        elif kind == "selfrevive" and dead:
            actor = draw(st.sampled_from(dead))
            living.add(actor)
        else:
            kind = "idle"
        moments.append((tick / 2, kind, actor, target, what))
        player = draw(st.integers(0, 9))
        moves[row] = {player: draw(POSITION)}
    return make_round(moments, spots, moves)


def shifted(r, field, dx, dy):
    positions = r.positions.copy()
    present = positions[:, :, 0] != NO_POSITION
    positions[present] += np.array([dx, dy], dtype=np.int16)
    offset = lambda p: (p[0] + dx, p[1] + dy)  # noqa: E731
    moved = replace(
        field,
        callouts=tuple(Callout(c.region, c.name, offset(c.at)) for c in field.callouts),
        sites={name: offset(at) for name, at in field.sites.items()},
    )
    return replace(r, positions=positions), moved


@settings(max_examples=EXAMPLES, deadline=None, derandomize=True)
@given(r=rounds())
def test_clues_have_a_living_witness_and_no_dead_attacker(field, r):
    alive = alive_by_row(r)
    found = all_clues(r, field, alive)
    assert [c.t for c in found] == sorted(c.t for c in found)
    for clue in found:
        assert clue.t >= 0
        row = next(i for i, moment in enumerate(r.moments) if moment.t == clue.t)
        before = alive[row - 1] if row else np.ones(10, dtype=bool)
        state = alive[row] if clue.kind == "steps" else before
        assert clue.kind == "kill" or state[clue.witness]
        moment = r.moments[row]
        attacker = clue.actor if clue.kind in ("cast", "steps") or clue.actor < 5 else moment.target
        ended = clue.kind in ("fight", "kill") and moment.kind == "kill" and moment.target == attacker
        assert state[attacker] or ended


@settings(max_examples=EXAMPLES, deadline=None, derandomize=True)
@given(delay=st.integers(1, 10), kind=st.sampled_from(("damage", "kill")))
def test_damage_that_outlives_the_attacker_is_still_noticed(field, delay, kind):
    """The defender standing in it feels it, whoever threw it."""
    r = make_round([(0, "kill", 5, 0, "vandal"), (delay, kind, 0, 6, "shock-bolt")],
                   {0: (0, 0), 5: (0, 0), 6: (100, 0)})  # fmt: skip
    found = all_clues(r, field, alive_by_row(r))
    assert [clue.t for clue in found] == [0, delay]


@settings(max_examples=EXAMPLES, deadline=None, derandomize=True)
@given(r=rounds(), dx=st.integers(-1000, 1000), dy=st.integers(-1000, 1000))
def test_translating_the_map_and_players_preserves_clues(field, r, dx, dy):
    moved, moved_map = shifted(r, field, dx, dy)
    original = all_clues(r, field, alive_by_row(r))
    translated = all_clues(moved, moved_map, alive_by_row(moved))
    assert [(c.kind, c.t, c.actor, c.witness) for c in original] == [(c.kind, c.t, c.actor, c.witness) for c in translated]


@settings(max_examples=EXAMPLES, deadline=None, derandomize=True)
@given(delta=st.integers(0, 40), kind=st.sampled_from(("cast", "damage")), attacker=st.integers(0, 4),
       defender=st.integers(5, 9), reverse=st.booleans())  # fmt: skip
def test_repeated_ability_or_fight_counts_at_most_once_in_two_seconds(field, delta, kind, attacker, defender, reverse):
    target = -1 if kind == "cast" else defender
    what = "recon-bolt" if kind == "cast" else "vandal"
    second_actor, second_target = (defender, attacker) if kind == "damage" and reverse else (attacker, target)
    r = make_round([(10, kind, attacker, target, what), (10 + delta / 10, kind, second_actor, second_target, what)],
                   {attacker: (0, 0), defender: (100, 0)})  # fmt: skip
    found = all_clues(r, field, alive_by_row(r))
    assert len(found) == (1 if delta < 20 else 2)


def slow_hit(r, field):
    """Count directly against every site, updating life without using the production helper."""
    living = set(range(10))
    for row, moment in enumerate(r.moments):
        if moment.kind == "kill" and moment.target >= 0:
            living.discard(moment.target)
        elif moment.kind == "selfkill":
            living.discard(moment.actor)
        elif moment.kind == "revive" and moment.target >= 0:
            living.add(moment.target)
        elif moment.kind == "selfrevive":
            living.add(moment.actor)
        if moment.t <= 10:
            continue
        for site, centre in field.sites.items():
            count = 0
            for p in range(5):
                x, y = r.positions[row, p]
                if p in living and x != NO_POSITION and math.hypot(float(x) - centre[0], float(y) - centre[1]) < SITE_RADIUS * METRE:
                    count += 1
            if count >= 3:
                return moment.t, site, row
    return None


@settings(max_examples=EXAMPLES, deadline=None, derandomize=True)
@given(r=rounds(), data=st.data())
def test_hit_is_the_first_moment_three_living_attackers_reach_a_site(field, r, data):
    positions = r.positions.copy()
    x = st.sampled_from((0, 0, 1000, 1799, 1800, 1801, 3000, 4200, 5999, 6000))
    for row in range(len(r.moments)):
        for player in range(5):
            positions[row, player] = (data.draw(x), 0)
    r = replace(r, positions=positions)
    hit = find_hit(r, field, alive_by_row(r))
    assert (None if hit is None else (hit.t, hit.site, hit.row)) == slow_hit(r, field)


@settings(max_examples=EXAMPLES, deadline=None, derandomize=True)
@given(t=st.integers(9, 12), distance=st.sampled_from((0, 1799, 1800, 1801)))
def test_hit_boundary_agrees_with_the_independent_count(field, t, distance):
    r = make_round([(t, "idle", 6, -1, "")], {p: (distance, 0) for p in range(3)})
    hit = find_hit(r, field, alive_by_row(r))
    assert (None if hit is None else (hit.t, hit.site, hit.row)) == slow_hit(r, field)


@settings(max_examples=EXAMPLES, deadline=None, derandomize=True)
@given(r=rounds(), at=st.integers(0, 30), weight=st.integers(-10, 10))
def test_future_clues_do_not_change_features_or_probabilities(field, ground, r, at, weight):
    alive = alive_by_row(r)
    clues = all_clues(r, field, alive)
    now = [c for c in clues if c.t <= at]
    later = [c for c in clues if c.t > at]
    later.append(Clue(at + 31, "cast", "A", "Site", (0.0, 0.0), "recon-bolt", 0, 5, 0.0))
    past = track(r, field, ground, alive, now)
    full = track(r, field, ground, alive, [*now, *later])
    read = Read(np.linspace(-weight, weight, N_FEATURES), {"field": {"A": 0.3, "B": -0.3}})
    np.testing.assert_array_equal(past.features(at), full.features(at))
    chances = read.chances(full, at)
    np.testing.assert_array_equal(read.chances(past, at), chances)
    assert np.all((0 <= chances) & (chances <= 1))
    assert sum(chances) == pytest.approx(1.0, abs=1e-12)


@settings(max_examples=EXAMPLES, deadline=None, derandomize=True)
@given(r=rounds(), hit_tick=st.integers(10, 60), weight=st.integers(-10, 10), site=st.sampled_from(("A", "B")))
def test_tell_is_the_start_of_the_final_sure_stretch(field, ground, r, hit_tick, weight, site):
    alive = alive_by_row(r)
    tr = track(r, field, ground, alive, all_clues(r, field, alive))
    read = Read(np.linspace(-weight, weight, N_FEATURES), {"field": {"A": 0.3, "B": -0.3}})
    hit = hit_tick / 2
    start = tell({"track": tr, "hit": hit, "site": site}, read)
    index = tr.sites.index(site)
    if start is None:
        assert read.chances(tr, hit)[index] < SURE
    else:
        for tick in range(round((hit - start) / GRID) + 1):
            assert read.chances(tr, start + tick * GRID)[index] >= SURE
        if start - GRID >= 5:
            assert read.chances(tr, start - GRID)[index] < SURE


@pytest.fixture(scope="session")
def router(field, ground):
    return Router(field, ground)


def point_on_path(path, at):
    for a, b in zip(path, path[1:], strict=False):
        if a[0] <= at <= b[0] and b[0] > a[0]:
            fraction = (at - a[0]) / (b[0] - a[0])
            return np.array(a[1:]) + fraction * (np.array(b[1:]) - a[1:])
    if path and path[-1][0] == at:
        return np.array(path[-1][1:])
    raise AssertionError(f"path has no position at {at}: {path}")


@settings(max_examples=PATH_EXAMPLES, deadline=None, derandomize=True)
@given(first=st.integers(-900, 900), middle=st.integers(-900, 900), last=st.integers(-900, 900), gap=st.integers(8, 15))
def test_a_path_passes_through_sightings_at_least_0_8_s_apart(field, router, first, middle, last, gap):
    times = (0.0, gap / 10, 3.0)
    spots = ((first, 0), (middle, 0), (last, 0))
    r = make_round([(t, "idle", 6, -1, "") for t in times], {0: spots[0]}, {1: {0: spots[1]}, 2: {0: spots[2]}})
    path = path_of(r, field, router, 0, alive_by_row(r), 3.0)
    for t, spot in zip(times, spots, strict=True):
        np.testing.assert_allclose(point_on_path(path, t), units(field, spot), atol=0.51, rtol=0)


@settings(max_examples=PATH_EXAMPLES, deadline=None, derandomize=True)
@given(a=st.integers(-900, 900), b=st.integers(5100, 6900), seconds=st.integers(1, 30), y=st.integers(-100, 100))
def test_a_path_does_not_exceed_the_running_ceiling_unless_the_route_forces_it(field, router, a, b, seconds, y):
    start, end = (a, y), (b, y)
    r = make_round([(0, "idle", 6, -1, ""), (seconds, "idle", 6, -1, "")], {0: start}, {1: {0: end}})
    path = path_of(r, field, router, 0, alive_by_row(r), seconds)
    stops = [start, *router.between(start, end), end]
    distance = sum(math.dist(x, z) for x, z in zip(stops, stops[1:], strict=False)) / METRE
    ceiling = max(RUN_SPEED, distance / seconds)
    for left, right in zip(path, path[1:], strict=False):
        metres = math.dist(left[1:], right[1:]) / 10
        # Packed coordinates and timestamps are rounded to 0.1 m and 0.1 s.
        assert metres <= ceiling * (right[0] - left[0] + 0.100001) + 0.15
