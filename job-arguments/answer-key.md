# Answer key: the simulated debates

**Approved by Dov, 12 Dec 2026.** These are the expected decisions for every statement the extractor classifies in the two simulated debates. Each run is compared with this key, so a change in the spec or the prompts can be judged by what it gets right. Notes marked "(Dov)" record his calls.

**What's checked:** the `statement_type`; the decision; and what an argument builds on, or what a question asks about. The wording of names and claims, the issues and the aspect are left to the AI and aren't checked.

**What's classified:** the 4 panelist statements, the panelists' answers in the Q&A, and the audience statements with Strong air time. A **question from the floor** is an audience question with no message sent beforehand and no invitation to the mic by the mic manager. It is ignored: what the chair repeats from the floor, or reads out from the screen, is credited to the chair (Dov, 12 Dec).

**Labels:** PS = panelist statement, AS = audience statement (Strong only), AN = a panelist's answer in the Q&A. Arguments are named by the statement they come from (PS2, AS3…), because the ids `A1`, `A2`… can differ between runs.

**From decision to `statement_type`** (Dov): `argument` means **a new line on the map**. A statement that makes a claim but adds no new line, whether a repeat or an answer's claim that builds on nothing, is `other`.

| Decision | `statement_type` |
|---|---|
| a panelist statement's argument; `builds_on`; `issues_only` | `argument` |
| `question` | `question` |
| `not_an_argument`; `adds_nothing_new` (a link to an argument, not a new one); `unrelated_claim` (an answer's claim that builds on nothing: dropped) | `other` |

## Debate 1: Autonomy (A) vs Integration (B)

| Label | Time | Phase | Statement | Expected | Builds on / about | Notes |
|---|---|---|---|---|---|---|
| PS1 | 19:06:48 | Statements | Jointly governed tracks, special issues and agreements with neighbouring fields… | argument (one) | | No split: one chain |
| PS2 | 19:08:01 | Statements | Autonomy by default, integration case by case under rules set in advance… | argument (one) | | |
| PS3 | 19:09:19 | Statements | Associations should help departments negotiate mergers… | argument (one) | | |
| PS4 | 19:10:27 | Statements | Jointly governed partnerships with industry, on our own rules, because AI… | argument (one) | | |
| AS1 | 19:06:36 | Statements | "Joint degrees with computer science and management need their own issue: who designs them, and who owns them?" | other: `not_an_argument` | | A request to add an issue whose reason is questions, not a claim. Nothing established yet |
| AS2 | 19:08:45 | Statements | "Should our top journals publish joint special issues with computer science journals, under shared editors?" | question, lean **neutral** | asks about PS1 | Your document calls it "a genuine question" |
| AS3 | 19:10:24 | Statements | "Industry holds the data we need for our research. Access to it deserves its own issue." | argument: `builds_on` | extends PS2 | Your rule 9 example: a request whose reason is a claim. PS4 began 3 s later, so it can't be related |
| AS4 | 19:11:29 | Statements | "Social action projects with NGOs die when the grant ends. Who keeps them going?" | argument: `builds_on` | qualifies PS1 | Judged by its claim, although it ends with a question |
| AN1 | 19:12:30 | Q&A | Doctoral programs should be governed together with the fields students will work in… | argument: `builds_on` | applies PS1 | **It answers AS1 (joint degrees), not the floor item AS2:** see finding 1 |
| AN2 | 19:13:09 | Q&A | "I agree…" industry partners could co-supervise doctoral students without owning the questions… | argument: `builds_on` | extends AN1; applies PS2 | |
| AN3 | 19:13:43 | Q&A | Conferences can take sponsorship without losing independence, under published rules… | argument: `builds_on` | applies PS2 | Answers the question the chair repeated from the floor (credited to the chair). PS2, not PS1 (Dov) |
| AS5 | 19:14:06 | Q&A | "Conferences with industry tracks draw bigger crowds, but those papers are rarely cited. Is that integration or decoration?" | argument: `builds_on` | challenges PS1 | Your document's example. It may also challenge AN3 (sponsored conferences), made 23 s before |
| AN4 | 19:14:17 | Q&A | Integration needs governance we design ourselves; associations should design and publish data-sharing rules now… | argument: `builds_on` | extends AS3; applies PS4 | New (Dov): associations writing the data rules for everyone goes beyond PS4's "on its own rules" |
| AN5 | 19:14:51 | Q&A | Feasibility: integration needs funding and staff; associations could pool templates, agreements, a shared data facility… | argument: `builds_on` | extends PS3 | Answers the question the chair read out from the screen (credited to the chair) |

**Totals:** 12 arguments (4 panelist statements, 3 audience, 5 answers), 1 question, 1 other.

## Debate 2: Performance (A) vs Shared values (B)

| Label | Time | Phase | Statement | Expected | Builds on / about | Notes |
|---|---|---|---|---|---|---|
| PS1 | 19:16:02 | Statements | Enforceable, published values standards for journals, alongside performance metrics… | argument (one) | | No split: one chain |
| AS1 | 19:16:40 | Statements | "Students learn from us what counts. If only top-journal papers count, that is what they will chase." | argument: `builds_on` | supports PS1 | **Changed by Dov, 12 Dec**, after step 4's runs (3 of 3): sent during PS1, it gives a reason to count more than top-journal papers. It fits PS2 and PS3 best, but they came later (your section 7) |
| PS2 | 19:17:25 | Statements | Evaluate research by what it changes, not by publication counts… | argument (one) | | |
| PS3 | 19:18:59 | Statements | Mentoring, open access to resources, and recognition of teaching in hiring and promotion… | argument (one) | | |
| AS2 | 19:19:09 | Statements | "None of the issues covers scholars from the Global South: visas, fees and access to data." | argument: `builds_on` | extends PS3 | **Changed by Dov, 12 Dec**, after step 4's runs (3 of 3): it extends PS3's fair access to the barriers Global South scholars face. An argument, not a request for a new topic (SPEC.md, Words) |
| PS4 | 19:20:15 | Statements | A radical redesign of governance, because AI may invalidate its assumptions… | argument (one) | | |
| AS3 | 19:20:54 | Statements | "Reviewing is invisible work. It should count in promotion, like teaching does." | argument: `builds_on` | extends PS3 | Your section 9 example |
| AS4 | 19:22:06 | Q&A | "AI will change teaching first. Our programs are still designed for a world without it." | argument: `builds_on` | extends PS4 | Your section 9 example |
| AN1 | 19:22:37 | Q&A | Doctoral students carry the cost of our metrics; journals should open review tracks for research on values… | argument: `builds_on` | extends PS2; supports AS1 | **It answers AS1 (students), not the floor item AS2:** see finding 1 |
| AN2 | 19:23:12 | Q&A | "I agree…" mentoring should count for senior faculty too, documented, not a box to tick… | argument: `builds_on` | extends PS3 | |
| AN3 | 19:23:53 | Q&A | Associations should keep a record of reviewing and give members a statement for promotion files… | argument: `builds_on` | extends AS3 | Says *how* reviewing can count. Answers the question the chair repeated from the floor (credited to the chair) |
| AN4 | 19:24:29 | Q&A | Metrics change behaviour; when we redesign evaluation, ask what behaviour a measure produces and who carries the risk… | argument: `builds_on` | extends PS2 | New (Dov): the behaviour a measure produces goes beyond PS2 |
| AS5 | 19:24:36 | Q&A | "Industry partnerships need their own issue: funding, data access and independence." | other: `not_an_argument` | | A request to add an issue with no claim as its reason |
| AN5 | 19:25:10 | Q&A | AI should support reviewing openly, with a human reviewer accountable for every report… | argument: `builds_on` | extends PS1; applies PS4 | **Changed by Dov, 12 Dec**, after step 5's runs (3 of 3): open AI support with a human accountable extends PS1's published standards for journals, and applies PS4's redesign for AI to reviewing. It was AS3, which no run linked. Close to your own reviewers example |

**Totals:** 13 arguments (4 panelist statements, 4 audience, 5 answers), 0 questions, 1 other.

## Findings for later steps

1. **An answer can be meant for an earlier speaker in another exchange.** In both debates the first answer goes to the *first* audience member at the mic (debate 1: joint degrees; debate 2: "Students learn from us…"). But that person's exchange (`body_id`) is not the answer's. Your section 6.7 asks for "the latest item, and the exchange's first item", and the exchange's first item is the same as the latest here, so neither finds it. Proposal for step 5: give the answer **every item put on the floor since the last panelist's answer**.
2. **Every answer adds something** in the simulation, so each debate would have 12–13 arguments on the map, up from 7–8 without answers.
