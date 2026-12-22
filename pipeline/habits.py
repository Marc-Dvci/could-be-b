"""Does an opponent's past tell where the next attack goes, or how easy it will be to read?"""

from __future__ import annotations

import gzip
import json
import pickle
from collections import Counter, defaultdict
from collections.abc import Callable
from datetime import date
from pathlib import Path
from typing import Any

import numpy as np

from .grid import short_name
from .read import KINDS, Read
from .study import HITS, SPLIT, usual_sites
from .value import SURE

LEAD = 7
EARLY = 15
MEMORY = 240  # days of an opponent's earlier matches
PULLS = (0, 5, 10, 20, 40)  # how many league rounds the opponent's own are blended with
ECO, FULL_BUY = 10_000, 20_000  # credits of gear for the whole team
TEST_FILE = Path(__file__).parent / "data" / "test.json"


def day(r: dict[str, Any]) -> int:
    return date.fromisoformat(r["date"][:10]).toordinal()


def favourite(own: list[str], league: Counter[str], sites: tuple[str, ...], pull: float) -> str:
    """The site an opponent is most likely to choose, from their earlier rounds on the map and everybody's."""
    total = sum(league.values()) or 1
    return max(sites, key=lambda s: (own.count(s) + pull * league[s] / total, league[s]))


Situation = Callable[[dict[str, Any]], str]


def buy(r: dict[str, Any]) -> str:
    if r["round"] in (1, 13):
        return "pistol round"
    return "eco" if r["money"] < ECO else "half buy" if r["money"] < FULL_BUY else "full buy"


def half(r: dict[str, Any]) -> str:
    return "first half" if r["round"] <= 12 else "second half" if r["round"] <= 24 else "extra rounds"


def lead_of(r: dict[str, Any]) -> str:
    us, them = r["score"]
    return "ahead" if us > them else "behind" if us < them else "level"


def habit(
    rows: list[dict[str, Any]], tested: list[dict[str, Any]], pull: float, situation: Situation = lambda _: "", own: bool = True
) -> np.ndarray:
    """For each tested round, whether the opponent's favourite site on that map was the one they hit.

    Only matches from earlier days count, and only their rounds in the same ``situation``. Without ``own``, the guess is the site all
    teams hit most in that situation.
    """
    league: dict[tuple[str, str], Counter[str]] = defaultdict(Counter)
    past: dict[tuple[str, str, str], list[dict[str, Any]]] = defaultdict(list)
    for r in rows:
        if r["date"] < SPLIT:
            league[r["track"].map, situation(r)][r["site"]] += 1
        past[short_name(r["attack"]), r["track"].map, situation(r)].append(r)
    out = []
    for r in tested:
        before = past[short_name(r["attack"]), r["track"].map, situation(r)] if own else []
        theirs = [p["site"] for p in before if 0 < day(r) - day(p) <= MEMORY]
        out.append(favourite(theirs, league[r["track"].map, situation(r)], r["track"].sites, pull) == r["site"])
    return np.array(out, float)


def by_situation(rows: list[dict[str, Any]], tested: list[dict[str, Any]], pull: float) -> list[dict[str, Any]]:
    """The same test inside one kind of round at a time: the opponent's favourite site there, against everybody's."""
    out = []
    for situation in (buy, half, lead_of):
        own, usual = habit(rows, tested, pull, situation), habit(rows, tested, pull, situation, own=False)
        names = np.array([situation(r) for r in tested])
        series = np.array([r["series"] for r in tested])
        for name in sorted(set(names), key=lambda n: -int((names == n).sum())):
            here = names == name
            if here.sum() < 100:
                continue
            low, high = interval((own - usual)[here], series[here])
            out.append({"name": str(name), "hits": int(here.sum()), "own": round(float(np.mean(own[here])), 4), "usual": round(float(np.mean(usual[here])), 4),
                        "gain": [round(float(np.mean((own - usual)[here])), 4), round(low, 4), round(high, 4)]})  # fmt: skip
    return out


def interval(value: np.ndarray, series: np.ndarray, draws: int = 2000) -> tuple[float, float]:
    """95% interval of a mean, resampling whole series."""
    names, where = np.unique(series, return_inverse=True)
    rng = np.random.default_rng(1)
    total, count = np.bincount(where, value), np.bincount(where)
    pick = rng.integers(0, len(names), (draws, len(names)))
    low, high = np.quantile(total[pick].sum(axis=1) / count[pick].sum(axis=1), [0.025, 0.975])
    return float(low), float(high)


def carries(rows: list[dict[str, Any]], value: np.ndarray, least: int = 40) -> tuple[float, int]:
    """Whether a team's average before the split says anything about its average after: correlation and teams.

    ``value`` holds one number per attack. Only teams with ``least`` attacks on both sides of the split count.
    """
    before: dict[str, list[float]] = defaultdict(list)
    after: dict[str, list[float]] = defaultdict(list)
    for r, v in zip(rows, value, strict=True):
        (before if r["date"] < SPLIT else after)[short_name(r["attack"])].append(float(v))
    teams = [t for t in before if min(len(before[t]), len(after.get(t, []))) >= least]
    pairs = np.array([[np.mean(before[t]), np.mean(after[t])] for t in teams])
    spread = pairs.std(axis=0).min() if len(teams) > 2 else 0.0
    return (float(np.corrcoef(pairs.T)[0, 1]) if spread > 1e-9 else float("nan")), len(teams)


