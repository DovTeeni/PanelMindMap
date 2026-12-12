// Reads one Export CSV of the Panel Backchannel and writes a clean CSV for the PanelMindMap jobs:
// - only the 16 columns the jobs use ("PanelMindMap - finding arguments", section 12), in that order;
// - no names (section 8): speaker_name becomes "a panelist", "the chair" or "an audience member";
// - one added column, statement_type: argument, question or other. Left empty; a later job fills it.
//   With --example-types it holds made-up values, so the other jobs have something to build on:
//   every row with text is "argument", except every third audience row with text, which is "other".
//   These are NOT a judgement of the content.
// Every row is kept, so the ids that link rows (at_mic_id, body_id, linked_id) still point to rows in the file.
//
// Usage: node clean-export.mjs <export.csv> [--out <clean.csv>] [--example-types]
// Default output: <export>-clean.csv, next to the input. No dependencies: Node 20 or later.

import fs from 'node:fs';
import path from 'node:path';

// The 16 columns of section 12, in its order.
const COLUMNS = [
  'id', 'kind', 'role', 'debate', 'panel_phase', 'timestamp_utc', 'ended_at', 'speaker_id',
  'speaker_name', 'text', 'issue_tags', 'mic_level', 'ideas_detail', 'at_mic_id', 'body_id', 'linked_id',
];

const ANONYMOUS = { panelist: 'a panelist', chair: 'the chair', audience: 'an audience member' };

// ---- Reading the CSV (same rules as job-arguments/find-arguments.mjs) ----------------------------------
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
  return { head, rows: body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))) };
}

// ---- Writing the CSV --------------------------------------------------------------------------------
const csvCell = (v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const csvLine = (cells) => cells.map(csvCell).join(',');

function cleanRow(r) {
  const out = Object.fromEntries(COLUMNS.map((c) => [c, r[c] ?? '']));
  if (out.speaker_name) out.speaker_name = ANONYMOUS[out.role] ?? 'someone';
  out.statement_type = '';
  return out;
}

// ---- Main -------------------------------------------------------------------------------------------
const argv = process.argv.slice(2);
const input = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--out');
const outIdx = argv.indexOf('--out');
if (!input) {
  console.error('Usage: node clean-export.mjs <export.csv> [--out <clean.csv>] [--example-types]');
  process.exit(1);
}
const exampleTypes = argv.includes('--example-types');
const output = outIdx >= 0 && argv[outIdx + 1]
  ? argv[outIdx + 1]
  : path.join(path.dirname(input), `${path.basename(input, '.csv')}-clean.csv`);

const { head, rows } = parseCsv(fs.readFileSync(input, 'utf8'));
const missing = COLUMNS.filter((c) => !head.includes(c));
if (missing.length) {
  console.error(`${input} is missing ${missing.length} column(s) the jobs need: ${missing.join(', ')}`);
  console.error('Is it an Export CSV (not the reactions file)?');
  process.exit(1);
}

const header = [...COLUMNS, 'statement_type'];
const clean = rows.map(cleanRow);
if (exampleTypes) {
  let audienceTexts = 0;
  for (const r of clean) {
    if (!r.text.trim()) continue; // at_mic rows have no words: nothing to classify
    r.statement_type = r.role === 'audience' && ++audienceTexts % 3 === 0 ? 'other' : 'argument';
  }
}
const lines = [csvLine(header), ...clean.map((r) => csvLine(header.map((c) => r[c])))];
// UTF-8 with a BOM, like the export, so Excel shows accents and emoji correctly.
fs.writeFileSync(output, '﻿' + lines.join('\n') + '\n', 'utf8');

const kinds = rows.reduce((m, r) => ((m[r.kind] = (m[r.kind] ?? 0) + 1), m), {});
console.log(`${path.basename(input)}: ${rows.length} rows, ${head.length} columns -> ${header.length} columns`);
console.log(`  rows by kind: ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')}`);
if (exampleTypes) {
  const types = clean.reduce((m, r) => ((m[r.statement_type || '(empty)'] = (m[r.statement_type || '(empty)'] ?? 0) + 1), m), {});
  console.log(`  statement_type (example values): ${Object.entries(types).map(([k, n]) => `${k} ${n}`).join(', ')}`);
}
console.log(`  written: ${output}`);
