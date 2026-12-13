// Draws a laid-out map as SVG markup.
import { FONT, METRICS_FONT } from './layout.js';
import { textOn, shade } from './colors.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// --- small symbols ---
const panelBadge = (x, y) => `
  <g class="badge badge-panel" transform="translate(${x},${y})">
    <circle cx="9" cy="9" r="8.2" fill="#fff" stroke="#1C2230" stroke-width="1.5"/>
    <text x="9" y="13" text-anchor="middle" font-size="11" font-weight="800" fill="#1C2230">P</text>
  </g>`;
// Audience: a person in a dashed circle (anonymous member of the audience).
const audienceBadge = (x, y) => `
  <g class="badge badge-audience" transform="translate(${x},${y})">
    <circle cx="9" cy="9" r="8.2" fill="#fff" stroke="#1C2230" stroke-width="1.3" stroke-dasharray="2.2 1.6"/>
    <circle cx="9" cy="6.6" r="2.5" fill="#1C2230"/>
    <path d="M4.6,14.2 C4.9,10.9 13.1,10.9 13.4,14.2 Z" fill="#1C2230"/>
  </g>`;
const micIcon = (x, y) => `
  <g class="mic" transform="translate(${x},${y})" aria-label="said out loud">
    <rect x="3.3" y="0" width="4.4" height="8" rx="2.2" fill="#1C2230"/>
    <path d="M1.2,5.6 C1.2,10.4 9.8,10.4 9.8,5.6" fill="none" stroke="#1C2230" stroke-width="1.2"/>
    <line x1="5.5" y1="10" x2="5.5" y2="12.6" stroke="#1C2230" stroke-width="1.2"/>
    <line x1="3" y1="12.8" x2="8" y2="12.8" stroke="#1C2230" stroke-width="1.2"/>
  </g>`;

function argMarkup(n, color, cls, tipId, fill) {
  const { w, h } = n;
  const c = n.content;
  const cx0 = n.x + (w - c.w) / 2;
  const cy0 = n.y + (h - c.h) / 2;
  const panel = n.source === 'panel';
  let shape;
  if (panel) {
    shape = `<rect x="${n.x}" y="${n.y}" width="${w}" height="${h}" rx="3" fill="${fill}" stroke="${color}" stroke-width="2.2"/>`;
  } else {
    const rx = w / 2, ry = h / 2, ex = n.x + rx, ey = n.y + ry;
    shape = `<ellipse cx="${ex}" cy="${ey}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${color}" stroke-width="2.2"/>`;
  }
  const withClaim = n.claimLines.length > 0;
  const lineTop = cy0 + (c.textH - c.nameH - c.claimH) / 2;
  // With the claim shown, the badge and mic sit beside the name; otherwise they are centred.
  const fs = n.fs || 12.5, lh = n.lh || 16;
  const iconMid = withClaim ? lineTop + Math.min(c.nameH, lh * 2) / 2 : cy0 + c.textH / 2;
  const badge = panel ? panelBadge(cx0, iconMid - 9) : audienceBadge(cx0, iconMid - 9);
  const tx = cx0 + 18 + 6;
  let text = n.lines.map((l, i) =>
    `<text x="${tx}" y="${lineTop + fs * 0.96 + i * lh}" font-size="${fs}" font-weight="${panel ? 600 : 500}" fill="#1C2230">${esc(l)}</text>`).join('');
  const claimTop = lineTop + c.nameH + 4;
  text += n.claimLines.map((l, i) =>
    `<text x="${tx}" y="${claimTop + 11 + i * 15}" font-size="11.5" fill="#4B5563" class="claim">${esc(l)}</text>`).join('');
  let rx = tx + c.textW + 6;
  let extras = '';
  if (n.saidAloud) { extras += micIcon(rx, iconMid - 6.5); rx += 11 + 6; }
  if (n.reactions) {
    const ry = cy0 + c.textH + 14;
    extras += `<text x="${tx}" y="${ry}" font-size="11" fill="#4B5563" class="reactions">👍&#160;${n.reactions.likes}&#160;&#160;&#160;&#160;👎&#160;${n.reactions.dislikes}</text>`;
  }
  return `<g class="node arg ${panel ? 'panel' : 'audience'} ${cls}" data-key="${esc(n.key)}" data-branch="${esc(n.branch)}" data-tip="${esc(tipId)}" tabindex="0">${shape}${badge}${text}${extras}</g>`;
}

// Issue metrics chip: arguments connected, audience messages, reactions (likes + dislikes).
const metricIcon = {
  args: (x, m) => `<rect x="${x}" y="${m - 3.5}" width="10" height="7" rx="1.5" fill="none" stroke="#4B5563" stroke-width="1.2"/>`,
  msgs: (x, m) => `<path d="M${x},${m - 4} h10 v6.5 h-5.5 l-2.5,2.5 v-2.5 h-2 z" fill="none" stroke="#4B5563" stroke-width="1.2" stroke-linejoin="round"/>`,
  reacts: (x, m) => `<text x="${x}" y="${m + 3.2}" font-size="8.5">👍👎</text>`,
};
function metricsMarkup(n) {
  const { x, y, w, h } = n.mbox, mid = y + h / 2;
  let cx = x + 7, out = `<rect class="chip" x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}"/>`;
  for (const p of n.metricParts) {
    out += metricIcon[p.icon](cx, mid);
    cx += p.iw + 3;
    out += `<text x="${cx}" y="${mid + 3.7}" font-size="${METRICS_FONT}" font-weight="600" fill="#374151">${p.value}</text>`;
    cx += p.tw + 9;
  }
  return `<g class="metrics">${out}</g>`;
}

