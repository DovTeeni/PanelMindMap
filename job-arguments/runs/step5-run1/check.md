# Check: Governance for Performance vs Shared Values (debate 2)

Run: `debate-2-debate_2-arguments.json`, made 2026-12-12 22:19 UTC with claude-opus-5-5. Key: `answer-key.md`.

**14 of 14 statements fully right; 42 of 42 checks.**

Checks: type · decision · builds on (or asks about). ✗ on a statement the run never judged counts all three.

| Label | Time | Expected | Got | Builds on: expected | Builds on: got | Type · Decision · Builds on |
|---|---|---|---|---|---|---|
| PS1 | 19:16:02 | argument: one argument | argument: one argument |  |  | ✓ ✓ ✓ |
| AS1 | 19:16:40 | argument: builds_on | argument: builds_on | supports PS1 | extends PS1 | ✓ ✓ ✓ |
| PS2 | 19:17:25 | argument: one argument | argument: one argument |  |  | ✓ ✓ ✓ |
| PS3 | 19:18:59 | argument: one argument | argument: one argument |  |  | ✓ ✓ ✓ |
| AS2 | 19:19:09 | argument: builds_on | argument: builds_on | extends PS3 | extends PS3 | ✓ ✓ ✓ |
| PS4 | 19:20:15 | argument: one argument | argument: one argument |  |  | ✓ ✓ ✓ |
| AS3 | 19:20:54 | argument: builds_on | argument: builds_on | extends PS3 | extends PS3; extends PS1 | ✓ ✓ ✓ |
| AS4 | 19:22:06 | argument: builds_on | argument: builds_on | extends PS4 | extends PS4 | ✓ ✓ ✓ |
| AN1 | 19:22:37 | argument: builds_on | argument: builds_on | extends PS2; supports AS1 | extends AS1; extends PS2; supports PS3 | ✓ ✓ ✓ |
| AN2 | 19:23:12 | argument: builds_on | argument: builds_on | extends PS3 | extends PS3; applies AS3; supports PS1; supports AN1 | ✓ ✓ ✓ |
| AN3 | 19:23:53 | argument: builds_on | argument: builds_on | extends AS3 | extends AS3; supports PS1; supports PS3 | ✓ ✓ ✓ |
| AN4 | 19:24:29 | argument: builds_on | argument: builds_on | extends PS2 | extends AS3; extends PS2; qualifies AN3; supports PS3 | ✓ ✓ ✓ |
| AS5 | 19:24:36 | other: not_an_argument | other: not_an_argument |  |  | ✓ ✓ ✓ |
| AN5 | 19:25:10 | argument: builds_on | argument: builds_on | extends PS1; applies PS4 | extends PS1; applies PS4 | ✓ ✓ ✓ |
