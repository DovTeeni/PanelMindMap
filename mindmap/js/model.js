// Builds the MapModel of the data model diagram from the cleaned messages and the reactions
// (plus, when configured, the Panel Backchannel export, for proposed issues and issue followers).
// Nothing here ever reads or keeps a person's name.
import { splitList } from './csv.js';
import { subIssueShade, mix } from './colors.js';

const toEpoch = iso => (iso ? Date.parse(iso) / 1000 : NaN);
const debatePrefix = debateId => 'd' + debateId.replace(/\D/g, '') + '_';

// ---------- Issues ----------
export function buildIssues(issueRows, debateId, config, debateConfig, exportRows) {
  const prefix = debatePrefix(debateId);
  const rows = issueRows.filter(r => r.id.startsWith(prefix) || r.id === 'uncategorized');
  const issues = new Map();
  const ia = config.institAction || {};
  const iaDef = debateConfig?.debates?.find(d => d.id === debateId)?.instit_action;

  let slot = 0;
  for (const r of rows) {
    issues.set(r.id, {
      code: r.id, debate: debateId, label: r.label, parent: r.family || null,
      slot: null, color: null, followers: 0,
      isIA: r.label === 'Instit-Action' || r.id.endsWith('_ia'),
      csvColor: r.color || null,
    });
  }
  // Top-level colours from the config file (fallback: issues.csv), sub-issues as shades of the parent.
  for (const is of issues.values()) {
    if (is.parent) continue;
    is.slot = slot++;
    if (is.isIA) {
      is.iaColors = ia.colors || ['#2F6FD0', '#0E9AA7'];
      is.color = ia.lineColor || mix(is.iaColors[0], is.iaColors[1]);
      is.iaFamilies = iaDef?.families || [];
    } else {
      is.color = config.issueColors?.[is.code] || is.csvColor || '#6B7280';
    }
  }
  const siblingsSeen = new Map();
  for (const is of issues.values()) {
    if (!is.parent) continue;
    const parent = issues.get(is.parent);
    const k = siblingsSeen.get(is.parent) || 0;
    siblingsSeen.set(is.parent, k + 1);
    is.slot = parent ? parent.slot : slot++;
    is.color = config.issueColors?.[is.code] || subIssueShade(parent?.color || '#6B7280', k);
  }
  // Followers: audience members who chose the issue when registering.
  if (exportRows) {
    const chosen = new Map();
    for (const r of exportRows) {
      if (r.debate !== debateId || r.role !== 'audience' || !r.browser_id) continue;
      for (const c of splitList(r.chosen_issues)) {
        if (!chosen.has(c)) chosen.set(c, new Set());
        chosen.get(c).add(r.browser_id);
      }
    }
    for (const [c, set] of chosen) if (issues.has(c)) issues.get(c).followers = set.size;
  }
  return issues;
}