def noticed(r: dict[str, Any], kind: int) -> bool:
    """Whether a clue of this kind, closest to the site they hit, came in the 20 s before ``LEAD`` seconds to go."""
    t, until = r["track"], r["hit"] - LEAD
    now = (t.t <= until) & (t.t > until - 20) & (t.kind == kind)
    return bool(now.any() and (t.near[now].argmax(axis=1) == t.sites.index(r["site"])).any())


def curve(rows: list[dict[str, Any]], read: Read) -> list[list[float]]:
    """For every second from ``EARLY`` to the last: how often the clues had the site, the share of living defenders who could still be there,
    and the share who were on it. The defenders count when they were seen in the six seconds before.
    """
    out = []
    for lead in range(EARLY, 0, -1):
        now = [r for r in rows if r["hit"] - lead > 5]
        right = [r["track"].sites[int(read.chances(r["track"], r["hit"] - lead).argmax())] == r["site"] for r in now]
        seen = [r["defenders"][lead] for r in now if lead in r["defenders"]]
        out.append(
            [lead, *(round(float(np.mean(v)), 4) for v in (right, [p.could / p.living for p in seen], [p.on / p.living for p in seen]))]
        )
    return out


def on_arrival(rows: list[dict[str, Any]]) -> float:
    """The share of living defenders on the site when the attack arrived."""
    return round(float(np.mean([r["defenders"][0].on / r["defenders"][0].living for r in rows if 0 in r["defenders"]])), 4)


def held(rows: list[dict[str, Any]]) -> dict[str, list[int]]:
    """Rounds held and rounds played by how many defenders were on the site when the attack arrived, all ten players alive."""
    out: dict[int, list[int]] = defaultdict(lambda: [0, 0])
    for r in rows:
        if r["full"] and 0 in r["defenders"] and r["defenders"][0].living == 5:
            line = out[min(r["defenders"][0].on, 3)]
            line[0] += r["held"]
            line[1] += 1
    return {str(k): v for k, v in sorted(out.items())}


def rows_since(rows: list[dict[str, Any]]) -> str:
    return str(min(r["date"] for r in rows))[:10]


def main() -> None:
    with gzip.open(HITS, "rb") as f:
        rows: list[dict[str, Any]] = pickle.load(f)
    read = Read.load()
    tuned = [r for r in rows if "2026-01" <= r["date"] < SPLIT]
    pull = max(PULLS, key=lambda p: habit(rows, tuned, p).mean())
    later = [r for r in rows if r["date"] >= SPLIT]
    usual = usual_sites([r for r in rows if r["date"] < SPLIT])
    series = np.array([r["series"] for r in later])
    own = habit(rows, later, pull)
    plain = np.array([usual.get(r["track"].map) == r["site"] for r in later], float)
    clues = np.array([r["track"].sites[int(read.chances(r["track"], r["hit"] - LEAD).argmax())] == r["site"] for r in later], float)
    print(f"{len(later)} hits, {LEAD} s before; own rounds blended with {pull} league rounds, chosen on January to April 2026")
    for name, v in (("the clues", clues), ("the opponent's favourite site", own), ("the map's usual site", plain)):
        low, high = interval(v, series)
        print(f"  {name:32s}{v.mean():.3f}  95% {low:.3f} to {high:.3f}")
    low, high = interval(own - plain, series)
    print(f"  favourite minus usual           {(own - plain).mean():+.3f}  95% {low:+.3f} to {high:+.3f}")
    print("the same inside one kind of round: favourite there, everybody's favourite there")
    situations = by_situation(rows, later, pull)
    for x in situations:
        print(
            f"  {x['name']:14s}{x['hits']:5d}  {x['own']:.3f}  {x['usual']:.3f}  gain {x['gain'][0]:+.3f}, 95% {x['gain'][1]:+.3f} to {x['gain'][2]:+.3f}"
        )
    year = [r for r in rows if r["date"] >= "2026-01"]
    sure = [read.chances(r["track"], r["hit"] - LEAD)[r["track"].sites.index(r["site"])] >= SURE for r in year]
    r_clear, teams = carries(year, np.array(sure, float))
    print(f"January to April against May to September, {teams} teams, correlation of a team's shares:")
    print(f"  attacks that were clear {LEAD} s ahead  {r_clear:+.2f}")
    for k, kind in enumerate(KINDS):
        value = np.array([noticed(r, k) for r in year], float)
        if value.mean() >= 0.05:
            print(f"  attacks with this clue: {kind:14s}{carries(year, value)[0]:+.2f}   in {value.mean():.0%} of attacks")
    arrived, standing = on_arrival(later), held(rows)
    body = {"hits": len(later), "lead": LEAD, "clues": round(float(clues.mean()), 4), "own": round(float(own.mean()), 4),
            "usual": round(float(plain.mean()), 4), "situations": situations, "curve": curve(later, read), "arrived": arrived,
            "held": standing, "heldSince": rows_since(rows)}  # fmt: skip
    print(
        f"on the site when the attack arrived: {arrived:.3f} of the living defenders; held by players on it, five against five: {standing}"
    )
    TEST_FILE.write_text(json.dumps(body, indent=1) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    # noinspection PyUnresolvedReferences
    from pipeline.habits import main as run

    run()
