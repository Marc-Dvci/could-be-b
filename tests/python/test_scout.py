"""What an opponent repeats: each count is one round, whatever happened how often in it."""

from __future__ import annotations

import numpy as np
import pytest

from pipeline.clues import alive_by_row
from pipeline.geometry import Callout, Map
from pipeline.ground import Ground
from pipeline.read import KINDS, N_FEATURES, Read, Track
from pipeline.scout import (
    Team,
    ahead,
    attack,
    carried_by,
    defend,
    everybody,
    held_from,
    listed,
    near_site,
    people,
    place,
    set_ups,
    spread,
    team_file,
)
from tests.python.conftest import make_round

OPERATOR = "operator"


def even(weight: float = 1.0) -> Read:
    """Every clue pulls towards the site it is near, silence says nothing."""
    weights = np.full(N_FEATURES, weight)
    weights[-1] = 0
    return Read(weights, {})


def one_track(near: list[list[float]], kinds: list[str], times: list[float]) -> Track:
    return Track(("A", "B"), "field", np.array(times), np.array([KINDS.index(k) for k in kinds]), np.array(near).reshape(-1, 2),
                 np.array([0.0]), np.zeros((1, 2), dtype=bool))  # fmt: skip


@pytest.mark.parametrize(
    ("near", "kinds", "times", "expected"),
    [
        ([[0.1, 0.9], [0.1, 0.3]], ["smoke", "steps"], [20, 21], "smoke"),
        ([[0.1, 0.3], [0.1, 0.9]], ["smoke", "steps"], [20, 21], "steps"),
        ([[0.9, 0.1]], ["smoke"], [20], "silence"),
        ([[0.1, 0.9]], ["smoke"], [31], "silence"),
        ([], [], [], "silence"),
    ],
    ids=["the first pulls more", "the second pulls more", "it points elsewhere", "it comes later", "no clue at all"],
)
def test_the_clue_that_carried_a_round_is_the_one_the_right_site_would_miss_most(near, kinds, times, expected):
    assert carried_by(one_track(near, kinds, times), even(), 30, "B") == expected


def test_a_set_up_is_placed_utility_of_a_defender_before_the_twentieth_second():
    moments = [
        (-12.0, "cast", 5, -1, "trapwire"),
        (19.9, "cast", 6, -1, "turret"),
        (20.0, "cast", 6, -1, "alarmbot"),
        (5.0, "cast", 5, -1, "spycam"),
        (6.0, "cast", 0, -1, "trapwire"),
        (7.0, "cast", 7, -1, "trapwire"),
    ]
    r = make_round(moments, {0: (0, 0), 5: (100, 0), 6: (6000, 0)})
    assert set_ups(r) == [(5, "trapwire", (100.0, 0.0)), (6, "turret", (6000.0, 0.0))]
    assert set_ups(r, until=16.0) == [(5, "trapwire", (100.0, 0.0))]  # the attack came before the turret
    assert set_ups(r, until=60.0) == set_ups(r)


def test_a_player_is_held_from_the_place_they_spent_most_seconds_in(field: Map):
    moments = [(float(t), "cast", 9, -1, "flash") for t in range(0, 40, 2)]
    r = make_round(moments, {5: (0, 0)}, {3: {5: (3000, 0)}, 16: {5: (6000, 0)}})
    alive = alive_by_row(r)
    first, later = held_from(r, field, alive, 5, 0, 20), held_from(r, field, alive, 5, 20, 40)
    assert first and later
    assert (place(field, first), place(field, later)) == ("Mid Top", "Mid Top")
    assert held_from(r, field, alive, 6, 0, 20) is None


def test_a_dead_player_holds_nothing(field: Map):
    r = make_round([(1.0, "kill", 0, 5, "vandal"), (30.0, "cast", 9, -1, "flash")], {5: (0, 0)})
    assert held_from(r, field, alive_by_row(r), 5, 2, 20) is None