// ---------- Arguments ----------
// mapRows: the cleaned messages (one row per argument, already merged by the arguments job).
// reactionRows: the reactions file. Its `id` column names the table row a reaction belongs to;
//   a reaction to an `audience statement` also tells us that statement was voiced at the mic.
// exportRows (optional): the Panel Backchannel export, for tables whose reactions have no `id`.
export function buildArguments(mapRows, debateId, exportRows, reactionRows) {
  const byId = new Map((exportRows || []).map(r => [r.id, r]));
  const atMicFor = new Map();
  for (const r of exportRows || []) if (r.kind === 'at_mic' && r.linked_id) atMicFor.set(r.linked_id, r.id);

  // Reactions, keyed by table row id (or, failing that, by mic turn): one per browser, latest change wins.
  const keyed = (reactionRows || []).some(r => 'id' in r);
  const reactions = new Map();
  const voiced = new Map(); // table id → when the audience member got the mic
  for (const r of reactionRows || []) {
    const key = keyed ? r.id : r.at_mic_id;
    if (!key) continue;
    if (keyed && r.reacted_to === 'audience statement') {
      const t = toEpoch(r.at_mic_started);
      if (!voiced.has(key) || t < voiced.get(key)) voiced.set(key, t);
    }
    if (!reactions.has(key)) reactions.set(key, new Map());
    const m = reactions.get(key);
    const prev = m.get(r.browser_id);
    const at = toEpoch(r.changed_at || r.given_at);
    if (!prev || prev.at <= at) m.set(r.browser_id, { at, up: r.reaction === '👍', down: r.reaction === '👎' });
  }

  const args = [];
  for (const r of mapRows) {
    if (r.statement_type !== 'argument' || (r.debate && r.debate !== debateId)) continue;
    const source = r.origin === 'panelist' ? 'panel' : 'audience';
    let via = source === 'panel' ? 'panelist' : 'app';
    let spokenAt = null;
    const reactionKeys = keyed ? [r.id] : [];
    if (voiced.has(r.id)) { via = 'mic'; spokenAt = voiced.get(r.id); }
    for (const sid of splitList(r.source_rows)) {
      const e = byId.get(sid);
      if (!e) continue;
      if (e.kind === 'at_mic' && !keyed) reactionKeys.push(e.id);
      if (e.kind === 'audience') {
        if (e.mic_handed_at) {
          via = 'mic';
          const t = toEpoch(e.mic_handed_at);
          spokenAt = spokenAt === null ? t : Math.min(spokenAt, t);
        }
        if (!keyed && atMicFor.has(e.id)) reactionKeys.push(atMicFor.get(e.id));
      }
    }
    if (r.via) via = r.via; // an explicit column, if the table ever carries one
    const main = r.main_issue || 'uncategorized';
    const issues = splitList(r.issues);
    args.push({
      id: r.id,
      source, via,
      saidAloud: ['panelist', 'chair', 'mic', 'floor'].includes(via),
      name: r.name || r.claim,
      headline: r.name || r.claim,
      text: r.claim,
      t: toEpoch(r.time),
      spokenAt,
      phase: r.phase,
      debate: r.debate || debateId,
      issue: main,
      secondary: issues.filter(x => x !== main),
      issueRank: [main, ...issues.filter(x => x !== main)],
      links: splitList(r.links).map(l => { const [id, relation] = l.split(':'); return { id, relation }; }),
      beyond: r.beyond,
      aspect: String(r.aspect || '').trim().toUpperCase(), // A, B, BOTH or NEITHER
      reactionKeys,
      order: args.length,
    });
  }
  return { args, reactions };
}

// Likes/dislikes as they stood at time `now`.
export function reactionsAt(arg, reactions, now) {
  let likes = 0, dislikes = 0, any = false;
  for (const k of arg.reactionKeys) {
    const m = reactions.get(k);
    if (!m) continue;
    for (const v of m.values()) {
      if (v.at > now) continue;
      any = true;
      if (v.up) likes++;
      if (v.down) dislikes++;
    }
  }
  return any ? { likes, dislikes } : null;
}

// ---------- Map analytics ----------
// Audience messages sent through the app (from the export), with the issues each is about:
// its issue tags, plus the issue the Panel Backchannel gave it (argument_issue, e.g. Instit-Action).
export function buildMessages(exportRows, debateId, issues) {
  const byLabel = new Map([...issues.values()].map(i => [i.label, i.code]));
  const out = [];
  for (const r of exportRows || []) {
    if (r.kind !== 'audience' || r.debate !== debateId) continue;
    if (['filtered', 'rejected'].includes(r.moderation_status)) continue;
    const codes = new Set(splitList(r.issue_tags).filter(c => issues.has(c)));
    if (byLabel.has(r.argument_issue)) codes.add(byLabel.get(r.argument_issue));
    const t = toEpoch(r.timestamp_utc);
    if (codes.size && !Number.isNaN(t)) out.push({ t, codes });
  }
  return out;
}

// Per issue, at time `now`: the arguments connected to it (main issue or one of its issues),
// the likes and dislikes on those arguments, and the audience messages about it.
export function issueMetrics(visibleArgs, messages, reactions, now) {
  const m = new Map();
  const get = c => {
    if (!m.has(c)) m.set(c, { args: 0, panel: 0, audience: 0, main: 0, likes: 0, dislikes: 0, msgs: 0 });
    return m.get(c);
  };
  for (const a of visibleArgs) {
    const r = reactionsAt(a, reactions, now);
    for (const c of new Set(a.issueRank)) {
      const x = get(c);
      x.args++;
      x[a.source === 'panel' ? 'panel' : 'audience']++;
      if (c === a.issue) x.main++;
      if (r) { x.likes += r.likes; x.dislikes += r.dislikes; }
    }
  }
  for (const msg of messages || []) if (msg.t <= now) for (const c of msg.codes) get(c).msgs++;
  return m;
}

