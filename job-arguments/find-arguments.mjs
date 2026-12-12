// PanelMindMap · Job "Find the arguments of one debate" (see SPEC.md).
// Reads one Export CSV of the Panel Backchannel, finds the panel's arguments in the four statements and
// places each Strong audience statement against them, with Claude. Writes out/<name>-arguments.json and
// out/<name>-report.md. Never sends or writes a person's name.
//
// Usage: node find-arguments.mjs <export.csv> [--debate debate_2] [--out out] [--statements-only]
// Credentials: `ant auth login`, or set ANTHROPIC_API_KEY.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';

const here = path.dirname(fileURLToPath(import.meta.url));

// ---- Settings (SPEC.md, Settings) ------------------------------------------------------------------
const SETTINGS = {
  model: 'claude-opus-5-5',
  effort: 'high',
  splitConfidence: 0.8, // a statement splits without explicit markers only above this
  audienceLevels: ['strong'], // which air time levels are candidates
};

// ---- Arguments ----------------------------------------------------------------------------------------
const argv = process.argv.slice(2);
const csvFile = argv.find((a) => !a.startsWith('--'));
const opt = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : null;
};
if (!csvFile) {
  console.error('Usage: node find-arguments.mjs <export.csv> [--debate debate_2] [--out out]');
  process.exit(1);
}
const outDir = path.resolve(opt('out') || path.join(here, 'out'));

// ---- Reading the CSV ------------------------------------------------------------------------------------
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
const all = parseCsv(fs.readFileSync(csvFile, 'utf8'));
const t = (s) => (s ? Date.parse(s) : NaN);
const hms = (s) => (s ? s.slice(11, 19) : '');

// ---- The debate ---------------------------------------------------------------------------------------
const config = JSON.parse(fs.readFileSync(path.join(here, 'debate-config.json'), 'utf8'));
const present = [...new Set(all.map((r) => r.debate).filter(Boolean))];
const debateId = opt('debate') || (present.length === 1 ? present[0] : null);
if (!debateId) {
  console.error(`The file holds ${present.join(' and ')}: choose one with --debate.`);
  process.exit(1);
}
const debate = config.debates.find((d) => d.id === debateId);
if (!debate) throw new Error(`No debate ${debateId} in debate-config.json`);
const items = all.filter((r) => r.debate === debateId).sort((a, b) => t(a.timestamp_utc) - t(b.timestamp_utc));
const byId = new Map(all.map((r) => [r.id, r]));
// Today's names for the phases (Dov, 12 Dec), sent to Claude; debate-config.json keeps the Panel Backchannel's labels.
const phaseLabel = (id) => {
  const m = /^r(\d)_(statements|audience)$/.exec(id);
  return m ? `Debate ${m[1]}: ${m[2] === 'statements' ? 'Statements' : 'Q&A'}` : config.phases.find((p) => p.id === id)?.label || id;
};

// Issues: ids, labels, families, and Instit-Action (spec 04 rules 33a-34 of the Panel Backchannel).
const issues = new Map(debate.issues.map((i) => [i.id, i]));
const label = (id) => issues.get(id)?.label || id;
const fam = (id) => issues.get(id)?.family || null;
const top = (id) => fam(id) || id;
const IA = debate.instit_action.families;
const isInstitAction = (ids) => ids.some((i) => top(i) === IA[0]) && ids.some((i) => top(i) === IA[1]);
// The wider match the app uses against the panel: the same issue, an issue and its family, and
// Instit-Action with either family or any of their narrower issues. Returns the matching labels.
function issuesMatch(xs, ys) {
  const hits = new Set();
  if (isInstitAction(xs)) for (const y of ys) if (IA.includes(top(y))) hits.add(label(y));
  if (isInstitAction(ys)) for (const x of xs) if (IA.includes(top(x))) hits.add(label(x));
  for (const x of xs) for (const y of ys) if (x === y || fam(x) === y || fam(y) === x) hits.add(label(fam(x) === y ? y : x));
  return [...hits];
}
const issueIds = debate.issues.map((i) => i.id);
const labels = (ids) => ids.map(label).join(', ') || 'none';
const splitIds = (s) => (s ? s.split(';').filter(Boolean) : []);