function issueMarkup(n, cls, tipId) {
  const { x, y, w, h } = n;
  const r = h / 2;
  const tx = x + (n.proposal ? 26 : w / 2 - (n.countText ? 0 : 0));
  if (n.proposal) {
    return `<g class="node issue proposal ${cls}" data-key="${esc(n.key)}" data-branch="${esc(n.branch)}" data-tip="${esc(tipId)}" tabindex="0">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#F7F8FA" stroke="#9AA3B2" stroke-width="1.5" stroke-dasharray="5 3"/>
      <text x="${x + 13}" y="${y + h / 2 + 5}" text-anchor="middle" font-size="15" font-weight="700" fill="#6B7280">+</text>
      <text x="${tx}" y="${y + h / 2 + 4.5}" font-size="${n.font.size}" font-weight="${n.font.weight}" fill="#4B5563">${esc(n.label)}${n.countText ? ` <tspan fill="#9AA3B2" font-size="11">${n.countText}</tspan>` : ''}</text>
    </g>`;
  }
  if (n.pseudo) {
    return `<g class="node issue pseudo ${cls}" data-key="${esc(n.key)}" data-branch="${esc(n.branch)}">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#fff" stroke="#9AA3B2" stroke-width="1.5" stroke-dasharray="5 3"/>
      <text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" font-size="${n.font.size}" font-weight="${n.font.weight}" fill="#4B5563">${esc(n.label)}</text></g>`;
  }
  const is = n.issue;
  const fill = is.isIA ? `url(#ia-${esc(is.code)})` : is.color;
  const txt = is.isIA ? '#FFFFFF' : textOn(is.color);
  return `<g class="node issue ${n.level === 0 ? 'root' : 'sub'} ${cls}" data-key="${esc(n.key)}" data-branch="${esc(n.branch)}" data-tip="${esc(tipId)}" data-issue="${esc(is.code)}" tabindex="0">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>
    <text x="${x + w / 2}" y="${y + h / 2 + (n.level === 0 ? 5.2 : 4.5)}" text-anchor="middle" font-size="${n.font.size}" font-weight="${n.font.weight}" fill="${txt}">${esc(n.label)}</text>
    ${n.mbox ? metricsMarkup(n) : ''}
  </g>`;
}

export function renderMap(map, { issues, newIds, latestId, currentIssue, focus, tint = 0.8 }) {
  // Bubbles are filled with a light tint of their main issue's colour (config: bubbleTint, 0 = full colour, 1 = white).
  const fillOf = color => shade(color, tint);
  const tips = new Map();
  const iaIssue = [...issues.values()].find(i => i.isIA);
  const iaArc = iaIssue ? `<linearGradient id="ia-arc" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="${iaIssue.iaColors[0]}"/><stop offset="1" stop-color="${iaIssue.iaColors[1]}"/></linearGradient>` : '';
  const defs = iaArc + [...issues.values()].filter(i => i.isIA).map(i => `
    <linearGradient id="ia-${esc(i.code)}" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="${i.iaColors[0]}"/><stop offset="0.5" stop-color="${i.iaColors[0]}"/>
      <stop offset="0.5" stop-color="${i.iaColors[1]}"/><stop offset="1" stop-color="${i.iaColors[1]}"/>
    </linearGradient>`).join('');

  const fade = b => (focus && map.focusBranch && b !== map.focusBranch ? ' faded' : '');
  const lineEl = (l, extra = '') =>
    `<path d="${l.d}" class="line ${l.kind || ''}${fade(l.branch)}${newIds.has(l.id) ? ' enter' : ''}" stroke="${l.color}" data-branch="${esc(l.branch)}" ${extra}/>`;

  const cross = map.crossLines.map(l => lineEl(l)).join('');
  const tree = map.treeLines.map(l => lineEl(l)).join('');

  const nodes = map.nodes.map(n => {
    const tipId = n.id || n.code;
    let cls = fade(n.branch);
    if (n.kind === 'issue') {
      if (n.code && n.code === currentIssue) cls += ' current';
      if (n.proposal) tips.set(tipId, { kind: 'proposal', p: n.proposal });
      else if (n.issue) tips.set(tipId, { kind: 'issue', issue: n.issue, metrics: n.metrics });
      return issueMarkup(n, cls, tipId);
    }
    if (newIds.has(n.id)) cls += ' enter';
    if (n.id === latestId) cls += ' latest';
    tips.set(tipId, { kind: 'arg', arg: n.arg, reactions: n.reactions });
    const color = issues.get(n.issue)?.color || '#6B7280';
    return argMarkup(n, color, cls, tipId, fillOf(color));
  }).join('');

  const svg = `<defs>${defs}</defs>
    <g class="layer-backdrop">${(map.backdrop || []).map(l => `<path d="${l.d}" class="family-arc${fade(l.branch)}" stroke="${l.ia ? `url(#ia-arc)` : l.color}"/>`).join('')}</g>
    <g class="layer-cross">${cross}</g>
    <g class="layer-tree">${tree}</g>
    <g class="layer-nodes" font-family='${FONT}'>${nodes}</g>`;
  return { svg, tips };
}
