"""What the defence could notice, and when the attack reached a site.

A clue is shown only if a living defender could have noticed it:

- an attacker's ability, when a living defender stood within earshot of the caster;
- running steps, when an attacker covered ground faster than anyone can walk and ended up within earshot;
- a fight, placed where the *defender* stood, because that is the spot the team hears about on comms;
- a kill, which the kill feed shows to everyone, placed at the defender's side of the duel.
"""

from __future__ import annotations

import math
from collections import Counter
from collections.abc import Iterator
from dataclasses import dataclass

import numpy as np

from .geometry import METRE, Map, maps
from .grid import NO_POSITION, Round

EARSHOT = 30.0
AGAIN = 2.0
RUN = (4.4, 7.6)  # metres per second: faster than walking, slower than a dash or a teleport
SITE_RADIUS = 18.0
HIT_SIZE = 3
ATTACKERS, DEFENDERS = range(5), range(5, 10)


@dataclass(frozen=True, slots=True)
class Clue:
    t: float
    kind: str  # cast, steps, fight or kill
    region: str
    callout: str
    at: tuple[float, float]
    what: str
    actor: int
    witness: int
    metres: float


@dataclass(frozen=True, slots=True)
class Hit:
    t: float
    site: str
    row: int


def alive_by_row(r: Round) -> np.ndarray:
    """Who is alive just after each moment, one row per moment."""
    alive = np.ones(10, dtype=bool)
    out = np.zeros((len(r.moments), 10), dtype=bool)
    for i, m in enumerate(r.moments):
        if m.kind == "kill" and m.target >= 0:
            alive[m.target] = False
        elif m.kind == "selfkill":
            alive[m.actor] = False
        elif m.kind == "revive" and m.target >= 0:
            alive[m.target] = True
        elif m.kind == "selfrevive":
            alive[m.actor] = True
        out[i] = alive
    return out


def find_hit(r: Round, m: Map, alive: np.ndarray, earliest: float = 10.0) -> Hit | None:
    """The first moment three living attackers stand within 18 m of the same site centre, unless the spike was down before.

    Once it is planted, everybody knows the site and there is nothing left to call.
    """
    for row, moment in enumerate(r.moments):
        if moment.t <= earliest:
            continue
        near: Counter[str] = Counter()
        for p in ATTACKERS:
            x, y = r.positions[row, p]
            if alive[row, p] and x != NO_POSITION:
                site, away = m.nearest_site((x, y))
                near[site] += away < SITE_RADIUS
        if near and near.most_common(1)[0][1] >= HIT_SIZE:
            return Hit(moment.t, near.most_common(1)[0][0], row)
        if moment.kind == "plant":
            return None
    return None


def clues(r: Round, m: Map, alive: np.ndarray, earshot: float = EARSHOT, strict: bool = True) -> Iterator[Clue]:
    """Every clue of the round in order. ``strict`` places a fight where the defender stood.

    The feed logs every bullet and every toggle: the same clue counts once every ``AGAIN`` seconds.
    """
    last: dict[tuple[str, int, str], float] = {}
    for row, moment in enumerate(r.moments):
        if moment.t < 0:
            continue
        before = alive[row - 1] if row else np.ones(10, dtype=bool)
        here = r.positions[row]
        if moment.kind == "cast" and moment.actor in ATTACKERS and before[moment.actor]:
            x, y = here[moment.actor]
            if x == NO_POSITION:
                continue
            ears = [(math.hypot(here[d, 0] - x, here[d, 1] - y) / METRE, d)
                    for d in DEFENDERS if before[d] and here[d, 0] != NO_POSITION]  # fmt: skip
            if not ears or min(ears)[0] > earshot:
                continue
            metres, witness = min(ears)
            place, kind = (float(x), float(y)), "cast"
        elif moment.kind in ("damage", "kill") and moment.target >= 0:
            attacker, defender = sorted((moment.actor, moment.target))
            if attacker not in ATTACKERS or defender not in DEFENDERS:
                continue
            x, y = here[defender if strict else attacker]
            if x == NO_POSITION:
                continue
            place, kind = (float(x), float(y)), "kill" if moment.kind == "kill" else "fight"
            metres, witness = 0.0, defender
        else:
            continue
        same = (kind, witness, "") if kind == "fight" else (kind, moment.actor, moment.what)
        if kind != "kill" and moment.t - last.get(same, -99.0) < AGAIN:
            continue
        last[same] = moment.t
        spot = m.callout(place)
        yield Clue(moment.t, kind, spot.region, spot.name, place, moment.what, moment.actor, witness, metres)


def steps(r: Round, m: Map, alive: np.ndarray, earshot: float = EARSHOT) -> Iterator[Clue]:
    """Running attackers a living defender could hear, at most once every three seconds per attacker.

    Two sightings give an average speed, which is a lower bound on the real one: above walking pace, the player ran.
    """
    last = dict.fromkeys(ATTACKERS, -99.0)
    for row in range(1, len(r.moments)):
        now, dt = r.moments[row].t, r.moments[row].t - r.moments[row - 1].t
        if now < 1 or not 0.7 <= dt <= 8:
            continue
        here, before = r.positions[row], r.positions[row - 1]
        for a in ATTACKERS:
            if not alive[row, a] or here[a, 0] == NO_POSITION or before[a, 0] == NO_POSITION or now - last[a] < 3:
                continue
            speed = math.hypot(*(here[a].astype(float) - before[a])) / METRE / dt
            if not RUN[0] <= speed <= RUN[1]:
                continue
            ears = [(math.hypot(*(here[d].astype(float) - here[a])) / METRE, d)
                    for d in DEFENDERS if alive[row, d] and here[d, 0] != NO_POSITION]  # fmt: skip
            if ears and min(ears)[0] <= earshot:
                last[a] = now
                at = (float(here[a, 0]), float(here[a, 1]))
                spot = m.callout(at)
                yield Clue(now, "steps", spot.region, spot.name, at, "", a, min(ears)[1], min(ears)[0])


def all_clues(r: Round, m: Map, alive: np.ndarray, earshot: float = EARSHOT) -> list[Clue]:
    found = [*clues(r, m, alive, earshot), *steps(r, m, alive, earshot)]
    return sorted(found, key=lambda c: c.t)


def map_of(r: Round) -> Map | None:
    return maps().get(r.map)