// ---- No names: the panel's and the chair's names are replaced in every text sent or written ------------
const people = new Map();
for (const r of all) if ((r.role === 'panelist' || r.role === 'chair') && r.speaker_name) people.set(r.speaker_name, r.role === 'chair' ? 'the chair' : 'a panelist');
const namePairs = [];
for (const [name, rep] of people) {
  namePairs.push([name, rep]);
  for (const part of name.split(/\s+/)) if (part.length > 2 && !/^(panelist|chair)$/i.test(part) && !/^\d+$/.test(part)) namePairs.push([part, rep]);
}
namePairs.sort((a, b) => b[0].length - a[0].length);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const scrub = (s) => namePairs.reduce((txt, [n, rep]) => txt.replace(new RegExp(`(?<![\\p{L}])${esc(n)}(?![\\p{L}])`, 'gu'), rep), s || '');

// ---- Prompts --------------------------------------------------------------------------------------------
const prompt = (name) => fs.readFileSync(path.join(here, 'prompts', `${name}.md`), 'utf8');
// Fill a prompt's blanks in one pass, so text put in is never read as a blank. A blank left over is an error.
function fill(template, vars) {
  return template.replace(/\{([a-z ]+)\}/g, (m, key) => {
    if (!(key in vars)) throw new Error(`Prompt blank {${key}} has no value`);
    return vars[key];
  });
}
const system = fill(prompt('system'), {
  'panel title': config.panel_title,
  'debate title': debate.title,
  'aspect A': debate.aspects.a,
  'aspect B': debate.aspects.b,
  issues: debate.issues.map((i) => `${i.id} · ${i.label}${i.family ? ` (part of ${label(i.family)})` : ''} · ${i.description}`).join('\n'),
});

// ---- Calling Claude -------------------------------------------------------------------------------------
const client = new Anthropic();
const usage = { calls: 0, input: 0, output: 0, failed: 0 };
// --dry-run builds every prompt but sends none: they are written to <out>/<name>-prompts.txt, for checking.
const dryRun = argv.includes('--dry-run');
const dryPrompts = [];
async function ask(userText, schema) {
  if (dryRun) { dryPrompts.push(userText); throw new Error('dry run: not sent'); }
  const res = await client.beta.messages.create({
    model: SETTINGS.model,
    max_tokens: 16000,
    system,
    messages: [{ role: 'user', content: userText }],
    output_config: { effort: SETTINGS.effort, format: { type: 'json_schema', schema } },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  });
  usage.calls++;
  usage.input += res.usage?.input_tokens || 0;
  usage.output += res.usage?.output_tokens || 0;
  if (res.stop_reason === 'refusal') throw new Error(`refused (${res.stop_details?.category ?? 'no category'})`);
  if (res.stop_reason === 'max_tokens') throw new Error('answer cut short (max_tokens)');
  const text = res.content.find((b) => b.type === 'text')?.text;
  if (!text) throw new Error('no text in the answer');
  return JSON.parse(text);
}

const ASPECTS = ['A', 'B', 'both', 'neither'];
const argumentSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'claim', 'reasons', 'issues', 'aspect', 'starts_at_chunk', 'evidence'],
  properties: {
    name: { type: 'string' },
    claim: { type: 'string' },
    reasons: { type: 'array', items: { type: 'string' } },
    issues: { type: 'array', items: { type: 'string', enum: issueIds } },
    aspect: { type: 'string', enum: ASPECTS },
    starts_at_chunk: { type: 'integer' },
    evidence: { type: 'string' },
  },
};
const splitSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['as_one', 'explicit_markers', 'independent_claims_confidence', 'split', 'why'],
  properties: {
    as_one: argumentSchema,
    explicit_markers: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['chunk', 'words'], properties: { chunk: { type: 'integer' }, words: { type: 'string' } } },
    },
    independent_claims_confidence: { type: 'number' },
    split: { type: 'array', items: argumentSchema },
    why: { type: 'string' },
  },
};
const placeSchema = (knownIds) => ({
  type: 'object',
  additionalProperties: false,
  required: ['has_claim', 'claim_reading', 'decision', 'question_lean', 'related', 'new_argument', 'why'],
  properties: {
    has_claim: { type: 'boolean' },
    claim_reading: { type: 'string' },
    decision: { type: 'string', enum: ['question', 'not_an_argument', 'adds_nothing_new', 'builds_on', 'issues_only'] },
    question_lean: { type: 'string', enum: ['supportive', 'critical', 'neutral', 'none'] },
    related: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['argument_id', 'relation', 'signals', 'confidence'],
        properties: {
          argument_id: { type: 'string', enum: knownIds.length ? knownIds : ['none'] },
          relation: { type: 'string', enum: ['supports', 'challenges', 'extends', 'qualifies', 'applies', 'asks_about'] },
          signals: { type: 'array', items: { type: 'string', enum: ['exchange', 'timing', 'issues', 'content'] } },
          confidence: { type: 'number' },
        },
      },
    },
    new_argument: {
      type: 'object',
      additionalProperties: false,
      required: ['name', 'claim', 'beyond', 'issues', 'aspect'],
      properties: {
        name: { type: 'string' },
        claim: { type: 'string' },
        beyond: { type: 'string' },
        issues: { type: 'array', items: { type: 'string', enum: issueIds } },
        aspect: { type: 'string', enum: ASPECTS },
      },
    },
    why: { type: 'string' },
  },
});

