"""Reading a feed: a short made-up series in the documented format."""

from __future__ import annotations

import json

import numpy as np
import pytest
import zstandard

from pipeline.geometry import maps
from pipeline.grid import NO_POSITION, best_weapon, read_series

ROW = {"series_id": "1", "scheduled_start": "2026-08-01T18:00:00Z", "event": "Event"}


def game(at: dict[str, tuple[float, float]] | None = None) -> dict:
    teams = []
    for team, side in (("d", "defender"), ("a", "attacker")):
        players = []
        for i in range(5):
            x, y = (at or {}).get(f"{team}{i}", (100.0 * i, 0.0))
            players.append({"id": f"{team}{i}", "name": f"{team}{i}", "character": {"name": "sova"}, "position": {"x": x, "y": y},
                            "inventory": {"items": [{"id": "vandal"}, {"id": "ghost"}]}, "loadoutValue": 3900})  # fmt: skip
        teams.append({"id": team, "name": team.upper(), "side": side, "score": 2, "players": players})
    return {"id": "game-one", "map": {"name": "split"}, "segments": [{}, {}], "teams": teams}


def event(kind: str, state: dict | None = None, full: bool = False, **more: object) -> dict:
    return {"type": kind, "includesFullState": full, "seriesState": {"games": [state or game()]}, **more}


def feed(tmp_path, *steps: tuple[str, list[dict]]):
    path = tmp_path / "feed.jsonl.zst"
    lines = "\n".join(json.dumps({"occurredAt": at, "events": events}) for at, events in steps)
    with open(path, "wb") as f, zstandard.ZstdCompressor().stream_writer(f) as z:
        z.write(lines.encode())
    return path


START = [
    ("2026-08-01T18:00:00.000Z", [event("game-started-round")]),
    ("2026-08-01T18:00:30.000Z", [event("round-ended-freezetime", full=True)]),
]
CAST = event("player-used-ability", game({"a0": (750.4, -20.6), "d1": (-50000, 0)}), actor={"id": "a0"}, target={"id": "recon-bolt"})
KILL = event("player-killed-player", actor={"id": "a1", "stateDelta": {"round": {"weaponKills": {"vandal": 1}}}}, target={"id": "d2"})
END = ("2026-08-01T18:01:30.000Z", [event("team-won-round", actor={"id": "d"}), event("game-started-round")])


def test_a_round_is_read_with_attackers_first_and_time_from_the_barriers(tmp_path):
    (r,) = read_series(feed(tmp_path, *START, ("2026-08-01T18:00:42.500Z", [CAST]), ("2026-08-01T18:00:50.000Z", [KILL]), END), ROW)
    assert [p.id for p in r.players] == ["a0", "a1", "a2", "a3", "a4", "d0", "d1", "d2", "d3", "d4"]
    assert [(m.t, m.kind, m.actor, m.target, m.what) for m in r.moments] == [
        (12.5, "cast", 0, -1, "recon-bolt"),
        (20.0, "kill", 1, 7, "vandal"),
    ]
    assert (r.attack, r.defence, r.attack_won, r.number, r.map) == ("A", "D", False, 2, "split")
    assert r.positions[0, 0].tolist() == [750, -21]


def test_a_player_parked_outside_the_map_has_no_position(tmp_path):
    (r,) = read_series(feed(tmp_path, *START, ("2026-08-01T18:00:42.500Z", [CAST]), END), ROW)
    assert r.positions[0, 6].tolist() == [NO_POSITION, NO_POSITION]


def test_a_round_nobody_won_is_left_out(tmp_path):
    assert (
        read_series(
            feed(tmp_path, *START, ("2026-08-01T18:00:42.500Z", [CAST]), ("2026-08-01T18:01:30.000Z", [event("game-started-round")])), ROW
        )
        == []
    )


def test_an_abandoned_map_is_left_out(tmp_path):
    undone = ("2026-08-01T18:02:00.000Z", [{"type": "series-!started-game", "target": {"id": "game-one"}}])
    assert read_series(feed(tmp_path, *START, ("2026-08-01T18:00:42.500Z", [CAST]), END, undone), ROW) == []


@pytest.mark.parametrize(("items", "weapon"), [(["ghost", "operator"], "operator"), (["sheriff", "classic"], "sheriff"), ([], "classic")])
def test_the_strongest_weapon_counts(items, weapon):
    assert best_weapon(items) == weapon


def test_every_site_centre_is_near_its_named_callout():
    for m in maps().values():
        for site, at in m.sites.items():
            named = next(c.at for c in m.callouts if c.region == site and c.name == "Site")
            assert np.hypot(at[0] - named[0], at[1] - named[1]) < 2200


def test_the_minimap_swaps_the_axes(field):
    assert field.to_minimap((1000.0, 2000.0)) == pytest.approx((0.7, 0.6))


def test_the_feed_is_closed_after_reading(tmp_path):
    path = feed(tmp_path, *START, END)
    read_series(path, ROW)
    path.unlink()
    assert not path.exists()
