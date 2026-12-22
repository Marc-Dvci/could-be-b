"""The rules of the game that the figures rest on: plants, sites, teleporters, revives, and what each ability is."""

from __future__ import annotations

import json
from collections import Counter

import numpy as np
import pytest

from pipeline.abilities import TYPES, ability_type
from pipeline.clues import alive_by_row, find_hit
from pipeline.geometry import Callout, Map, maps, patch
from pipeline.ground import DOOR, Ground, detours, leaves_ground, passages, plant_ground, short_runs
from pipeline.pack import DEMO, Router, ability_name, path_of
from pipeline.scout import Team, defend
from tests.python.conftest import make_round

ON_B = {a: (6000.0, 0.0) for a in (0, 1, 2)}
FAR = {a: (2000.0, 0.0) for a in (0, 1, 2)}


def test_a_hit_after_the_plant_is_no_hit(field: Map):
    r = make_round([(20.0, "plant", 0, -1, ""), (30.0, "cast", 9, -1, "flash")], FAR | {0: (6000.0, 0.0)}, {1: ON_B})
    assert find_hit(r, field, alive_by_row(r)) is None


def test_a_hit_seen_at_the_plant_itself_still_counts(field: Map):
    r = make_round([(20.0, "plant", 0, -1, "")], ON_B)
    hit = find_hit(r, field, alive_by_row(r))
    assert hit is not None and (hit.site, hit.t) == ("B", 20.0)


def test_the_ground_where_spikes_are_planted_carries_the_sites_name():
    calls = (Callout("A", "Site", (0.0, 0.0)), Callout("A", "Main", (1500.0, 0.0)))
    plain = Map("m", "M", calls, (1, 1, 0, 0), {"A": (1400.0, 0.0)})
    known = Map("m", "M", calls, (1, 1, 0, 0), {"A": (1400.0, 0.0)}, {"A": frozenset({patch((1400.0, 0.0))})})
    assert (plain.callout((1400.0, 0.0)).name, known.callout((1400.0, 0.0)).name) == ("Main", "Site")
    assert known.callout((2500.0, 0.0)).name == "Main"


def test_plant_ground_leaves_out_places_with_a_plant_or_two():
    often, once = [(100.0, 100.0)] * 3, [(900.0, 900.0)] * 2
    assert plant_ground(often + once) == [[0, 0]]


def test_every_site_of_every_map_has_plant_ground_near_its_centre():
    for m in maps().values():
        for site, squares in m.planted.items():
            near = min(np.hypot((i + 0.5) * 200 - m.sites[site][0], (j + 0.5) * 200 - m.sites[site][1]) for i, j in squares)
            assert near < 600, (m.key, site)


def test_bind_has_two_teleporters_each_leading_to_the_other_side():
    m = maps()["bind"]
    assert [(m.callout(a).region, m.callout(b).region) for a, b in m.teleporters()] == [("A", "B"), ("B", "A")]
    assert [k for k, v in maps().items() if v.teleporters()] == ["bind"]


def test_a_teleporter_is_a_one_way_shortcut(ground: Ground, field: Map):
    with_door = Ground(ground.origin, ground.mask, {}, [((0.0, 0.0), (6000.0, 0.0))])
    graph, ids = with_door.graph()
    a, b = (int(ids[with_door.cell(p)]) for p in ((0.0, 0.0), (6000.0, 0.0)))
    from scipy.sparse.csgraph import dijkstra

    far = dijkstra(graph, indices=[a, b])
    assert far[0, b] == pytest.approx(DOOR)
    assert far[1, a] == pytest.approx(60, abs=2)


def test_a_gap_opens_once_three_players_ran_across_it():
    mask = np.zeros((20, 20), dtype=bool)
    mask[:8], mask[12:] = True, True
    ends = np.array([[[5, 10], [15, 10]]] * 2)
    assert not passages(mask, ends).any()
    opened = passages(mask, np.concatenate([ends, ends[:1]]))
    assert opened[8:12, 10].all()
    assert not opened[8:12, :8].any()


