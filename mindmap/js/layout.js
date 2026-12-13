// Turns the visible arguments into a laid-out mind map: one branch per top-level issue, in columns
// read left to right, top to bottom, in a fixed issue order (Instit-Action between Institutions and Action),
// each branch an outline: issue → its sub-issues → panel arguments → audience arguments listed beneath.
// The arguments arrive already merged (cleaned messages), so every row is drawn as it is.
import { topIssue } from './model.js';
import { forceLayout, rimLayout } from './force.js';

export const FONT = '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
const ctx = document.createElement('canvas').getContext('2d');
export function measure(text, size, weight = 400) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  return ctx.measureText(text).width;
}
export function wrap(text, maxW, size, weight = 400, maxLines = 4) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (measure(next, size, weight) <= maxW || !cur) cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last.length > 1 && measure(last + '…', size, weight) > maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = last.replace(/[\s,;:.]+$/, '') + '…';
  }
  return { lines, width: Math.max(0, ...lines.map(l => measure(l, size, weight))) };
}

// ---- sizes ----
const ARG_FONT = 12.5, LINE_H = 16, BADGE = 18, MIC = 11, GAP = 6;
const STEP = 30;           // outline indent
const SPINE = 15;          // where child connectors leave a node
const SIB_GAP = 10;
const BLOCK_GAP = 30;
const COLUMN_GAP = 40;     // half the gap between columns
export const LISTED_COLOR = '#A3ABB8';

function sizeIssue(node, opts = {}) {
  const root = node.level === 0;
  // Issues around the arguments: smaller labels, so the arguments carry the weight.
  const size = opts.rim ? (root ? 13 : 11.5) : root ? 15 : 13;
  const weight = root ? 700 : 600;
  const label = node.proposal ? `${node.label}` : node.label;
  node.font = { size, weight };
  node.w = Math.ceil(measure(label, size, weight)) + (opts.rim ? (root ? 22 : 18) : root ? 30 : 24) + (node.proposal ? 18 : 0) + (node.countText ? measure(node.countText, 11, 700) + 10 : 0);
  node.h = opts.rim ? (root ? 26 : 22) : root ? 34 : 28;
}

// Issue metrics chip: [arguments] n  [messages] n  👍👎 n
export const METRICS_H = 18, METRICS_FONT = 10.5;
const METRIC_ICON = { args: 10, msgs: 10, reacts: 19 };
export const metricItems = m => [
  { icon: 'args', value: m.args },
  { icon: 'msgs', value: m.msgs },
  { icon: 'reacts', value: m.likes + m.dislikes },
];
function sizeMetrics(node, m) {
  node.metrics = m;
  node.metricParts = metricItems(m).map(p => ({ ...p, iw: METRIC_ICON[p.icon], tw: Math.ceil(measure(String(p.value), METRICS_FONT, 600)) }));
  node.mw = 14 + node.metricParts.reduce((t, p) => t + p.iw + 3 + p.tw, 0) + 9 * (node.metricParts.length - 1);
}
const NO_METRICS = { args: 0, panel: 0, audience: 0, main: 0, likes: 0, dislikes: 0, msgs: 0 };

export const CLAIM_FONT = 11.5, CLAIM_LINE_H = 15;
function sizeArg(node, opts) {
  const panel = node.source === 'panel';
  // Issues around the arguments: bigger arguments, panel ones biggest.
  const big = opts.rim ? (panel ? 1.18 : 1.06) : 1;
  node.fs = ARG_FONT * big; node.lh = LINE_H * big;
  const maxText = (opts.claim ? (panel ? 240 : 210) : (panel ? 176 : 150)) * big;
  const { lines, width } = wrap(node.label, maxText, node.fs, panel ? 600 : 500, 4);
  node.lines = lines;
  let claimW = 0;
  node.claimLines = [];
  if (opts.claim && node.claim) {
    const c = wrap(node.claim, maxText, CLAIM_FONT, 400, 6);
    node.claimLines = c.lines;
    claimW = c.width;
  }
  const nameH = lines.length * node.lh;
  const claimH = node.claimLines.length ? 4 + node.claimLines.length * CLAIM_LINE_H : 0;
  const textW = Math.ceil(Math.max(width, claimW));
  const cw = BADGE + GAP + textW + (node.saidAloud ? GAP + MIC : 0);
  const textH = Math.max(nameH + claimH, BADGE);
  const ch = textH + (node.reactions ? 18 : 0);
  node.content = { w: cw, h: ch, textH, textW, nameH, claimH };
  if (panel) { node.w = cw + 22; node.h = ch + 16; }
  else { node.w = Math.ceil(cw * 1.2 + 26); node.h = Math.ceil(ch * 1.5 + 12); }
}

