// Free layout: a small force simulation over the same nodes the tree layout made.
// Springs pull each argument toward its main issue (strong), the argument it builds on (medium)
// and its other issues (weak); sub-issues toward their parent issue; Instit-Action between its two
// families. Boxes never overlap, and a weak pull keeps the map together.
// It starts from where every node was last time (prev), so the map moves little as it grows;
// a node the manager dragged stays where it was dropped (pins).
import { LISTED_COLOR } from './layout.js';

const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const jitter = (key, k) => (((hash(key + k) % 1000) / 1000) - 0.5) * 80;

// An issue with its metrics chip below takes that room too (kept symmetric, so lines meet the issue's centre).
const boxW = n => Math.max(n.w, n.mw || 0);
const boxH = n => n.h + (n.mw ? 2 * 23 : 0);

export function forceLayout({ nodes, issues, issueBox, settings, prev, pins }) {
  const byKey = new Map(nodes.map(n => [n.key, n]));
  const issueNode = code => issueBox.get(code) || null;

  // ---- start positions (centres) ----
  const P = nodes.map(n => {
    const pin = pins.get(n.key);
    if (pin) return { x: pin.x, y: pin.y };
    const p = prev.get(n.key);
    if (p) return { x: p.x, y: p.y };
    // New argument: next to its main issue, if that one has a place already.
    const anchor = n.kind === 'arg' ? issueNode(n.issue) : n.parent;
    const ap = anchor && (pins.get(anchor.key) || prev.get(anchor.key));
    if (ap) return { x: ap.x + jitter(n.key, 'x') + 90, y: ap.y + jitter(n.key, 'y') + 60 };
    return { x: n.x + n.w / 2, y: n.y + n.h / 2 }; // the tree position
  });
  const idx = new Map(nodes.map((n, i) => [n, i]));

  // ---- springs ----
  const springs = [];
  const spring = (a, b, rest, k) => { if (a && b && a !== b) springs.push([idx.get(a), idx.get(b), rest, k]); };
  for (const n of nodes) {
    if (n.kind === 'issue') {
      if (n.parent) spring(n, n.parent, n.proposal ? 110 : 130, 0.08);
      const is = n.issue;
      if (is?.isIA && n.level === 0) for (const f of is.iaFamilies || []) spring(n, issueNode(f), 300, 0.02);
      continue;
    }
    spring(n, issueNode(n.issue), 150, 0.07);
    if (n.parent && n.parent.kind !== 'issue') spring(n, n.parent, 130, 0.05);
    if (settings.show_secondary) for (const s of n.secondary) spring(n, issueNode(s), 260, 0.008);
  }

  // ---- simulate ----
  const N = nodes.length;
  const V = nodes.map(() => ({ x: 0, y: 0 }));
  const fixed = nodes.map(n => pins.has(n.key));
  const warm = nodes.every(n => prev.has(n.key) || pins.has(n.key));
  const ITER = warm ? 120 : 360;
  for (let it = 0; it < ITER; it++) {
    const alpha = 1 - it / ITER;
    const F = nodes.map(() => ({ x: 0, y: 0 }));
    for (const [a, b, rest, k] of springs) {
      const dx = P[b].x - P[a].x, dy = P[b].y - P[a].y;
      const d = Math.hypot(dx, dy) || 0.01;
      const f = (d - rest) * k;
      F[a].x += (dx / d) * f; F[a].y += (dy / d) * f;
      F[b].x -= (dx / d) * f; F[b].y -= (dy / d) * f;
    }
    for (let i = 0; i < N; i++) {
      // weak gravity, and a long-range push between all nodes
      F[i].x -= P[i].x * 0.004; F[i].y -= P[i].y * 0.004;
      for (let j = i + 1; j < N; j++) {
        const dx = P[j].x - P[i].x, dy = P[j].y - P[i].y;
        const d2 = Math.max(dx * dx + dy * dy, 900);
        const f = 2200 / d2, d = Math.sqrt(d2);
        F[i].x -= (dx / d) * f; F[i].y -= (dy / d) * f;
        F[j].x += (dx / d) * f; F[j].y += (dy / d) * f;
      }
    }
    for (let i = 0; i < N; i++) {
      if (fixed[i]) continue;
      V[i].x = (V[i].x + F[i].x * alpha) * 0.6;
      V[i].y = (V[i].y + F[i].y * alpha) * 0.6;
      P[i].x += V[i].x; P[i].y += V[i].y;
    }
    // no overlaps: push boxes apart along the axis where they overlap least
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const a = nodes[i], b = nodes[j];
        const dx = P[j].x - P[i].x, dy = P[j].y - P[i].y;
        const sx = (boxW(a) + boxW(b)) / 2 + 22, sy = (boxH(a) + boxH(b)) / 2 + 16;
        const ox = sx - Math.abs(dx), oy = sy - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        const wi = fixed[i] ? 0 : fixed[j] ? 1 : 0.5, wj = 1 - wi;
        if (fixed[i] && fixed[j]) continue;
        if (ox / sx < oy / sy) {
          const s = (dx >= 0 ? 1 : -1) * ox;
          P[i].x -= s * wi; P[j].x += s * wj;
        } else {
          const s = (dy >= 0 ? 1 : -1) * oy;
          P[i].y -= s * wi; P[j].y += s * wj;
        }
      }
    }
  }

  nodes.forEach((n, i) => {
    n.x = P[i].x - n.w / 2; n.y = P[i].y - n.h / 2;
    prev.set(n.key, { x: P[i].x, y: P[i].y });
  });

  // ---- lines: straight, centre to centre, under the nodes ----
  const c = n => [n.x + n.w / 2, n.y + n.h / 2];
  const seg = (a, b) => { const [x1, y1] = c(a), [x2, y2] = c(b); return `M${x1},${y1} L${x2},${y2}`; };
  const crossLines = [];
  for (const n of nodes) {
    if (n.kind === 'issue') {
      if (n.parent) crossLines.push({ d: seg(n, n.parent), color: n.proposal ? '#9AA3B2' : n.issue.color, kind: n.proposal ? 'proposal' : 'issue', branch: n.branch, id: n.key });
      continue;
    }
    const color = issues.get(n.issue)?.color || '#6B7280';
    const main = issueNode(n.issue);
    if (main) crossLines.push({ d: seg(n, main), color, kind: 'main', branch: n.branch, id: n.id });
    if (n.parent && n.parent.kind !== 'issue') crossLines.push({ d: seg(n, n.parent), color: LISTED_COLOR, kind: 'listed', branch: n.branch, id: n.id });
    if (settings.show_secondary) {
      for (const s of n.secondary) {
        const t = issueNode(s);
        if (t && s !== n.issue) crossLines.push({ d: seg(n, t), color, kind: 'secondary', branch: n.branch, id: n.id });
      }
    }
  }
  return { treeLines: [], crossLines };
}

