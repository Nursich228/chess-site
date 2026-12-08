// Your own opening repertoire in checkers / draughts: enter your moves and the replies you expect, then drill them.
// In training the page plays the opponent's moves from your tree and you have to remember your answer.
// Repertoires are kept in this browser (localStorage).
import { Board } from './board.js';
import * as CK from './checkers-engine.js';
import { rules } from './draughts.js';
import { readGames, replay, writeGame, gameVariant } from './ck-pdn.js';
import { $, $$, sound, toast, copyText, dock } from './common.js';

const U = JSON.parse($('#repUi').textContent);
const LANG = document.documentElement.lang || 'en';
const P = LANG === 'en' ? '' : '/' + LANG;
const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o[k] !== undefined ? o[k] : m));
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BASE = new URL('./', import.meta.url).href;
const KEY = 'ck-repertoire-v1';
const ANALYSIS = { russian: '/checkers', english: '/english-checkers-calculator', intl: '/international-draughts-calculator' };
const DEF_VARIANT = { en: 'english', fr: 'intl', pl: 'intl', it: 'intl' }[LANG] || 'russian';

// ---------- storage ----------
let store = load();
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && Array.isArray(s.reps)) return s;
  } catch { /* fresh start */ }
  return { reps: [], cur: null };
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { toast(U.noSave); } }
const rep = () => store.reps.find((r) => r.id === store.cur) || null;
function newRep(name, variant, color) {
  const r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name || U.defName, variant, color, root: { c: [] } };
  store.reps.push(r);
  store.cur = r.id;
  save();
  return r;
}

// ---------- rules and board ----------
let C = null, board = null, variant = null;
const code = (p) => (p > 0 ? 'cw' : 'cb') + Math.abs(p);
function useVariant(v) {
  if (v === variant && board) return;
  variant = v;
  C = v === 'russian' ? CK : rules(v);
  if (C.setVariant) C.setVariant(v);
  const el = $('#board');
  el.className = 'board';
  board = new Board(el, {
    size: C.N || 8,
    labels: C.label ? (sq) => C.label(C.sqIndex(sq)) : null,
    pieceUrl: (c) => `${BASE}pieces/${c}.svg`,
    canDrag: (sq) => {
      const p = pos.board[C.sqIndex(sq)];
      if (!p || Math.sign(p) !== pos.side) return false;
      return mode === 'edit' || (tr.wait && pos.side === rep().color);
    },
    targets: (sq) => C.generateMoves(pos.board, pos.side).filter((m) => C.sqName(m.from) === sq).map((m) => C.sqName(m.to)),
    onMove: (from, to) => {
      const ms = C.generateMoves(pos.board, pos.side).filter((m) => C.sqName(m.from) === from && C.sqName(m.to) === to);
      if (!ms.length) return;
      const m = ms.sort((a, b) => b.captured.length - a.captured.length)[0];
      if (mode === 'edit') editMove(m); else trainMove(m);
    },
  });
}

// ---------- position along a path of nodes ----------
let mode = 'edit';
let path = []; // nodes from the root (the root itself not included)
let pos = null;
function posAt(nodes) {
  let b = C.startBoard(), side = C.FIRST || 1, last = null;
  for (const n of nodes) {
    const m = C.generateMoves(b, side).find((x) => C.moveToString(x) === n.m);
    if (!m) break;
    b = C.applyMove(b, m); side = -side; last = m;
  }
  return { board: b, side, last };
}
const nodeAt = () => (path.length ? path[path.length - 1] : rep().root);
function draw(arrows = [], badge = null) {
  pos = posAt(path);
  const map = {};
  pos.board.forEach((p, i) => { if (p) map[C.sqName(i)] = code(p); });
  const h = {};
  if (pos.last) pos.last.path.forEach((q) => { h[C.sqName(q)] = 'last'; });
  board.setPosition(map, { paths: pos.last ? [pos.last.path.map(C.sqName)] : [] });
  board.setHighlights(h);
  board.setArrows(arrows);
  board.setBadge(badge);
}
const arrowOf = (text, color = 'var(--arrow-best)') => {
  const m = C.generateMoves(pos.board, pos.side).find((x) => C.moveToString(x) === text);
  return m ? { path: m.path.map(C.sqName), color, width: 15, opacity: 0.9 } : null;
};
function stats(n, acc = { moves: 0, lines: 0 }) {
  for (const c of n.c) { acc.moves++; if (!c.c.length) acc.lines++; stats(c, acc); }
  return acc;
}

