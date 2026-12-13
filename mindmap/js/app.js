import { fetchCSV, fetchJSON } from './csv.js';
import { buildIssues, buildArguments, buildProposals, buildClock, phaseAt, assignListing, reactionsAt, buildMessages, issueMetrics, aspectLean } from './model.js';
import { layoutMap } from './layout.js';
import { renderMap } from './render.js';
import { SettingsStore } from './settings.js';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
const view = params.get('view');

if (view !== 'manager' && view !== 'audience') {
  $('#chooser').hidden = false;
} else {
  start().catch(err => {
    console.error(err);
    $('#app').hidden = false;
    $('#empty').hidden = false;
    $('#empty').textContent = 'Could not load the map: ' + err.message;
  });
}

async function start() {
  const isManager = view === 'manager';
  $('#app').hidden = false;
  $('#panel').hidden = !isManager;

  const config = await fetchJSON('config.json');
  const [issueRows, debateConfig] = await Promise.all([
    fetchCSV(config.issues),
    fetchJSON(config.debateConfig, { optional: true }).catch(() => null),
  ]);

  const store = new SettingsStore({
    debate: 'auto',
    ...config.defaults,
    replay: { on: true, speed: 10, position: null, playing: false, since: 0 },
  });
  await store.init();

  // ----- state -----
  const status = { synced_at: null, error: '' };
  let model = null;          // { debateId, issues, args, reactions, proposals, clock, title }
  let loadedDebate = null;
  let mapRows = [], reactionRows = [];
  let seen = new Set();      // argument ids already drawn (for the entry animation)
  let lastSig = '';
  let lastTips = new Map();
  let view_ = null;          // current animated viewBox
  const camera = { user: false, focus: null }; // user: the viewer panned or zoomed, so don't refit
  // Free layouts: last positions and dragged nodes, one set per layout.
  const forceState = { prev: new Map(), pins: new Map(), version: 0, rim: { prev: new Map(), pins: new Map() } };
  const clearForce = () => { forceState.prev.clear(); forceState.pins.clear(); forceState.rim.prev.clear(); forceState.rim.pins.clear(); forceState.version++; };
  const layoutState = () => (store.get().layout === 'rim' ? forceState.rim : forceState);
  const isFree = () => ['force', 'rim'].includes(store.get().layout);

  const debateId = () => {
    const s = store.get().debate;
    return s && s !== 'auto' && config.debates[s] ? s : params.get('debate') || config.defaultDebate;
  };

  async function loadDebate(id) {
    const d = config.debates[id];
    const [rows, reacts, exp] = await Promise.all([
      fetchCSV(d.messages),
      d.reactions ? fetchCSV(d.reactions, { optional: true }).catch(() => null) : null,
      d.export ? fetchCSV(d.export, { optional: true }).catch(() => null) : null,
    ]);
    mapRows = rows;
    reactionRows = reacts || [];
    const issues = buildIssues(issueRows, id, config, debateConfig, exp);
    const { args, reactions } = buildArguments(rows, id, exp, reactionRows);
    const meta = debateConfig?.debates?.find(x => x.id === id);
    model = {
      debateId: id, issues, args, reactions, exp,
      proposals: buildProposals(exp, id, issues),
      messages: buildMessages(exp, id, issues),
      aspects: meta?.aspects || null,
      clock: buildClock(exp, args, id),
      title: meta?.title || d.label || id,
      label: d.label || id,
    };
    loadedDebate = id;
    clearForce();
    camera.user = false;
    seen = new Set();
    lastSig = '';
    status.synced_at = Date.now() / 1000;
    status.error = '';
  }

  // Sync with the database (for the hackathon: the two CSV files), every refreshSeconds.
  // Rows are only ever added, so a longer file means something new.
  async function refresh() {
    try {
      const d = config.debates[loadedDebate];
      const [rows, reacts] = await Promise.all([
        fetchCSV(d.messages),
        d.reactions ? fetchCSV(d.reactions, { optional: true }).catch(() => null) : null,
      ]);
      if (rows.length !== mapRows.length || (reacts && reacts.length !== reactionRows.length)) {
        mapRows = rows;
        reactionRows = reacts || reactionRows;
        const { args, reactions } = buildArguments(mapRows, loadedDebate, model.exp, reactionRows);
        model.args = args;
        model.reactions = reactions;
        model.clock = buildClock(model.exp, args, loadedDebate);
        lastSig = '';
      }
      status.synced_at = Date.now() / 1000;
      status.error = '';
    } catch (e) {
      status.error = e.message;
    }
  }
  setInterval(refresh, (config.refreshSeconds || 20) * 1000);

  // ----- clock -----
  function now() {
    const r = store.get().replay || {};
    const { start, end } = model.clock;
    if (!r.on) return Date.now() / 1000;
    let p = r.position ?? end;
    if (r.playing) p += (Date.now() / 1000 - r.since) * (r.speed || 1);
    return Math.max(start, Math.min(end, p));
  }
  const fmt = t => new Date(t * 1000).toISOString().slice(11, 19) + ' UTC';

  // ----- manager controls -----
  if (isManager) {
    const sel = $('#debate');
    sel.innerHTML = Object.entries(config.debates).map(([id, d]) => `<option value="${id}">${d.label}</option>`).join('');
    sel.onchange = () => store.update({ debate: sel.value, replay: { ...store.get().replay, position: null, playing: false } });
    document.querySelectorAll('[data-mode]').forEach(b => (b.onclick = () => store.update({ focus: b.dataset.mode === 'dynamic' })));
    document.querySelectorAll('[data-opt]').forEach(c => (c.onchange = () => store.update({ [c.dataset.opt]: c.checked })));
    document.querySelectorAll('[data-layout]').forEach(b => (b.onclick = () => store.update({ layout: b.dataset.layout })));
    // Map analytics: one switch turns the whole group on or off.
    $('#analytics-all').onchange = e => store.update(Object.fromEntries(ANALYTICS.map(k => [k, e.target.checked])));
    $('#reset-layout').onclick = () => {
      clearForce();
      camera.user = false; lastSig = '';
    };
    $('#play').onclick = () => {
      const r = store.get().replay, t = now();
      if (r.playing) store.update({ replay: { ...r, playing: false, position: t } });
      else store.update({ replay: { ...r, on: true, playing: true, since: Date.now() / 1000, position: t >= model.clock.end - 0.5 ? model.clock.start : t } });
    };
    $('#speed').onchange = e => {
      const r = store.get().replay;
      store.update({ replay: { ...r, speed: +e.target.value, position: now(), since: Date.now() / 1000 } });
    };
    $('#scrub').oninput = e => {
      const { start, end } = model.clock;
      const r = store.get().replay;
      store.update({ replay: { ...r, on: true, position: start + (end - start) * (+e.target.value / 1000), since: Date.now() / 1000 } });
    };
  }

  function syncControls(s) {
    if (!isManager) return;
    $('#debate').value = loadedDebate;
    document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-checked', String((b.dataset.mode === 'dynamic') === !!s.focus)));
    $('#mode-hint').textContent = s.focus
      ? 'Follows the issue being discussed now, by itself. Nothing to set.'
      : 'The whole map, every argument.';
    document.querySelectorAll('[data-opt]').forEach(c => (c.checked = !!s[c.dataset.opt]));
    const on = ANALYTICS.filter(k => s[k]).length;
    $('#analytics-all').checked = on === ANALYTICS.length;
    $('#analytics-all').indeterminate = on > 0 && on < ANALYTICS.length;
    $('#analytics-hint').textContent = s.show_metrics
      ? 'Each issue: arguments connected, audience messages about it, and likes + dislikes on its arguments.'
      : '';
    const layout = ['force', 'rim'].includes(s.layout) ? s.layout : 'tree';
    document.querySelectorAll('[data-layout]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.layout === layout)));
    $('#layout-hint').textContent = {
      tree: 'Each argument listed under its main issue.',
      force: 'Issues and arguments float together. Drag a node to place it; double-click it to let it go.',
      rim: 'Issues around the edge, arguments in the centre, each placed between its issues. Drag an argument to place it; double-click it to let it go.',
    }[layout];
    $('#reset-layout').disabled = layout === 'tree';
    $('#play').textContent = s.replay?.playing ? '❚❚' : '▶';
    $('#speed').value = String(s.replay?.speed || 10);
  }

  store.onChange(async s => {
    if (debateId() !== loadedDebate) await loadDebate(debateId());
    syncControls(s);
    lastSig = '';
  });

  await loadDebate(debateId());
  syncControls(store.get());

  // ----- tooltip -----
  const tip = $('#tip');
  const stage = $('#stage');
  const issueLabel = c => model.issues.get(c)?.label || c;
  const chip = c => { const is = model.issues.get(c); return is ? `<span class="chip" style="background:${is.color}">${esc(is.label)}</span>` : ''; };
  function tipHTML(t) {
    if (t.kind === 'issue') {
      const is = t.issue;
      const m = t.metrics;
      return `<div class="k">${is.parent ? 'Sub-issue of ' + esc(issueLabel(is.parent)) : 'Issue'}</div><div class="h">${esc(is.label)}</div>
        ${m ? `<div>${m.args} argument${m.args === 1 ? '' : 's'} connected (${m.main} as main issue; ${m.panel} panel, ${m.audience} audience)<br>
          ${m.msgs} audience message${m.msgs === 1 ? '' : 's'} about it<br>
          ${m.likes + m.dislikes} reactions on its arguments: 👍 ${m.likes} · 👎 ${m.dislikes}</div>` : ''}
        ${is.followers ? `<div class="meta">${is.followers} audience members chose this issue</div>` : ''}`;
    }
    if (t.kind === 'proposal') {
      const p = t.p;
      return `<div class="k">Issue proposed by the audience</div><div class="h">${esc(p.label)}</div><div>${esc(p.definition || '')}</div>
        <div class="meta">Proposed ${p.times.length}×</div>`;
    }
    const a = t.arg;
    const listed = a.listedUnder ? model.args.find(x => x.id === a.listedUnder) : null;
    return `<div class="k">${a.source === 'panel' ? 'Panel argument' : 'Audience argument'}${a.saidAloud ? ' · said out loud' : ''}</div>
      <div class="h">${esc(a.headline)}</div><div>${esc(a.text)}</div>
      ${listed ? `<div class="meta">${esc(a.listedRelation === 'relates to' ? 'Related to' : cap(a.listedRelation))}: “${esc(listed.headline)}”</div>` : ''}
      ${a.beyond ? `<div class="meta">Adds: ${esc(a.beyond)}</div>` : ''}
      ${t.reactions ? `<div class="meta">👍 ${t.reactions.likes} · 👎 ${t.reactions.dislikes}</div>` : ''}
      <div class="meta">${chip(a.issue)}${a.secondary.map(chip).join('')} · ${fmt(a.t).slice(0, 8)}</div>`;
  }
  const svg = $('#map');
  svg.addEventListener('mousemove', e => {
    const g = e.target.closest('[data-tip]');
    const t = g && lastTips.get(g.dataset.tip);
    if (!t) { tip.hidden = true; return; }
    tip.innerHTML = tipHTML(t);
    tip.hidden = false;
    const r = stage.getBoundingClientRect();
    let x = e.clientX - r.left + 16, y = e.clientY - r.top + 16;
    if (x + tip.offsetWidth > r.width - 8) x = e.clientX - r.left - tip.offsetWidth - 16;
    if (y + tip.offsetHeight > r.height - 8) y = Math.max(8, r.height - tip.offsetHeight - 8);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  });
  svg.addEventListener('mouseleave', () => (tip.hidden = true));

  // ----- camera -----
  let camTarget = null, camFrom = null, camStart = 0;
  function setCamera(box, minW = 760, topRoom = 0) {
    const pad = 40;
    const W = svg.clientWidth || 1200, H = svg.clientHeight || 700;
    // room at the bottom for the legend, and at the top for the debate winner, which sit over the map
    const bh = box.y2 - box.y1;
    box = { ...box, y1: box.y1 - bh * topRoom, y2: box.y2 + bh * 0.12 };
    let w = box.x2 - box.x1 + pad * 2, h = box.y2 - box.y1 + pad * 2;
    if (w < minW) { box = { ...box, x1: box.x1 - (minW - w) / 2 }; w = minW; }
    const aspect = W / H;
    if (w / h < aspect) w = h * aspect; else h = w / aspect;
    const cx = (box.x1 + box.x2) / 2, cy = (box.y1 + box.y2) / 2;
    const target = [cx - w / 2, cy - h / 2, w, h];
    if (camera.user && view_) return;
    if (!view_) { view_ = target; svg.setAttribute('viewBox', target.join(' ')); return; }
    if (camTarget && camTarget.every((v, i) => Math.abs(v - target[i]) < 0.5)) return;
    camFrom = [...view_]; camTarget = target; camStart = performance.now();
  }
  function animateCamera(t) {
    if (camTarget) {
      const k = Math.min(1, (t - camStart) / 800);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      view_ = camFrom.map((v, i) => v + (camTarget[i] - v) * e);
      svg.setAttribute('viewBox', view_.join(' '));
      if (k >= 1) camTarget = null;
    }
    requestAnimationFrame(animateCamera);
  }
  requestAnimationFrame(animateCamera);
  let lastBox = null;
  window.addEventListener('resize', () => { if (lastBox) { view_ = null; lastSig = ''; } });

  // ----- drag to pan, wheel to zoom, drag nodes in the free layout -----
  const setView = v => { view_ = v; camTarget = null; svg.setAttribute('viewBox', v.join(' ')); };
  const toSvg = e => {
    const r = svg.getBoundingClientRect(), k = view_[2] / r.width;
    return { x: view_[0] + (e.clientX - r.left) * k, y: view_[1] + (e.clientY - r.top) * k };
  };
  function zoomAt(p, f) {
    const w = Math.min(20000, Math.max(250, view_[2] * f)), k = w / view_[2];
    setView([p.x - (p.x - view_[0]) * k, p.y - (p.y - view_[1]) * k, w, view_[3] * k]);
    camera.user = true;
  }
  const centre = () => ({ x: view_[0] + view_[2] / 2, y: view_[1] + view_[3] / 2 });
  svg.addEventListener('wheel', e => {
    if (!view_) return;
    e.preventDefault();
    zoomAt(toSvg(e), Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
  }, { passive: false });
  $('#zoom-in').onclick = () => view_ && zoomAt(centre(), 1 / 1.25);
  $('#zoom-out').onclick = () => view_ && zoomAt(centre(), 1.25);
  $('#fit').onclick = () => { camera.user = false; lastSig = ''; };

  let drag = null;
  svg.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !view_) return;
    const g = e.target.closest('.node[data-key]');
    const rimIssue = store.get().layout === 'rim' && g && !g.dataset.key.startsWith('a:');
    if (isFree() && g && isManager && !rimIssue) {
      const key = g.dataset.key, p = toSvg(e), c = layoutState().prev.get(key) || p;
      drag = { mode: 'node', key, dx: c.x - p.x, dy: c.y - p.y };
    } else {
      drag = { mode: 'pan', x: e.clientX, y: e.clientY, v: [...view_], moved: false };
    }
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    tip.hidden = true;
    if (drag.mode === 'pan') {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      drag.moved = true;
      svg.classList.add('panning');
      const k = drag.v[2] / svg.getBoundingClientRect().width;
      setView([drag.v[0] - dx * k, drag.v[1] - dy * k, drag.v[2], drag.v[3]]);
      camera.user = true;
    } else {
      const p = toSvg(e);
      layoutState().pins.set(drag.key, { x: p.x + drag.dx, y: p.y + drag.dy });
      forceState.version++;
      camera.user = true;
      lastSig = '';
      frame();
    }
  });
  const endDrag = () => { drag = null; svg.classList.remove('panning'); };
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);
  svg.addEventListener('dblclick', e => {
    const g = e.target.closest('.node[data-key]');
    if (g && isFree() && layoutState().pins.delete(g.dataset.key)) {
      forceState.version++; lastSig = ''; return;
    }
    if (!g) { camera.user = false; lastSig = ''; }
  });

  // ----- render loop -----
  function frame() {
    if (!model) return;
    const s = store.get();
    const t = now();
    const dynamic = !!s.focus;
    const visible = model.args.filter(a => a.t <= t).sort((a, b) => a.t - b.t || a.order - b.order);
    assignListing(visible, model.issues);
    // An audience member invited to the mic later: the mic shows from that moment.
    for (const a of visible) a.aloudNow = a.saidAloud && (!a.spokenAt || a.spokenAt <= t);
    const latest = visible[visible.length - 1] || null;
    const currentIssue = s.focus_issue && s.focus_issue !== 'auto' ? s.focus_issue : latest?.issue || null;
    const proposals = model.proposals
      .map(p => ({ ...p, times: p.times.filter(x => x <= t) }))
      .filter(p => p.times.length);
    const reactionBucket = s.show_reactions || s.show_metrics ? Math.floor(t / 5) : 0;
    const sentMessages = s.show_metrics ? model.messages.filter(m => m.t <= t).length : 0;
    renderWinner(s.show_winner ? aspectLean(visible, model.reactions, t) : null);
    $('#legend-metrics').hidden = !s.show_metrics;

    // status texts (cheap, every frame)
    const phase = phaseAt(model.clock, t);
    $('#title').textContent = model.title;
    $('#sub').textContent = `${model.label}${phase ? ' · ' + phase : ''}`;
    document.title = `${model.title} · PanelMindMap`;
    const modeText = dynamic ? `Live · following ${latest ? esc(model.issues.get(currentIssue)?.label || '') : '…'}` : 'Overview';
    $('#chip').innerHTML = `<span class="dot"></span>${modeText}`;
    if (isManager) {
      const { start, end } = model.clock;
      if (document.activeElement !== $('#scrub')) $('#scrub').value = String(Math.round(((t - start) / Math.max(1, end - start)) * 1000));
      $('#clock').innerHTML = `${fmt(t)}${phase ? ' · ' + phase : ''}<br>${visible.length} of ${model.args.length} arguments`;
      $('#play').textContent = s.replay?.playing && t < end ? '❚❚' : '▶';
      const sync = $('#sync');
      sync.textContent = status.error ? 'Sync error: ' + status.error : status.synced_at ? `Data synced ${new Date(status.synced_at * 1000).toLocaleTimeString()} · settings ${store.mode === 'server' ? 'shared with the audience' : 'shared in this browser only'}` : '';
      sync.classList.toggle('error', !!status.error);
    }

    const sig = JSON.stringify([loadedDebate, visible.map(a => a.id + (a.aloudNow ? '!' : '')), proposals.map(p => p.times.length), currentIssue, dynamic,
      s.show_secondary, s.show_audience, s.show_reactions, s.show_proposals, s.show_claim, s.layout, forceState.version, reactionBucket,
      s.show_metrics, s.show_winner, sentMessages]);
    if (sig === lastSig) return;
    lastSig = sig;

    const map = layoutMap({
      visible, issues: model.issues, proposals, settings: s, currentIssue, force: forceState,
      aspect: (svg.clientWidth || 1200) / (svg.clientHeight || 700),
      reactions: s.show_reactions ? a => reactionsAt(a, model.reactions, t) : null,
      metrics: s.show_metrics ? issueMetrics(visible, model.messages, model.reactions, t) : null,
    });
    const newIds = new Set(visible.map(a => a.id).filter(id => !seen.has(id)));
    const firstPaint = seen.size === 0 && !s.replay?.playing;
    const { svg: markup, tips } = renderMap(map, {
      issues: model.issues, tint: config.bubbleTint ?? 0.8,
      newIds: firstPaint ? new Set() : newIds, latestId: latest?.id, currentIssue: dynamic ? currentIssue : null, focus: dynamic,
    });
    visible.forEach(a => seen.add(a.id));
    svg.innerHTML = markup;
    svg.classList.toggle('free', isFree() && isManager);
    svg.classList.toggle('rim', s.layout === 'rim');
    lastTips = tips;
    $('#empty').hidden = visible.length > 0;

    // Static: the whole map. Dynamic: centred on the branch of the issue being discussed.
    let box = map.bbox;
    if (dynamic && map.focusBranch && map.branchBox.has(map.focusBranch)) box = { ...map.branchBox.get(map.focusBranch) };
    // A new issue in focus (dynamic), another layout, or the claims shown: refit, even after the viewer panned.
    const focusKey = (dynamic ? map.focusBranch : 'static') + '|' + s.layout + '|' + !!s.show_claim;
    if (focusKey !== camera.focus) { camera.focus = focusKey; camera.user = false; }
    lastBox = box;
    setCamera(box, dynamic ? 900 : 600, s.show_winner ? 0.16 : 0);
  }

  // ----- debate winner: aspect A on the left, aspect B on the right; the side in favour in green -----
  let lastWinner = '';
  function renderWinner(lean) {
    const el = $('#winner');
    const html = lean ? winnerHTML(lean, model.aspects) : '';
    el.hidden = !lean;
    if (html !== lastWinner) { el.innerHTML = html; lastWinner = html; }
  }
  setInterval(frame, 250);
  frame();
}

