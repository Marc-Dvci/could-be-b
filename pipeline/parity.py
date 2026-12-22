"""Chances from the Python read on the shipped rounds, and the clue that carried each one, for the browser twin to match."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np

from .grid import ROOT
from .pack import DEMO
from .read import Read, Track
from .scout import carried_by

FIXTURE = ROOT / "tests" / "fixtures" / "parity.json"


def rebuilt(r: dict[str, Any], sites: tuple[str, ...]) -> Track:
    """A track from what the browser receives, so both sides start from the same bytes."""
    clues, watch = r["play"]["clues"], r["play"]["watch"]
    edges = sorted({0.0, *(t for spans in watch for span in spans for t in span)})
    on = np.array([[any(a <= t < b for a, b in spans) for spans in watch] for t in edges])
    near = np.array([c[8] for c in clues]).reshape(-1, len(sites))
    return Track(sites, r["map"], np.array([c[0] for c in clues]), np.array([c[1] for c in clues], dtype=int), near, np.array(edges), on)


def main() -> None:
    model = json.loads((DEMO / "read.json").read_text(encoding="utf-8"))
    maps = json.loads((DEMO / "maps.json").read_text(encoding="utf-8"))
    read = Read(np.array(model["weights"]), model["usual"])
    cases = []
    paths: list[Path] = sorted((DEMO / "rounds").glob("*.json"))
    for path in paths:
        for r in json.loads(path.read_text(encoding="utf-8")):
            t = rebuilt(r, tuple(sorted(maps[r["map"]]["sites"])))
            times = np.linspace(6, r["hit"], 7).round(2)
            chances = [read.chances(t, float(at)).tolist() for at in times]
            by = carried_by(t, read, r["tell"], r["site"])
            cases.append({"file": path.stem, "id": r["id"], "at": times.tolist(), "p": chances, "by": by})
    FIXTURE.parent.mkdir(parents=True, exist_ok=True)
    FIXTURE.write_text(json.dumps(cases, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(cases)} rounds, {sum(len(c['at']) for c in cases)} moments")


if __name__ == "__main__":
    main()
