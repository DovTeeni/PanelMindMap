# Job: Find the arguments of one debate

_Prompts: `prompts/system.md`, `prompts/split-statement.md`, `prompts/place-message.md`, `prompts/place-answer.md` · Issues: `debate-config.json` · Code: `find-arguments.mjs`, **one step behind** (see "Not yet in the code") · Last changed: 2026-12-12_

> **Changed 2026-12-12, step 6** (Dov): the job replays the debate as if live, judging each statement when it becomes known and adding its rows to the map files at once; the reactions file grows with it; a saved run can be replayed without the AI.
>
> **Changed 2026-12-12, night** (Dov): the map table's `links` column shows only links with confidence 0.5 or more; the arguments file keeps them all.
>
> **Changed 2026-12-12, evening** (Dov): questions from the floor are ignored, and what the chair repeats is credited to the chair; an answer is given everything said at the mic since the previous panelist spoke, with how each audience statement was judged; every answer gets a row in the table for the map.
>
> **Changed 2026-12-12** (Dov's terms): phases, statement, Q&A, question from the floor, `statement_type`; a statement naming people or a problem the issues leave out is an argument, unlike a request for a new topic (AS2 and AS5 in the answer key).
>
> **Changed 2026-12-11, night** (Dov's answers 1–4): a request to add an issue that gives a reason which is itself a claim is an argument (rule 9); questions are listed but never arguments (rules 9 and 16); the panelists' answers in the discussion become arguments when they make a new claim (rules 10–15, a new prompt, `place-answer.md`); the rule that only arguments already made can be related is kept (rule 6).
>
> **Changed 2026-12-11, later** (Dov: "any new argument must go beyond previous claims"): an answer is a new argument only when its new claim **builds on** claims already made (rule 12, with Dov's reviewers example); an answer whose claim builds on none is dropped (Dov: "drop"). The independent-claims test is only for splitting a statement (rule 4). To keep the two apart, an audience message related to no argument but to the issues is now called **issues only** (was "independent"; rule 9).

## Purpose

Find every argument made in one debate, for the map of the discussion: the panel's arguments in the four statements, the new claims in the panelists' answers, and the arguments the audience adds in its statements with Strong air time. For each argument that builds on another, say which one and what it adds. List the audience's questions apart. The map is per debate, is kept to a minimum, and never shows names: only whether a panelist or the audience made an argument.

## Words

- **Phases** (Dov, 12 Dec): Introduction (15 min, the chairs), Debate 1 (30 min), Debate 2 (30 min), Conclusion (15 min). Each debate has **Statements** (15 min: the 4 panelists, one statement each) and **Q&A** (15 min: the audience). In the export: `opening`, `r1_statements`, `r1_audience`, `r2_statements`, `r2_audience`, `closing`. **One map per debate:** the Introduction and the Conclusion are never mapped, nor anything sent during them.
- **Statement:** anything this job classifies: a **panelist statement** (one per panelist, in the Statements phase), a panelist's **answer** in the Q&A, or an **audience statement** (was "message") with Strong air time.
- **Argument:** a claim about one or more of the debate's issues, with any reasons given for it.
- **Claim:** a position someone takes: something they hold to be true, right, or to be done. A greeting, thanks, or a remark about the session or the technology is not a claim.
- **Request to add an issue:** a statement that only asks for a **new topic** to be added, naming what it would cover ("Industry partnerships need their own issue: funding, data access and independence"). Not a claim by itself; but when it gives a reason that is itself a claim, it is an argument. **A statement that says the issues leave out people, or a problem they face** ("None of the issues covers scholars from the Global South: visas, fees and access to data"), **makes a claim**: that the debate should address them. It is an argument.
- **Question:** an audience statement made only of questions, even when it hints at a position. Never an argument; listed apart. A statement that makes a claim and also asks a question is judged by its claim.
- **Question from the floor:** an audience question with no statement sent beforehand and no invitation to the mic by the mic manager. **Ignored** (Dov, 12 Dec): the uninvited audience is never classified, and whatever the chair repeats from the floor or reads out from the screen is credited to the chair, as the chair's words.
- **Independent claims** stand on their own. A **chain** (premises, reasons, examples or consequences leading to one final claim) is one argument, whose claim is the final one. This test is used only to decide whether one statement holds more than one argument (rule 4).
- **Builds on:** a new claim that goes beyond the claims of an established argument: it extends, qualifies, challenges or applies them, for example by answering a question or an objection about them.
- **Established argument:** one already made, by a panelist or the audience, before the statement being judged.
- **Answer:** a panelist's time at the mic in the debate's **Q&A**, with their own words.
- **`statement_type`:** what the map does with a statement. **argument:** a new argument on the map (a rectangle for a panelist, a circle for the audience): a panelist statement's argument, `builds_on` or `issues_only`. **question:** listed beside the map. **other:** everything else, including a repeat (`adds_nothing_new`) and an answer's claim that builds on nothing (`unrelated_claim`, dropped), though they make a claim (Dov, 12 Dec).

## Input

1. One **Export CSV** of the Panel Backchannel. The job also reads the export's reactions file, to write `Reactions-debateN.csv` (rule 17a). **One debate at a time:** if the file holds two, the user chooses one.
2. `debate-config.json`: the debate's title, its two aspects (A and B), and its issues with their descriptions, their families and Instit-Action (a copy of the Panel Backchannel's `config/panel.json`; the CSV has only the labels).

## Behavior

### No names

1. The panelists' and the chair's names (from `speaker_name` on their rows) are replaced by "a panelist" and "the chair" in every text sent to the AI or written out. The audience's names are never sent. The output keeps row ids only.

### The panel's statements

2. **A statement** is all of one panelist's own words (`utterance` rows with their `speaker_id`) in the debate's statements phase, in time order. The chair's words in between are left out. A time at the mic with no words gives no statement.
3. **One AI call per statement** (`split-statement.md`). The AI always gives the statement as one argument, and also: any explicit markers, its confidence (0 to 1) that the statement makes two or more independent claims, and the split it sees.
4. **The default is one argument per statement.** The app, not the AI, decides a split. It splits only when the AI sees more than one claim **and** either:
   - the speaker explicitly announced a further claim ("another claim I make is…"; a change of topic, or "first, second" for one claim's reasons, doesn't count); or
   - the AI's confidence is **above 0.8** (a Setting).
5. So there are at least 4 panel arguments from the statements. Each keeps the time of the chunk where it begins.

### One timeline

6. **Everything is judged on one timeline, in the order it becomes known:** a panelist statement when it ends; an audience statement when it is sent or, if sent during a panelist statement or an answer, when that ends; an answer when it ends. Each can be related only to arguments **already made** by the time it was sent (an audience statement) or the panelist got the mic (an answer): a statement's argument from the chunk where it begins, and every argument accepted before it. A new argument is established for everything after it. (Kept, Dov, 11 Dec night: the map grows over time.)
6a. **The job replays the debate as if live** (step 6, Dov, 12 Dec). It reads the export on a clock, from the debate's first row, and judges each statement at the moment it becomes known (rule 6), one at a time: the second of two waits for the first. As soon as the AI has decided, the statement's rows go into the map files (rule 17a). The AI's time is real: a row appears when its decision is made, some seconds after the statement became known. The clock runs in real time (`speed` 1, a Setting), faster for testing, or without waiting (`speed` 0) for checking runs. **Only the past:** the signals use only what has happened by the time a statement is judged. So an audience statement's Exchange signal is empty, because its sender gets the mic later (the answer then finds the statement from its side, rule 11), and a summary not yet written is left out.
6b. **A saved run can be replayed without the AI** (`--from <…-arguments.json>`): the same clock and files, each row added at the moment it became known, so the map builders can watch the files grow with no key and no cost.

### The audience statements

7. **Candidates:** the debate's audience statements with **Strong** air time (`mic_level` = strong; a Setting), whether or not they got the mic. Not Maybe, not unrated, and not the questions from the floor or the messages read from the screen (Dov, 12 Dec: "stick to the strong only").
8. **Three signals, worked out by the app** and given to the AI, which decides by the content:
   - **Exchange:** if the sender got the mic, the panelists who answered in the same exchange, their answers' summaries, and the arguments of those panelists' own statements. The answer may have been meant for an earlier floor speaker. In a replay, nothing yet (rule 6a).
   - **Timing:** who held the mic when the statement was sent; if a panelist was presenting, the arguments of that statement so far.
   - **Issues:** the established arguments that share an issue with the statement: the same issue, an issue and its family, or Instit-Action with either family.
   - Also, as a hint: the earlier automatic reading of the statement's ideas (`ideas_detail`), when there is one.
9. **One AI call per audience statement** (`place-message.md`). The AI decides in this order:
   1. Only questions → **question** (rule 16).
   2. No claim → **not an argument**. A request for a new topic with no claim as its reason is one of these; a statement saying the issues leave out people or a problem they face is not (see Words).
   3. Related to an established argument with no new claim (it only agrees or repeats) → **adds nothing new**: a link only.
   4. Related, with a new claim → **builds on**: a new argument stating only what is new, with "beyond" saying what it adds.
   5. A claim related to no established argument, but about the issues → **issues only**: a new argument (Dov's "second case").

   Their `statement_type`: question for 1; other for 2 and 3; argument for 4 and 5.

### The panelists' answers

10. **Candidates:** every answer (a panelist's time at the mic in the Q&A) with at least one word of their own. The chair's words are never arguments. Every answer is judged and gets a row in the table for the map, even when it makes no new argument (`statement_type` other), so the reactions to it have a row.
11. **What the app gives the AI:** the answer's own words; **everything said at the mic since the previous panelist spoke** (the previous answer, or the last statement), in time order: each audience statement voiced at the mic by an invited audience member, **with how it was judged** (for example "became A6" or "a question about A3"), and **the chair's words, including anything the chair repeats from the floor or reads out from the screen** (finding 1 of the answer key); the established arguments, with those of the same panelist's own statement marked "own statement"; and the established arguments that share an issue with the answer's tags. The chair's words are sent with every name replaced: the panel's and the chair's (rule 1), and the audience's, as "an audience member".
12. **An answer is a new argument only when it goes beyond the claims already made:** its new claim builds on the claims of one or more established arguments (Dov, 11 Dec). Dov's example: a statement claims that people will produce more papers, and therefore we will need more reviewers; an audience member asks how, when reviewers are few and have little time; the answer "we will need to use AI to help reviewers" is a new claim that builds on the statement, so it is a new argument.
    One AI call per answer (`place-answer.md`). The AI decides in this order:
    1. No claim (only thanks, agreement, handing the floor back) → **not an argument**.
    2. Its claim is already made by an established argument, the panelist's own statement included → **adds nothing new**: a link only.
    3. A new claim that builds on one or more established arguments → **builds on**: a new argument stating only what is new, with "beyond" saying what it adds.
    4. A claim that builds on no established argument → **unrelated claim**: dropped from the map: it is not an argument in the arguments file (Dov, 11 Dec: "drop"); in the table for the map it is a row with `statement_type` other (rule 10).

    Their `statement_type`: argument for 3; other for 1, 2 and 4.
13. **At most one new argument per answer:** its main new claim (Dov agreed, 11 Dec).
14. A new argument from an answer keeps the time the panelist got the mic.
15. An answer that builds on an audience argument links the panel to the floor: e.g. a panelist's answer extending the audience statement that was on the floor.
15a. **An answer to a question** builds on the argument the question was about. A question is never an argument (rule 16), so the answer links to the argument the question addresses, as in the reviewers example (Dov agreed, 11 Dec).

### Questions

16. **Questions are listed, never put on the map as arguments** (Dov, 11 Dec night: "questions add (support or criticize) but I want to keep the map to minimum"). Each question keeps its text, its time, the argument it addresses (if any) and its **lean** towards that argument: supportive, critical or neutral.

### Output

17. **The arguments file** (`…-arguments.json`, the job's full result), one debate:
    - every **argument**: id, name, claim, reasons (statements only), issues, aspect, origin (panel statement, panel answer, or audience), the time it was made, the rows it came from (row ids, never names), what it builds on (argument ids with the relation), and what it adds ("beyond");
    - every **link** that is not a new argument: an audience statement or answer that adds nothing new, with the argument it relates to and how;
    - every **question**: text, time, the argument it addresses, and its lean;
    - the full record of each AI answer, for checking.
17a. **The two files for the map** (names chosen by Dov, 12 Dec), written by the job as the replay goes (rule 6a), each change into a temporary file then swapped in, so a reader never sees half a file. `map-table.mjs` can rebuild them from an arguments file afterwards. The map builders join them on `id`:
    - **`CleanedMessages-debateN.csv`:** one row per argument, question or other statement, with its `statement_type`, in the 18 columns of `map-table/README.md` (approved by Dov, 12 Dec). Rows are only added at the end, in the order they become known: a panelist statement's arguments when the statement ends; an audience statement when it is sent or, if sent during a panelist statement, when that statement ends; an answer when it ends, and an audience statement sent during an answer when that answer ends. `map-table.mjs` also writes the table as it stood every 20 seconds (`snapshots/HH-MM-SS.csv`). Its `links` column shows only links with confidence 0.5 or more (`linkConfidence`), so the map draws the strong lines; a row whose links are all weaker keeps its strongest one. The arguments file keeps every link.
    - **The main issue** (`main_issue`, which the map clusters by): the Panel Backchannel's `argument_issue` rule applied to the argument's two most relevant issues. One from Institutions and one from Action → Instit-Action; two narrower issues of the same family → that family; otherwise the most relevant issue. Other (uncategorized) counts only when there is no real issue (Dov, 12 Dec).
    - **`Reactions-debateN.csv`:** every 👍/👎 of the debate as exported, without the speaker's name, plus `id`, the row it belongs to, and `reacted_to`, what was at the mic. A reaction goes to whoever holds the mic: a panelist's turn (split by time when a statement gave more than one argument), or an audience member invited to the mic to voice their statement. In a replay, the reactions given during a turn at the mic are added when that turn ends and is decided, with their row's `id` (empty for the chair, or a turn with no row).
18. **The report** (to read): the arguments in the order made; each statement's decision and why; then each audience statement and answer in time order, with its signals, decision and why; then the questions.

### The AI

19. **Model:** Claude Opus 5.5 (`claude-opus-5-5`), effort high, its answer in a fixed format (below). If Claude declines a request, a fallback model answers it.
20. **Calls:** one per panelist statement, one per Strong audience statement and one per answer: about 14 a debate in the samples (4 + 5 + 5), about $0.40 a debate.
21. **If a call fails,** that panelist statement, audience statement or answer is recorded as failed, and the job goes on.

## The three prompts: blanks and answers

All three share `prompts/system.md`. Its blanks: `{panel title}`, `{debate title}`, `{aspect A}`, `{aspect B}`, `{issues}` (one line per issue: id · label, "part of" its family when narrower · description).

### `split-statement.md`: one per statement

- **Blanks:** `{statement}` (the words in numbered chunks, one per `utterance` row: "[1] …"); `{tags}` (the labels of the app's issue tags on the statement's words, or "none").
- **The AI returns:**
  - `as_one`: the statement as one argument;
  - `explicit_markers`: a list of chunk number and exact words, possibly empty;
  - `independent_claims_confidence`: 0 to 1;
  - `split`: the arguments in order;
  - `why`: one or two sentences.
- **Each argument** has:
  - `name`, `claim`;
  - `reasons`: up to 3;
  - `issues`: up to 3 issue ids from the list;
  - `aspect`: A, B, both or neither;
  - `starts_at_chunk`;
  - `evidence`: an exact quote of up to 25 words.

### `place-message.md`: one per Strong audience statement

- **Blanks:**
  - `{statement}`, `{ticked issues}` (labels), `{sent}` (HH:MM:SS), `{phase}` (today's name: 'Debate 2: Statements' or 'Debate 2: Q&A');
  - `{established}`: one line per argument: id · name · claim · issues · made at · by the panel or the audience;
  - `{exchange}`, `{timing}`, `{issue matches}` (rule 8, each in one plain sentence);
  - `{ideas}`: each idea's type, aspect, stance, novelty and wording, or "none".
- **The AI returns:**
  - `has_claim`, `claim_reading`;
  - `decision`: question, not_an_argument, adds_nothing_new, builds_on or issues_only;
  - `question_lean`: supportive, critical, neutral, or none when not a question;
  - `related`: a list of `argument_id` (an established id), `relation` (supports, challenges, extends, qualifies, applies or asks_about), `signals` (exchange, timing, issues, content) and `confidence` (0 to 1);
  - `new_argument`: `name`, `claim`, `beyond`, `issues`, `aspect`, empty unless builds_on or issues_only;
  - `why`.

### `place-answer.md`: one per answer

- **Blanks:**
  - `{answer}`: the panelist's own words in the answer;
  - `{on the floor}`: everything said at the mic since the previous panelist spoke, one line per item in time order, with its time: `an audience member at the mic: "…" (became A6)` (or "a question about A3", "adds nothing new to A2", "not an argument"), and `the chair: "…"`; or "nothing since the previous panelist spoke";
  - `{start}`, `{end}`: HH:MM:SS;
  - `{established}`: as for audience statements, with "own statement" on the same panelist's statement arguments;
  - `{issue matches}`.
- **The AI returns:**
  - `has_claim`, `claim_reading`;
  - `decision`: not_an_argument, adds_nothing_new, builds_on or unrelated_claim;
  - `related`: a list of `argument_id`, `relation` (repeats, supports, challenges, extends, qualifies or applies), `signals` (floor, own statement, issues, content) and `confidence`;
  - `new_argument` as for audience statements, empty unless builds_on;
  - `why`.

### Rules the app applies, not the AI

- The split (rule 4).
- A new argument is created only with a claim (has_claim true): for an audience statement, builds_on or issues_only; for an answer, builds_on only.
- An `argument_id` the AI gives that is not established is dropped.
- Builds_on with no related argument left becomes issues_only for an audience statement, and unrelated_claim for an answer.

## Settings

| Setting | Value | What it does |
|---|---|---|
| `model` | `claude-opus-5-5` | The AI |
| `effort` | `high` | How hard it thinks |
| `splitConfidence` | 0.8 | A statement splits without an explicit marker only above this |
| `linkConfidence` | 0.5 | A link goes in the map table's `links` column only at or above this |
| `audienceLevels` | `strong` | Which air time makes an audience statement a candidate |
| `speed` | 1 | How fast the replay's clock runs: 1 is real time, 4 is four times faster, 0 doesn't wait (for checking runs) |

## Not yet in the code

**Step 6 (rules 6, 6a, 6b and 17a) is not in the code yet:** `find-arguments.mjs` judges the panel statements first and then the rest, all at once, and `map-table.mjs` writes the map files afterwards. The results in `out/` are still the first version (11 Dec, evening).

## Open questions and known gaps

- **"Made only of questions"** (rule 9, Dov agreed): a rhetorical question alone ("Is that integration or decoration?") is a question, not an argument, to keep the map small. An audience statement that makes a claim before its question is judged by the claim.
- The **issues signal** is broad: an audience statement ticking a family in general (e.g. Institutions) matches every argument with any of its narrower issues.
- In the first version, all 8 sample statements gave one argument each (confidence 0.15 to 0.35). The split was tested on two test copies that glue two statements together: the announced one split on the marker, the unannounced one at confidence 0.85, close to 0.8.