// ---------- editor ----------
function editMove(m) {
  const node = nodeAt(), t = C.moveToString(m);
  let ch = node.c.find((x) => x.m === t);
  if (!ch) { ch = { m: t, c: [] }; node.c.push(ch); save(); }
  path.push(ch);
  sound(m.captured.length ? 'capture' : 'move');
  render();
}
function delNode(parent, child) {
  const { moves } = stats(child);
  if (moves > 0 && !confirm(fill(U.delAsk, { m: child.m, n: moves + 1 }))) return;
  parent.c = parent.c.filter((x) => x !== child);
  const k = path.indexOf(child);
  if (k >= 0) path = path.slice(0, k);
  save();
  render();
}
function renderEditor() {
  const node = nodeAt();
  const line = $('#repLine');
  line.innerHTML = path.length
    ? path.map((n, i) => `<button type="button" class="rep-mv${i === path.length - 1 ? ' on' : ''}" data-i="${i + 1}">${esc(n.m)}</button>`).join(' ')
    : `<span class="muted">${esc(U.start)}</span>`;
  // move numbers before the moves of the first side
  const first = C.FIRST || 1;
  $$('.rep-mv', line).forEach((b, i) => {
    const side = i % 2 === 0 ? first : -first;
    if (side === first) b.insertAdjacentHTML('beforebegin', `<span class="mnum">${Math.floor(i / 2) + 1}.</span>`);
    b.onclick = () => { path = path.slice(0, +b.dataset.i); render(); };
  });
  const mine = pos.side === rep().color;
  const box = $('#repChildren');
  box.innerHTML = `<div class="muted rep-sub">${esc(node.c.length ? (mine ? U.yourMoves : U.theirMoves) : (mine ? U.addYour : U.addTheir))}</div>` +
    node.c.map((c, i) => `<span class="rep-ch"><button type="button" class="rep-go" data-i="${i}">${esc(c.m)}</button><button type="button" class="rep-x" data-i="${i}" aria-label="${esc(U.del)} ${esc(c.m)}" title="${esc(U.del)}">✕</button></span>`).join('');
  $$('.rep-go', box).forEach((b) => b.onclick = () => { path.push(node.c[+b.dataset.i]); render(); });
  $$('.rep-x', box).forEach((b) => b.onclick = () => delNode(node, node.c[+b.dataset.i]));
  $('#repDel').disabled = !path.length;
  $('#repAnalyse').href = P + ANALYSIS[variant] + '?pos=' + encodeURIComponent(C.toPosString(pos.board, pos.side));
  const arrows = node.c.map((c) => arrowOf(c.m, mine ? 'var(--arrow-best)' : 'var(--arrow-2)')).filter(Boolean);
  board.setArrows(arrows);
}
$('#repDel').onclick = () => { if (path.length) delNode(path.length > 1 ? path[path.length - 2] : rep().root, path[path.length - 1]); };

// ---------- training ----------
const tr = { wait: false, line: 0, ok: 0, bad: 0, wrongHere: 0, timer: null, clean: true };
function weight(n) { // lines with mistakes come up more often, well-known ones less
  let bad = 0, ok = 0;
  (function walk(x) { bad += x.bad || 0; ok += x.ok || 0; x.c.forEach(walk); })(n);
  return (1 + bad * 2) / (1 + ok * 0.3);
}
function pick(list) {
  const w = list.map(weight), sum = w.reduce((a, b) => a + b, 0);
  let r = Math.random() * sum;
  for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
  return list[list.length - 1];
}
function setStatus(t, cls = '') { const el = $('#repStatus'); el.textContent = t; el.className = 'pz-status' + (cls ? ' ' + cls : ''); }
function trStats() { $('#repStats').textContent = fill(U.trStats, { lines: tr.line, ok: tr.ok, bad: tr.bad }); }
function startLine() {
  clearTimeout(tr.timer);
  if (!rep().root.c.length) { setStatus(U.empty); tr.wait = false; return; }
  path = []; tr.wrongHere = 0; tr.clean = true;
  board.setOrientation(rep().color === 1 ? 'white' : 'black');
  draw();
  step();
}
function step() {
  const node = nodeAt();
  pos = posAt(path);
  if (!node.c.length) { // the end of the line
    tr.wait = false; tr.line++;
    setStatus(tr.clean ? U.lineClean : U.lineDone, 'ok');
    trStats();
    tr.timer = setTimeout(startLine, 1600);
    return;
  }
  if (pos.side === rep().color) { tr.wait = true; tr.wrongHere = 0; setStatus(U.yourTurn); return; }
  tr.wait = false;
  setStatus(U.oppTurn);
  tr.timer = setTimeout(() => {
    const ch = pick(node.c);
    path.push(ch);
    const m = posAt(path).last;
    sound(m && m.captured.length ? 'capture' : 'move');
    draw();
    step();
  }, 450);
}
function trainMove(m) {
  if (!tr.wait) return;
  const node = nodeAt(), t = C.moveToString(m);
  const ch = node.c.find((x) => x.m === t);
  if (ch) {
    if (!tr.wrongHere) { ch.ok = (ch.ok || 0) + 1; tr.ok++; }
    save();
    path.push(ch);
    sound(m.captured.length ? 'capture' : 'move');
    draw();
    trStats();
    step();
    return;
  }
  // not in the repertoire: show the right move(s), the move has to be played to go on
  if (!tr.wrongHere) { node.c.forEach((x) => { x.bad = (x.bad || 0) + 1; }); tr.bad++; save(); }
  tr.wrongHere++; tr.clean = false;
  sound('end');
  draw(node.c.map((x) => arrowOf(x.m)).filter(Boolean));
  setStatus(fill(U.wrong, { m: t, right: node.c.map((x) => x.m).join(', ') }), 'bad');
  trStats();
}
$('#repHint').onclick = () => {
  if (!tr.wait) return;
  const node = nodeAt();
  tr.wrongHere++; tr.clean = false;
  const h = {};
  node.c.forEach((x) => { const m = C.generateMoves(pos.board, pos.side).find((y) => C.moveToString(y) === x.m); if (m) h[C.sqName(m.from)] = 'hint'; });
  board.setHighlights(h);
  setStatus(U.hintText);
};
$('#repNext').onclick = () => { if (mode === 'train') startLine(); };

