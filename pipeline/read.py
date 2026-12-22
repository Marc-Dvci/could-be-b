"""The read: how likely each site is, from the clues so far.

Every clue adds points to each site. The points depend on what the clue was, how far it was from that site on foot
and how long ago it happened. A softmax turns the totals into chances, so the worth of one clue is exact and can be
shown on screen. Weights are fitted on earlier series only.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from scipy.optimize import minimize

from .abilities import TYPES, ability_type
from .clues import ATTACKERS, DEFENDERS, EARSHOT, Clue
from .geometry import Map
from .grid import NO_POSITION, Round
from .ground import Ground

MODEL_FILE = Path(__file__).parent / "data" / "read.json"
KINDS = (*TYPES, "steps", "fight", "lost", "won")  # lost: the attack killed a defender there; won: a defender got the kill
FADES = (5.0, 45.0)  # seconds: a clue has a sharp early effect and a lasting one
REACH = 22.0  # metres on foot over which a clue points to a site
QUIET = 40.0
N_FEATURES = len(KINDS) * len(FADES) + 1


def clue_kind(c: Clue) -> str:
    if c.kind == "cast":
        return ability_type(c.what)
    if c.kind == "kill":
        return "lost" if c.actor in ATTACKERS else "won"
    return c.kind


@dataclass
class Track:
    """The clues of one round, ready to be read at any time."""

    sites: tuple[str, ...]
    map: str
    t: np.ndarray  # one per clue
    kind: np.ndarray
    near: np.ndarray  # clues x sites, 1 at the site itself, fading with walking distance
    watch_t: np.ndarray  # one per moment
    watched: np.ndarray  # moments x sites: a living defender is in earshot of the site

    def features(self, at: float) -> np.ndarray:
        """Sites x features at one time."""
        out = np.zeros((len(self.sites), N_FEATURES))
        past = self.t <= at
        for f, fade in enumerate(FADES):
            pull = self.near[past] * np.exp((self.t[past] - at) / fade)[:, None]
            for k in np.unique(self.kind[past]):
                out[:, k * len(FADES) + f] = np.sum(pull[self.kind[past] == k], axis=0)
        row = int(np.searchsorted(self.watch_t, at, side="right")) - 1
        if row >= 0:
            for s in range(len(self.sites)):
                if self.watched[row, s]:
                    close = self.t[past & (self.near[:, s] > np.exp(-35 / REACH))]
                    out[s, -1] = min(at - (close[-1] if len(close) else 0.0), QUIET) / QUIET
        return out


def track(r: Round, m: Map, ground: Ground, alive: np.ndarray, found: list[Clue]) -> Track:
    sites = tuple(sorted(m.sites))
    near = np.array([[np.exp(-ground.walk(c.at, s) / REACH) for s in sites] for c in found]).reshape(-1, len(sites))
    centre = np.array([m.sites[s] for s in sites])
    there = r.positions[:, list(DEFENDERS)].astype(float)
    away = np.hypot(*np.moveaxis(there[:, :, None] - centre[None, None], -1, 0)) / 100
    ok = alive[:, list(DEFENDERS)] & (r.positions[:, list(DEFENDERS), 0] != NO_POSITION)
    watched = ((away < EARSHOT) & ok[:, :, None]).any(axis=1)
    return Track(sites, m.key, np.array([c.t for c in found]), np.array([KINDS.index(clue_kind(c)) for c in found], dtype=int),
                 near, np.array([x.t for x in r.moments]), watched)  # fmt: skip


@dataclass
class Read:
    weights: np.ndarray
    usual: dict[str, dict[str, float]]

    def score(self, x: np.ndarray, key: str, sites: tuple[str, ...]) -> np.ndarray:
        prior = self.usual.get(key, {})
        return x @ self.weights + np.array([prior.get(s, 0.0) for s in sites])

    def chances(self, t: Track, at: float) -> np.ndarray:
        z = self.score(t.features(at), t.map, t.sites)
        e = np.exp(z - z.max())
        return e / e.sum()

    def save(self, path: Path = MODEL_FILE) -> None:
        names = [f"{k}/{fade:.0f}s" for k in KINDS for fade in FADES] + ["quiet"]
        body = {"reach": REACH, "fades": FADES, "earshot": EARSHOT, "quiet": QUIET, "kinds": KINDS,
                "weights": dict(zip(names, self.weights.round(5).tolist(), strict=True)),
                "usual": {m: {s: round(v, 5) for s, v in x.items()} for m, x in sorted(self.usual.items())}}  # fmt: skip
        path.write_text(json.dumps(body, indent=1) + "\n", encoding="utf-8")

    @staticmethod
    def load(path: Path = MODEL_FILE) -> Read:
        body = json.loads(path.read_text(encoding="utf-8"))
        return Read(np.array(list(body["weights"].values())), body["usual"])


def fit(x: np.ndarray, sites: np.ndarray, y: np.ndarray, w: np.ndarray, prior: np.ndarray, names: list[tuple[str, str]],
        ridge: float = 3.0) -> Read:  # fmt: skip
    """Softmax regression over each round's sites.

    ``x`` is samples x 3 sites x features, ``sites`` marks the real ones, ``prior`` indexes each map's site constants.
    """
    n, f, p = x.shape[0], x.shape[2], len(names)

    def loss(theta: np.ndarray) -> tuple[float, np.ndarray]:
        z = x @ theta[:f] + theta[f:][prior]
        z = np.where(sites, z, -1e9)
        z -= z.max(axis=1, keepdims=True)
        e = np.exp(z)
        q = e / e.sum(axis=1, keepdims=True)
        gap = q.copy()
        gap[np.arange(n), y] -= 1
        gap *= w[:, None]
        grad = np.concatenate([np.einsum("ns,nsf->f", gap, x), np.bincount(prior.ravel(), gap.ravel(), p)])
        value = -(w * np.log(np.maximum(q[np.arange(n), y], 1e-12))).sum()
        return value + ridge / 2 * (theta @ theta), grad + ridge * theta

    best = minimize(loss, np.zeros(f + p), jac=True, method="L-BFGS-B", options={"maxiter": 400})
    usual: dict[str, dict[str, float]] = {}
    for (m, s), v in zip(names, best.x[f:], strict=True):
        usual.setdefault(m, {})[s] = float(v)
    return Read(best.x[:f], usual)