// Which of the debate's two aspects the room favours, at time `now`. Only the arguments about
// one aspect count (aspect A or B, not both or neither): a 👍 on an argument counts for its
// aspect, a 👎 counts for the other one.
export function aspectLean(visibleArgs, reactions, now) {
  const side = () => ({ args: 0, likes: 0, dislikes: 0, score: 0 });
  const s = { A: side(), B: side() };
  for (const a of visibleArgs) {
    if (a.aspect !== 'A' && a.aspect !== 'B') continue;
    const own = s[a.aspect], other = s[a.aspect === 'A' ? 'B' : 'A'];
    own.args++;
    const r = reactionsAt(a, reactions, now);
    if (!r) continue;
    own.likes += r.likes; own.dislikes += r.dislikes;
    own.score += r.likes; other.score += r.dislikes;
  }
  return s;
}

// ---------- Proposals (new issues suggested by the audience) ----------
export function buildProposals(exportRows, debateId, issues) {
  const props = new Map();
  for (const r of exportRows || []) {
    if (r.debate !== debateId || !r.new_issue_label) continue;
    if (!['approved', 'auto_approved'].includes(r.moderation_status)) continue;
    const key = r.new_issue_label.trim().toLowerCase();
    const t = toEpoch(r.published_at || r.timestamp_utc);
    if (!props.has(key)) {
      props.set(key, {
        code: `new:${debateId}:${r.new_issue_label.trim()}`,
        label: r.new_issue_label.trim(),
        debate: debateId,
        definition: r.new_issue_definition,
        parent: issues.has(r.new_issue_link) ? r.new_issue_link : null,
        times: [],
      });
    }
    props.get(key).times.push(t);
  }
  return [...props.values()].map(p => ({ ...p, times: p.times.sort((a, b) => a - b) }));
}

// ---------- Clock and phase ----------
export function buildClock(exportRows, args, debateId) {
  const ts = [];
  const phases = [];
  for (const r of exportRows || []) {
    if (r.debate !== debateId || r.panel_phase === 'opening' || r.panel_phase === 'closing') continue;
    const t = toEpoch(r.timestamp_utc);
    if (!isNaN(t)) { ts.push(t); phases.push({ t, phase: r.panel_phase }); }
  }
  for (const a of args) if (!isNaN(a.t)) ts.push(a.t);
  phases.sort((a, b) => a.t - b.t);
  const start = ts.length ? Math.min(...ts) : Date.now() / 1000;
  const end = ts.length ? Math.max(...ts) : start;
  return { start, end, phases };
}

export function phaseAt(clock, now) {
  let p = null;
  for (const x of clock.phases) { if (x.t <= now) p = x.phase; else break; }
  if (!p) return '';
  return p.endsWith('_statements') ? 'Panel statements' : p.endsWith('_audience') ? 'Q&A' : p;
}

// ---------- Listing: under which argument is an audience argument listed? ----------
// 1. The first argument it links to (builds on), if shown.
// 2. Otherwise the most relevant panel argument made before it (shared issues, weighted by rank).
// 3. Otherwise directly under its main issue.
function relevance(a, b, issues) {
  const w = [3, 2, 1.5, 1];
  let s = 0;
  a.issueRank.forEach((x, i) => {
    const j = b.issueRank.indexOf(x);
    if (j >= 0) s += (w[i] || 1) * (w[j] || 1);
  });
  const fa = issues.get(a.issue)?.parent || a.issue, fb = issues.get(b.issue)?.parent || b.issue;
  if (fa === fb) s += 1;
  return s;
}

export function assignListing(visible, issues) {
  const shown = new Map(visible.map(a => [a.id, a]));
  for (const a of visible) {
    a.listedUnder = null;
    if (a.source === 'panel') continue;
    const link = a.links.find(l => shown.has(l.id) && shown.get(l.id).t <= a.t + 1);
    if (link) { a.listedUnder = link.id; a.listedRelation = link.relation; continue; }
    let best = null, bestScore = 2.5;
    for (const b of visible) {
      if (b.source !== 'panel' || b.t > a.t) continue;
      const s = relevance(a, b, issues);
      if (s > bestScore || (s === bestScore && best && b.t > best.t)) { best = b; bestScore = s; }
    }
    if (best) { a.listedUnder = best.id; a.listedRelation = 'relates to'; }
  }
  // The panel argument at the root of each listing chain gives the anchor issue.
  for (const a of visible) {
    let r = a, guard = 0;
    while (r.listedUnder && guard++ < 50) r = shown.get(r.listedUnder);
    a.root = r.id;
    a.anchorIssue = r.issue;
  }
}

export const topIssue = (issues, code) => {
  const is = issues.get(code);
  return is?.parent && issues.has(is.parent) ? is.parent : code;
};