// ---------------------------------------------------------------------------
// Issues around, arguments in the centre ("rim").
// Every issue label is pinned on an ellipse, in the usual issue order, families together
// (a faint arc in the family's colour marks each family). Only the arguments move: each is
// pulled toward the average place of its issues (main issue counts most), shrunk toward the
// centre, so an argument about two issues settles between them. Builds-on links pull
// arguments together; nothing overlaps; nothing leaves the ellipse.
export function rimLayout({ nodes, issues, issueBox, settings, prev, pins, aspect = 1.6 }) {
  const rimNodes = nodes.filter(n => n.kind === 'issue');
  const args = nodes.filter(n => n.kind !== 'issue');
  const rho = Math.max(1.2, Math.min(2.1, aspect));

  // Inner ellipse big enough for the arguments; rim big enough for the labels.
  const area = args.reduce((s, n) => s + (n.w + 34) * (n.h + 28), 0);
  let a = Math.max(360, Math.sqrt((1.35 * area * rho) / Math.PI));
  // size along the rim (with the metrics chip outside the label: as wide as the wider of the two at the top and bottom)
  const extent = (n, t) => Math.abs(Math.sin(t)) * Math.max(n.w, n.mw || 0) + Math.abs(Math.cos(t)) * n.h;
  const GAP = 16, FAMILY_GAP = 46;
  let placed;
  for (let tries = 0; tries < 12; tries++) {
    const A = a + 70, B = a / rho + 50;
    // arc length table
    const S = 720, ts = [], ls = [0];
    for (let i = 0; i <= S; i++) ts.push(-Math.PI / 2 + (i / S) * 2 * Math.PI);
    for (let i = 1; i <= S; i++) {
      const [x0, y0] = [A * Math.cos(ts[i - 1]), B * Math.sin(ts[i - 1])], [x1, y1] = [A * Math.cos(ts[i]), B * Math.sin(ts[i])];
      ls.push(ls[i - 1] + Math.hypot(x1 - x0, y1 - y0));
    }
    const P = ls[S];
    const tAt = s => { s = ((s % P) + P) % P; let i = 1; while (i < S && ls[i] < s) i++; const f = (s - ls[i - 1]) / (ls[i] - ls[i - 1] || 1); return ts[i - 1] + f * (ts[i] - ts[i - 1]); };
    // Sequential placement, clockwise from the top. Each label's room along the rim depends on
    // where it lands (wide at the top and bottom, short at the sides), so place, share out the
    // spare length between families, and place again at the final positions.
    const lay = (start, extra) => {
      let s = start, prevN = null, gaps = 0;
      const pos = [];
      for (const n of rimNodes) {
        const newFamily = prevN && prevN.branch !== n.branch;
        if (prevN) {
          const tPrev = tAt(s);
          s += extent(prevN, tPrev) / 2 + (newFamily ? FAMILY_GAP + extra : GAP);
          s += extent(n, tAt(s)) / 2;
          if (newFamily) gaps++;
        }
        pos.push(s);
        prevN = n;
      }
      const end = s + (prevN ? extent(prevN, tAt(s)) / 2 : 0);
      return { pos, gaps, used: end - start + FAMILY_GAP };
    };
    const base = lay(0, 0);
    if (base.used > P && tries < 11) { a *= Math.min(1.4, (base.used / P) * 1.04); continue; }
    let extra = Math.max(0, P - base.used) / (base.gaps + 1), pass = base;
    for (let k = 0; k < 4; k++) {
      pass = lay(extra / 2 - P * 0.02, extra);
      const over = pass.used + extra - P; // the last family's gap back to the first
      if (over <= 2) break;
      extra = Math.max(0, extra - over / (pass.gaps + 1));
    }
    if (pass.used > P && tries < 11) { a *= 1.08; continue; }
    placed = rimNodes.map((n, i) => {
      const t = tAt(pass.pos[i]);
      return { n, t, x: A * Math.cos(t), y: B * Math.sin(t) };
    });
    placed.A = A; placed.B = B;
    break;
  }
  const A = placed.A, B = placed.B;
  for (const p of placed) {
    p.n.x = p.x - p.n.w / 2; p.n.y = p.y - p.n.h / 2;
    // which side of the label is outside the rim (for the metrics chip)
    const n = p.n, side = Math.abs(p.y) / B >= 0.45 ? (p.y < 0 ? 'above' : 'below') : p.x < 0 ? 'left' : 'right';
    if (n.mw) {
      const mh = 18, cy = n.y + n.h / 2;
      n.mbox = side === 'above' ? { x: p.x - n.mw / 2, y: n.y - 6 - mh }
        : side === 'below' ? { x: p.x - n.mw / 2, y: n.y + n.h + 6 }
        : side === 'left' ? { x: n.x - 8 - n.mw, y: cy - mh / 2 } : { x: n.x + n.w + 8, y: cy - mh / 2 };
      Object.assign(n.mbox, { w: n.mw, h: mh });
    }
  }

  // Family arcs, behind everything.
  const backdrop = [];
  const byBranch = new Map();
  for (const p of placed) { if (!byBranch.has(p.n.branch)) byBranch.set(p.n.branch, []); byBranch.get(p.n.branch).push(p); }
  for (const [branch, list] of byBranch) {
    const root = list.find(p => p.n.level === 0)?.n;
    const color = root?.pseudo ? '#9AA3B2' : root?.issue?.color || '#9AA3B2';
    const pad = 0.05;
    let t1 = list[0].t - pad, t2 = list[list.length - 1].t + pad;
    if (t2 < t1) t2 += 2 * Math.PI;
    const R = [A, B];
    const pt = t => `${R[0] * Math.cos(t)},${R[1] * Math.sin(t)}`;
    const large = t2 - t1 > Math.PI ? 1 : 0;
    backdrop.push({ d: `M${pt(t1)} A${R[0]},${R[1]} 0 ${large} 1 ${pt(t2)}`, color, kind: 'family-arc', branch, ia: root?.issue?.isIA });
  }

  // Arguments: targets from their issues.
  const rimPos = new Map(placed.map(p => [p.n.code, p]));
  const W = [3, 1.5, 1, 1];
  const target = n => {
    let x = 0, y = 0, w = 0;
    (n.arg ? n.arg.issueRank : [n.issue, ...n.secondary]).forEach((c, i) => {
      const p = rimPos.get(c);
      if (!p) return;
      x += p.x * (W[i] || 1); y += p.y * (W[i] || 1); w += W[i] || 1;
    });
    return w ? { x: (x / w) * 0.64, y: (y / w) * 0.64 } : { x: 0, y: 0 };
  };
  const T = args.map(target);
  const P = args.map((n, i) => pins.get(n.key) || prev.get(n.key) || { x: T[i].x + jitter(n.key, 'x'), y: T[i].y + jitter(n.key, 'y') });
  const pts = P.map(p => ({ x: p.x, y: p.y }));
  const idx = new Map(args.map((n, i) => [n, i]));
  const fixed = args.map(n => pins.has(n.key));
  const links = args.filter(n => n.parent && idx.has(n.parent)).map(n => [idx.get(n), idx.get(n.parent)]);
  const ia = A - 40, ib = B - 34; // inner limit
  const N = args.length;
  const warm = args.every(n => prev.has(n.key) || pins.has(n.key));
  const ITER = warm ? 140 : 380;
  const V = args.map(() => ({ x: 0, y: 0 }));
  // obstacles for the arguments: the issue labels and their metrics chips
  const labels = [...placed.map(p => p.n), ...placed.filter(p => p.n.mbox).map(p => p.n.mbox)];
  for (let it = 0; it < ITER; it++) {
    const alpha = 1 - it / ITER;
    const F = args.map((n, i) => ({ x: (T[i].x - pts[i].x) * 0.035, y: (T[i].y - pts[i].y) * 0.035 }));
    for (const [i, j] of links) {
      const dx = pts[j].x - pts[i].x, dy = pts[j].y - pts[i].y, d = Math.hypot(dx, dy) || 0.01, f = (d - 150) * 0.04;
      F[i].x += (dx / d) * f; F[i].y += (dy / d) * f; F[j].x -= (dx / d) * f; F[j].y -= (dy / d) * f;
    }
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const dx = pts[j].x - pts[i].x, dy = pts[j].y - pts[i].y, d2 = Math.max(dx * dx + dy * dy, 900), d = Math.sqrt(d2), f = 3000 / d2;
      F[i].x -= (dx / d) * f; F[i].y -= (dy / d) * f; F[j].x += (dx / d) * f; F[j].y += (dy / d) * f;
    }
    for (let i = 0; i < N; i++) {
      if (fixed[i]) continue;
      V[i].x = (V[i].x + F[i].x * alpha) * 0.6; V[i].y = (V[i].y + F[i].y * alpha) * 0.6;
      pts[i].x += V[i].x; pts[i].y += V[i].y;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < N; i++) {
        // stay inside the rim
        const n = args[i], ex = Math.max(40, ia - n.w / 2), ey = Math.max(30, ib - n.h / 2);
        const r = (pts[i].x / ex) ** 2 + (pts[i].y / ey) ** 2;
        if (r > 1 && !fixed[i]) { const k = 1 / Math.sqrt(r); pts[i].x *= k; pts[i].y *= k; }
        for (let j = i + 1; j < N; j++) {
          const b = args[j];
          const dx = pts[j].x - pts[i].x, dy = pts[j].y - pts[i].y;
          const sx = (n.w + b.w) / 2 + 22, sy = (n.h + b.h) / 2 + 16;
          const ox = sx - Math.abs(dx), oy = sy - Math.abs(dy);
          if (ox <= 0 || oy <= 0 || (fixed[i] && fixed[j])) continue;
          const wi = fixed[i] ? 0 : fixed[j] ? 1 : 0.5, wj = 1 - wi;
          if (ox / sx < oy / sy) { const s = (dx >= 0 ? 1 : -1) * ox; pts[i].x -= s * wi; pts[j].x += s * wj; }
          else { const s = (dy >= 0 ? 1 : -1) * oy; pts[i].y -= s * wi; pts[j].y += s * wj; }
        }
        // and off the issue labels
        if (fixed[i]) continue;
        for (const l of labels) {
          const cx = l.x + l.w / 2, cy = l.y + l.h / 2;
          const dx = pts[i].x - cx, dy = pts[i].y - cy;
          const sx = (n.w + l.w) / 2 + 14, sy = (n.h + l.h) / 2 + 12;
          const ox = sx - Math.abs(dx), oy = sy - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          if (ox / sx < oy / sy) pts[i].x += (dx >= 0 ? 1 : -1) * ox; else pts[i].y += (dy >= 0 ? 1 : -1) * oy;
        }
      }
    }
  }
  args.forEach((n, i) => { n.x = pts[i].x - n.w / 2; n.y = pts[i].y - n.h / 2; prev.set(n.key, { ...pts[i] }); });

  // Lines: solid to the main issue, dashed to the others, grey dotted for builds on.
  const c = n => [n.x + n.w / 2, n.y + n.h / 2];
  const seg = (p, q) => { const [x1, y1] = c(p), [x2, y2] = c(q); return `M${x1},${y1} L${x2},${y2}`; };
  const crossLines = [];
  for (const n of args) {
    const color = issues.get(n.issue)?.color || '#6B7280';
    const main = issueBox.get(n.issue);
    if (main) crossLines.push({ d: seg(n, main), color, kind: 'main', branch: n.branch, id: n.id });
    if (n.parent && idx.has(n.parent)) crossLines.push({ d: seg(n, n.parent), color: LISTED_COLOR, kind: 'listed', branch: n.branch, id: n.id });
    if (settings.show_secondary) for (const s of n.secondary) {
      const t = issueBox.get(s);
      if (t && s !== n.issue) crossLines.push({ d: seg(n, t), color, kind: 'secondary', branch: n.branch, id: n.id });
    }
  }
  return { treeLines: [], crossLines, backdrop };
}
