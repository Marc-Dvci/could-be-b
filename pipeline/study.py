"""Fit the read on earlier series, then test it on later ones it has never seen."""

from __future__ import annotations

import os

os.environ.setdefault("OMP_NUM_THREADS", "2")
import argparse
import gzip
import pickle
import time
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from typing import Any

import numpy as np

from .clues import DEFENDERS, alive_by_row, all_clues, find_hit, map_of
from .grid import CACHE, NO_POSITION, ROOT, index
from .ground import GROUND, ground_of
from .read import N_FEATURES, Read, Track, fit, track

SPLIT = "2026-05"
LEADS = (15, 10, 7, 5, 3)
HITS = ROOT / ".cache" / "hits.pkl.gz"


def study_series(args: tuple[str, float]) -> list[dict[str, Any]]:
    series, earshot = args
    out: list[dict[str, Any]] = []
    path = CACHE / f"{series}.pkl.gz"
    if not path.exists():
        return out
    with gzip.open(path, "rb") as f:
        rounds = pickle.load(f)
    for r in rounds:
        m = map_of(r)
        if m is None or not (GROUND / f"{r.map}.npz").exists():
            continue
        alive = alive_by_row(r)
        hit = find_hit(r, m, alive)
        if hit is None or hit.t < 15:
            continue
        g = ground_of(r.map)
        found = all_clues(r, m, alive, earshot)
        tr = track(r, m, g, alive, found)
        share = {}
        for k in LEADS:
            i = int(np.searchsorted(tr.watch_t, hit.t - k, side="right")) - 1
            if i >= 0 and hit.t - k - tr.watch_t[i] <= 6:
                here = [d for d in DEFENDERS if alive[i, d] and r.positions[i, d, 0] != NO_POSITION]
                if here:
                    on = sum(
                        min(tr.sites, key=lambda s: g.walk((float(r.positions[i, d, 0]), float(r.positions[i, d, 1])), s)) == hit.site
                        for d in here
                    )  # noqa: B023
                    share[k] = (on, len(here))
        posts = np.zeros((len(r.moments), len(tr.sites)), dtype=np.int8)
        for i in range(len(r.moments)):
            for d in DEFENDERS:
                if alive[i, d] and r.positions[i, d, 0] != NO_POSITION:
                    walks = [g.walk((float(r.positions[i, d, 0]), float(r.positions[i, d, 1])), s) for s in tr.sites]
                    posts[i, int(np.argmin(walks))] += 1
        out.append({"posts": posts, "alive": np.stack([alive[:, :5].sum(1), alive[:, 5:].sum(1)], 1).astype(np.int8), "key": r.key, "series": r.series, "date": r.date, "track": tr, "hit": hit.t, "site": hit.site, "share": share,
                    "defence": r.defence, "attack": r.attack, "held": not r.attack_won, "clues": len(found)})  # fmt: skip
    return out


def collect(earshot: float, since: str = "", workers: int = 9) -> list[dict[str, Any]]:
    jobs = [(r["series_id"], earshot) for r in index(since)]
    with ProcessPoolExecutor(workers) as pool:
        return [x for rows in pool.map(study_series, jobs, chunksize=4) for x in rows]


def samples(rows: list[dict[str, Any]], names: list[tuple[str, str]]) -> tuple[np.ndarray, ...]:
    """Training moments: every five seconds of every round, each round weighing the same."""
    where = {n: i for i, n in enumerate(names)}
    features, site_masks, targets, weights, priors = [], [], [], [], []
    for r in rows:
        t: Track = r["track"]
        times = np.arange(8, r["hit"], 5.0)
        for at in times:
            x = np.zeros((3, N_FEATURES), dtype=np.float32)
            x[: len(t.sites)] = t.features(at)
            features.append(x)
            site_masks.append([i < len(t.sites) for i in range(3)])
            priors.append([where[t.map, t.sites[i]] if i < len(t.sites) else 0 for i in range(3)])
            targets.append(t.sites.index(r["site"]))
            weights.append(4 / len(times))
    return np.array(features), np.array(site_masks), np.array(targets), np.array(weights), np.array(priors)


def train(rows: list[dict[str, Any]]) -> Read:
    names = sorted({(r["track"].map, s) for r in rows for s in r["track"].sites})
    x, s, y, w, p = samples(rows, names)
    return fit(x, s, y, w, p, names)


def table(rows: list[dict[str, Any]], read: Read | BlackBox, usual: dict[str, str]) -> dict[int, dict[str, float]]:
    out = {}
    for k in LEADS:
        q = [(read.chances(r["track"], r["hit"] - k), r) for r in rows if r["hit"] - k > 5]
        right = [r["track"].sites[int(c.argmax())] == r["site"] for c, r in q]
        loss = [-np.log(max(c[r["track"].sites.index(r["site"])], 1e-9)) for c, r in q]
        share = [r["share"][k] for _, r in q if k in r["share"]]
        out[k] = {"n": len(q), "read": float(np.mean(right)), "usual": float(np.mean([usual.get(r["track"].map) == r["site"] for _, r in q])),
                  "defenders": float(np.mean([a / b for a, b in share])), "log loss": float(np.mean(loss))}  # fmt: skip
    return out


def drop_kind(rows: list[dict[str, Any]], kinds: str) -> None:
    from .read import KINDS

    out = [KINDS.index(k) for k in kinds.split(",")]
    for r in rows:
        t = r["track"]
        keep = ~np.isin(t.kind, out)
        t.t, t.kind, t.near = t.t[keep], t.kind[keep], t.near[keep]