@pytest.mark.parametrize(("x", "expected"), [(3000, True), (5300, True), (5700, False), (6000, False), (6500, False)])
def test_in_front_of_the_site_means_nearer_the_attackers_on_foot_by_five_metres(field: Map, ground: Ground, x: int, expected: bool):
    only_b = Map("field", "Field", field.callouts, field.transform, {"B": field.sites["B"]})
    assert ahead(only_b, ground, spread(ground, (0.0, 0.0)), (float(x), 0.0)) is expected


def test_a_defence_round_counts_each_habit_once(field: Map, ground: Ground):
    moments = [(1.0, "cast", 5, -1, "trapwire"), (2.0, "cast", 5, -1, "trapwire"), (30.0, "cast", 6, -1, "flash")]
    r = make_round(moments, {5: (6000, 0), 6: (3000, 0)})
    r.players[6].weapon = OPERATOR
    team = Team()
    for _ in range(3):
        defend(team, r, field, ground, alive_by_row(r), spread(ground, (0.0, 0.0)))
    assert team.defences == 3
    assert [(k, h.rounds) for k, h in listed(team.placed)] == [(("Sova", "trapwire", "B Site"), 3)]
    assert (team.held_rounds, team.held) == (3, {("p6", "Sova"): 3})
    assert team.beside == {(f"p{i}", "Sova"): 3 for i in range(5, 10)}  # who played while there was one
    assert [(k, h.rounds) for k, h in team.spots[0].items()] == [("Mid Top", 3)]
    assert [(k, h.rounds) for k, h in team.spots_of[0].items()] == [(("p6", "Mid Top"), 3)]
    assert team.seen_of[0] == {"p6": 3}
    assert team.in_front[0] == [team.front_of[0]["p6"], 3]
    assert team.played["Sova"] == 3


def test_each_site_counts_the_rounds_with_a_set_up_near_it(field: Map, ground: Ground):
    moments = [
        (1.0, "cast", 5, -1, "trapwire"),
        (2.0, "cast", 6, -1, "trapwire"),
        (3.0, "cast", 6, -1, "turret"),
        (4.0, "cast", 7, -1, "turret"),
    ]
    r = make_round(moments, {5: (0, 0), 6: (300, 0), 7: (6000, 0)})
    team = Team()
    for _ in range(3):
        defend(team, r, field, ground, alive_by_row(r), spread(ground, (0.0, 0.0)))
    assert dict(team.wired) == {"A": 3, "B": 3}


@pytest.mark.parametrize(("x", "site"), [(0, "A"), (2900, "A"), (3100, "B"), (6000, "B")])
def test_a_set_up_belongs_to_the_closest_site_within_thirty_metres(field: Map, ground: Ground, x: int, site: str):
    assert near_site(field, ground, (float(x), 0.0)) == site
    alone = Map("field", "Field", field.callouts, field.transform, {"A": field.sites["A"]})
    assert near_site(alone, ground, (float(x), 0.0)) == ("A" if x <= 3000 else None)


def test_the_callouts_own_letter_decides_before_the_way_on_foot(field: Map, ground: Ground):
    """A window of B that is nearer to A on foot is still B's, as long as B's centre is within thirty metres."""
    named = Map("field", "Field", (*field.callouts, Callout("B", "Window", (2800.0, 0.0))), field.transform, dict(field.sites))
    assert near_site(named, ground, (2800.0, 0.0)) is None  # 32 m from B: too far for B, and not A's
    closer = Map("field", "Field", named.callouts, field.transform, {"A": field.sites["A"], "B": (5700.0, 0.0)})
    assert near_site(closer, ground, (2800.0, 0.0)) == "B"


def test_all_teams_on_a_map_are_the_sum_of_the_teams(monkeypatch: pytest.MonkeyPatch, field: Map, ground: Ground):
    monkeypatch.setattr("pipeline.scout.maps", lambda: {"field": field})
    r = make_round([(1.0, "cast", 5, -1, "trapwire")], {5: (6000, 0)})
    first, second = Team(), Team()
    for team, times in ((first, 2), (second, 3)):
        for _ in range(times):
            defend(team, r, field, ground, alive_by_row(r), spread(ground, (0.0, 0.0)))
    assert everybody({"Us": {"field": first}, "Them": {"field": second}}) == {"field": {"defences": 5, "sites": {"A": 0, "B": 5}}}


