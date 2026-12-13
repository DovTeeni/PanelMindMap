# find-arguments

A PanelMindMap job: finds the arguments of one debate in a Panel Backchannel Export CSV, with Claude. What it does and why: [SPEC.md](SPEC.md). The wording sent to Claude: [prompts/](prompts/).

`find-arguments.mjs` replays the debate as if live (step 6, 13 Dec): on a clock, it judges each panel statement, Strong audience statement and answer when it becomes known, and adds its rows to the two files for the map at once. `table.mjs` builds the rows, for it and for `map-table.mjs`, which rebuilds the files from an earlier run. `out/` still holds the first version's results (11 Dec, evening).

## Run it

1. Node 20 or later. In this folder: `npm install`
2. Credentials: `ANTHROPIC_API_KEY` in `.env` at the repository root (git-ignored), passed only to the run: `node --env-file=../.env …`. Or `ant auth login`. Never commit a key.
3. `node --env-file=../.env find-arguments.mjs ../sample-data/debate-2/debate-2.csv`: a replay in real time (debate 2 takes about 11 minutes).
   - `--speed 4` runs the clock four times faster; `--speed 0` doesn't wait (for checking runs).
   - `--from <…-arguments.json>` replays an earlier run's decisions without Claude: no key, no cost. It writes only the two files for the map, e.g. `node find-arguments.mjs ../sample-data/debate-2/debate-2.csv --from runs/step5-run1/debate-2-debate_2-arguments.json --out <folder>`.
   - The reactions come from `<file>-reactions.csv` beside the export, or `--reactions <file>`.
   - A file with both debates: add `--debate debate_1` or `--debate debate_2`.
   - `--out <folder>` to write elsewhere; `--statements-only` to skip the audience and the answers; `--dry-run` to build every prompt without sending any (written to `<out>/<name>-prompts.txt`, for checking).
4. Results, in `out/` or `--out`: `CleanedMessages-debateN.csv` and `Reactions-debateN.csv` (the two files for the map, growing during the replay), then `<file>-<debate>-arguments.json` (every decision and link) and `<file>-<debate>-report.md` (to read, with the replay's timing).

The `out/` folder holds the results on the two simulated debates (11 Dec 2026).

## Check a run against the answer key

`node check.mjs <…-arguments.json> [--out check.md]` compares a run with [answer-key.md](answer-key.md), statement by statement: is the `statement_type` right, is the decision right, and does it build on (or ask about) the right statement? The key's first target is required; an extra one is not counted wrong. Relations are shown but not scored.

`runs/` keeps each checked run: its result, its report and its check (`runs/step3-baseline/`: the first version on debate 2, 12 Dec: 8 of 14 against the key as it was then; `runs/step4-run1` to `run3`: step 4, three runs of debate 2: 9 of 14 each, all but the 5 answers, which come in step 5; `runs/step5-run1` to `run3`: step 5, three runs with the answers: 14, 13 and 14 of 14, against the key with AN5 changed after these runs; `runs/step6-run1` to `run3`: step 6, the replay without waiting: 13, 14 and 14 of 14, each with the two files for the map as the replay wrote them; `runs/step6-realtime`: the replay in real time, 13 of 14, each row 5 to 22 s after its statement became known, median 11 s).

Only simulated data belongs in this repository: never a real export.
