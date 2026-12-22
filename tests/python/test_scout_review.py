"""Independent, small-round checks of the Scout totals."""

from __future__ import annotations

from collections import Counter
from unittest.mock import patch

import numpy as np
import pytest
from hypothesis import example, given, seed, settings
from hypothesis import strategies as st

from pipeline.clues import alive_by_row
from pipeline.read import N_FEATURES, Read
from pipeline.scout import Team, attack, defend, listed, spread, team_file
from tests.python.conftest import make_round


@pytest.fixture(scope="session")
def scout_distances(ground):
    return spread(ground, (0.0, 0.0))


attack_round = st.tuples(st.sampled_from([None, "A", "B"]), st.booleans(), st.booleans())


@seed(1729)
@settings(max_examples=40, deadline=None, database=None)
@example(specs=[(None, False, False), ("A", True, True), ("B", True, False)])
@given(specs=st.lists(attack_round, max_size=6))
def test_attack_totals_match_round_by_round_count(specs, field, ground):
    team = Team()
    for site, first_op, second_op in specs:
        x = {None: 3000, "A": 0, "B": 6000}[site]
        r = make_round([(21.0, "plant", 9, -1, "")], {i: (x, 0) for i in range(3)})
        if first_op:
            r.players[0].weapon = "operator"
        if second_op:
            r.players[1].weapon = "operator"
        attack(team, r, field, ground, alive_by_row(r), Read(np.zeros(N_FEATURES), {}))

    hits = Counter(site for site, _, _ in specs if site is not None)
    carriers = Counter()
    for _, first_op, second_op in specs:
        if first_op:
            carriers[("p0", "Sova")] += 1
        if second_op:
            carriers[("p1", "Sova")] += 1
    assert team.attacks == len(specs)
    assert team.hits == hits
    assert team.carried_rounds == sum(first or second for _, first, second in specs)
    assert team.carried == carriers
    assert team.clear == 0
    assert not team.casts


# map, setup place, setup time, repeated casts, Operator, known positions, death at 5s
defence_round = st.tuples(
    st.sampled_from(["field", "other"]),
    st.sampled_from([0, 6000]),
    st.sampled_from([19.9, 20.0, 20.1]),
    st.integers(min_value=0, max_value=3),
    st.booleans(),
    st.booleans(),
    st.booleans(),
    st.booleans(),
)


@seed(2718)
@settings(max_examples=40, deadline=None, database=None)
@example(specs=[("field", 0, 20.0, 2, True, True, True, True), ("other", 6000, 19.9, 3, False, False, True, False)])
@example(specs=[("field", 0, 19.9, 2, False, True, True, False)] * 2 + [("field", 0, 19.9, 0, False, False, True, False)])
@given(specs=st.lists(defence_round, max_size=6))
def test_defence_totals_and_map_files_match_round_by_round_count(specs, field, ground, scout_distances):
    teams = {key: Team() for key in ("field", "other")}
    expected = {key: {"rounds": 0, "ops": 0, "held": [0, 0], "played": Counter(), "placed": Counter()} for key in teams}

    for key, x, at, copies, operator, known, setup_known, dead in specs:
        moments = [(0.0, "cast", 9, -1, "flash")]
        if dead:
            moments.append((5.0, "kill", 0, 6, "vandal"))
        moments.extend((at, "cast", 5, -1, "trapwire") for _ in range(copies))
        moments.append((30.0, "cast", 9, -1, "flash"))
        spots = ({5: (x, 0)} if setup_known else {}) | ({6: (x, 0)} if known else {})
        r = make_round(moments, spots)
        agent = "Sova" if known else "Raze"
        for player in r.players[5:]:
            player.agent = agent.lower()
        if operator:
            r.players[6].weapon = "operator"
        defend(teams[key], r, field, ground, alive_by_row(r), scout_distances)

        want = expected[key]
        want["rounds"] += 1
        want["ops"] += int(operator)
        want["played"][agent] += 1
        if copies and at < 20 and setup_known:
            want["placed"][(agent, "A Site" if x == 0 else "B Site")] += 1
        if operator and known:
            want["held"][0] += 1
            want["held"][1] += int(not dead)

    with (
        patch("pipeline.scout.maps", return_value={"field": field, "other": field}),
        patch("pipeline.scout.ground_of", return_value=ground),
    ):
        body = team_file("Them", teams)

    assert body["defence"]["rounds"] == len(specs)
    assert body["defence"]["operator"][0] == sum(w["ops"] for w in expected.values())
    assert body["defence"]["ahead"] == [[0, sum(w["held"][i] for w in expected.values())] for i in range(2)]
    assert list(body["maps"]) == sorted(teams, key=lambda k: (-expected[k]["rounds"], k))
    for key, want in expected.items():
        team, data = teams[key], body["maps"][key]
        assert data["hits"] == {}
        assert data["defences"] == want["rounds"]
        assert data["operator"][0] == want["ops"]
        assert [sum(h.rounds for h in window.values()) for window in team.spots] == want["held"]
        assert team.played == want["played"]
        assert {(key[0], key[-1]): habit.rounds for key, habit in team.placed.items()} == want["placed"]
        ordered = sorted(((key, n) for key, n in want["placed"].items() if n >= 2), key=lambda x: (-x[1], x[0]))
        assert [((key[0], key[-1]), habit.rounds) for key, habit in listed(team.placed)] == ordered
        assert [(row[0], row[3], row[6], row[7]) for row in data["placed"]] == [
            (agent, where, count, want["played"][agent]) for (agent, where), count in ordered
        ]
