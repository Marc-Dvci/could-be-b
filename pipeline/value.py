"""When the clues gave the site away, when the defence moved, and what followed."""

from __future__ import annotations

import gzip
import pickle
import time
from collections import defaultdict
from typing import Any

import numpy as np

from .read import Read
from .study import HITS, SPLIT

SURE = 0.6
GRID = 0.5


def tell(r: dict[str, Any], read: Read, sure: float = SURE) -> float | None:
    """The first moment from which the clues point to the right site, and keep doing so until the hit."""
    at, first, s = r["hit"], None, r["track"].sites.index(r["site"])
    while at >= 5 and read.chances(r["track"], at)[s] >= sure:
        first, at = at, at - GRID
    return first


def bait(r: dict[str, Any], read: Read, sure: float = SURE) -> float | None:
    """The first moment the clues pointed to a site that was not hit."""
    s = r["track"].sites.index(r["site"])
    for at in np.arange(5, r["hit"], GRID):
        c = read.chances(r["track"], at)
        if c.max() >= sure and int(c.argmax()) != s:
            return float(at)
    return None


def last_bait(r: dict[str, Any], read: Read, before: float, sure: float = SURE) -> float | None:
    """Where the last stretch of clues pointing elsewhere began, before the site became clear."""
    s, first = r["track"].sites.index(r["site"]), None
    for at in np.arange(before, 5, -GRID):
        c = read.chances(r["track"], float(at))
        wrong = c.max() >= sure and int(c.argmax()) != s
        if wrong:
            first = float(at)
        elif first is not None:
            break
    return first


def there(r: dict[str, Any], at: float) -> tuple[int, int, int]:
    """Defenders at the hit site, living defenders and living attackers at one time."""
    i = max(int(np.searchsorted(r["track"].watch_t, at, side="right")) - 1, 0)
    return int(r["posts"][i, r["track"].sites.index(r["site"])]), int(r["alive"][i, 1]), int(r["alive"][i, 0])


def main() -> None:
    from sklearn.linear_model import LogisticRegression

    start = time.perf_counter()
    read = Read.load()
    with gzip.open(HITS, "rb") as f:
        rows = [r for r in pickle.load(f) if r["date"] >= SPLIT]
    for r in rows:
        r["tell"], r["bait"] = tell(r, read), bait(r, read)
        r["lead"] = r["hit"] - r["tell"] if r["tell"] else 0.0
    lead = np.array([r["lead"] for r in rows])
    print(f"{len(rows)} hits; clear 5 s ahead {np.mean(lead >= 5):.3f}, 7 s {np.mean(lead >= 7):.3f}, 10 s {np.mean(lead >= 10):.3f}; "
          f"median lead when clear {float(np.median(lead[lead >= 5])):.1f} s; pointed elsewhere at some time {np.mean([r['bait'] is not None for r in rows]):.3f}")  # fmt: skip
    clear = [r for r in rows if r["lead"] >= 7]
    full = [r for r in clear if there(r, r["hit"] - 3)[1:] == (5, 5)]
    by = defaultdict(list)
    for r in full:
        by[there(r, r["hit"] - 3)[0]].append(r["held"])
    print("clear rounds, five against five, defenders at the site 3 s before the hit -> round held:",
          {k: (len(v), round(float(np.mean(v)), 3)) for k, v in sorted(by.items())})  # fmt: skip
    x = np.array([[*there(r, r["hit"] - 3)] for r in clear], float)
    y = np.array([r["held"] for r in clear])
    m = LogisticRegression(C=100).fit(x, y)
    print("one more defender at the site, same numbers alive: log odds", m.coef_.round(3), "at 4v5 mean",
          m.predict_proba([[1, 5, 5], [2, 5, 5], [3, 5, 5]])[:, 1].round(3))  # fmt: skip
    teams = defaultdict(list)
    for r in clear:
        a, b, _ = there(r, r["hit"] - 3)
        if b:
            teams[r["defence"]].append((a * 2 > b, r["held"], r["track"].map))
    q = sorted(((np.mean([a for a, _, _ in v]), n, len(v)) for n, v in teams.items() if len(v) >= 25), reverse=True)
    print("majority at the site 3 s before a clear hit:", f"all {np.mean([a for v in teams.values() for a, _, _ in v]):.3f};",
          [(n, k, round(float(a), 2)) for a, n, k in q[:4]], "...", [(n, k, round(float(a), 2)) for a, n, k in q[-4:]])  # fmt: skip
    print("Cloud9:", {n: (len(v), round(float(np.mean([a for a, _, _ in v])), 3)) for n, v in teams.items() if "Cloud9" in n})
    late = [r for r in clear if "Cloud9" in r["defence"] and there(r, r["hit"] - 3)[0] * 2 <= there(r, r["hit"] - 3)[1]]
    print("Cloud9 GC late rounds", len(late), "held", np.mean([r["held"] for r in late]).round(3), "opponents",
          sorted({(r["attack"], r["track"].map) for r in late}))  # fmt: skip
    print(f"{time.perf_counter() - start:.0f} s")


if __name__ == "__main__":
    main()