// ---------- import / export ----------
function msg(t) { $('#repMsg').innerHTML = t || ''; }
function addLine(moves) { // moves: [text] from the start position
  let node = rep().root, added = 0;
  for (const t of moves) {
    let ch = node.c.find((x) => x.m === t);
    if (!ch) { ch = { m: t, c: [] }; node.c.push(ch); added++; }
    node = ch;
  }
  return added;
}
$('#repImport').onclick = () => {
  const games = readGames($('#repPdn').value);
  if (!games.length) { msg(esc(U.pdnEmpty)); return; }
  let lines = 0, moves = 0, skipped = 0;
  for (const g of games) {
    const gv = gameVariant(g.tags);
    if (gv && gv !== variant) { skipped++; continue; }
    if (g.tags.FEN) { skipped++; continue; }
    const r = replay(C, g);
    if (!r || !r.moves.length) { skipped++; continue; }
    moves += addLine(r.moves.map((m) => C.moveToString(m)));
    lines++;
  }
  save();
  msg(esc(fill(U.imported, { lines, moves })) + (skipped ? ' ' + esc(fill(U.skipped, { n: skipped })) : ''));
  render();
};
$('#repExport').onclick = () => {
  const out = [];
  const start = { board: C.startBoard(), side: C.FIRST || 1 };
  (function walk(n, seq) {
    if (!n.c.length) { if (seq.length) out.push(seq); return; }
    n.c.forEach((c) => walk(c, seq.concat(c.m)));
  })(rep().root, []);
  if (!out.length) { msg(esc(U.exportEmpty)); return; }
  const text = out.map((seq, i) => {
    let b = start.board, s = start.side;
    const moves = [];
    for (const t of seq) { const m = C.generateMoves(b, s).find((x) => C.moveToString(x) === t); if (!m) break; moves.push(m); b = C.applyMove(b, m); s = -s; }
    return writeGame(C, variant, start, moves, { Event: rep().name, Round: String(i + 1) });
  }).join('\n');
  copyText(text);
  $('#repPdn').value = text;
};
$('#repDelete').onclick = () => {
  const r = rep();
  if (!r || !confirm(fill(U.delRepAsk, { name: r.name }))) return;
  store.reps = store.reps.filter((x) => x !== r);
  store.cur = store.reps.length ? store.reps[0].id : null;
  save();
  if (!store.cur) newRep(U.defName, DEF_VARIANT, 1);
  path = [];
  init();
};
// known Russian openings to start from
let KNOWN = null;
async function knownOpenings() {
  if (KNOWN) return KNOWN;
  try {
    const [data, { NAMES }] = await Promise.all([fetch(BASE + 'ck-trainer.json').then((r) => r.json()), import('./ck-openings.js')]);
    KNOWN = data.map(([id, mv]) => ({ id, name: (NAMES[id] && (NAMES[id][LANG] || NAMES[id].en)) || id, moves: mv.split(' ') }));
  } catch { KNOWN = []; }
  return KNOWN;
}
async function renderKnown() {
  const box = $('#repKnown');
  box.hidden = variant !== 'russian';
  if (box.hidden) return;
  const list = await knownOpenings();
  const sel = $('#repKnownPick');
  if (!sel.options.length) sel.innerHTML = list.map((o, i) => `<option value="${i}">${esc(o.name)}</option>`).join('');
}
$('#repKnownAdd').onclick = async () => {
  const o = (await knownOpenings())[+$('#repKnownPick').value];
  if (!o) return;
  const n = addLine(o.moves);
  save();
  msg(esc(fill(U.knownAdded, { name: o.name, n })));
  if (mode === 'edit') { path = []; let node = rep().root; for (const t of o.moves) { node = node.c.find((x) => x.m === t); if (!node) break; path.push(node); } }
  render();
};