def test_a_run_that_beats_the_known_ground_is_a_detour_and_a_normal_one_is_not(ground: Ground):
    inside = np.array([[0.0, 0.0], [600.0, 0.0]])
    assert not leaves_ground(ground, inside[None]).any()
    split = Ground(ground.origin, ground.mask.copy(), {})
    split.mask[split.cell((3000.0, 0.0))[0]] = False
    across = np.array([[2600.0, 0.0], [3400.0, 0.0]])
    assert leaves_ground(split, across[None]).all()
    assert len(detours(split, across[None], np.array([1.5]))) == 1
    assert len(detours(ground, inside[None], np.array([1.5]))) == 0


def test_only_running_players_without_a_dash_show_passages():
    r = make_round([(1.0, "cast", 9, -1, "x"), (3.0, "cast", 9, -1, "x")], {0: (0, 0), 1: (0, 0)}, {1: {0: (1000, 0), 1: (1000, 0)}})
    r.players[1].agent = "jett"
    assert short_runs(r).tolist() == [[0.0, 0.0, 1000.0, 0.0, 2.0]]


def test_a_revived_player_walks_on(field: Map, ground: Ground):
    moments = [
        (1.0, "cast", 9, -1, "x"),
        (10.0, "kill", 0, 5, "vandal"),
        (15.0, "cast", 9, -1, "x"),
        (20.0, "revive", 6, 5, ""),
        (25.0, "cast", 9, -1, "x"),
    ]
    r = make_round(moments, {5: (0, 0)}, {4: {5: (800, 0)}})
    alive = alive_by_row(r)
    assert alive[:, 5].tolist() == [True, False, False, True, True]
    way = path_of(r, field, Router(field, ground), 5, alive, 30)
    assert way[-1][0] == 25.0
    assert not [step for step in way if 10.0 < step[0] < 20.0]


def test_fracture_says_nothing_about_being_in_front(field: Map, ground: Ground):
    r = make_round([(1.0, "cast", 5, -1, "x"), (30.0, "cast", 5, -1, "x")], {5: (3000, 0)})
    r.players[5].weapon = "operator"
    counted = []
    for key in ("field", "fracture"):
        team = Team()
        m = Map(key, field.name, field.callouts, field.transform, field.sites)
        defend(team, r, m, ground, alive_by_row(r), np.zeros(ground.mask.shape))
        counted.append(team.in_front[0][1])
    assert counted == [1, 0]


@pytest.mark.parametrize(
    ("slug", "kind", "name"),
    [("stars", "star", "Star"), ("nebula-dissipate", "smoke", "Nebula"), ("cascade", "wall", "Cascade"), ("dark-cover", "smoke", "Dark Cover"),
     ("trapwire", "trap", "Trapwire"), ("undercut", "stun", "Undercut"), ("not-dead-yet", "boost", "Not Dead Yet")],
)  # fmt: skip
def test_abilities_carry_the_names_and_the_kinds_of_the_game(slug: str, kind: str, name: str):
    assert (ability_type(slug), ability_name(slug)) == (kind, name)


def test_the_shipped_rounds_keep_to_the_rules():
    rounds = [r for f in sorted((DEMO / "rounds").glob("*.json")) for r in json.loads(f.read_text(encoding="utf-8"))]
    kinds = json.loads((DEMO / "read.json").read_text(encoding="utf-8"))["kinds"]
    assert len(rounds) == 20
    assert kinds[: len(TYPES)] == list(TYPES)
    for r in rounds:
        assert 15 <= r["hit"] <= 100, "no attack starts after the round timer"
        assert sum(r["score"]) + 1 == r["round"]
        assert len(set(r["play"]["agents"][:5])) == len(set(r["play"]["agents"][5:])) == 5, "no agent twice in a team"
        died = Counter(p for _, p in r["play"]["deaths"])
        back = Counter(p for _, p in r["play"]["revived"])
        assert all(n <= back[p] + 1 for p, n in died.items())
