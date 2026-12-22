"""The opponent-history test: only earlier days count, and small histories lean on the league."""

from __future__ import annotations

from collections import Counter
from types import SimpleNamespace

import numpy as np
import pytest

from pipeline.habits import buy, by_situation, carries, favourite, habit, half, held, interval, lead_of, on_arrival
from pipeline.presence import Presence


def hit(day: str, site: str, attack: str = "Them") -> dict:
    return {"date": f"{day}T18:00:00Z", "attack": attack, "site": site, "track": SimpleNamespace(map="field", sites=("A", "B"))}


LEAGUE = [hit(f"2026-02-{d:02d}", "A" if d % 4 else "B", "Others") for d in range(1, 21)]


@pytest.mark.parametrize(("own", "pull", "site"), [([], 20, "A"), (["B"] * 3, 20, "A"), (["B"] * 30, 20, "B"), (["B"], 0, "B")])
def test_a_short_history_leans_on_the_league_and_a_long_one_does_not(own, pull, site):
    assert favourite(own, Counter(A=15, B=5), ("A", "B"), pull) == site


def test_rounds_of_the_same_day_or_later_do_not_count():
    tested = hit("2026-06-10", "B")
    rows = [*LEAGUE, tested, *[hit("2026-06-10", "B")] * 40, *[hit("2026-07-01", "B")] * 40]
    assert habit(rows, [tested], 0).tolist() == [0]
    assert habit([*rows, *[hit("2026-06-09", "B")] * 3], [tested], 0).tolist() == [1]


def test_rounds_older_than_the_memory_do_not_count():
    tested = hit("2026-06-10", "B")
    assert habit([*LEAGUE * 8, *[hit("2025-06-10", "B")] * 40], [tested], 0).tolist() == [0]


def test_a_team_keeps_its_history_when_the_feed_numbers_its_name():
    tested = hit("2026-06-10", "B", "Them (2)")
    assert habit([*LEAGUE, *[hit("2026-06-01", "B")] * 3], [tested], 0).tolist() == [1]


def test_the_interval_treats_a_series_as_one_unit():
    value = np.repeat([0.0, 1.0] * 10, 50)
    low, high = interval(value, np.repeat(np.arange(20), 50))
    assert high - low > 0.35  # 20 series, not 1,000 independent rounds


def season(team: str, before: list[int], after: list[int]) -> list[tuple[dict, int]]:
    return [({"date": day, "attack": team}, v) for day, side in (("2026-02-01", before), ("2026-06-01", after)) for v in side]


def test_a_trait_that_lasts_carries_over_and_thin_teams_do_not_count():
    played = [
        *season("A", [0, 0, 0, 1], [0, 0, 0, 1]),
        *season("B", [0, 0, 1, 1], [0, 1, 0, 1]),
        *season("C", [1, 1, 1, 0], [1, 0, 1, 1]),
        *season("D", [1], [0]),
    ]
    r, teams = carries([row for row, _ in played], np.array([v for _, v in played]), least=4)
    assert (round(r, 6), teams) == (1.0, 3)


def test_teams_that_are_all_alike_have_no_correlation():
    played = [x for team in "ABC" for x in season(team, [1] * 8 + [0] * 32, [0] * 32 + [1] * 8)]
    r, teams = carries([row for row, _ in played], np.array([v for _, v in played]))
    assert np.isnan(r) and teams == 3


@pytest.mark.parametrize(
    ("number", "money", "name"),
    [
        (1, 4000, "pistol round"),
        (13, 25000, "pistol round"),
        (2, 9999, "eco"),
        (2, 10000, "half buy"),
        (3, 19999, "half buy"),
        (3, 20000, "full buy"),
    ],
)
def test_a_round_is_named_by_what_the_team_could_buy(number: int, money: int, name: str):
    assert buy({"round": number, "money": money}) == name


def test_a_round_is_named_by_its_half_and_by_the_score():
    assert [half({"round": n}) for n in (1, 12, 13, 24, 25)] == ["first half", "first half", "second half", "second half", "extra rounds"]
    assert [lead_of({"score": s}) for s in ((3, 2), (2, 3), (0, 0))] == ["ahead", "behind", "level"]


def test_a_situation_compares_the_opponent_with_its_own_rounds_of_that_kind():
    """They hit B on ecos and A on full buys: without the situation their favourite is A."""
    poor, rich = {"round": 5, "money": 5000, "score": (0, 0)}, {"round": 5, "money": 25000, "score": (0, 0)}
    rows = [hit("2026-06-01", "B") | poor] * 6 + [hit("2026-06-01", "A") | rich] * 9 + [r | rich for r in LEAGUE]
    tested = [hit("2026-06-10", "B") | poor]
    assert habit(rows, tested, 0).tolist() == [0]
    assert habit(rows, tested, 0, buy).tolist() == [1]
    assert habit(rows, tested, 5, buy, own=False).tolist() == [0]


def test_a_kind_of_round_with_few_attacks_is_left_out():
    late = [
        hit("2026-06-10", "A") | {"round": 5, "money": m, "score": (1, 0), "series": str(i % 9)}
        for i, m in enumerate([25000] * 120 + [5000] * 99)
    ]
    found = by_situation([*(r | {"round": 5, "money": 25000, "score": (1, 0)} for r in LEAGUE), *late], late, 20)
    assert [(x["name"], x["hits"]) for x in found] == [("full buy", 120), ("first half", 219), ("ahead", 219)]


def arrival(on: int, held_it: bool, living: int = 5, full: bool = True) -> dict:
    return {"full": full, "held": held_it, "defenders": {0: Presence(on, on, living)}}


def test_rounds_held_are_counted_by_players_on_the_site_all_ten_alive():
    rows = [
        arrival(0, False),
        arrival(0, True),
        arrival(3, True),
        arrival(5, False),
        arrival(1, True, full=False),
        arrival(1, True, living=4),
        {"full": True, "held": True, "defenders": {}},
    ]
    assert held(rows) == {"0": [1, 2], "3": [1, 2]}
    assert on_arrival(rows[:3]) == 0.2