def test_what_happened_in_one_round_only_is_no_habit(field: Map, ground: Ground):
    r = make_round([(1.0, "cast", 5, -1, "trapwire")], {5: (6000, 0)})
    team = Team()
    defend(team, r, field, ground, alive_by_row(r), spread(ground, (0.0, 0.0)))
    assert listed(team.placed) == []


def test_an_attack_counts_utility_noticed_before_the_hit_and_the_clue_that_carried_it(field: Map, ground: Ground):
    near = {a: (5200.0, 0.0) for a in (0, 1, 2)} | {5: (5000.0, 0.0)}
    start = {a: (2000.0, 0.0) for a in (0, 1, 2)} | {5: (5000.0, 0.0)}
    moments = [
        (1.0, "cast", 9, -1, "flash"),
        (20.0, "cast", 0, -1, "dark-cover"),
        (30.0, "cast", 9, -1, "flash"),
        (31.0, "cast", 0, -1, "recon-bolt"),
    ]
    r = make_round(moments, start, {1: {0: (4000.0, 0.0)}, 2: near})
    team = Team()
    attack(team, r, field, ground, alive_by_row(r), even(9.0))
    assert team.attacks == 1
    assert dict(team.hits) == {"B": 1}
    assert [(k, h.rounds) for k, h in team.casts.items()] == [(("B", "Sova", "dark-cover", "Mid Top"), 1)]
    assert team.clear == 1
    assert list(team.ways) == ["smoke"]


def test_an_attack_that_never_reached_a_site_counts_as_a_round_and_nothing_else(field: Map, ground: Ground):
    r = make_round([(20.0, "cast", 0, -1, "dark-cover")], {0: (0, 0), 5: (100, 0)})
    r.players[1].weapon = OPERATOR
    team = Team()
    attack(team, r, field, ground, alive_by_row(r), even())
    assert (team.attacks, team.carried_rounds, team.hits.total(), dict(team.casts)) == (1, 1, 0, {})


def test_carriers_come_most_frequent_first_with_their_agents():
    from collections import Counter

    who = Counter({("bo", "Jett"): 2, ("al", "Jett"): 3, ("bo", "Chamber"): 4})
    assert people(who) == [["bo", 6, ["Chamber", "Jett"]], ["al", 3, ["Jett"]]]


def test_a_team_file_adds_its_maps_up(monkeypatch: pytest.MonkeyPatch, field: Map, ground: Ground):
    monkeypatch.setattr("pipeline.scout.maps", lambda: {"field": field, "other": field})
    monkeypatch.setattr("pipeline.scout.ground_of", lambda _: ground)
    r = make_round([(1.0, "cast", 5, -1, "trapwire"), (30.0, "cast", 6, -1, "flash")], {5: (6000, 0), 6: (3000, 0)})
    r.players[6].weapon = OPERATOR
    first, second = Team(), Team()
    for team, times in ((first, 2), (second, 3)):
        for _ in range(times):
            defend(team, r, field, ground, alive_by_row(r), spread(ground, (0.0, 0.0)))
    body = team_file("SEN Otters", {"field": first, "other": second})
    assert body["file"] == "sen-otters"
    assert body["defence"]["rounds"] == 5
    assert body["defence"]["operator"] == [5, [["p6", 5, ["Sova"]]]]
    assert body["defence"]["holders"] == [["p6", "Sova", 5, 5]]
    assert body["defence"]["each"] == {"p6": body["defence"]["ahead"]}
    assert [row[0] for row in body["maps"]["field"]["carriers"]["p6"][0]] == ["Mid Top"]
    assert body["maps"]["field"]["carriers"]["p6"][0][0][3] == 2
    assert list(body["maps"]) == ["other", "field"]
    assert body["maps"]["field"]["placed"][0][:4] == ["Sova", "Trapwire", "trap", "B Site"]
    assert body["maps"]["field"]["placed"][0][6:] == [2, 2, "B"]
    assert body["maps"]["field"]["sites"] == {"A": 0, "B": 2}
