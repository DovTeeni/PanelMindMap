// PanelMindMap · checks a run of the arguments job against the answer key (answer-key.md, approved by Dov).
// For each statement the key lists: is the statement_type right, is the decision right, and does the argument build
// on (or the question ask about) the right statement? The key's first target is required; others are optional, and
// an extra target is not counted wrong. Relations (extends, supports…) are shown but not scored.
//
// Usage: node check.mjs <…-arguments.json> [--key answer-key.md] [--out report.md]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (name) => (argv.indexOf(`--${name}`) >= 0 ? argv[argv.indexOf(`--${name}`) + 1] : null);
const resultFile = argv.find((a, i) => !a.startsWith('--') && !['--key', '--out'].includes(argv[i - 1]));
if (!resultFile) {
  console.error('Usage: node check.mjs <…-arguments.json> [--key answer-key.md] [--out report.md]');
  process.exit(1);
}
const result = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
const keyText = fs.readFileSync(opt('key') || path.join(here, 'answer-key.md'), 'utf8');

// ---- The key: the table under "## Debate N" ---------------------------------------------------------------
const debateNo = result.debate.id.replace('debate_', '');
const section = keyText.split(/^## /m).find((s) => s.startsWith(`Debate ${debateNo}`));
if (!section) throw new Error(`No "## Debate ${debateNo}" table in the key`);
const cells = (line) => line.split('|').slice(1, -1).map((c) => c.trim());
const tableLines = section.split('\n').filter((l) => l.startsWith('|'));
const head = cells(tableLines[0]);
const col = (name) => head.indexOf(name);

function parseExpected(text) {
  let m;
  if (/^argument \(one\)/.test(text)) return { type: 'argument', decision: 'statement' };
  if ((m = /^argument: `(\w+)`/.exec(text))) return { type: 'argument', decision: m[1] };
  if ((m = /^other: `(\w+)`/.exec(text))) return { type: 'other', decision: m[1] };
  if ((m = /^question, lean \*\*(\w+)\*\*/.exec(text))) return { type: 'question', decision: 'question', lean: m[1] };
  throw new Error(`Can't read the expected decision "${text}"`);
}
function parseTargets(text) {
  return text.split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
    const m = /^(.*?)\s*\b((?:PS|AS|AN)\d+)\b/.exec(s);
    if (!m) throw new Error(`Can't read the target "${s}"`);
    return { relation: m[1].replace(/\s+/g, '_') || '?', label: m[2] };
  });
}
const expected = tableLines.slice(2).map((l) => {
  const c = cells(l);
  return { label: c[col('Label')], time: c[col('Time')], ...parseExpected(c[col('Expected')]), targets: parseTargets(c[col('Builds on / about')]) };
});

// ---- The run: every statement it judged, labelled by matching the key's times -----------------------------
const hms = (s) => (s ? s.slice(11, 19) : '');
const secs = (t) => { const [h, m, s] = t.split(':').map(Number); return h * 3600 + m * 60 + s; };
const judged = [];
for (const s of result.audit.statements || []) {
  const args = result.arguments.filter((a) => a.origin === 'panel statement' && a.statement === s.statement);
  judged.push({ kind: 'PS', time: hms(s.presented_at), decision: s.error ? 'failed' : 'statement', count: args.length, args: args.map((a) => a.id), related: [] });
}
for (const m of result.audit.messages || []) {
  judged.push({ kind: 'AS', time: hms(m.sent_at), decision: m.error ? 'failed' : m.decision === 'independent' ? 'issues_only' : m.decision, lean: m.answer?.question_lean, args: m.new_argument ? [m.new_argument] : [], related: m.related || [] });
}
for (const a of result.audit.answers || []) {
  judged.push({ kind: 'AN', time: hms(a.started_at), decision: a.error ? 'failed' : a.decision, args: a.new_argument ? [a.new_argument] : [], related: a.related || [] });
}
const typeOf = (d) => (['statement', 'builds_on', 'issues_only'].includes(d) ? 'argument' : d === 'question' ? 'question' : d === 'failed' ? 'failed' : 'other');

// Label each judged statement by the key row of the same kind within 2 seconds; then each argument id by its label.
const labelOfArg = new Map();
for (const e of expected) {
  const j = judged.find((x) => x.kind === e.label.slice(0, 2) && !x.label && Math.abs(secs(x.time) - secs(e.time)) <= 2);
  if (j) { j.label = e.label; for (const id of j.args) labelOfArg.set(id, e.label); }
}

// ---- Compare --------------------------------------------------------------------------------------------
const rows = [];
let points = 0, possible = 0;
for (const e of expected) {
  const j = judged.find((x) => x.label === e.label);
  const got = j ? { type: typeOf(j.decision), decision: j.decision } : { type: 'not judged', decision: 'not judged' };
  const targets = j ? j.related.map((r) => ({ relation: r.relation, label: labelOfArg.get(r.argument_id) || r.argument_id })) : [];
  const okType = got.type === e.type;
  let okDecision = got.decision === e.decision;
  if (e.decision === 'statement' && j) okDecision = j.count === 1;
  if (e.decision === 'question' && j) okDecision = okDecision && j.lean === e.lean;
  const main = e.targets[0];
  const okTargets = !main || targets.some((t) => t.label === main.label);
  const checks = [okType, okDecision, okTargets];
  points += checks.filter(Boolean).length;
  possible += checks.length;
  const describe = (x) => (x.decision === 'statement' ? (j?.count === 1 ? 'one argument' : `${j?.count ?? 0} arguments`) : x.decision === 'question' ? `question, ${x.lean ?? j?.lean ?? '?'}` : x.decision);
  rows.push({
    label: e.label, time: e.time,
    expected: `${e.type}: ${e.decision === 'statement' ? 'one argument' : describe(e)}`,
    got: j ? `${got.type}: ${describe({ ...got, lean: j.lean })}` : 'not judged',
    expTargets: e.targets.map((t) => `${t.relation} ${t.label}`).join('; '),
    gotTargets: targets.map((t) => `${t.relation} ${t.label}`).join('; '),
    marks: checks.map((c) => (c ? '✓' : '✗')).join(' '),
    allOk: checks.every(Boolean),
  });
}

// ---- Report ---------------------------------------------------------------------------------------------
const full = rows.filter((r) => r.allOk).length;
const L = [];
L.push(`# Check: ${result.debate.title} (debate ${debateNo})`, '');
L.push(`Run: \`${path.basename(resultFile)}\`, made ${String(result.made_at).slice(0, 16).replace('T', ' ')} UTC with ${result.settings?.model ?? '?'}. Key: \`answer-key.md\`.`, '');
L.push(`**${full} of ${rows.length} statements fully right; ${points} of ${possible} checks.**`, '');
L.push('Checks: type · decision · builds on (or asks about). ✗ on a statement the run never judged counts all three.', '');
L.push('| Label | Time | Expected | Got | Builds on: expected | Builds on: got | Type · Decision · Builds on |', '|---|---|---|---|---|---|---|');
for (const r of rows) L.push(`| ${r.label} | ${r.time} | ${r.expected} | ${r.got} | ${r.expTargets} | ${r.gotTargets} | ${r.marks} |`);
const extra = judged.filter((j) => !j.label);
if (extra.length) L.push('', `Judged by the run but not in the key: ${extra.map((j) => `${j.kind} at ${j.time}`).join(', ')}.`);
const report = L.join('\n') + '\n';
if (opt('out')) fs.writeFileSync(opt('out'), report);
console.log(report);
