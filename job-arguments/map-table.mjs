// PanelMindMap · writes the map table (see map-table/README.md) from the arguments job's result.
// For now it converts a first-version result (out/<name>-arguments.json); later the job writes the table itself.
// Also writes the table as it would stand every 20 seconds of the debate (snapshots/HH-MM-SS.csv), to test a
// map that refreshes every 20 seconds.
// With --reactions, also writes the debate's reactions (👍/👎), each with the id of the table row it belongs to.
// Files: CleanedMessages-debateN.csv, snapshots/HH-MM-SS.csv and Reactions-debateN.csv (names chosen by Dov, 12 Dec).
//
// Usage: node map-table.mjs <out/…-arguments.json> <the export CSV it was made from> --out <folder>
//          [--reactions <the export's -reactions CSV>]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SNAPSHOT_SECONDS = 20;

const COLUMNS = [
  'id', 'statement_type', 'debate', 'time', 'phase', 'origin', 'name', 'claim', 'main_issue', 'family', 'issues',
  'instit_action', 'aspect', 'links', 'beyond', 'lean', 'air_time', 'source_rows',
];

// ---- Reading the CSV (same rules as find-arguments.mjs) ----------------------------------------------------
function parseCsv(text) {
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

// ---- Writing: UTF-8, no BOM; written to a temporary file and then renamed, so a reader never sees half a file --
const csvCell = (v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
function writeTable(file, rows, columns = COLUMNS) {
  const text = [columns, ...rows.map((r) => columns.map((c) => r[c] ?? ''))].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
  fs.writeFileSync(`${file}.tmp`, text, 'utf8');
  fs.renameSync(`${file}.tmp`, file);
}

// ---- Main ---------------------------------------------------------------------------------------------------
const argv = process.argv.slice(2);
const opt = (name) => (argv.indexOf(`--${name}`) >= 0 ? argv[argv.indexOf(`--${name}`) + 1] : null);
const [resultFile, exportFile] = argv.filter((a, i) => !a.startsWith('--') && !['--out', '--reactions'].includes(argv[i - 1]));
const outDir = opt('out');
const reactionsFile = opt('reactions');
if (!resultFile || !exportFile || !outDir) {
  console.error('Usage: node map-table.mjs <out/…-arguments.json> <export.csv> --out <folder> [--reactions <…-reactions.csv>]');
  process.exit(1);
}

const result = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
const debateId = result.debate.id;
const fileTag = debateId.replace('_', ''); // debate_2 -> debate2
const rows = parseCsv(fs.readFileSync(exportFile, 'utf8')).filter((r) => r.debate === debateId);
const byId = new Map(rows.map((r) => [r.id, r]));
const t = (s) => Date.parse(s);

// Issues: families and Instit-Action, from debate-config.json.
const config = JSON.parse(fs.readFileSync(path.join(here, 'debate-config.json'), 'utf8'));
const debate = config.debates.find((d) => d.id === debateId);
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

// When a row becomes known (for the snapshots, rule 17a): a panelist statement's arguments when it ends; an answer when
// it ends; an audience statement when it is sent, but one sent during a panelist statement or an answer waits until
// that ends.
const statementTurns = result.arguments.filter((a) => a.origin === 'panel statement').map((a) => byId.get(a.source.at_mic_id));
const endOfTurn = (turn) => {
  if (turn.ended_at) return turn.ended_at;
  const words = rows.filter((r) => r.kind === 'utterance' && r.at_mic_id === turn.id);
  return words[words.length - 1].timestamp_utc;
};
const answerTurns = (result.audit.answers || []).filter((r) => !r.error).map((r) => byId.get(r.at_mic_id));
function knownAtOfMessage(sent) {
  const during = [...statementTurns, ...answerTurns].find((turn) => t(turn.timestamp_utc) <= t(sent) && t(sent) < t(endOfTurn(turn)));
  return during ? endOfTurn(during) : sent;
}

// The links column (rule 17a): only links with confidence 0.5 or more (linkConfidence, a Setting); a row whose links are
// all weaker keeps its strongest one. The arguments file keeps every link. An argument's builds_on has no confidence of
// its own: it comes from the result's links, by the new argument and the argument it builds on. A link with no
// confidence at all (none in the result) is kept.
const LINK_CONFIDENCE = 0.5;
const confidenceOf = new Map((result.links || []).filter((l) => l.new_argument).map((l) => [`${l.new_argument}|${l.argument_id}`, l.confidence]));
function links(list, confidence = (x) => x.confidence) {
  const scored = list.map((x) => ({ ...x, c: confidence(x) ?? 1 }));
  let kept = scored.filter((x) => x.c >= LINK_CONFIDENCE);
  if (!kept.length && scored.length) kept = [scored.reduce((best, x) => (x.c > best.c ? x : best))];
  return kept.map((x) => `${x.argument_id}:${x.relation}`).join(';');
}
const entries = [];

for (const a of result.arguments) {
  const ids = a.issues.map((i) => i.id);
  const main = mainIssue(ids);
  const row = {
    id: a.id, statement_type: 'argument', debate: debateId, time: a.made_at, origin: a.origin.startsWith('panel') ? 'panelist' : 'audience',
    name: a.name, claim: a.claim, main_issue: main, family: main ? top(main) : '', issues: ids.join(';'),
    instit_action: main === debate.instit_action.id ? 'yes' : 'no', aspect: a.aspect, links: links(a.builds_on, (x) => confidenceOf.get(`${a.id}|${x.argument_id}`)), beyond: a.beyond || '',
  };
  if (a.origin === 'panel statement') {
    const turn = byId.get(a.source.at_mic_id);
    Object.assign(row, { phase: 'statements', air_time: '', source_rows: turn.id, known_at: endOfTurn(turn), order: 0 });
  } else if (a.origin === 'panel answer') {
    const turn = byId.get(a.source.at_mic_id);
    Object.assign(row, { phase: 'Q&A', air_time: '', source_rows: turn.id, known_at: endOfTurn(turn), order: 0 });
  } else {
    const m = byId.get(a.source.message_id);
    Object.assign(row, { phase: phaseOf(m.panel_phase), air_time: m.mic_level, source_rows: m.id, known_at: knownAtOfMessage(m.timestamp_utc), order: 1 });
  }
  entries.push(row);
}

// Audience statements judged but not made into an argument: a question (beside the map: the question in one
// sentence, what it asks about, and its lean), or other (the words as written). A first-version result has no
// question decision, so all of them are other.
for (const r of result.audit.messages.filter((x) => !x.new_argument && !x.error)) {
  const m = byId.get(r.message_id);
  const question = r.decision === 'question';
  entries.push({
    statement_type: question ? 'question' : 'other', debate: debateId, time: m.timestamp_utc, phase: phaseOf(m.panel_phase), origin: 'audience',
    name: '', claim: question ? r.answer.claim_reading : r.text, main_issue: '', family: '', issues: '', instit_action: '', aspect: '',
    links: links(r.related), beyond: '', lean: question ? r.question_lean || '' : '', air_time: m.mic_level, source_rows: m.id,
    known_at: knownAtOfMessage(m.timestamp_utc), order: 1,
  });
}

// Answers that make no new argument: other, so the reactions to them have a row (rule 10). Their claim is the answer's
// main claim in one sentence, as Claude read it (an answer runs to a hundred words or more).
for (const r of (result.audit.answers || []).filter((x) => !x.new_argument && !x.error)) {
  const turn = byId.get(r.at_mic_id);
  entries.push({
    statement_type: 'other', debate: debateId, time: turn.timestamp_utc, phase: 'Q&A', origin: 'panelist',
    name: '', claim: r.answer.claim_reading, main_issue: '', family: '', issues: '', instit_action: '', aspect: '',
    links: links(r.related), beyond: '', lean: '', air_time: '', source_rows: turn.id, known_at: endOfTurn(turn), order: 0,
  });
}

// The file grows only at its end: rows in the order they become known. Ids for questions and other are given in
// that order.
entries.sort((x, y) => t(x.known_at) - t(y.known_at) || x.order - y.order || t(x.time) - t(y.time));
const next = { question: 1, other: 1 };
for (const e of entries) if (!e.id) e.id = `${e.statement_type === 'question' ? 'Q' : 'O'}${next[e.statement_type]++}`;
for (let i = 1; i < entries.length; i++) {
  if (t(entries[i].time) < t(entries[i - 1].time)) console.warn(`  note: ${entries[i].id} was made before ${entries[i - 1].id} but becomes known after it`);
}

// The whole table, then the snapshots: every 20 seconds of the clock, from the debate's first row to its last.
const snapDir = path.join(outDir, 'snapshots');
fs.rmSync(snapDir, { recursive: true, force: true });
fs.mkdirSync(snapDir, { recursive: true });
writeTable(path.join(outDir, `CleanedMessages-${fileTag}.csv`), entries);

const step = SNAPSHOT_SECONDS * 1000;
const first = Math.ceil(t(rows[0].timestamp_utc) / step) * step;
const last = Math.ceil(Math.max(...rows.map((r) => t(r.timestamp_utc)), ...entries.map((e) => t(e.known_at))) / step) * step;
let snapshots = 0;
for (let at = first; at <= last; at += step) {
  const name = new Date(at).toISOString().slice(11, 19).replace(/:/g, '-');
  writeTable(path.join(snapDir, `${name}.csv`), entries.filter((e) => t(e.known_at) <= at));
  snapshots++;
}

// The reactions: every 👍/👎 of this debate, as exported, without the speaker's name (no names, ever), plus two
// columns: id, the table row it belongs to, and reacted_to, what was at the mic. A reaction is given to whoever holds
// the mic: a panelist's turn is the row's source_rows (a split statement's reactions go to the argument being made
// when each was given); an audience member invited to the mic is linked (linked_id) to the audience statement that
// is the row. Empty id: a turn with no row (the chair, or an answer not yet in the table).
if (reactionsFile) {
  const rowsOfTurn = new Map(); // turn id -> its rows, in time order
  const addRow = (turnId, e) => rowsOfTurn.set(turnId, [...(rowsOfTurn.get(turnId) || []), e].sort((x, y) => t(x.time) - t(y.time)));
  for (const e of entries) {
    if (e.origin === 'panelist') addRow(e.source_rows, e);
    else for (const turn of rows.filter((r) => r.kind === 'at_mic' && r.linked_id === e.source_rows)) addRow(turn.id, e);
  }
  const rowOf = (r) => {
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
  const reactions = parseCsv(fs.readFileSync(reactionsFile, 'utf8')).filter((r) => r.debate === debateId);
  if (!reactions.length || !('at_mic_id' in reactions[0] && 'reaction' in reactions[0])) throw new Error(`${reactionsFile}: no reactions for ${debateId}`);
  const columns = ['id', 'reacted_to', ...Object.keys(reactions[0]).filter((c) => c !== 'speaker_name')];
  const out = reactions.map((r) => ({ ...r, id: rowOf(r), reacted_to: reactedTo(r.at_mic_id) }));
  writeTable(path.join(outDir, `Reactions-${fileTag}.csv`), out, columns);
  const on = out.filter((r) => r.id);
  console.log(`  ${out.length} reactions, ${on.length} on ${new Set(on.map((r) => r.id)).size} rows of the table`);
}

const count = (type) => entries.filter((e) => e.statement_type === type).length;
console.log(`${result.debate.title}: ${entries.length} rows (${count('argument')} arguments, ${count('question')} questions, ${count('other')} other)`);
console.log(`  ${snapshots} snapshots, ${new Date(first).toISOString().slice(11, 19)} to ${new Date(last).toISOString().slice(11, 19)} UTC, every ${SNAPSHOT_SECONDS} s`);
console.log(`  written: ${outDir}`);
