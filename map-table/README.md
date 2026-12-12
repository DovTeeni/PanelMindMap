# The map table

What the map reads: **one row per argument, question or other item** of one debate, as the arguments job decided them. On the map, issues are the nodes and each argument is a line pointing at its main issue. The map never shows names, and the table holds none.

| File | What it is |
|---|---|
| [`examples/debate-2/CleanedMessages-debate2.csv`](examples/debate-2/CleanedMessages-debate2.csv) | The whole table for debate 2 (`examples/debate-1/map-table.csv` for debate 1, for now) |
| [`examples/debate-2/Reactions-debate2.csv`](examples/debate-2/Reactions-debate2.csv) | Every 👍/👎 of debate 2, as exported without the speaker's name, plus two columns. **`id`:** the table row it belongs to; join on it. **`reacted_to`:** what was at the mic: `panelist statement`, `answer`, `audience statement` or `chair` (anything the chair repeats from the floor or reads out from the screen is credited to the chair). A reaction goes to whoever holds the mic: a panelist's turn (a split statement's reactions go to the argument being made at the time), or an audience member invited to the mic to voice their statement. Empty `id`: the chair, or an answer not yet in the table. Use `given_at` to replay it every 20 seconds |
| `examples/debate-N/snapshots/HH-MM-SS.csv` | The table as it stood at that moment (UTC), every 20 seconds of the debate: to test a map that refreshes every 20 seconds |
| [`issues.csv`](issues.csv) | Every issue's label, family and colors, keyed by id |

CSV, UTF-8 (no BOM). Where a cell holds several values, they're separated by `;`. GitHub shows each file as a table.

## Terms

- **Phases of the panel:** Introduction (15 min, the chairs), Debate 1 (30 min), Debate 2 (30 min), Conclusion (15 min). Each debate has two phases: **Statements** (15 min: the 4 panelists, one statement each) and **Q&A** (15 min: the audience, and the panelists' answers).
- **Statement:** anything said or sent that the extractor classifies: a panelist's statement, a panelist's answer in the Q&A, or an audience statement (a message the audience sends, at any time of the debate).
- **`statement_type`:** what the map does with a statement: see the table below.
- **Argument:** a claim about one or more of the debate's issues, with any reasons given for it.
- **One map per debate.** The Introduction and the Conclusion are never in it, nor anything sent during them.

### What each statement becomes

| Statement | Decision | Makes a claim? | New? | On the map | `statement_type` |
|---|---|---|---|---|---|
| **Panelist statement** | always an argument (split into two or more only if announced or the AI is very confident) | yes | yes | **a new line**, pointing at its main issue | argument |
| Audience statement or answer | `builds_on` | yes | yes: goes beyond an argument already made | **a new line**, linked to that argument | argument |
| Audience statement | `issues_only` | yes | yes: related to no argument yet | **a new line**, no link | argument |
| Audience statement or answer | `adds_nothing_new` | yes | no: already said | no new line; at most a link | other |
| Answer | `unrelated_claim` | yes | yes, but builds on nothing | dropped | other |
| Audience statement | `question` | no | – | beside the map | question |
| Audience statement or answer | `not_an_argument` | no | – | nothing | other |

**`argument` means a new line on the map** (Dov). Lines between arguments only come from audience statements and answers: one panelist's statement is never linked to another's.

## The columns

| # | Column | Values | Example |
|---|---|---|---|
| 1 | `id` | `A1`, `A2`… for arguments; `Q1`… for questions; `O1`… for other. **Never changes, never reused** | `A7` |
| 2 | `statement_type` | `argument` (a new line on the map), `question` or `other`: see *What each statement becomes* | `argument` |
| 3 | `debate` | `debate_1` or `debate_2` | `debate_2` |
| 4 | `time` | When it was made, in UTC (ISO 8601): a panelist's argument from the moment it begins; an audience statement when it was sent | `2026-12-11T19:20:54.710Z` |
| 5 | `phase` | `statements` or `Q&A`: the debate's phase when it was made. Audience statements come in both | `statements` |
| 6 | `origin` | `panelist` or `audience`. With `phase`: a panelist in `statements` made it in their statement, a panelist in `Q&A` in an answer | `audience` |
| 7 | `name` | The line's label, at most 8 words. Arguments only | Count reviewing work in promotion decisions |
| 8 | `claim` | One sentence. For a question, the question; for other, the words of the statement | Peer reviewing is invisible academic work and should be formally credited in promotion criteria, just as teaching is. |
| 9 | `main_issue` | **Where the argument's line points first:** an id from `issues.csv`, which can be Instit-Action (see *The main issue* below) | `d2_t5` (Departments) |
| 10 | `family` | The main issue's family; the main issue itself when it has none (a family, a main issue, or Instit-Action) | `d2_t1` (Institutions) |
| 11 | `issues` | Up to 3 issue ids, most relevant first. For now only the main issue is used; the others may get lines later | `d2_t5;d2_t11;d2_t3` |
| 12 | `instit_action` | `yes` when the main issue is Instit-Action | `no` |
| 13 | `aspect` | `A`, `B`, `both` or `neither`: which of the debate's two aspects it's about | `both` |
| 14 | `links` | How arguments connect: `argument id:relation`. For an argument, the arguments it builds on; for a question, the argument it asks about; for other, the argument it repeats or relates to. Relations: `supports`, `challenges`, `extends`, `qualifies`, `applies`, `repeats`, `asks_about`. Only links with confidence 0.5 or more; a row whose links are all weaker keeps its strongest. | `A3:extends;A1:extends` |
| 15 | `beyond` | What a building-on argument adds to the ones it links to | Extends the call to recognise teaching… |
| 16 | `lean` | Questions only: `supportive`, `critical` or `neutral` towards the argument they ask about | |
| 17 | `air_time` | `strong` for audience rows (only Strong statements are classified); empty for panelists | `strong` |
| 18 | `source_rows` | Export row ids, to trace a row back: a panelist's turn at the mic, or the audience statement | `2e567673-…` |

Columns 7–13 and 15 are empty for `other` rows, because they draw no line. `links` says what an `other` row relates to, if anything.

## The main issue

**Issues are the map's nodes, and arguments are lines** (perhaps arrows) that point at issues. Each argument's line links first to its main issue; lines to its other issues may come later.

The main issue follows the Panel Backchannel's own rule for `argument_issue` ("Instit-Action, then the family"), applied to **the argument's two most relevant issues** (Dov, 12 Dec):

1. One from Institutions and one from Action → **Instit-Action** (`d1_ia`, `d2_ia`): where the two families meet.
2. Two narrower issues of the same family → **that family**. For example, Departments and Associations → Institutions.
3. Otherwise → **the most relevant issue**.

Other (`uncategorized`) counts only when an argument has no real issue. In the examples, 3 of the 15 lines point at Instit-Action and 4 at a family. Instit-Action has no color: the map must choose one, for example half blue and half teal.

## Reading it every 20 seconds

- **Rows are only ever added, at the end of the file.** A row, once written, never changes, and an id is never reused. So the map can key on `id` and add only the rows it hasn't seen.
- **The file is always complete.** Each version is written to a temporary file, then swapped in, so a read never sees half a file.
- **A row appears once it's decided.** A panelist's statement gives its arguments when it ends. An audience statement sent during it waits until then, because it's judged against that statement.
- **Rows are in the order they become known** (approved by Dov). That's almost always the order of `time`. The exception is an audience statement sent in the few seconds between a panelist getting the mic and their first words: it's judged after that panelist's statement, so it comes after its argument. Debate 1 has one: `A5` (19:10:24) comes after `A4` (19:10:27).

## `issues.csv`

| Column | What it holds |
|---|---|
| `id` | The issue's id. **Key on it:** the moderator can rename issues during the session, but an id and its color never change |
| `label` | The name shown today |
| `family` | The family's id, for a narrower issue; empty for a family or a main issue |
| `color` | The issue's color, for boxes and dots |
| `text_color` | The issue's name written in its color, a little darker so it stays readable |

The values come from *Panel Backchannel: the issues and their colors* (12 Dec 2026). Every id, label and family matches `job-arguments/debate-config.json`. Some rows need a note:
- **Instit-Action** (`d1_ia`, `d2_ia`) has no color: a map that shows it must choose one, for example half blue and half teal.
- **Other** (`uncategorized`) is grey. Its text color isn't in the colors document, so it's computed with the document's rule: `#565C67`.
- **Backchannel / IT** (`d2_bit`) appears only in Debate 2's Closing.
- **Never green or red:** those mean 👍 / 👎.

## The examples

These were made from the first version's results (`job-arguments/out/`, 11 Dec), with no new calls to Claude:

```
node job-arguments/map-table.mjs job-arguments/out/debate-2-debate_2-arguments.json sample-data/debate-2/debate-2.csv --out map-table/examples/debate-2
```

| Debate | Arguments | Questions | Other | Snapshots |
|---|---|---|---|---|
| 1 | 7 | 0 | 2 | 31 (19:05:40 to 19:15:40) |
| 2 | 8 | 0 | 1 | 32 (19:15:40 to 19:26:00) |

**Their limits.** The first version predates questions and panelists' answers. So there's no `question` row and no panelist row in `Q&A` yet, and `lean` is always empty. Debate 1's `O2` ("Should our top journals publish joint special issues…") is a question under the current rules, and will be a `Q` row once the job is updated. The time the AI takes to decide is ignored: a row appears in the snapshot taken just after it's known.