const ANALYTICS = ['show_reactions', 'show_winner', 'show_metrics'];

function winnerHTML(lean, aspects) {
  const full = { A: aspects?.a || 'Aspect A', B: aspects?.b || 'Aspect B' };
  const short = k => full[k].replace(/\s*\(.*\)\s*$/, ''); // "Shared values (equivalent to …)" → "Shared values"
  const { A, B } = lean;
  const total = A.score + B.score;
  const pA = total ? Math.round((A.score / total) * 100) : 50, pB = 100 - pA;
  const lead = !total ? null : pA > pB ? 'A' : pB > pA ? 'B' : 'tie';
  const cls = k => (!total ? 'none' : lead === 'tie' ? 'tie' : lead === k ? 'win' : 'lose');
  const label = p => (total && p >= 12 ? p + '%' : '');
  const reactions = A.likes + A.dislikes + B.likes + B.dislikes;
  const args = A.args + B.args;
  const note = !args ? 'No argument about one aspect only yet'
    : !total ? `${args} argument${args === 1 ? '' : 's'} about one aspect, no reactions yet`
    : `${lead === 'tie' ? 'Even' : `▲ In favour: <b>${esc(short(lead))}</b>`} · ${args} argument${args === 1 ? '' : 's'} about one aspect · ${reactions} reactions`;
  const how = 'Counts the arguments about one aspect only. A like counts for the argument’s aspect, a dislike for the other one.';
  return `<div class="w-row" title="${esc(how)}">
      <span class="w-side left" title="${esc(full.A)}">${esc(short('A'))}</span>
      <div class="w-bar" role="img" aria-label="${esc(short('A'))} ${pA}%, ${esc(short('B'))} ${pB}%">
        <div class="w-seg ${cls('A')}" style="width:${pA}%">${label(pA)}</div>
        <div class="w-seg ${cls('B')}" style="width:${pB}%">${label(pB)}</div>
        <div class="w-mid"></div>
      </div>
      <span class="w-side right" title="${esc(full.B)}">${esc(short('B'))}</span>
    </div>
    <div class="w-note">${note}</div>`;
}

function esc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : ''; }
