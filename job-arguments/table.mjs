// PanelMindMap · the table for the map (map-table/README.md) and its reactions: the rows, the links column, the join
// of the reactions, and writing a file safely. Used by find-arguments.mjs, which writes the files as the replay goes
// (SPEC.md rule 6a), and by map-table.mjs, which rebuilds them from an arguments file afterwards.

import fs from 'node:fs';

export const COLUMNS = [
  'id', 'statement_type', 'debate', 'time', 'phase', 'origin', 'name', 'claim', 'main_issue', 'family', 'issues',
  'instit_action', 'aspect', 'links', 'beyond', 'lean', 'air_time', 'source_rows',
];

// ---- Reading a CSV: UTF-8, an optional BOM, quoted cells, CRLF or LF ----------------------------------------------
export function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\r') { /* CRLF */ }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

// ---- Writing: UTF-8, no BOM; written to a temporary file and then renamed, so a reader never sees half a file ------
const csvCell = (v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export function writeTable(file, rows, columns = COLUMNS) {
  const text = [columns, ...rows.map((r) => columns.map((c) => String(r[c] ?? '')))].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
  fs.writeFileSync(`${file}.tmp`, text, 'utf8');
  fs.renameSync(`${file}.tmp`, file);
}

// ---- The links column (rule 17a): only links with confidence 0.5 or more (linkConfidence, a Setting); a row whose
// links are all weaker keeps its strongest one. A link with no confidence at all is kept. --------------------------
export const LINK_CONFIDENCE = 0.5;
export function linksCell(list, confidence = (x) => x.confidence) {
  const scored = list.map((x) => ({ ...x, c: confidence(x) ?? 1 }));
  let kept = scored.filter((x) => x.c >= LINK_CONFIDENCE);
  if (!kept.length && scored.length) kept = [scored.reduce((best, x) => (x.c > best.c ? x : best))];
  return kept.map((x) => `${x.argument_id}:${x.relation}`).join(';');
}

// ---- The rows of one debate -----------------------------------------------------------------------------------
// debate: its entry in debate-config.json. rows: the export's rows of that debate.
export function tableOf(debate, rows) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const t = (s) => Date.parse(s);
  const family = (id) => debate.issues.find((i) => i.id === id)?.family || null;
  const top = (id) => family(id) || id;
  const IA = debate.instit_action.families;
  const isInstitAction = (ids) => ids.some((i) => top(i) === IA[0]) && ids.some((i) => top(i) === IA[1]);

  // The main issue: where an argument's line points first. The Panel Backchannel's rule for argument_issue
  // (Instit-Action, then the family), applied to the argument's two most relevant issues (Dov, 12 Dec):
  // 1. one from Institutions and one from Action -> Instit-Action;
  // 2. two narrower issues of the same family -> that family;
  // 3. otherwise -> the most relevant issue.
  // Other (uncategorized) counts only when there is no real issue.
  function mainIssue(ids) {
    const real = ids.filter((i) => i !== 'uncategorized');
    if (!real.length) return ids[0] || '';
    const two = real.slice(0, 2);
    if (isInstitAction(two)) return debate.instit_action.id;
    if (two.length === 2 && family(two[0]) && family(two[0]) === family(two[1])) return family(two[0]);
    return two[0];
  }

  function phaseOf(panelPhase) {
    if (panelPhase.endsWith('_statements')) return 'statements';
    if (panelPhase.endsWith('_audience')) return 'Q&A';
    // The map is per debate: the Introduction (opening) and the Conclusion (closing) are never in it.
    throw new Error(`Phase "${panelPhase}" is not part of a debate`);
  }

  // When a turn at the mic ends: its ended_at, or else its last words.
  function endOfTurn(turn) {
    if (turn.ended_at) return turn.ended_at;
    const words = rows.filter((r) => r.kind === 'utterance' && r.at_mic_id === turn.id);
    return words.length ? words[words.length - 1].timestamp_utc : turn.timestamp_utc;
  }

  // An argument's row. confidence(link) gives each of its links' confidence (for the links column).
  function argumentRow(a, confidence) {
    const ids = a.issues.map((i) => i.id ?? i);
    const main = mainIssue(ids);
    const row = {
      id: a.id, statement_type: 'argument', debate: debate.id, time: a.made_at, origin: a.origin.startsWith('panel') ? 'panelist' : 'audience',
      name: a.name, claim: a.claim, main_issue: main, family: main ? top(main) : '', issues: ids.join(';'),
      instit_action: main === debate.instit_action.id ? 'yes' : 'no', aspect: a.aspect, links: linksCell(a.builds_on, confidence), beyond: a.beyond || '',
    };
    if (a.origin === 'panel statement') Object.assign(row, { phase: 'statements', air_time: '', source_rows: a.source.at_mic_id });
    else if (a.origin === 'panel answer') Object.assign(row, { phase: 'Q&A', air_time: '', source_rows: a.source.at_mic_id });
    else {
      const m = byId.get(a.source.message_id);
      Object.assign(row, { phase: phaseOf(m.panel_phase), air_time: m.mic_level, source_rows: m.id });
    }
    return row;
  }

  // An audience statement judged but not made into an argument: a question (beside the map: the question in one
  // sentence, what it asks about, and its lean), or other (the words as written). A first-version result has no
  // question decision, so all of them are other. No id yet: ids for questions and other go in the order known.
  function audienceRow(r) {
    const m = byId.get(r.message_id);
    const question = r.decision === 'question';
    return {
      statement_type: question ? 'question' : 'other', debate: debate.id, time: m.timestamp_utc, phase: phaseOf(m.panel_phase), origin: 'audience',
      name: '', claim: question ? r.answer.claim_reading : r.text, main_issue: '', family: '', issues: '', instit_action: '', aspect: '',
      links: linksCell(r.related), beyond: '', lean: question ? r.question_lean || '' : '', air_time: m.mic_level, source_rows: m.id,
    };
  }

  // An answer that makes no new argument: other, so the reactions to it have a row (rule 10). Its claim is the
  // answer's main claim in one sentence, as Claude read it (an answer runs to a hundred words or more).
  function answerRow(r) {
    const turn = byId.get(r.at_mic_id);
    return {
      statement_type: 'other', debate: debate.id, time: turn.timestamp_utc, phase: 'Q&A', origin: 'panelist',
      name: '', claim: r.answer.claim_reading, main_issue: '', family: '', issues: '', instit_action: '', aspect: '',
      links: linksCell(r.related), beyond: '', lean: '', air_time: '', source_rows: turn.id,
    };
  }

  // The reactions' join (rule 17a). A reaction is given to whoever holds the mic: a panelist's turn is a row's
  // source_rows (a split statement's reactions go to the argument being made when each was given); an audience
  // member invited to the mic is linked (linked_id) to the audience statement that is the row. Add each row as it
  // is written; idOf(reaction) is then its row's id, or '' (the chair, or a turn with no row).
  function reactions() {
    const rowsOfTurn = new Map(); // turn id -> its rows, in time order
    const addTo = (turnId, e) => rowsOfTurn.set(turnId, [...(rowsOfTurn.get(turnId) || []), e].sort((x, y) => t(x.time) - t(y.time)));
    const add = (e) => {
      if (e.origin === 'panelist') addTo(e.source_rows, e);
      else for (const turn of rows.filter((r) => r.kind === 'at_mic' && r.linked_id === e.source_rows)) addTo(turn.id, e);
    };
    const idOf = (r) => {
      const list = rowsOfTurn.get(r.at_mic_id);
      if (!list) return '';
      return [...list].reverse().find((e) => t(e.time) <= t(r.given_at))?.id || list[0].id;
    };
    const reactedTo = (turnId) => {
      const turn = byId.get(turnId);
      if (!turn) return '';
      if (turn.role === 'panelist') return turn.panel_phase.endsWith('_statements') ? 'panelist statement' : 'answer';
      if (turn.role === 'audience') return 'audience statement';
      // Whatever the chair repeats from the floor or reads out from the screen is credited to the chair (Dov, 12 Dec).
      return 'chair';
    };
    return { add, idOf, reactedTo };
  }

  return { byId, mainIssue, phaseOf, endOfTurn, argumentRow, audienceRow, answerRow, reactions };
}

// The reactions file's columns: id and reacted_to, then the export's, without the speaker's name (no names, ever).
export const reactionColumns = (reactions) => ['id', 'reacted_to', ...Object.keys(reactions[0]).filter((c) => c !== 'speaker_name')];
