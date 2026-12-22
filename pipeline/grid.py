"""Read GRID VALORANT feeds into compact rounds.

One series file is a compressed stream of events. Every event carries the position of all ten players, so a round
becomes a list of moments (what happened, who did it) plus an array of positions with one row per moment.
Rounds are cached in ``.cache/rounds`` and never committed: the data licence forbids redistribution.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import io
import os
import pickle
import re
import time
from collections.abc import Iterator
from concurrent.futures import ProcessPoolExecutor, as_completed
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "rounds"
DATA_DIR = Path(os.environ.get("STL_DATA_DIR", ROOT.parent.parent / "stl-grid-starter"))

NO_POSITION = -32768
OFF_MAP = 32000  # the game parks some players far outside the map
KINDS = {
    "player-used-ability": "cast",
    "player-damaged-player": "damage",
    "player-killed-player": "kill",
    "player-selfkilled-player": "selfkill",
    "player-revived-player": "revive",
    "player-selfrevived-player": "selfrevive",
    "player-completed-plantBomb": "plant",
    "player-completed-defuseBomb": "defuse",
    "player-completed-captureUltimateOrb": "orb",
    "player-pickedUp-item": "pickup",
    "player-dropped-item": "drop",
}
MARKERS = {"game-started-round", "round-ended-freezetime", "team-won-round"}


@dataclass(slots=True)
class Player:
    """One player in one round. Attackers hold slots 0 to 4, defenders 5 to 9."""

    id: str
    name: str
    agent: str
    team: str
    attacker: bool
    weapon: str
    loadout: int


@dataclass(slots=True)
class Moment:
    """Something that happened, in seconds after the barriers dropped (negative during the buy phase)."""

    t: float
    kind: str
    actor: int
    target: int
    what: str


@dataclass(slots=True)
class Round:
    series: str
    date: str
    event: str
    game: str
    number: int
    map: str
    attack: str
    defence: str
    attack_id: str
    defence_id: str
    players: list[Player]
    moments: list[Moment]
    positions: np.ndarray
    attack_won: bool
    score: tuple[int, int] = (0, 0)
    extra: dict[str, Any] = field(default_factory=dict)

    @property
    def key(self) -> str:
        return f"{self.series}-{self.game[:8]}-{self.number}"


def parse_time(stamp: str) -> float:
    return datetime.fromisoformat(stamp.replace("Z", "+00:00")).timestamp()


RIFLES_FIRST = (
    "operator", "odin", "vandal", "phantom", "guardian", "outlaw", "marshal", "ares", "bulldog", "spectre", "stinger",
    "judge", "bucky", "sheriff", "ghost", "frenzy", "shorty", "bandit", "classic",
)  # fmt: skip


def best_weapon(items: list[str]) -> str:
    """The weapon a player fights with: the first match, strongest first."""
    owned = set(items)
    return next((w for w in RIFLES_FIRST if w in owned), "classic")


def _source(event: dict[str, Any], kind: str) -> str:
    """The weapon or ability behind a hit or a kill."""
    delta = event["actor"].get("stateDelta") or {}
    part = delta.get("round") or delta.get("game") or {}
    if kind == "kill":
        return str(next(iter(part.get("weaponKills") or {}), ""))
    sources = part.get("damageDealtSources") or []
    return str(sources[0]["source"]["name"]) if sources else ""


def _roster(game: dict[str, Any]) -> list[Player] | None:
    players = []
    for team in game["teams"]:
        for p in team["players"]:
            items = [i["id"] for i in (p.get("inventory") or {}).get("items", [])]
            agent = (p.get("character") or {}).get("name") or ""
            players.append(
                Player(p["id"], p.get("name") or "", agent, team["id"], team.get("side") == "attacker",
                       best_weapon(items), p.get("loadoutValue") or 0)
            )  # fmt: skip
    players.sort(key=lambda player: not player.attacker)
    ok = len(players) == 10 and all(p.attacker for p in players[:5]) and not any(p.attacker for p in players[5:])
    return players if ok else None


def _positions(game: dict[str, Any], slot_by_id: dict[str, int]) -> np.ndarray:
    row = np.full((10, 2), NO_POSITION, dtype=np.int16)
    for team in game.get("teams") or []:
        for p in (team or {}).get("players") or []:
            at, slot = p.get("position"), slot_by_id.get(p["id"])
            if not at or slot is None:
                continue
            x, y = float(at["x"]), float(at["y"])
            if abs(x) < OFF_MAP and abs(y) < OFF_MAP:
                row[slot] = (round(x), round(y))
    return row


class _Open:
    """A round being read."""

    def __init__(self) -> None:
        self.live: float | None = None
        self.head: dict[str, Any] = {}
        self.players: list[Player] | None = None
        self.raw: list[tuple[float, str, str, str, str, dict[str, Any]]] = []
        self.winner: str | None = None


def read_series(path: Path, row: dict[str, str]) -> list[Round]:
    """Every complete round of one series, abandoned maps left out."""
    import orjson
    import zstandard

    rounds: list[Round] = []
    current: _Open | None = None
    cancelled: set[str] = set()

    def close(o: _Open | None) -> None:
        if o is None or o.live is None or o.players is None or o.winner is None:
            return
        slot_by_id = {p.id: i for i, p in enumerate(o.players)}
        moments, rows = [], []
        for event_time, event_kind, actor, target_id, source, game_state in o.raw:
            if actor not in slot_by_id:
                continue
            moments.append(Moment(round(event_time - o.live, 2), event_kind, slot_by_id[actor], slot_by_id.get(target_id, -1), source))
            rows.append(_positions(game_state, slot_by_id))
        if not moments:
            return
        attack, defence = o.players[0].team, o.players[5].team
        names, scores = o.head["names"], o.head["scores"]
        rounds.append(
            Round(row["series_id"], row["scheduled_start"], row["event"], o.head["game"], o.head["number"], o.head["map"],
                  names[attack], names[defence], attack, defence, o.players, moments, np.stack(rows), o.winner == attack,
                  (scores[attack], scores[defence]))
        )  # fmt: skip

    with zstandard.open(path, "rb") as raw, io.BufferedReader(raw, 1 << 20) as lines:
        for line in lines:
            envelope = orjson.loads(line)
            stamp: float | None = None  # read once, and only when an event of the line matters
            for event in envelope["events"]:
                name = event["type"]
                if name == "series-!started-game":
                    cancelled.add(event["target"]["id"])
                    continue
                kind = KINDS.get(name)
                if kind is None and name not in MARKERS:
                    continue
                if stamp is None:
                    stamp = parse_time(envelope["occurredAt"])
                at: float = stamp
                if name == "game-started-round":
                    close(current)
                    current = _Open()
                    continue
                games: list[dict[str, Any]] = (event.get("seriesState") or {}).get("games") or []
                if current is None or not games:
                    continue
                game = games[-1]
                if name == "round-ended-freezetime":
                    if event["includesFullState"]:
                        current.live = at
                        current.players = _roster(game)
                        current.head = {
                            "game": game["id"], "map": (game.get("map") or {}).get("name") or "",
                            "number": len(game.get("segments") or []),
                            "names": {t["id"]: t["name"] for t in game["teams"]},
                            "scores": {t["id"]: t.get("score") or 0 for t in game["teams"]},
                        }  # fmt: skip
                elif name == "team-won-round":
                    current.winner = event["actor"]["id"]
                elif kind in ("pickup", "drop"):
                    if event["target"]["id"] == "spike":
                        current.raw.append((at, kind, event["actor"]["id"], "", "spike", game))
                elif kind is not None:
                    target = (event.get("target") or {}).get("id") or ""
                    what = target if kind == "cast" else _source(event, kind) if kind in ("kill", "damage") else ""
                    current.raw.append((at, kind, event["actor"]["id"], target, what, game))
    close(current)
    return [r for r in rounds if r.game not in cancelled]


def _cache_one(row: dict[str, str]) -> tuple[str, int]:
    out = CACHE / f"{row['series_id']}.pkl.gz"
    if out.exists():
        return row["series_id"], 0
    rounds = read_series(DATA_DIR / row["file"], row)
    partial = out.with_suffix(".tmp")
    with gzip.open(partial, "wb", compresslevel=3) as f:
        pickle.dump(rounds, f, protocol=5)
    partial.replace(out)
    return row["series_id"], len(rounds)


def index(since: str = "", until: str = "9") -> list[dict[str, str]]:
    with open(DATA_DIR / "val" / "series.csv", encoding="utf-8", newline="") as f:
        return [r for r in csv.DictReader(f) if since <= r["scheduled_start"] < until]


def short_name(team: str) -> str:
    """A team name without the "(1)" or "(2)" the feed adds to some of them."""
    return re.sub(r" \(\d+\)$", "", team)


def load(since: str = "", until: str = "9") -> Iterator[Round]:
    """Cached rounds in date order."""
    for row in sorted(index(since, until), key=lambda r: (r["scheduled_start"], r["series_id"])):
        path = CACHE / f"{row['series_id']}.pkl.gz"
        if path.exists():
            with gzip.open(path, "rb") as f:
                yield from pickle.load(f)


def main() -> None:
    parser = argparse.ArgumentParser(description="Cache GRID VALORANT rounds")
    parser.add_argument("--since", default="")
    parser.add_argument("--until", default="9")
    parser.add_argument("--workers", type=int, default=8)
    args = parser.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    rows = index(args.since, args.until)
    rows.sort(key=lambda r: -(DATA_DIR / r["file"]).stat().st_size)
    start, total, failed = time.perf_counter(), 0, []
    with ProcessPoolExecutor(args.workers) as pool:
        jobs = {pool.submit(_cache_one, r): r["series_id"] for r in rows}
        for job in as_completed(jobs):
            try:
                total += job.result()[1]
            except Exception as error:  # noqa: BLE001 - one unreadable feed must not stop the rest
                failed.append((jobs[job], repr(error)[:100]))
    print(f"{len(rows)} series, {total} rounds, {time.perf_counter() - start:.0f} s, {len(failed)} failed {failed[:4]}")


if __name__ == "__main__":
    # noinspection PyUnresolvedReferences
    from pipeline.grid import main as run  # so cached rounds carry the package name, not __main__

    run()