const answerSchema = (knownIds) => ({
  type: 'object',
  additionalProperties: false,
  required: ['has_claim', 'claim_reading', 'decision', 'related', 'new_argument', 'why'],
  properties: {
    has_claim: { type: 'boolean' },
    claim_reading: { type: 'string' },
    decision: { type: 'string', enum: ['not_an_argument', 'adds_nothing_new', 'builds_on', 'unrelated_claim'] },
    related: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['argument_id', 'relation', 'signals', 'confidence'],
        properties: {
          argument_id: { type: 'string', enum: knownIds.length ? knownIds : ['none'] },
          relation: { type: 'string', enum: ['repeats', 'supports', 'challenges', 'extends', 'qualifies', 'applies'] },
          signals: { type: 'array', items: { type: 'string', enum: ['floor', 'own statement', 'issues', 'content'] } },
          confidence: { type: 'number' },
        },
      },
    },
    new_argument: placeSchema([]).properties.new_argument,
    why: { type: 'string' },
  },
});

// ---- The panel's speech -------------------------------------------------------------------------------
// A panelist's own words only: the chair's interjections under their time at the mic are left out (trap 1).
const isStatements = (phase) => phase.endsWith('_statements');
const words = items.filter((r) => r.kind === 'utterance' && r.role === 'panelist');
const atMics = items.filter((r) => r.kind === 'at_mic');
const endOf = (a) => t(a.ended_at) || Infinity;
const summaryOf = (a) => items.filter((r) => r.kind === 'summary' && r.at_mic_id === a.id && r.speaker_id === a.speaker_id).map((r) => scrub(r.text)).join(' ');

// One statement per panelist: all their words in the statements phase, in order. A time at the mic with no
// words (the panelist still holding the mic when the debate began, trap 4) gives none.
const statements = [];
for (const u of words.filter((r) => isStatements(r.panel_phase))) {
  let s = statements.find((x) => x.seat === u.speaker_id);
  if (!s) statements.push((s = { seat: u.speaker_id, chunks: [], tags: new Set() }));
  s.chunks.push({ n: s.chunks.length + 1, text: scrub(u.text), at: u.timestamp_utc, id: u.id, at_mic_id: u.at_mic_id });
  for (const tag of splitIds(u.issue_tags)) s.tags.add(tag);
}

const args = []; // the arguments, in the order made
const audit = { statements: [], messages: [], answers: [] };
let nextId = 1;
const newId = () => `A${nextId++}`;

