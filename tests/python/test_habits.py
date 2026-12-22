"""The opponent-history test: only earlier days count, and small histories lean on the league."""

from __future__ import annotations

from collections import Counter
from types import SimpleNamespace

import numpy as np
import pytest

from pipeline.habits import carries, favourite, habit, interval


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