class BlackBox:
    """Gradient boosting that scores each site from the same features plus those of the other sites."""

    def __init__(self, model: Any, names: list[tuple[str, str]]) -> None:
        self.model, self.names = model, {n: i for i, n in enumerate(names)}

    def rows(self, x: np.ndarray, key: str, sites: tuple[str, ...], at: float) -> np.ndarray:
        others = (x.sum(axis=0) - x) / (len(sites) - 1)
        extra = [[self.names.get((key, s), -1), at] for s in sites]
        return np.hstack([x, others, np.array(extra)])

    def chances(self, t: Track, at: float) -> np.ndarray:
        p = self.model.predict_proba(self.rows(t.features(at), t.map, t.sites, at))[:, 1]
        return p / p.sum()


def black_box(rows: list[dict[str, Any]]) -> BlackBox:
    from sklearn.ensemble import HistGradientBoostingClassifier

    names = sorted({(r["track"].map, s) for r in rows for s in r["track"].sites})
    box = BlackBox(None, names)
    features: list[np.ndarray] = []
    targets: list[bool] = []
    for r in rows:
        t: Track = r["track"]
        for at in np.arange(8, r["hit"], 5.0):
            features.append(box.rows(t.features(at), t.map, t.sites, at))
            targets.extend(s == r["site"] for s in t.sites)
    box.model = HistGradientBoostingClassifier(
        max_iter=250, learning_rate=0.08, max_leaf_nodes=16, min_samples_leaf=60, l2_regularization=5
    )
    box.model.fit(np.vstack(features), np.array(targets))
    return box


def trust(rows: list[dict[str, Any]], read: Read, usual: dict[str, str], lead: float = 7) -> None:
    """Error bars over whole series, and whether a chance of 70% is right 70% of the time."""
    q = [(read.chances(r["track"], r["hit"] - lead), r) for r in rows if r["hit"] - lead > 5]
    right = np.array([r["track"].sites[int(c.argmax())] == r["site"] for c, r in q], float)
    plain = np.array([usual.get(r["track"].map) == r["site"] for _, r in q], float)
    sure = np.array([c.max() for c, _ in q])
    series = np.array([r["series"] for _, r in q])
    names, where = np.unique(series, return_inverse=True)
    rng = np.random.default_rng(1)
    draws = []
    for _ in range(2000):
        w = np.bincount(rng.integers(0, len(names), len(names)), minlength=len(names))[where]
        draws.append((np.average(right, weights=w), np.average(right - plain, weights=w)))
    low, high = np.quantile(np.array(draws), [0.025, 0.975], axis=0)
    print(
        f"{lead:.0f} s before, {len(names)} series: read 95% {low[0]:.3f} to {high[0]:.3f}, gain on the usual site {low[1]:.3f} to {high[1]:.3f}"
    )
    for a, b in ((0.33, 0.5), (0.5, 0.6), (0.6, 0.7), (0.7, 0.8), (0.8, 0.9), (0.9, 1.01)):
        inside = (sure >= a) & (sure < b)
        if inside.any():
            print(
                f"  says {a:.2f} to {min(b, 1):.2f}: n {int(inside.sum()):4d}, mean {sure[inside].mean():.3f}, right {right[inside].mean():.3f}"
            )


def usual_sites(rows: list[dict[str, Any]]) -> dict[str, str]:
    seen: dict[str, Counter[str]] = {}
    for r in rows:
        seen.setdefault(r["track"].map, Counter())[r["site"]] += 1
    return {m: c.most_common(1)[0][0] for m, c in seen.items()}


def show(name: str, t: dict[int, dict[str, float]]) -> None:
    print(name)
    for row in ("n", "read", "usual", "defenders", "log loss"):
        print(f"  {row:10s}" + "".join(f"{t[k][row]:>9.0f}" if row == "n" else f"{t[k][row]:9.3f}" for k in t))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--earshot", type=float, default=30.0)
    parser.add_argument("--save", action="store_true")
    parser.add_argument("--black-box", action="store_true", help="also fit gradient boosting on the same features")
    parser.add_argument("--without", default="", help="leave out one clue kind")
    parser.add_argument("--workers", type=int, default=9)
    args = parser.parse_args()
    start = time.perf_counter()
    rows = collect(args.earshot, workers=args.workers)
    if args.without:
        drop_kind(rows, args.without)
    past, later = [r for r in rows if r["date"] < SPLIT], [r for r in rows if r["date"] >= SPLIT]
    print(f"{len(past)} hits to fit, {len(later)} to test, {time.perf_counter() - start:.0f} s", flush=True)
    read = train(past)
    usual = usual_sites(past)
    show(f"earshot {args.earshot:.0f} m, seconds before the hit {LEADS}", table(later, read, usual))
    trust(later, read, usual)
    if args.black_box:
        show("gradient boosting on the same features", table(later, black_box(past), usual))
    if args.save:
        read.save()
        with gzip.open(HITS, "wb", compresslevel=3) as f:
            pickle.dump(rows, f, protocol=5)
        for name, w in sorted(zip(json_names(), read.weights, strict=True), key=lambda x: -abs(x[1])):
            print(f"  {name:12s}{w:7.2f}")
    print(f"{time.perf_counter() - start:.0f} s")


def json_names() -> list[str]:
    from .read import FADES, KINDS

    return [f"{k}/{fade:.0f}s" for k in KINDS for fade in FADES] + ["quiet"]


if __name__ == "__main__":
    # noinspection PyUnresolvedReferences
    from pipeline.study import main as run

    run()
