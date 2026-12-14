# PanelMindMap

**A collective mind map to navigate large-audience idea generation and feedback during an expert panel.**

## Why

The conversations between researchers at conferences are a source of knowledge: they generate it, share it and test it critically. An expert panel that talks live with its audience is a chance to produce new ideas and bring diverse views together. An AI-assisted *intelligent backchannel* can raise the quality of the many conversations that run in parallel. It must also keep participants from being overloaded.

PanelMindMap builds a collective mind map of those conversations. It helps participants follow the discussion the expert panel leads and add to it. The map is dynamic and gives a simplified picture of how the conversations progress.

## Plan of action

1. Review the task and its challenges
2. Set up the GitHub infrastructure
3. Literature review
4. Build the map structure
5. Design the format of the map
6. Add animations with instant reactions
7. Test with simulated data
8. Future: link to the main backchannel system

## What is here

| Path | What it holds |
|---|---|
| `HackaPitchRecruit.docx` | The hackathon pitch |
| `PanelMindMap - *.docx` | Working notes: finding the arguments, and the issues and their colors |
| `sample-data/` | Simulated Panel Backchannel exports (CSV): two debates and a whole run, each with audience reactions |
| `job-arguments/` | `find-arguments`: a Node job that uses Claude to find the arguments of one debate. See its [README](job-arguments/README.md) and [SPEC](job-arguments/SPEC.md). `map-table.mjs` writes its result as the map table |
| `map-table/` | **What the map reads:** one row per argument, question or other item, ready to cluster by issue; `issues.csv` (labels, families, colors); examples with a snapshot every 20 seconds. See its [README](map-table/README.md) |
| `mindmap/` | **The mind map:** reads the map table and shows the arguments as they emerge, with a manager view and an audience view. See its [README](mindmap/README.md) |
| `printMM/` | Spec and prompts for printing the mind map |

## Data

Only **simulated** data belongs in this repository (`is_sim = true`), never a real export. The extractor may run on the real panel's export on a laptop, in the git-ignored `private-data/` folder: nothing made from it is committed.

## Working as a team

Work on a branch, open a pull request, have a teammate review it, then merge it into `main`. Never push to `main` directly.
