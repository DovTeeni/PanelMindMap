# find-arguments

A PanelMindMap job: finds the arguments of one debate in a Panel Backchannel Export CSV, with Claude. What it does and why: [SPEC.md](SPEC.md). The wording sent to Claude: [prompts/](prompts/).

**The spec and the prompts are ahead of the code.** `find-arguments.mjs` and `out/` are the first version (11 Dec, evening); SPEC.md, "Not yet in the code", lists what it still lacks (the panelists' answers, one timeline, questions).

## Run it

1. Node 20 or later. In this folder: `npm install`
2. Credentials: `ant auth login` (or set `ANTHROPIC_API_KEY` in your shell). Never commit a key.
3. `node find-arguments.mjs ../sample-data/debate-2/debate-2.csv`
   - A file with both debates: add `--debate debate_1` or `--debate debate_2`.
   - `--out <folder>` to write elsewhere; `--statements-only` to skip the audience.
4. Results: `out/<file>-<debate>-arguments.json` (for the map) and `out/<file>-<debate>-report.md` (to read).

The `out/` folder holds the results on the two simulated debates (11 Dec 2026).

Only simulated data belongs in this repository: never a real export.
