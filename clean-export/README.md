# clean-export

Turns one **Export CSV** of the Panel Backchannel (71 columns) into a **clean CSV** (17 columns) that the other PanelMindMap jobs work from.

- **Columns:** only the 16 the jobs use, listed in section 12 of *PanelMindMap – finding arguments*, in that order. One column is added: `statement_type`.
- **Rows:** all of them, in time order. Nothing is dropped, so the ids that link rows (`at_mic_id`, `body_id`, `linked_id`) still point to rows in the file.
- **No names** (section 8): `speaker_name` becomes `a panelist`, `the chair` or `an audience member`. `speaker_id` stays, so one person's rows can still be grouped.

## Run it

Node 20 or later, no `npm install` needed. From the repository root:

```
node clean-export/clean-export.mjs sample-data/debate-1/debate-1.csv
```

This writes `sample-data/debate-1/debate-1-clean.csv`. Add `--out <file>` to write somewhere else. The input must be the Export CSV, not the `-reactions` file: the script stops and says so if columns are missing.

## Example files

Made from the simulated data (12 Dec 2026):

| File | Rows |
|---|---|
| [`sample-data/debate-1/debate-1-clean.csv`](../sample-data/debate-1/debate-1-clean.csv) | 180 |
| [`sample-data/debate-2/debate-2-clean.csv`](../sample-data/debate-2/debate-2-clean.csv) | 175 |
| [`sample-data/whole-run/whole-run-clean.csv`](../sample-data/whole-run/whole-run-clean.csv) | 360 (both debates) |

## The 17 columns

| # | Column | What it holds |
|---|---|---|
| 1 | `id` | Row identity |
| 2 | `kind` | `utterance` (words spoken), `summary`, `audience` (a message), `at_mic` (a turn at the mic), `voiced` (a message read at the mic), `floor`, `screen` |
| 3 | `role` | `panelist`, `chair` or `audience` |
| 4 | `debate` | `debate_1` or `debate_2` |
| 5 | `panel_phase` | `opening`, `r1_statements`, `r1_audience`, `r2_statements`, `r2_audience`, `closing` |
| 6 | `timestamp_utc` | When the row happened |
| 7 | `ended_at` | `at_mic` rows: when the turn at the mic ended |
| 8 | `speaker_id` | Who spoke, as an id (`chair`, `aud-13`…) |
| 9 | `speaker_name` | `a panelist`, `the chair` or `an audience member`: never a name |
| 10 | `text` | The words: statement, answer, summary or message |
| 11 | `issue_tags` | Issue ids, separated by `;` (e.g. `d1_t1;d1_t14`) |
| 12 | `mic_level` | Audience messages: `strong`, `maybe` or empty |
| 13 | `ideas_detail` | Audience messages: the earlier automatic reading of the message's ideas |
| 14 | `at_mic_id` | The turn at the mic that words and summaries belong to |
| 15 | `body_id` | `at_mic` rows: the exchange a turn belongs to |
| 16 | `linked_id` | `at_mic` rows: from a floor speaker's turn to the message they sent |
| 17 | `statement_type` | **New.** `argument`, `question` or `other` |

### `statement_type`

| Value | Meaning |
|---|---|
| `argument` | A claim about one or more of the debate's issues, with any reasons given for it |
| `question` | A message made only of questions, even if it hints at a position. Listed beside the map, never an argument |
| `other` | No claim: greetings, thanks, handing over the floor, remarks about the session or the technology |
| *(empty)* | Not classified yet, or a row with no text (`at_mic`) |

**For now the column is empty in every row.** A later job will fill it, so the format is fixed but the values aren't in yet. Code that reads the clean file should accept an empty value.

## Known gap

Only `speaker_name` is anonymized. Names said aloud stay in `text`: in the simulated data the chair says "Panelist 1, would you start us off?". In a real export those would be real names. Real exports never go in this repository.