console.log(`${debate.title}: ${statements.length} statements, ${csvFile}`);
for (const [k, s] of statements.entries()) {
  const user = fill(prompt('split-statement'), {
    statement: s.chunks.map((c) => `[${c.n}] ${c.text}`).join('\n'),
    tags: labels([...s.tags]),
  });
  const record = { statement: k + 1, presented_at: s.chunks[0].at, words: s.chunks.reduce((n, c) => n + c.text.split(/\s+/).length, 0), chunks: s.chunks.length };
  try {
    const ans = await ask(user, splitSchema);
    const explicit = ans.explicit_markers.length > 0;
    const confident = ans.independent_claims_confidence > SETTINGS.splitConfidence;
    const useSplit = ans.split.length > 1 && (explicit || confident);
    const rule = useSplit
      ? explicit
        ? 'split: the speaker announced more than one claim'
        : `split: independent claims, confidence ${ans.independent_claims_confidence} > ${SETTINGS.splitConfidence}`
      : ans.split.length > 1
        ? `one argument (the default): ${ans.split.length} claims seen, but confidence ${ans.independent_claims_confidence} is not above ${SETTINGS.splitConfidence} and no explicit marker`
        : 'one argument (the default)';
    const chosen = useSplit ? ans.split : [ans.as_one];
    const ids = [];
    for (const a of chosen) {
      const chunk = s.chunks[Math.min(Math.max(a.starts_at_chunk, 1), s.chunks.length) - 1];
      const id = newId();
      ids.push(id);
      args.push({
        id, name: a.name, claim: a.claim, reasons: a.reasons, issues: a.issues, aspect: a.aspect,
        origin: 'panel statement', statement: k + 1, made_at: chunk.at, evidence: a.evidence,
        source: { at_mic_id: chunk.at_mic_id, first_row_id: chunk.id, seat: s.seat }, builds_on: [],
      });
    }
    Object.assign(record, { rule, arguments: ids, answer: ans });
    console.log(`  statement ${k + 1}: ${rule} -> ${ids.join(', ')}`);
  } catch (err) {
    usage.failed++;
    Object.assign(record, { error: err.message });
    console.error(`  statement ${k + 1}: FAILED (${err.message})`);
  }
  audit.statements.push(record);
}

// ---- One timeline: the Strong audience statements and the answers, in time order (rule 6) -------------------
// An audience statement by when it was sent, an answer by when the panelist got the mic. Each can relate only to
// the arguments already made by then. --statements-only skips both (for testing the split rule).
const statementsOnly = argv.includes('--statements-only');
const candidates = statementsOnly ? [] : items.filter((r) => r.kind === 'audience' && SETTINGS.audienceLevels.includes(r.mic_level));
// Answers (rule 10): a panelist's time at the mic in the Q&A, with at least one word of their own.
const ownWords = (turn) => words.filter((u) => u.at_mic_id === turn.id && u.speaker_id === turn.speaker_id);
const answerTurns = statementsOnly ? [] : atMics.filter((a) => a.role === 'panelist' && !isStatements(a.panel_phase) && ownWords(a).length);
const statementArgsOf = (seat, before) => args.filter((a) => a.origin === 'panel statement' && a.source.seat === seat && t(a.made_at) <= before);
const ideasOf = (m) =>
  m.ideas_detail
    ? m.ideas_detail.split(' | ').map((p) => {
        const [, type, aspect, stance, novelty, ...w] = p.split(' · ');
        return `${type}, aspect ${aspect}, ${stance} with the panel, novelty ${novelty}/2: "${scrub(w.join(' · '))}"`;
      }).join('; ')
    : 'none';
const establishedLine = (a, seat) => `${a.id} · ${a.name} · ${a.claim} · issues: ${labels(a.issues)} · made at ${hms(a.made_at)} ${
  a.origin === 'panel statement' ? (seat && a.source.seat === seat ? 'in a panel statement (own statement)' : 'in a panel statement') : a.origin === 'panel answer' ? 'in a panelist\'s answer' : 'by the audience'}`;

// No names in the chair's words (rule 11): the panel's and the chair's names (rule 1), and the audience's, as
// "an audience member" (full names, and first names of three letters or more).
const audiencePairs = [];
for (const n of new Set(all.filter((r) => r.role === 'audience' && r.speaker_name).map((r) => r.speaker_name))) {
  audiencePairs.push([n, 'an audience member']);
  const first = n.split(/\s+/)[0];
  if (first.length > 2) audiencePairs.push([first, 'an audience member']);
}
audiencePairs.sort((a, b) => b[0].length - a[0].length);
const scrubAll = (s) => audiencePairs.reduce((txt, [n, rep]) => txt.replace(new RegExp(`(?<![\\p{L}])${esc(n)}(?![\\p{L}])`, 'gu'), rep), scrub(s));

