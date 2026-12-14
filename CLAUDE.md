# PanelMindMap

A collective mind map of an expert panel's debate: the arguments made, and how they relate. Hackathon project, December 2026.

## Dov approves the spec and the prompts

- **Dov must OK each part of the spec and the prompts.** This covers `job-arguments/SPEC.md`, everything in `job-arguments/prompts/`, and any other spec or prompt in this repository. Propose each change with its exact new wording, wait for Dov's explicit OK, then make it. Don't change them, or write code that depends on a part not yet approved, without that OK.
- **Work gradually.** Do one step at a time, and stop at the end of each step to review it with Dov before starting the next.

## Terms (Dov, 12 Dec)

- **Phases of the panel:** Introduction (15 min, the chairs), Debate 1 (30 min), Debate 2 (30 min), Conclusion (15 min). Each debate has two phases: **Statements** (15 min, the 4 panelists, one statement each) and **Q&A** (15 min, the audience). In the export: `opening`, `r1_statements`, `r1_audience`, `r2_statements`, `r2_audience`, `closing`.
- **Statement:** anything the extractor classifies: a panelist's statement, a panelist's answer in the Q&A, or an audience statement (what the older documents call a "message"). Each has a `statement_type`: argument, question or other.
- **`statement_type` = argument means a new argument on the map** (a rectangle for a panelist, a circle for the audience): a panelist statement's argument, `builds_on` or `issues_only`. A repeat (`adds_nothing_new`) and an answer's claim that builds on nothing (`unrelated_claim`, dropped) are `other`, though they make a claim (Dov, 12 Dec). The key for the simulated debates is `job-arguments/answer-key.md`.
- **Argument:** unchanged (a claim about the debate's issues, with any reasons given for it).
- **One map per debate:** the Introduction and the Conclusion are never mapped, nor anything sent during them.
- **What the extractor classifies:** the 4 panelist statements, the panelists' answers in the Q&A, and audience statements with **Strong** air time only. Not Maybe, not unrated, and not the questions from the floor or the screen (Dov, 12 Dec: "stick to the strong only").
- **Question from the floor:** an audience question with no message sent beforehand and no invitation to the mic. In the export it's a `floor` row under the chair's turn, with no `linked_id`. Ignored: anything the chair repeats from the floor or reads from the screen is credited to the chair (Dov, 12 Dec). The audience members invited to the mic (by the mic manager) are linked to their Strong statement.
- Use "Q&A", not "discussion". `SPEC.md`, the prompts and the Word document still use the older words ("message", "discussion"). Bring them in line as each step touches them, with Dov's OK on the wording.

## Working order

- **Debate 2 first** (`sample-data/debate-2/debate-2.csv`): build, run and check everything on debate 2 before debate 1 (Dov, 12 Dec). The map is per debate.
- **The steps** (one branch and one pull request each): 3 a checker and a baseline run; 4 the spec in today's terms, and audience statements up to the spec; 5 the panelists' answers on one timeline; 6 the extractor writes the map table itself, growing live; 7 later, live with the Panel Backchannel.

## Where things are

- `PanelMindMap - finding arguments, for discussion (12 Dec 2026).docx`: the high-level description of the arguments job, for discussion. Section 12 lists the columns used.
- `job-arguments/SPEC.md`: the exact rules. `job-arguments/prompts/`: the exact words sent to Claude. `find-arguments.mjs`: the code, which can lag behind the spec.
- `map-table/`: what the map reads (one row per argument, question or other item; 18 columns approved by Dov on 12 Dec), `issues.csv`, and examples with 20-second snapshots. The colleague building the map clusters by issue and refreshes every 20 seconds. On the map, **arguments are shapes: rectangles for panelists, circles for the audience** (the map builders, 12 Dec), clustered by issue. Each has a `main_issue`: the app's `argument_issue` rule (Instit-Action, then the family) applied to the argument's two most relevant issues (Dov, 12 Dec). The map builders get two files per debate and join them on `id`: `CleanedMessages-debate2.csv` (the 18 columns) and `Reactions-debate2.csv` (every 👍/👎, with `id` and `reacted_to`). `job-arguments/map-table.mjs` writes both.
- `sample-data/`: simulated exports only.

## Rules

- **Only simulated data** goes in this repository (it's public), never a real export. **The extractor may run on the real panel's export** (Dov, 14 Dec): on a laptop, in the git-ignored `private-data/` folder, which also holds its results. Nothing made from real data is committed or pushed: not the export, not the map files, not a run's report.
- **Keys:** `.env` at the repository root holds Dov's keys (`ANTHROPIC_API_KEY`, and others for later). It's git-ignored: never commit it, and never print, copy or quote its values. Pass it only to the run that needs it: `node --env-file=.env …`.
- **No names, ever:** never send a person's name to the AI or write one out ("a panelist", "the chair"; audience by row id).
- **`main` is protected:** work on a branch and open a pull request. Merging needs one approving review, except for Dov (repository admin), who may merge without one: `gh pr merge --squash --admin` (Dov, 12 Dec).
- **Commits** use the GitHub no-reply address set in the repository's git config. In Windows PowerShell, a commit message containing quotation marks gets split into separate arguments: write it to a file and use `git commit -F <file>`.
