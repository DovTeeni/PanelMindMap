// PanelMindMap · rebuilds the two files for the map (see map-table/README.md) from an arguments file, afterwards.
// The job (find-arguments.mjs) writes them itself as its replay goes (SPEC.md rule 6a); this rebuilds them from an
// earlier run, and also writes the table as it would stand every 20 seconds of the debate (snapshots/HH-MM-SS.csv),
// to test a map that refreshes every 20 seconds without a replay.
// With --reactions, also writes the debate's reactions (👍/👎), each with the id of the table row it belongs to.
// Files: CleanedMessages-debateN.csv, snapshots/HH-MM-SS.csv and Reactions-debateN.csv (names chosen by Dov, 12 Dec).
//
// Usage: node map-table.mjs <…-arguments.json> <the export CSV it was made from> --out <folder>
//          [--reactions <the export's -reactions CSV>]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv, writeTable, tableOf, reactionColumns } from './table.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const SNAPSHOT_SECONDS = 20;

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
const config = JSON.parse(fs.readFileSync(path.join(here, 'debate-config.json'), 'utf8'));
const debate = config.debates.find((d) => d.id === debateId);
const table = tableOf(debate, rows);
const { byId, endOfTurn } = table;
const t = (s) => Date.parse(s);

// When a row becomes known (for the snapshots, rule 17a): a panelist statement's arguments when it ends; an answer when
// it ends; an audience statement when it is sent, but one sent during a panelist statement or an answer waits until
// that ends.
const statementTurns = result.arguments.filter((a) => a.origin === 'panel statement').map((a) => byId.get(a.source.at_mic_id));
const answerTurns = (result.audit.answers || []).filter((r) => !r.error).map((r) => byId.get(r.at_mic_id));
function knownAtOfMessage(sent) {
  const during = [...statementTurns, ...answerTurns].find((turn) => t(turn.timestamp_utc) <= t(sent) && t(sent) < t(endOfTurn(turn)));
  return during ? endOfTurn(during) : sent;
}

// An argument's builds_on has no confidence of its own: it comes from the result's links, by the new argument and the
// argument it builds on.
const confidenceOf = new Map((result.links || []).filter((l) => l.new_argument).map((l) => [`${l.new_argument}|${l.argument_id}`, l.confidence]));
const entries = [];

for (const a of result.arguments) {
  const row = table.argumentRow(a, (x) => confidenceOf.get(`${a.id}|${x.argument_id}`));
  if (a.origin === 'panel statement' || a.origin === 'panel answer') Object.assign(row, { known_at: endOfTurn(byId.get(a.source.at_mic_id)), order: 0 });
  else Object.assign(row, { known_at: knownAtOfMessage(byId.get(a.source.message_id).timestamp_utc), order: 1 });
  entries.push(row);
}
for (const r of result.audit.messages.filter((x) => !x.new_argument && !x.error)) {
  entries.push({ ...table.audienceRow(r), known_at: knownAtOfMessage(byId.get(r.message_id).timestamp_utc), order: 1 });
}
for (const r of (result.audit.answers || []).filter((x) => !x.new_argument && !x.error)) {
  entries.push({ ...table.answerRow(r), known_at: endOfTurn(byId.get(r.at_mic_id)), order: 0 });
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
const sorted = [...rows].sort((x, y) => t(x.timestamp_utc) - t(y.timestamp_utc));
const first = Math.ceil(t(sorted[0].timestamp_utc) / step) * step;
const last = Math.ceil(Math.max(...rows.map((r) => t(r.timestamp_utc)), ...entries.map((e) => t(e.known_at))) / step) * step;
let snapshots = 0;
for (let at = first; at <= last; at += step) {
  const name = new Date(at).toISOString().slice(11, 19).replace(/:/g, '-');
  writeTable(path.join(snapDir, `${name}.csv`), entries.filter((e) => t(e.known_at) <= at));
  snapshots++;
}

// The reactions: every 👍/👎 of this debate, as exported, without the speaker's name (no names, ever), plus two
// columns: id, the table row it belongs to, and reacted_to, what was at the mic.
if (reactionsFile) {
  const join = table.reactions();
  for (const e of entries) join.add(e);
  const reactions = parseCsv(fs.readFileSync(reactionsFile, 'utf8')).filter((r) => r.debate === debateId);
  if (!reactions.length || !('at_mic_id' in reactions[0] && 'reaction' in reactions[0])) throw new Error(`${reactionsFile}: no reactions for ${debateId}`);
  const out = reactions.map((r) => ({ ...r, id: join.idOf(r), reacted_to: join.reactedTo(r.at_mic_id) }));
  writeTable(path.join(outDir, `Reactions-${fileTag}.csv`), out, reactionColumns(reactions));
  const on = out.filter((r) => r.id);
  console.log(`  ${out.length} reactions, ${on.length} on ${new Set(on.map((r) => r.id)).size} rows of the table`);
}

const count = (type) => entries.filter((e) => e.statement_type === type).length;
console.log(`${result.debate.title}: ${entries.length} rows (${count('argument')} arguments, ${count('question')} questions, ${count('other')} other)`);
console.log(`  ${snapshots} snapshots, ${new Date(first).toISOString().slice(11, 19)} to ${new Date(last).toISOString().slice(11, 19)} UTC, every ${SNAPSHOT_SECONDS} s`);
console.log(`  written: ${outDir}`);