const events = [
  ...candidates.map((m) => ({ kind: 'statement', at: t(m.timestamp_utc), m })),
  ...answerTurns.map((turn) => ({ kind: 'answer', at: t(turn.timestamp_utc), turn })),
].sort((x, y) => x.at - y.at);
const judged = new Map(); // audience statement id -> how it was judged, for the answers that follow

console.log(`${candidates.length} audience statements with air time ${SETTINGS.audienceLevels.join('/')}, ${answerTurns.length} answers, on one timeline`);
for (const ev of events) {
  if (ev.kind === 'statement') await judgeStatement(ev.m);
  else await judgeAnswer(ev.turn);
}

async function judgeStatement(m) {
  const sent = t(m.timestamp_utc);
  const established = args.filter((a) => t(a.made_at) <= sent);

  // Exchange: the sender's own time at the mic, and the panelists who then answered in that exchange.
  const own = atMics.find((a) => a.linked_id === m.id);
  let exchange = 'Its sender did not get the mic.';
  if (own) {
    const answers = atMics.filter((a) => a.body_id === own.body_id && a.role === 'panelist' && t(a.timestamp_utc) >= t(own.timestamp_utc));
    if (!answers.length) exchange = `Its sender got the mic at ${hms(own.timestamp_utc)}; no panelist answered in the same exchange.`;
    else {
      exchange = `Its sender got the mic at ${hms(own.timestamp_utc)}. In the same exchange, ` +
        answers.map((a) => {
          const theirs = statementArgsOf(a.speaker_id, Infinity).map((x) => x.id);
          return `a panelist then answered: "${summaryOf(a) || '(no summary)'}" (that panelist's own statement made ${theirs.join(', ') || 'no argument'})`;
        }).join('; and ') + '.';
    }
  }

  // Timing: who held the mic when the statement was sent.
  const holder = atMics.filter((a) => t(a.timestamp_utc) <= sent && sent < endOf(a)).pop();
  let timing = 'Nobody had the mic when it was sent.';
  if (holder?.role === 'panelist' && isStatements(holder.panel_phase)) {
    const so = statementArgsOf(holder.speaker_id, sent).map((x) => x.id);
    timing = `When it was sent, a panelist was presenting the statement that had so far made ${so.join(', ') || 'no argument yet'}.`;
  } else if (holder?.role === 'panelist') timing = `When it was sent, a panelist was answering in the Q&A: "${summaryOf(holder) || '(no summary)'}".`;
  else if (holder?.role === 'chair') timing = 'When it was sent, the chair had the mic.';
  else if (holder?.role === 'audience') timing = 'When it was sent, an audience member had the mic.';

  const tags = splitIds(m.issue_tags);
  const matches = established.map((a) => ({ a, hits: issuesMatch(tags, a.issues) })).filter((x) => x.hits.length);
  const issueText = matches.length ? matches.map((x) => `${x.a.id} (${x.hits.join(', ')})`).join(', ') : 'no argument above shares its issues';

  const user = fill(prompt('place-message'), {
    statement: scrub(m.text),
    'ticked issues': labels(tags),
    sent: hms(m.timestamp_utc),
    phase: phaseLabel(m.panel_phase),
    established: established.length ? established.map((a) => establishedLine(a)).join('\n') : '(none yet)',
    exchange,
    timing,
    'issue matches': issueText,
    ideas: ideasOf(m),
  });
  const record = { message_id: m.id, sent_at: m.timestamp_utc, text: scrub(m.text), ticked: labels(tags), got_mic: Boolean(own), signals: { exchange, timing, issues: issueText } };
  try {
    const ans = await ask(user, placeSchema(established.map((a) => a.id)));
    const related = ans.related.filter((r) => established.some((a) => a.id === r.argument_id));
    // The app's rule: builds_on with no related argument left becomes issues_only.
    const decision = ans.decision === 'builds_on' && !related.length ? 'issues_only' : ans.decision;
    let id = null;
    if (ans.has_claim && (decision === 'builds_on' || decision === 'issues_only')) {
      id = newId();
      args.push({
        id, name: ans.new_argument.name, claim: ans.new_argument.claim, reasons: [], issues: ans.new_argument.issues.length ? ans.new_argument.issues : tags.filter((x) => issues.has(x)),
        aspect: ans.new_argument.aspect, origin: 'audience', made_at: m.timestamp_utc, beyond: ans.new_argument.beyond || '',
        source: { message_id: m.id }, builds_on: decision === 'builds_on' ? related.map((r) => ({ argument_id: r.argument_id, relation: r.relation })) : [],
      });
    }
    // statement_type (rule 9): question; argument for builds_on and issues_only; other for the rest.
    const statementType = decision === 'question' ? 'question' : id ? 'argument' : 'other';
    Object.assign(record, { decision, statement_type: statementType, question_lean: decision === 'question' ? ans.question_lean : null, new_argument: id, related, answer: ans });
    const about = related.map((r) => r.argument_id).join(', ');
    judged.set(m.id, id ? `became ${id}` : decision === 'question' ? `a question${about ? ` about ${about}` : ''}` : decision === 'adds_nothing_new' ? `adds nothing new${about ? ` to ${about}` : ''}` : 'not an argument');
    console.log(`  ${hms(m.timestamp_utc)} statement: ${decision}${decision === 'question' ? ` (${ans.question_lean})` : ''}${id ? ` -> ${id}` : ''}${related.length ? ` (${related.map((r) => `${r.relation} ${r.argument_id}`).join(', ')})` : ''}`);
  } catch (err) {
    usage.failed++;
    Object.assign(record, { error: err.message });
    judged.set(m.id, 'not judged');
    console.error(`  ${hms(m.timestamp_utc)} statement: FAILED (${err.message})`);
  }
  audit.messages.push(record);
}

