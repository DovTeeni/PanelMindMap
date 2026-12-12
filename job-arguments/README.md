# find-arguments

A PanelMindMap job: finds the arguments of one debate in a Panel Backchannel Export CSV, with Claude. What it does and why: [SPEC.md](SPEC.md). The wording sent to Claude: [prompts/](prompts/).

`find-arguments.mjs` handles everything in the spec (step 5, 12 Dec): the panel statements, the audience statements and the panelists' answers, on one timeline. `out/` still holds the first version's results (11 Dec, evening).

## Run it

1. Node 20 or later. In this folder: `npm install`
2. Credentials: `ANTHROPIC_API_KEY` in `.env` at the repository root (git-ignored), passed only to the run: `node --env-file=../.env …`. Or `ant auth login`. Never commit a key.
3. `node --env-file=../.env find-arguments.mjs ../sample-data/debate-2/debate-2.csv`
   - A file with both debates: add `--debate debate_1` or `--debate debate_2`.
   - `--out <folder>` to write elsewhere; `--statements-only` to skip the audience and the answers; `--dry-run` to build every prompt without sending any (written to `<out>/<name>-prompts.txt`, for checking).
4. Results: `out/<file>-<debate>-arguments.json` (for the map) and `out/<file>-<debate>-report.md` (to read).

The `out/` folder holds the results on the two simulated debates (11 Dec 2026).

## Check a run against the answer key

`node check.mjs <…-arguments.json> [--out check.md]` compares a run with [answer-key.md](answer-key.md), statement by statement: is the `statement_type` right, is the decision right, and does it build on (or ask about) the right statement? The key's first target is required; an extra one is not counted wrong. Relations are shown but not scored.

`runs/` keeps each checked run: its result, its report and its check (`runs/step3-baseline/`: the first version on debate 2, 12 Dec: 8 of 14 against the key as it was then; `runs/step4-run1` to `run3`: step 4, three runs of debate 2: 9 of 14 each, all but the 5 answers, which come in step 5; `runs/step5-run1` to `run3`: step 5, three runs with the answers: 14, 13 and 14 of 14, against the key with AN5 changed after these runs).

Only simulated data belongs in this repository: never a real export.