function argNode(a, reactions) {
  return {
    kind: 'arg', id: a.id, key: 'a:' + a.id, arg: a, source: a.source, label: a.headline, claim: a.text, issue: a.issue,
    secondary: a.secondary, saidAloud: a.aloudNow ?? a.saidAloud, reactions: reactions?.(a) || null, children: [],
  };
}
export function layoutMap({ visible, issues, proposals, settings, reactions, metrics, currentIssue, force, aspect = 1.6 }) {
  let args = settings.show_audience ? visible : visible.filter(a => a.source === 'panel');
  const byId = new Map(args.map(a => [a.id, a]));

  // 1. Stacks: panel arguments under their main issue, audience listed beneath.
  const nodeOf = new Map();
  for (const a of args) nodeOf.set(a.id, argNode(a, reactions));
  const anchored = new Map(); // issue code → [root nodes]
  const addAnchor = (code, n) => { if (!anchored.has(code)) anchored.set(code, []); anchored.get(code).push(n); };
  for (const a of args) {
    const n = nodeOf.get(a.id);
    const parent = a.listedUnder && byId.has(a.listedUnder) ? nodeOf.get(a.listedUnder) : null;
    if (parent) parent.children.push(n);
    else addAnchor(a.issue, n);
  }

  // 2. Which issues are on the map.
  const allNodes = [];
  const walk = n => { allNodes.push(n); n.children.forEach(walk); };
  for (const roots of anchored.values()) roots.forEach(walk);
  const shownIssues = new Set(anchored.keys());
  for (const n of allNodes) {
    shownIssues.add(n.issue);
    if (settings.show_secondary) n.secondary.forEach(s => shownIssues.add(s));
  }
  const shownProps = settings.show_proposals ? proposals : [];
  for (const p of shownProps) if (p.parent) shownIssues.add(p.parent);
  for (const c of [...shownIssues]) {
    if (!issues.has(c)) { shownIssues.delete(c); continue; }
    const p = issues.get(c).parent;
    if (p) shownIssues.add(p);
  }

  // 3. Branch trees, in a fixed order (Instit-Action between Institutions and Action).
  const order = [...issues.values()].filter(i => !i.parent).map(i => i.code);
  const ia = order.find(c => issues.get(c).isIA);
  if (ia) {
    order.splice(order.indexOf(ia), 1);
    const fams = issues.get(ia).iaFamilies || [];
    const pos = fams.length ? order.indexOf(fams[0]) + 1 : 1;
    order.splice(pos, 0, ia);
  }
  const branches = [];
  const propNode = p => {
    const n = { kind: 'issue', proposal: p, code: p.code, label: p.label, level: 1, countText: p.times.length > 1 ? '×' + p.times.length : '', children: [] };
    return n;
  };
  for (const code of order) {
    if (!shownIssues.has(code)) continue;
    const is = issues.get(code);
    const root = { kind: 'issue', code, issue: is, label: is.label, level: 0, children: [...(anchored.get(code) || [])] };
    for (const sub of issues.values()) {
      if (sub.parent !== code || !shownIssues.has(sub.code)) continue;
      const sn = { kind: 'issue', code: sub.code, issue: sub, label: sub.label, level: 1, children: [...(anchored.get(sub.code) || [])] };
      for (const p of shownProps) if (p.parent === sub.code) sn.children.push(propNode(p));
      root.children.push(sn);
    }
    for (const p of shownProps) if (p.parent === code) root.children.push(propNode(p));
    branches.push(root);
  }
  const orphanProps = shownProps.filter(p => !p.parent);
  if (orphanProps.length) {
    branches.push({ kind: 'issue', code: '__proposals', label: 'Proposed issues', level: 0, pseudo: true, children: orphanProps.map(propNode) });
  }

  // 4. Size and outline-layout each branch.
  const opts = { claim: !!settings.show_claim, rim: settings.layout === 'rim' };
  for (const b of branches) {
    let y = 0, w = 0;
    const place = (n, depth) => {
      n.depth = depth;
      if (n.kind === 'issue') {
        n.level = Math.min(depth, 1); sizeIssue(n, opts);
        if (metrics && n.issue && !n.proposal) sizeMetrics(n, metrics.get(n.code) || NO_METRICS);
      } else sizeArg(n, opts);
      n.lx = depth * STEP; n.ly = y;
      y += n.h + SIB_GAP;
      w = Math.max(w, n.lx + n.w + (n.mw ? n.mw + 8 : 0)); // under issues: the metrics sit right of the issue
      n.children.forEach(c => place(c, depth + 1));
    };
    place(b, 0);
    b.blockH = y - SIB_GAP;
    b.blockW = w;
  }

  // 5. Columns, in reading order: each column takes a contiguous run of branches.
  // The number of columns is the one whose map best fills the screen's shape.
  const split = k => {
    const total = branches.reduce((t, b) => t + b.blockH + BLOCK_GAP, 0);
    const out = Array.from({ length: k }, () => []);
    let acc = 0;
    for (const b of branches) {
      out[Math.min(k - 1, Math.floor(((acc + b.blockH / 2) / total) * k))].push(b);
      acc += b.blockH + BLOCK_GAP;
    }
    return out.filter(c => c.length);
  };
  const size = cs => ({
    w: cs.reduce((t, c) => t + Math.max(...c.map(b => b.blockW)), 0) + COLUMN_GAP * 2 * (cs.length - 1),
    h: Math.max(...cs.map(c => c.reduce((t, b) => t + b.blockH + BLOCK_GAP, -BLOCK_GAP))),
  });
  let cols = [branches], bestScale = -1;
  for (let k = 1; k <= Math.min(branches.length, 6); k++) {
    const cs = split(k), { w, h } = size(cs);
    const scale = Math.min(aspect / w, 1 / h); // how large it can be drawn in a box of that shape
    if (scale > bestScale * 1.02) { bestScale = scale; cols = cs; }
  }
  let colX = 0;
  for (const list of cols) {
    let y = 0;
    for (const b of list) { b.dir = 1; b.top = y; b.colX = colX; y += b.blockH + BLOCK_GAP; }
    colX += Math.max(0, ...list.map(b => b.blockW)) + COLUMN_GAP * 2;
  }

  // 6. Absolute geometry.
  const nodes = [], treeLines = [], issueBox = new Map(), branchBox = new Map();
  for (const b of branches) {
    const dir = b.dir;
    const absX = n => b.colX + n.lx;
    const box = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
    const visit = (n, parent) => {
      n.x = absX(n); n.y = b.top + n.ly; n.branch = b.code; n.dir = dir; n.parent = parent;
      if (!n.key) n.key = n.proposal ? 'p:' + n.code : 'i:' + n.code;
      box.x1 = Math.min(box.x1, n.x); box.y1 = Math.min(box.y1, n.y);
      box.x2 = Math.max(box.x2, n.x + n.w); box.y2 = Math.max(box.y2, n.y + n.h);
      if (n.kind === 'issue' && !n.proposal && n.code) issueBox.set(n.code, n);
      nodes.push(n);
      if (parent) {
        const sx = dir > 0 ? parent.x + SPINE : parent.x + parent.w - SPINE;
        const sy = parent.y + parent.h;
        const cy = n.y + n.h / 2;
        const ex = dir > 0 ? n.x : n.x + n.w;
        const r = Math.min(8, Math.abs(ex - sx) / 2);
        const d = `M${sx},${sy} V${cy - r} Q${sx},${cy} ${sx + r * dir},${cy} H${ex}`;
        let color, kind;
        if (n.kind === 'issue') { color = n.proposal ? '#9AA3B2' : n.issue.color; kind = n.proposal ? 'proposal' : 'issue'; }
        else if (parent.kind === 'issue') { color = issues.get(n.issue)?.color || '#6B7280'; kind = 'main'; }
        else { color = LISTED_COLOR; kind = 'listed'; } // "builds on": neutral, never an issue line
        treeLines.push({ d, color, kind, branch: b.code, id: n.id });
      }
      n.children.forEach(c => visit(c, n));
    };
    visit(b, null);
    branchBox.set(b.code, box);
  }

  // 7. Cross lines: main issue (solid) when the bubble isn't drawn under it, secondary issues (dashed).
  const crossLines = [];
  const curve = (n, target) => {
    const ncx = n.x + n.w / 2, tcx = target.x + target.w / 2;
    const toRight = tcx > ncx;
    const sx = toRight ? n.x + n.w : n.x, sy = n.y + n.h / 2;
    const ex = tcx > ncx ? target.x : target.x + target.w;
    const sameSideX = Math.abs(ncx - tcx) < 40;
    let ey = target.y + target.h / 2, ex2 = sameSideX ? (n.dir > 0 ? target.x + target.w : target.x) : ex;
    const sx2 = sameSideX ? (n.dir > 0 ? n.x + n.w : n.x) : sx;
    const bend = sameSideX ? 60 * n.dir : (ex2 - sx2) / 2;
    return `M${sx2},${sy} C${sx2 + bend},${sy} ${ex2 + (sameSideX ? bend : -bend)},${ey} ${ex2},${ey}`;
  };
  const underIssue = new Map();
  // which issue each bubble sits under in the tree
  const markUnder = (n, issueCode) => {
    if (n.kind === 'issue') { n.children.forEach(c => markUnder(c, n.proposal ? issueCode : n.code)); return; }
    underIssue.set(n.id, issueCode);
    n.children.forEach(c => markUnder(c, issueCode));
  };
  branches.forEach(b => markUnder(b, b.code));
  for (const n of nodes) {
    if (n.kind === 'issue') continue;
    const color = issues.get(n.issue)?.color || '#6B7280';
    const directlyUnder = underIssue.get(n.id) === n.issue;
    const parentIsIssue = n.depth > 0 && nodes.some(p => p.kind === 'issue' && p.children.includes(n));
    if (!(directlyUnder && parentIsIssue) && issueBox.has(n.issue)) {
      crossLines.push({ d: curve(n, issueBox.get(n.issue)), color, kind: 'main', branch: n.branch, id: n.id });
    }
    if (settings.show_secondary) {
      for (const s of n.secondary) {
        if (!issueBox.has(s) || s === n.issue) continue;
        crossLines.push({ d: curve(n, issueBox.get(s)), color, kind: 'secondary', branch: n.branch, id: n.id });
      }
    }
  }

  let lines = { treeLines, crossLines };
  if ((settings.layout === 'force' || settings.layout === 'rim') && force) {
    const rim = settings.layout === 'rim';
    const state = rim ? force.rim : force;
    lines = (rim ? rimLayout : forceLayout)({ nodes, issues, issueBox, settings, prev: state.prev, pins: state.pins, aspect });
    branchBox.clear();
    for (const n of nodes) {
      if (!branchBox.has(n.branch)) branchBox.set(n.branch, { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity });
      const b = branchBox.get(n.branch);
      b.x1 = Math.min(b.x1, n.x); b.y1 = Math.min(b.y1, n.y); b.x2 = Math.max(b.x2, n.x + n.w); b.y2 = Math.max(b.y2, n.y + n.h);
    }
  }

  // Issue metrics: right of the issue (under issues), below it (free), outside the rim (issues around, placed by rimLayout).
  for (const n of nodes) {
    if (!n.metrics) continue;
    if (settings.layout === 'rim' && n.mbox) { extendBox(n); continue; } // placed with the rim
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2, mw = n.mw, mh = METRICS_H;
    let x = cx - mw / 2, y = n.y + n.h + 5;
    if (settings.layout !== 'force') { x = n.x + n.w + 8; y = cy - mh / 2; }
    n.mbox = { x, y, w: mw, h: mh };
    extendBox(n);
  }
  function extendBox(n) {
    const b = branchBox.get(n.branch), m = n.mbox;
    if (b) { b.x1 = Math.min(b.x1, m.x); b.y1 = Math.min(b.y1, m.y); b.x2 = Math.max(b.x2, m.x + m.w); b.y2 = Math.max(b.y2, m.y + m.h); }
  }

  const bbox = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
  for (const b of branchBox.values()) {
    bbox.x1 = Math.min(bbox.x1, b.x1); bbox.y1 = Math.min(bbox.y1, b.y1);
    bbox.x2 = Math.max(bbox.x2, b.x2); bbox.y2 = Math.max(bbox.y2, b.y2);
  }
  const focusBranch = currentIssue ? topIssue(issues, currentIssue) : null;
  if (!branches.length) Object.assign(bbox, { x1: -300, y1: -200, x2: 300, y2: 200 });
  return { nodes, ...lines, bbox, branchBox, issueBox, focusBranch };
}
