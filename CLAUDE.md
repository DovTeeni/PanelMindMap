# PanelMindMap

A collective mind map of an expert panel's debate: the arguments made, and how they relate. Hackathon project, December 2026.

## Dov approves the spec and the prompts

- **Dov must OK each part of the spec and the prompts.** This covers `job-arguments/SPEC.md`, everything in `job-arguments/prompts/`, and any other spec or prompt in this repository. Propose each change with its exact new wording, wait for Dov's explicit OK, then make it. Don't change them, or write code that depends on a part not yet approved, without that OK.
- **Work gradually.** Do one step at a time, and stop at the end of each step to review it with Dov before starting the next.

## Terms (Dov, 12 Dec)

- **Phases of the panel:** Introduction (15 min, the chairs), Debate 1 (30 min), Debate 2 (30 min), Conclusion (15 min). Each debate has two phases: **Statements** (15 min, the 4 panelists, one statement each) and **Q&A** (15 min, the audience). In the export: `opening`, `r1_statements`, `r1_audience`, `r2_statements`, `r2_audience`, `closing`.
- **Statement:** anything the extractor classifies: a panelist's statement, a panelist's answer in the Q&A, or an audience statement (what the older documents call a "message"). Each has a `statement_type`: argument, question or other.
- **Argument:** unchanged (a claim about the debate's issues, with any reasons given for it).
- **One map per debate:** the Introduction and the Conclusion are never mapped, nor anything sent during them.
- Use "Q&A", not "discussion". `SPEC.md`, the prompts and the Word document still use the older words ("message", "discussion"). Bring them in line as each step touches them, with Dov's OK on the wording.

## Where things are

- `PanelMindMap - finding arguments, for discussion (12 Dec 2026).docx`: the high-level description of the arguments job, for discussion. Section 12 lists the columns used.
- `job-arguments/SPEC.md`: the exact rules. `job-arguments/prompts/`: the exact words sent to Claude. `find-arguments.mjs`: the code, which can lag behind the spec.
- `map-table/`: what the map reads (one row per argument, question or other item; 18 columns approved by Dov on 12 Dec), `issues.csv`, and examples with 20-second snapshots. The colleague building the map clusters by issue and refreshes every 20 seconds. `job-arguments/map-table.mjs` writes it.
- `sample-data/`: simulated exports only.

## Rules

- **Only simulated data** goes in this repository (it's public), never a real export.
- **No names, ever:** never send a person's name to the AI or write one out ("a panelist", "the chair"; audience by row id).
- **`main` is protected:** work on a branch and open a pull request. Merging needs one approving review.
- **Commits** use the GitHub no-reply address set in the repository's git config. In Windows PowerShell, a commit message containing quotation marks gets split into separate arguments: write it to a file and use `git commit -F <file>`.