// What was said at the mic since the previous panelist spoke (rule 11): each invited audience member's statement
// voiced at the mic, with how it was judged, and the chair's words. The uninvited floor is ignored: what the chair
// repeats from it is in the chair's words (Dov, 12 Dec).
function saidSince(turn) {
  const start = t(turn.timestamp_utc);
  const before = atMics.filter((a) => a.role === 'panelist' && t(a.timestamp_utc) < start && a.id !== turn.id && ownWords(a).length);
  const from = before.length ? t(before[before.length - 1].timestamp_utc) : -Infinity;
  const between = atMics.filter((a) => a.role !== 'panelist' && t(a.timestamp_utc) > from && t(a.timestamp_utc) < start);
  const lines = [];
  for (const a of between) {
    if (a.role === 'audience') {
      const statement = a.linked_id && byId.get(a.linked_id);
      if (!statement) continue; // not invited by the mic manager: ignored
      const voiced = items.find((r) => r.kind === 'voiced' && r.at_mic_id === a.id);
      const how = judged.get(statement.id) || 'not classified';
      lines.push(`${hms(a.timestamp_utc)} an audience member at the mic: "${scrub(voiced?.text || statement.text)}" (${how})`);
    } else if (a.role === 'chair') {
      const said = items.filter((r) => r.kind === 'utterance' && r.at_mic_id === a.id && r.role === 'chair').map((r) => scrubAll(r.text)).join(' ');
      if (said) lines.push(`${hms(a.timestamp_utc)} the chair: "${said}"`);
    }
  }
  return lines.length ? lines.join('\n') : 'nothing since the previous panelist spoke';
}