// ---------- repertoire list and new repertoire form ----------
function renderPick() {
  const sel = $('#repPick');
  sel.innerHTML = store.reps.map((r) => `<option value="${r.id}"${r.id === store.cur ? ' selected' : ''}>${esc(r.name)}</option>`).join('');
}
$('#repPick').onchange = () => { store.cur = $('#repPick').value; save(); path = []; init(); };
let form = { v: DEF_VARIANT, c: 1 };
function segOn() {
  $$('#repVariant [data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === form.v));
  $$('#repColor [data-c]').forEach((b) => b.classList.toggle('on', +b.dataset.c === form.c));
}
$$('#repVariant [data-v]').forEach((b) => b.onclick = () => { form.v = b.dataset.v; segOn(); });
$$('#repColor [data-c]').forEach((b) => b.onclick = () => { form.c = +b.dataset.c; segOn(); });
$('#repNew').onclick = () => { const f = $('#repForm'); f.hidden = !f.hidden; if (!f.hidden) { $('#repName').value = ''; segOn(); $('#repName').focus(); } };
$('#repCancel').onclick = () => { $('#repForm').hidden = true; };
$('#repCreate').onclick = () => {
  const name = $('#repName').value.trim() || `${U['v_' + form.v]} · ${form.c === 1 ? U.white : U.black}`;
  newRep(name.slice(0, 40), form.v, form.c);
  $('#repForm').hidden = true;
  path = [];
  init();
};

// ---------- modes ----------
function setMode(m) {
  mode = m;
  clearTimeout(tr.timer);
  $$('#repMode [data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  $('#repEdit').hidden = m !== 'edit';
  $('#repTrain').hidden = m !== 'train';
  document.body.classList.toggle('rep-training', m === 'train');
  path = [];
  if (m === 'train') { Object.assign(tr, { line: 0, ok: 0, bad: 0 }); trStats(); startLine(); } else render();
}
$$('#repMode [data-mode]').forEach((b) => b.onclick = () => setMode(b.dataset.mode));
function render() {
  if (mode !== 'edit') return;
  draw();
  renderEditor();
  const r = rep(), s = stats(r.root);
  $('#repInfo').textContent = fill(U.info, { v: U['v_' + r.variant], side: r.color === 1 ? U.white : U.black, moves: s.moves, lines: s.lines });
}

// ---------- toolbar ----------
$$('[data-act]').forEach((b) => b.addEventListener('click', () => {
  const a = b.dataset.act;
  if (a === 'flip') { board.flip(); return; }
  if (a === 'rot90') { board.setRotation(((board.rot || 0) + 90) % 360); return; }
  if (mode !== 'edit') return;
  if (a === 'first') path = [];
  else if (a === 'prev') path = path.slice(0, -1);
  else if (a === 'next') { const n = nodeAt(); if (n.c.length) path.push(n.c[0]); }
  else if (a === 'last') { let n = nodeAt(); while (n.c.length) { n = n.c[0]; path.push(n); } }
  render();
}));
document.addEventListener('keydown', (e) => {
  if (mode !== 'edit' || e.target.closest('input, textarea, select')) return;
  if (e.key === 'ArrowLeft') { path = path.slice(0, -1); render(); }
  else if (e.key === 'ArrowRight') { const n = nodeAt(); if (n.c.length) { path.push(n.c[0]); render(); } }
});

// the training status sits under the board on phones
dock($('#repTrain'), (wide) => (wide ? [$('aside.panel'), $('#repEdit')] : [$('.boardcol'), $('.boardcol .bar')]));

function init() {
  if (!rep()) { if (store.reps.length) store.cur = store.reps[0].id; else newRep(U.defName, DEF_VARIANT, 1); save(); }
  const r = rep();
  useVariant(r.variant);
  board.setOrientation(r.color === 1 ? 'white' : 'black');
  renderPick();
  renderKnown();
  msg('');
  setMode(mode);
}
init();
