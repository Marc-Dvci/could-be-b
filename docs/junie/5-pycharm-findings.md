# Brief for Junie, session 5

Clear PyCharm's findings in the Python pipeline without changing a single result.

Read .junie/AGENTS.md first. PyCharm 2026.3's inspections, run on pipeline/ with the profile .idea/inspectionProfiles/CouldBeB.xml, reported:

- PyShadowingNames: grid.py 133 (p), 138 and 171 (index), 173 (at, kind, target, what, game); pack.py 173 (crowd), 452 (r). Each of these names hides one
  from an outer scope.
- PyPep8Naming: study.py 75 (X, S, Y, W, P) and 139 to 140 (X, Y): variables in a function should be lowercase.
- PyInconsistentReturns: ground.py 91, grid.py 244, study.py 68: a path that can end without a return statement.

Line numbers are from commit "Team link, playback, resume, first-page test" and may have moved by a few lines.

Fix each one with a clear name or an explicit return. Rules: no computation, constant, order of operations, output format or public function name may
change; no suppression comments; names say what the value is. If a finding is a false alarm, leave the code alone and say why.

Use this interpreter, which has every dependency: `venv/Scripts/python.exe`, with PYTHONUTF8=1. Run pytest, ruff check
pipeline tests/python, ruff format --check pipeline tests/python, and mypy. All must pass.

Only change files in pipeline/. Finish with a short list: each finding, and what you did about it.