async function judgeAnswer(turn) {
  const start = t(turn.timestamp_utc);
  const own = ownWords(turn);
  const established = args.filter((a) => t(a.made_at) <= start);
  const tags = [...new Set(own.flatMap((u) => splitIds(u.issue_tags)))];
  const matches = established.map((a) => ({ a, hits: issuesMatch(tags, a.issues) })).filter((x) => x.hits.length);
  const issueText = matches.length ? matches.map((x) => `${x.a.id} (${x.hits.join(', ')})`).join(', ') : 'no argument above shares its issues';
  const floor = saidSince(turn);
  const end = turn.ended_at || own[own.length - 1].timestamp_utc;
  const user = fill(prompt('place-answer'), {
    answer: own.map((u) => scrub(u.text)).join(' '),
    'on the floor': floor,
    start: hms(turn.timestamp_utc),
    end: hms(end),
    established: established.length ? established.map((a) => establishedLine(a, turn.speaker_id)).join('\n') : '(none yet)',
    'issue matches': issueText,
  });
  const record = { at_mic_id: turn.id, started_at: turn.timestamp_utc, ended_at: end, words: own.reduce((n, u) => n + u.text.split(/\s+/).length, 0), on_the_floor: floor, signals: { issues: issueText } };
  try {
    const ans = await ask(user, answerSchema(established.map((a) => a.id)));
    const related = ans.related.filter((r) => established.some((a) => a.id === r.argument_id));
    // The app's rule: builds_on with no related argument left becomes unrelated_claim.
    const decision = ans.decision === 'builds_on' && !related.length ? 'unrelated_claim' : ans.decision;
    let id = null;
    if (ans.has_claim && decision === 'builds_on') {
      id = newId();
      args.push({
        id, name: ans.new_argument.name, claim: ans.new_argument.claim, reasons: [], issues: ans.new_argument.issues.length ? ans.new_argument.issues : tags.filter((x) => issues.has(x)),
        aspect: ans.new_argument.aspect, origin: 'panel answer', made_at: turn.timestamp_utc, beyond: ans.new_argument.beyond || '',
        source: { at_mic_id: turn.id, seat: turn.speaker_id }, builds_on: related.map((r) => ({ argument_id: r.argument_id, relation: r.relation })),
      });
    }
    // statement_type (rule 12): argument for builds_on; other for the rest.
    Object.assign(record, { decision, statement_type: id ? 'argument' : 'other', new_argument: id, related, answer: ans });
    console.log(`  ${hms(turn.timestamp_utc)} answer: ${decision}${id ? ` -> ${id}` : ''}${related.length ? ` (${related.map((r) => `${r.relation} ${r.argument_id}`).join(', ')})` : ''}`);
  } catch (err) {
    usage.failed++;
    Object.assign(record, { error: err.message });
    console.error(`  ${hms(turn.timestamp_utc)} answer: FAILED (${err.message})`);
  }
  audit.answers.push(record);
}

// ---- Output -------------------------------------------------------------------------------------------------
fs.mkdirSync(outDir, { recursive: true });
const base = `${path.basename(csvFile, '.csv')}-${debateId}`;
const withLabels = (a) => ({ ...a, issues: a.issues.map((id) => ({ id, label: label(id) })), source: Object.fromEntries(Object.entries(a.source).filter(([k]) => k !== 'seat')) });
const links = [
  ...audit.messages.flatMap((r) => (r.related || []).map((x) => ({ message_id: r.message_id, sent_at: r.sent_at, argument_id: x.argument_id, relation: x.relation, signals: x.signals, confidence: x.confidence, new_argument: r.new_argument }))),
  ...audit.answers.flatMap((r) => (r.related || []).map((x) => ({ at_mic_id: r.at_mic_id, started_at: r.started_at, argument_id: x.argument_id, relation: x.relation, signals: x.signals, confidence: x.confidence, new_argument: r.new_argument }))),
];
const result = {
  job: 'find-arguments', made_at: new Date().toISOString(), source: path.basename(csvFile), debate: { id: debateId, title: debate.title, aspects: debate.aspects },
  settings: SETTINGS, usage, arguments: args.map(withLabels), links,
  questions: audit.messages.filter((r) => r.decision === 'question').map((r) => ({ message_id: r.message_id, sent_at: r.sent_at, text: r.text, question: r.answer.claim_reading, asks_about: r.related.map((x) => x.argument_id), lean: r.question_lean })),
  audit,
};
fs.writeFileSync(path.join(outDir, `${base}-arguments.json`), JSON.stringify(result, null, 2));
if (dryRun) fs.writeFileSync(path.join(outDir, `${base}-prompts.txt`), dryPrompts.join('\n\n==========\n\n'));

