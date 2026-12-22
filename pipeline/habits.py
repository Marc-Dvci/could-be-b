"""Does an opponent's past tell where the next attack goes? Their own site choices against the clues of the round."""

from __future__ import annotations

import gzip
import json
import pickle
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
from typing import Any

import numpy as np

from .grid import short_name
from .read import Read
from .study import HITS, SPLIT, usual_sites

LEAD = 7
MEMORY = 240  # days of an opponent's earlier matches
PULLS = (0, 5, 10, 20, 40)  # how many league rounds the opponent's own are blended with
TEST_FILE = Path(__file__).parent / "data" / "test.json"


def day(r: dict[str, Any]) -> int:
    return date.fromisoformat(r["date"][:10]).toordinal()


def favourite(own: list[str], league: Counter[str], sites: tuple[str, ...], pull: float) -> str:
    """The site an opponent is most likely to choose, from their earlier rounds on the map and everybody's."""
    total = sum(league.values()) or 1
    return max(sites, key=lambda s: (own.count(s) + pull * league[s] / total, league[s]))


def habit(rows: list[dict[str, Any]], tested: list[dict[str, Any]], pull: float) -> np.ndarray:
    """For each tested round, whether the opponent's favourite site on that map was the one they hit.

    Only matches from earlier days count.
    """
    league: dict[str, Counter[str]] = defaultdict(Counter)
    past: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for r in rows:
        if r["date"] < SPLIT:
            league[r["track"].map][r["site"]] += 1
        past[short_name(r["attack"]), r["track"].map].append(r)
    out = []
    for r in tested:
        own = [p["site"] for p in past[short_name(r["attack"]), r["track"].map] if 0 < day(r) - day(p) <= MEMORY]
        out.append(favourite(own, league[r["track"].map], r["track"].sites, pull) == r["site"])
    return np.array(out, float)


def interval(value: np.ndarray, series: np.ndarray, draws: int = 2000) -> tuple[float, float]:
    """95% interval of a mean, resampling whole series."""
    names, where = np.unique(series, return_inverse=True)
    rng = np.random.default_rng(1)
    total, count = np.bincount(where, value), np.bincount(where)
    pick = rng.integers(0, len(names), (draws, len(names)))
    low, high = np.quantile(total[pick].sum(axis=1) / count[pick].sum(axis=1), [0.025, 0.975])
    return float(low), float(high)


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
    there = np.mean([r["share"][LEAD][0] / r["share"][LEAD][1] for r in later if LEAD in r["share"]])
    print(f"{len(later)} hits, {LEAD} s before; own rounds blended with {pull} league rounds, chosen on January to April 2026")
    for name, v in (("the clues", clues), ("the opponent's favourite site", own), ("the map's usual site", plain)):
        low, high = interval(v, series)
        print(f"  {name:32s}{v.mean():.3f}  95% {low:.3f} to {high:.3f}")
    low, high = interval(own - plain, series)
    print(f"  favourite minus usual           {(own - plain).mean():+.3f}  95% {low:+.3f} to {high:+.3f}")
    body = {"hits": len(later), "lead": LEAD, "clues": round(float(clues.mean()), 4), "own": round(float(own.mean()), 4),
            "usual": round(float(plain.mean()), 4), "there": round(float(there), 4)}  # fmt: skip
    TEST_FILE.write_text(json.dumps(body, indent=1) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    from pipeline.habits import main as run

    run()
