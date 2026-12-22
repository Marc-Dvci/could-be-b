"""What the defence could notice, and what it could not."""

from __future__ import annotations

import pytest

from pipeline.abilities import TYPE_OF, TYPES, ability_type
from pipeline.clues import alive_by_row, all_clues, find_hit, steps
from tests.python.conftest import make_round

FAR = {6: (6000, 0), 7: (6000, 0), 8: (6000, 0), 9: (6000, 0)}


def kinds(r, m, earshot=30.0):
    return [(c.kind, c.actor, c.witness) for c in all_clues(r, m, alive_by_row(r), earshot)]


@pytest.mark.parametrize(("metres", "heard"), [(29.9, True), (30.0, True), (30.1, False)])
def test_an_ability_is_a_clue_only_within_earshot_of_a_defender(field, metres, heard):
    r = make_round([(10, "cast", 0, -1, "recon-bolt")], {0: (metres * 100, 0), 5: (0, 0)})
    assert kinds(r, field) == ([("cast", 0, 5)] if heard else [])


def test_a_dead_defender_hears_nothing(field):
    r = make_round([(9, "kill", 1, 5, "vandal"), (12, "cast", 0, -1, "recon-bolt")], {0: (500, 0), 1: (900, 0), 5: (0, 0), **FAR})
    assert kinds(r, field) == [("kill", 1, 5)]


def test_an_ability_used_by_a_dead_attacker_has_no_place(field):
    r = make_round([(9, "kill", 5, 0, "vandal"), (12, "cast", 0, -1, "ruse")], {0: (500, 0), 5: (0, 0)})
    assert [c.kind for c in all_clues(r, field, alive_by_row(r))] == ["kill"]


def test_our_own_abilities_are_not_clues(field):
    assert kinds(make_round([(10, "cast", 6, -1, "recon-bolt")], {5: (0, 0), 6: (100, 0)}), field) == []


def test_nothing_before_the_barriers_drop_is_a_clue(field):
    assert kinds(make_round([(-5, "cast", 0, -1, "recon-bolt")], {0: (500, 0), 5: (0, 0)}), field) == []


def test_a_fight_is_placed_where_the_defender_stood(field):
    r = make_round([(10, "damage", 0, 5, "vandal")], {0: (4000, 0), 5: (100, 0)})
    (clue,) = all_clues(r, field, alive_by_row(r))
    assert (clue.kind, clue.at, clue.region) == ("fight", (100.0, 0.0), "A")


def test_attackers_hurting_each_other_tell_the_defence_nothing(field):
    assert kinds(make_round([(10, "damage", 0, 1, "vandal")], {0: (500, 0), 1: (500, 0), 5: (0, 0)}), field) == []


def test_every_bullet_of_one_fight_counts_once_every_two_seconds(field):
    shots = [(10 + i * 0.1, "damage", 0, 5, "vandal") for i in range(15)] + [(12.1, "damage", 0, 5, "vandal")]
    assert len(kinds(make_round(shots, {0: (900, 0), 5: (0, 0)}), field)) == 2


@pytest.mark.parametrize(("speed", "heard"), [(3.6, False), (4.3, False), (5.4, True), (6.75, True), (9.0, False)])
def test_running_is_heard_and_walking_or_dashing_is_not(field, speed, heard):
    r = make_round([(10, "cast", 6, -1, "x"), (12, "cast", 6, -1, "x")], {0: (0, 0), 5: (500, 0)}, {1: {0: (speed * 200, 0)}})
    assert bool(list(steps(r, field, alive_by_row(r)))) == heard


def test_running_out_of_earshot_is_not_heard(field):
    r = make_round([(10, "cast", 6, -1, "x"), (12, "cast", 6, -1, "x")], {0: (0, 0), 5: (6000, 0)}, {1: {0: (1100, 0)}})
    assert list(steps(r, field, alive_by_row(r))) == []


def test_a_revived_player_is_alive_again():
    r = make_round([(5, "kill", 0, 6, ""), (8, "revive", 7, 6, ""), (9, "selfkill", 0, -1, ""), (11, "selfrevive", 0, -1, "")], {})
    assert alive_by_row(r)[:, [0, 6]].tolist() == [[True, False], [True, True], [False, True], [True, True]]


@pytest.mark.parametrize(("there", "site"), [(3, "B"), (2, None)])
def test_a_hit_is_three_living_attackers_at_one_site(field, there, site):
    r = make_round([(20, "cast", 0, -1, "x")], {p: ((6000, 0) if p < there else (3000, 0)) for p in range(5)})
    hit = find_hit(r, field, alive_by_row(r))
    assert (hit and hit.site) == site


def test_dead_attackers_do_not_make_a_hit(field):
    r = make_round([(19, "kill", 5, 0, ""), (20, "cast", 1, -1, "x")], {0: (6000, 0), 1: (6000, 0), 2: (6000, 0), 5: (0, 0)})
    hit = find_hit(r, field, alive_by_row(r))
    assert hit is None


def test_every_ability_has_one_known_type():
    assert set(TYPE_OF.values()) == set(TYPES)
    assert ability_type("dark-cover") == "smoke"
    assert ability_type("something-new") == "boost"