// The readable report: what Claude decided and why, statement by statement and message by message.
const L = [];
L.push(`# Arguments of the debate "${debate.title}"`, '');
L.push(`From \`${path.basename(csvFile)}\`, made ${result.made_at.slice(0, 16).replace('T', ' ')} UTC with ${SETTINGS.model} (effort ${SETTINGS.effort}). ${usage.calls} calls to Claude, ${usage.input} tokens in, ${usage.output} out${usage.failed ? `, ${usage.failed} failed` : ''}. Split threshold ${SETTINGS.splitConfidence}; audience: air time ${SETTINGS.audienceLevels.join('/')}.`, '');
L.push('## The arguments, in the order made', '', '| Id | Made at | Origin | Name | Claim | Issues | Aspect | Builds on |', '|---|---|---|---|---|---|---|---|');
for (const a of [...args].sort((x, y) => t(x.made_at) - t(y.made_at))) L.push(`| ${a.id} | ${hms(a.made_at)} | ${a.origin} | ${a.name} | ${a.claim} | ${labels(a.issues)} | ${a.aspect} | ${a.builds_on.map((b) => `${b.relation} ${b.argument_id}`).join(', ') || ''} |`);
L.push('', '## 1. The panel statements', '');
for (const s of audit.statements) {
  L.push(`### Statement ${s.statement} (from ${hms(s.presented_at)}, ${s.words} words in ${s.chunks} chunks)`, '');
  if (s.error) { L.push(`Failed: ${s.error}`, ''); continue; }
  L.push(`- **Decision:** ${s.rule} → ${s.arguments.join(', ')}`);
  L.push(`- **Independent claims confidence:** ${s.answer.independent_claims_confidence}; **explicit markers:** ${s.answer.explicit_markers.map((x) => `[${x.chunk}] "${x.words}"`).join('; ') || 'none'}`);
  L.push(`- **Why:** ${s.answer.why}`);
  if (s.answer.split.length > 1) L.push(`- **The ${s.answer.split.length} claims seen:** ${s.answer.split.map((x) => `"${x.name}" (from chunk ${x.starts_at_chunk})`).join('; ')}`);
  L.push('');
}
L.push('## 2. The audience statements with Strong air time', '');
for (const r of audit.messages) {
  L.push(`### ${hms(r.sent_at)} · "${r.text}"`, '', `Ticked: ${r.ticked}. ${r.got_mic ? 'Got the mic.' : 'Did not get the mic.'}`, '');
  L.push(`- **Signals.** Exchange: ${r.signals.exchange} Timing: ${r.signals.timing} Issues: ${r.signals.issues}.`);
  if (r.error) { L.push(`- Failed: ${r.error}`, ''); continue; }
  L.push(`- **Claim read:** ${r.answer.claim_reading}`);
  L.push(`- **Decision:** ${r.decision}${r.decision === 'question' ? ` (lean: ${r.question_lean})` : ''} · statement_type ${r.statement_type}${r.new_argument ? ` → new argument ${r.new_argument}: "${r.answer.new_argument.name}": ${r.answer.new_argument.claim}` : ''}`);
  if (r.answer.new_argument.beyond) L.push(`- **Beyond the established argument:** ${r.answer.new_argument.beyond}`);
  if (r.related.length) L.push(`- **Related:** ${r.related.map((x) => `${x.relation} ${x.argument_id} (signals: ${x.signals.join(', ')}; confidence ${x.confidence})`).join('; ')}`);
  L.push(`- **Why:** ${r.answer.why}`, '');
}
L.push('## 3. The panelists\' answers in the Q&A', '');
for (const r of audit.answers) {
  L.push(`### Answer from ${hms(r.started_at)} to ${hms(r.ended_at)} (${r.words} words)`, '');
  L.push('Said at the mic since the previous panelist spoke:', '', ...r.on_the_floor.split('\n').map((x) => `> ${x}`), '');
  if (r.error) { L.push(`- Failed: ${r.error}`, ''); continue; }
  L.push(`- **Claim read:** ${r.answer.claim_reading}`);
  L.push(`- **Decision:** ${r.decision} · statement_type ${r.statement_type}${r.new_argument ? ` → new argument ${r.new_argument}: "${r.answer.new_argument.name}": ${r.answer.new_argument.claim}` : ''}`);
  if (r.answer.new_argument.beyond) L.push(`- **Beyond:** ${r.answer.new_argument.beyond}`);
  if (r.related.length) L.push(`- **Related:** ${r.related.map((x) => `${x.relation} ${x.argument_id} (signals: ${x.signals.join(', ')}; confidence ${x.confidence})`).join('; ')}`);
  L.push(`- **Why:** ${r.answer.why}`, '');
}
fs.writeFileSync(path.join(outDir, `${base}-report.md`), L.join('\n'));
console.log(`Wrote ${path.join(outDir, `${base}-arguments.json`)} and the report. ${args.length} arguments; ${usage.calls} calls, ${usage.input} in / ${usage.output} out tokens.`);
