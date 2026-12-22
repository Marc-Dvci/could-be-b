"""Whether a set-up comes back: earlier days name the spot, one later match is counted."""

from __future__ import annotations

from dataclasses import replace

import pytest

from pipeline.repeats import (
    Choice,
    Defence,
    attacked,
    attackers_won,
    attacks,
    cases,
    choice_cases,
    differs,
    favourite,
    group,
    guarded,
    holders,
    kept,
    operator_spots,
    same_site,
    share,
    usual,
)

WIRE = ("cypher", "trapwire")


def defences(team: str, day: str, spots: list[str | None], operator: str = "") -> list[Defence]:
    """One round for each spot, all in one match on one map. ``None`` is a round without a trapwire."""
    agents, seats = frozenset({"cypher"}), frozenset({("ann", "jett"), ("bob", "chamber")})
    return [
        Defence(day, f"{team}-{day}", team, "haven", agents, frozenset({(*WIRE, s)} if s else set()), seats, frozenset({operator} - {""}))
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


def armed(team: str, day: str, given: str, rounds: int, seats: str = "ann jett, bob chamber") -> list[Defence]:
    """Rounds of one match in which the players of ``given`` had an Operator, one round after the other."""
    five = frozenset((who, agent) for who, agent in (seat.split() for seat in seats.split(", ")))
    return [
        Defence(day, f"{team}-{day}", team, "haven", frozenset(), frozenset(), five, frozenset({who} - {"nobody"}))
        for who in given.split()
        for _ in range(rounds)
    ]


def test_the_agent_other_teams_give_the_operator_to_is_set_against_the_player_who_had_it():
    """Elsewhere it goes to Chamber. Ours went to Ann until Bob took Chamber: the agent names Bob, the past names Ann."""
    rounds = [
        *armed("Others", "2026-02-01", "eve", 30, "dan jett, eve chamber"),
        *armed("Us", "2026-04-01", "ann", 10, "ann jett, bob omen"),
        *armed("Us", "2026-06-01", "bob", 3),
        *armed("Us", "2026-06-01", "ann", 1),
        *armed("Us", "2026-06-01", "nobody", 9),
    ]
    assert holders(rounds) == [("Us", 0.75, 0.25)]


def test_who_holds_the_operator_is_guessed_from_earlier_days_and_other_teams_only():
    """Without a round of the other teams before that day no agent is ahead, and the first player by name is the guess."""
    ours = [*armed("Us", "2026-04-01", "bob", 10), *armed("Us", "2026-06-01", "bob", 3)]
    late = armed("Others", "2026-06-01", "eve", 30, "dan jett, eve chamber")
    assert holders([*ours, *late]) == [("Us", 0, 1)]


@pytest.mark.parametrize(("before", "now"), [(9, 3), (10, 2)], ids=["too few earlier rounds", "too few in the match"])
def test_a_holder_needs_enough_rounds_with_an_operator(before: int, now: int):
    assert holders([*armed("Us", "2026-04-01", "ann", before), *armed("Us", "2026-06-01", "ann", now)]) == []


def test_the_interval_holds_the_average_and_resamples_teams():
    rounds = [*league()]
    for i, again in enumerate([8, 6, 4, 2]):
        rounds += defences(f"T{i}", "2026-04-01", ["C Site"] * 10)
        rounds += defences(f"T{i}", "2026-06-01", ["C Site"] * again + [None] * (8 - again))
    found = [c for c in cases(rounds) if c.team.startswith("T")]
    own = group(differs(found))
    mean, low, high = own["gain"]
    assert (own["cases"], own["teams"], own["again"]) == (4, 4, 0.625)
    assert low < mean < high


def choices(team: str, day: str, sites: str) -> list[Choice]:
    """One attack for each letter, all in one match on one map."""
    return [Choice(day, f"{team}-{day}", team, "haven", s) for s in sites]


def test_a_favourite_site_is_counted_in_the_next_match_beside_the_leagues():
    played = [*choices("Others", "2026-02-01", "A" * 30), *choices("Us", "2026-04-01", "CCCCCCCCAA"), *choices("Us", "2026-06-01", "CAAB")]
    (case,) = [c for c in choice_cases(played, "attack") if c.team == "Us"]
    assert (case.before, case.again, case.league, case.own) == (0.8, 0.25, 0.5, True)


@pytest.mark.parametrize(
    ("before", "now", "others"),
    [(9, 4, 30), (10, 3, 30), (10, 4, 29)],
    ids=["too few earlier attacks", "too few attacks in the match", "too few attacks of the league"],
)
def test_a_choice_needs_enough_rounds_on_every_side(before: int, now: int, others: int):
    played = [
        *choices("Others", "2026-02-01", "A" * others),
        *choices("Us", "2026-04-01", "C" * before),
        *choices("Us", "2026-06-01", "C" * now),
    ]
    assert [c for c in choice_cases(played, "attack") if c.team == "Us"] == []


def test_matches_of_the_same_day_and_matches_before_the_split_are_no_cases():
    earlier = [*choices("Others", "2026-02-01", "A" * 30), *choices("Us", "2026-03-01", "C" * 10), *choices("Us", "2026-04-01", "C" * 10)]
    assert choice_cases(earlier, "attack") == []
    first = [*choices("Others", "2026-02-01", "A" * 30), *choices("Us", "2026-06-01", "C" * 10)]
    second = [Choice(c.day, "second", c.team, c.map, c.where) for c in first if c.team == "Us"]
    assert choice_cases([*first, *second], "attack") == []


def test_a_tie_between_sites_goes_to_the_first_letter():
    assert usual(choices("Us", "2026-04-01", "CCAAB")) == "A"


def fought(team: str, day: str, near: str, hit: str | None, won: bool, held: tuple[str, ...] = ()) -> Defence:
    return Defence(
        day,
        f"{team}-{day}",
        team,
        "haven",
        frozenset(),
        frozenset(),
        near=frozenset(near),
        met=hit is not None and hit in near,
        sites=("A", "B"),
        attack="Them",
        hit=hit,
        won=won,
        held=held,
    )


def test_an_attack_belongs_to_the_attackers_and_a_round_without_one_to_nobody():
    rounds = [fought("Us", "2026-06-01", "A", "B", True, ("A Site", "Mid Top")), fought("Us", "2026-06-01", "", None, True)]
    assert attacks(rounds) == [Choice("2026-06-01", "Us-2026-06-01", "Them", "haven", "B")]
    assert [c.where for c in operator_spots(rounds)] == ["A Site", "Mid Top"]


def test_attackers_are_counted_by_what_stood_near_the_site_they_hit():
    rounds = [
        fought("Us", "2026-06-01", near, hit, won)
        for near, hit, won in (("A", "A", True), ("A", "B", False), ("A", "B", True), ("AB", "B", False), ("A", None, True))
    ]
    assert attackers_won(rounds) == {"open": [1, 2], "set up": [1, 2]}


def test_the_difference_on_one_site_does_not_mix_sites_that_are_easy_with_sites_that_are_set_up():
    """A is always lost and B always held, set up or not: over all rounds the open sites look better, on each site they are not."""
    rounds = [
        fought("Us", "2026-06-01", near, site, site == "B")
        for site, near, n in (("A", "", 30), ("A", "A", 10), ("B", "", 10), ("B", "B", 30))
        for _ in range(n)
    ]
    won = attackers_won(rounds)
    assert (won["open"], won["set up"]) == ([30, 40], [10, 40])
    assert same_site(rounds) == 0


def season(shares: dict[str, tuple[int, int]], hit: bool) -> list[Defence]:
    """Twenty rounds of each team before the split and twenty after, the given number of them with a set-up near A, or held after a hit on A."""
    return [
        fought(team, day, "" if hit or i >= n else "A", "A" if hit else None, i < n)
        for team, both in shares.items()
        for day, n in zip(("2026-02-01", "2026-06-01"), both, strict=True)
        for i in range(20)
    ]


def test_a_share_that_stays_above_or_below_the_league_lasts():
    found = guarded(season({"T0": (2, 3), "T1": (8, 9), "T2": (14, 13), "T3": (19, 18)}, hit=False))
    assert (found["pairs"], found["teams"]) == (8, 4)  # each team on A and on B
    assert found["r"] > 0.9


def test_a_change_of_the_whole_league_is_no_change_of_a_team():
    """Everybody sets A up twice as often from May on: against the others of the same months, each team stays where it was."""
    found = guarded([r for r in season({"T0": (2, 4), "T1": (4, 8), "T2": (6, 12), "T3": (8, 16)}, hit=False)])
    assert found["r"] > 0.95


def test_a_share_that_turns_round_does_not_last():
    found = kept(season({"T0": (2, 18), "T1": (8, 12), "T2": (13, 7), "T3": (18, 2)}, hit=True))
    assert (found["pairs"], found["teams"]) == (4, 4)
    assert found["r"] < -0.9
    assert found["from"] <= found["r"] <= found["to"]


def test_a_site_a_team_attacks_more_than_others_in_both_halves_lasts():
    """The mirror of the set-ups: the same sites, seen from the attack."""

    def hits(lean: dict[str, tuple[int, int]]) -> list[Defence]:
        return [
            replace(fought("Us", day, "", "A" if i < n else "B", False), attack=team)
            for team, both in lean.items()
            for day, n in zip(("2026-02-01", "2026-06-01"), both, strict=True)
            for i in range(20)
        ]

    steady, turned = (
        attacked(hits({"T0": (2, 3), "T1": (8, 9), "T2": (14, 13)})),
        attacked(hits({"T0": (2, 18), "T1": (10, 10), "T2": (18, 2)})),
    )
    assert (steady["pairs"], steady["teams"]) == (6, 3)
    assert steady["r"] > 0.9
    assert turned["r"] < -0.9
