"""Whether a set-up comes back: earlier days name the spot, one later match is counted."""

from __future__ import annotations

import pytest

from pipeline.repeats import Defence, carriers, cases, favourite, figures, share

WIRE = ("cypher", "trapwire")


def defences(team: str, day: str, spots: list[str | None], operator: str = "") -> list[Defence]:
    """One round for each spot, all in one match on one map. ``None`` is a round without a trapwire."""
    agents, players = frozenset({"cypher"}), frozenset({"ann", "bob"})
    return [
        Defence(day, f"{team}-{day}", team, "haven", agents, frozenset({(*WIRE, s)} if s else set()), players, frozenset({operator} - {""}))
        for s in spots
    ]


def league(spot: str = "A Site") -> list[Defence]:
    return defences("Others", "2026-02-01", [spot] * 30)


def test_a_spot_of_their_own_is_counted_in_the_next_match_beside_the_leagues():
    rounds = [
        *league(),
        *defences("Us", "2026-04-01", ["C Site"] * 8 + ["A Site"] * 2),
        *defences("Us", "2026-06-01", ["C Site"] * 6 + ["A Site"] * 1 + [None] * 1),
    ]
    (case,) = [c for c in cases(rounds) if c.team == "Us"]
    assert (case.before, case.again, case.league, case.own) == (0.8, 0.75, 0.125, True)


def test_the_match_that_is_counted_never_names_the_spot():
    rounds = [*league(), *defences("Us", "2026-04-01", ["C Site"] * 10), *defences("Us", "2026-06-01", ["B Site"] * 20)]
    (case,) = [c for c in cases(rounds) if c.team == "Us"]
    assert case.again == 0


def test_two_matches_on_one_day_do_not_know_each_other():
    rounds = [*league(), *defences("Us", "2026-06-01", ["C Site"] * 10)]
    other = [Defence(r.day, "second", r.team, r.map, r.agents, r.placed) for r in rounds if r.team == "Us"]
    assert [c for c in cases([*rounds, *other]) if c.team == "Us"] == []


@pytest.mark.parametrize(
    ("before", "now", "others"),
    [(9, 8, 30), (10, 7, 30), (10, 8, 29)],
    ids=["too few earlier rounds", "too few rounds in the match", "too few rounds of the league"],
)
def test_a_case_needs_enough_rounds_on_every_side(before, now, others):
    rounds = [
        *defences("Others", "2026-02-01", ["A Site"] * others),
        *defences("Us", "2026-04-01", ["C Site"] * before),
        *defences("Us", "2026-06-01", ["C Site"] * now),
    ]
    assert [c for c in cases(rounds) if c.team == "Us"] == []


def test_a_tie_between_spots_goes_to_the_first_name():
    assert favourite(defences("Us", "2026-04-01", ["C Site", "A Site"]), WIRE) == "A Site"
    assert favourite(defences("Us", "2026-04-01", [None]), WIRE) is None


def test_a_share_counts_rounds_without_the_set_up_too():
    assert share(defences("Us", "2026-04-01", ["C Site", None, None, None]), WIRE, "C Site") == 0.25


def test_the_usual_operator_player_is_counted_over_the_rounds_with_one():
    rounds = [
        *defences("Us", "2026-04-01", [None] * 10, "ann"),
        *defences("Us", "2026-06-01", [None] * 3, "ann"),
        *[
            Defence(r.day, "Us-2026-06-01", r.team, r.map, r.agents, r.placed, r.players, frozenset({"bob"}))
            for r in defences("Us", "2026-06-01", [None])
        ],
        *[Defence(r.day, "Us-2026-06-01", r.team, r.map, r.agents, r.placed, r.players) for r in defences("Us", "2026-06-01", [None] * 5)],
    ]
    assert carriers(rounds) == [("Us", 0.75)]


def test_the_interval_holds_the_average_and_resamples_teams():
    rounds = [*league()]
    for i, again in enumerate([8, 6, 4, 2]):
        rounds += defences(f"T{i}", "2026-04-01", ["C Site"] * 10)
        rounds += defences(f"T{i}", "2026-06-01", ["C Site"] * again + [None] * (8 - again))
    found = [c for c in cases(rounds) if c.team.startswith("T")]
    own = figures(found, [("T0", 1.0), ("T1", 0.5)])["own"]
    mean, low, high = own["gain"]
    assert (own["cases"], own["teams"], own["again"]) == (4, 4, 0.625)
    assert low < mean < high
