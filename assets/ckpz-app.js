// Russian checkers puzzles: "White to play and win". Black's replies are compulsory captures.
// Data: ckpz.json  {p: [[id, position, "moves", whiteMoves, gain, kingMade], ...]}
import * as CK from './checkers-engine.js';
import { rules } from './draughts.js';
import { Board } from './board.js';
import { $, $$, sound, prefs, keepGame } from './common.js';
import { showCount } from './counter.js';
import { icon, badgesOn } from './moveclass.js';

const BASE = new URL('./', import.meta.url).href;
const box = $('.tool[data-pool]');
const POOL = box.dataset.pool;            // daily | all | m2 | m3 | m4 | king | big
const VARIANT = box.dataset.variant || '';  // '' = Russian checkers; english | intl | brazilian
const C = VARIANT ? rules(VARIANT) : CK;
const KEY = VARIANT ? 'ckpz-' + VARIANT : 'ckpz';   // prefs prefix
const CALC = box.dataset.calc || '/checkers';
const firstSq = (mv) => (VARIANT ? C.sqName(C.fromPosString('W:W' + mv.split(/[-x]/)[0] + ':B').board.findIndex((x) => x)) : mv.split(/[-:]/)[0]);
const U = JSON.parse($('#pzUi').textContent);
const LANG = document.documentElement.lang || 'en';
const P = LANG === 'en' ? '' : '/' + LANG;
const tpl = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => o[k]);

let DB = null, list = [], order = [], pos = 0, PZ = null;
let b = null, side = 1, moves = [], step = 0, busy = false, done = false, helped = false, startBoard = null;
const code = (p) => (p > 0 ? 'cw' : 'cb') + Math.abs(p);

const board = new Board($('#board'), {
  size: C.N || 8, labels: VARIANT ? (sq) => C.label(C.sqIndex(sq)) : null,
  pieceUrl: (c) => `${BASE}pieces/${c}.svg`,
  canDrag: (sq) => { if (!b || busy || done || side !== 1) return false; const p = b[C.sqIndex(sq)]; return p > 0; },
  targets: (sq) => C.generateMoves(b, side).filter((m) => C.sqName(m.from) === sq).map((m) => C.sqName(m.to)),
  onMove: (f, t) => tryMove(f, t),
});

function show(m, mc) {
  const map = {}; b.forEach((p, i) => { if (p) map[C.sqName(i)] = code(p); });
  board.setPosition(map, { paths: m ? [m.path.map((q) => C.sqName(q))] : [] });
  const h = {};
  mc = m && mc && badgesOn() ? mc : '';
  if (m) { m.path.forEach((s) => { h[C.sqName(s)] = 'last'; }); if (mc) h[C.sqName(m.to)] = 'last mc-' + mc; }
  else if (side === 1) { const caps = C.generateMoves(b, 1).filter((x) => x.captured.length); caps.forEach((x) => { h[C.sqName(x.from)] = 'hint'; }); }
  board.setBadge(mc ? { sq: C.sqName(m.to), html: icon(mc, 26) } : null);
  board.setHighlights(h);
  $('#pzAnalyze').href = P + CALC + '?pos=' + encodeURIComponent(C.toPosString(b, side));
}
const status = (t, cls = '') => { const el = $('#pzStatus'); el.textContent = t; el.className = 'pz-status ' + cls; };
const lvlName = (k) => document.querySelector(`[data-level="${k}"]`)?.textContent || U.random;
const level = (w) => (w <= 2 ? 'easy' : w === 3 ? 'medium' : 'hard');

function load(i) {
  PZ = list[i];
  const [id, posStr, mv, w] = PZ;
  const st = C.fromPosString(posStr);
  b = st.board; side = st.side; startBoard = b.slice();
  moves = mv.split(' '); step = 0; done = false; helped = false; busy = false;
  board.setOrientation('white');
  show(null);
  $('#pzInfo').textContent = tpl(U.info, { n: w, level: U['lvl_' + level(w)] });
  const ex = $('#pzExplain'); ex.hidden = true; ex.innerHTML = '';
  status(U.your_move);
  stats();
  if (list === DB.p || pos === -1) showCount('pz', parseInt(id, 36), DB.p.length);
  else showCount('pz', i + 1, list.length, DB.p.length);
}

function play(m, mc) {
  b = C.applyMove(b, m); side = -side;
  sound(m.captured.length ? 'capture' : 'move');
  show(m, mc);
}
// a move that gives the opponent more to capture than it took is a sacrifice: brilliant when it is the solution
function mcFor(m, ok) {
  if (!ok) return 'mistake';
  const after = C.applyMove(b, m), reply = C.generateMoves(after, -1);
  const most = reply.length && reply[0].captured.length ? Math.max(...reply.map((x) => x.captured.length)) : 0;
  return most > m.captured.length ? 'brilliant' : step === 0 ? 'great' : 'best';
}
function tryMove(from, to) {
  if (busy || done || side !== 1) return;
  const want = moves[step];
  const legal = C.generateMoves(b, 1).filter((m) => C.sqName(m.from) === from && C.sqName(m.to) === to);
  if (!legal.length) return;
  const m = legal.find((x) => C.moveToString(x) === want) || legal[0];
  if (C.moveToString(m) !== want && !(legal.length > 1 && want.startsWith(from) && want.endsWith(to))) {
    const save = b, sv = side;
    play(m, 'mistake'); sound('end'); status(U.wrong, 'bad'); busy = true;
    setTimeout(() => { b = save; side = sv; show(null); busy = false; status(U.your_move); }, 700);
    return;
  }
  play(m, mcFor(m, true)); step++;
  if (step >= moves.length) return solved();
  status(U.right, 'good'); busy = true;
  setTimeout(() => { replyBlack(); }, 600);
}
function replyBlack() {
  const m = C.generateMoves(b, -1).find((x) => C.moveToString(x) === moves[step]);
  if (!m) { busy = false; return solved(); }
  play(m); step++; busy = false;
  if (step >= moves.length) return solved();
  status(U.your_move_again);
}

const PR = new Intl.PluralRules(LANG);
const menWord = (n) => (U.men && (U.men[PR.select(n)] || U.men.other)) || '';
function explain() {
  const count = (bd, s) => bd.filter((p) => Math.sign(p) === s).length;
  const lostW = count(startBoard, 1) - count(b, 1), lostB = count(startBoard, -1) - count(b, -1);
  const king = b.filter((p) => p === 2).length > startBoard.filter((p) => p === 2).length;
  const parts = [];
  let n = 1, txt = '';
  moves.forEach((m, i) => { txt += (i % 2 === 0 ? (i ? ' ' : '') + n + '.' : ' ') + m; if (i % 2 === 1) n++; });
  parts.push(`<p><b>${U.solution}:</b> ${txt}</p>`);
  parts.push(`<p>${tpl(lostW ? U.ex_sac : U.ex_nosac, { w: lostW, b: lostB })} ${tpl(U.ex_gain, { n: lostB - lostW, men: menWord(lostB - lostW) })}${king ? ' ' + U.ex_king : ''}</p>`);
  const ex = $('#pzExplain'); ex.innerHTML = parts.join(''); ex.hidden = false;
}
function today() { return Math.floor((Date.now() + 5 * 3600e3) / 864e5); }
function solved() {
  done = true;
  explain();
  if (helped) { status(U.shown, 'good'); return; }
  const seen = prefs.get(KEY + '-solved', []);
  if (!seen.includes(PZ[0])) { seen.push(PZ[0]); prefs.set(KEY + '-solved', seen.slice(-5000)); }
  if (POOL === 'daily' && pos === -1) {
    const days = prefs.get(KEY + '-days', []);
    if (!days.includes(today())) { days.push(today()); prefs.set(KEY + '-days', days.slice(-400)); }
    status(U.solved + ' ' + U.daily_done, 'good');
  } else status(U.solved, 'good');
  stats();
}
function stats() {
  const n = prefs.get(KEY + '-solved', []).length;
  let t = tpl(U.count, { n });
  if (POOL === 'daily') {
    const days = new Set(prefs.get(KEY + '-days', []));
    let d = today(); if (!days.has(d)) d--;
    let s = 0; while (days.has(d)) { s++; d--; }
    t += ' · ' + tpl(U.streak, { n: s });
  }
  $('#pzStats').textContent = t;
}
function hint() {
  if (done || busy || side !== 1) return;
  helped = true;
  const h = {}; h[firstSq(moves[step])] = 'hint';
  board.setHighlights(h);
}
function solution() {
  if (done || busy) return;
  helped = true; busy = true;
  const run = () => {
    if (step >= moves.length) { busy = false; solved(); return; }
    const m = C.generateMoves(b, side).find((x) => C.moveToString(x) === moves[step]);
    if (!m) { busy = false; solved(); return; }
    play(m); step++;
    setTimeout(run, 750);
  };
  run();
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function poolOf(name) {
  const all = DB.p;
  if (name === 'm2') return all.filter((p) => p[3] <= 2);
  if (name === 'm3') return all.filter((p) => p[3] === 3);
  if (name === 'm4') return all.filter((p) => p[3] >= 4);
  if (name === 'king') return all.filter((p) => p[5]);
  if (name === 'big') return all.filter((p) => p[4] >= 200);
  if (name === 'easy') return all.filter((p) => p[3] <= 2);
  if (name === 'medium') return all.filter((p) => p[3] === 3);
  if (name === 'hard') return all.filter((p) => p[3] >= 4);
  return all;
}
function setPool(name) {
  list = poolOf(name);
  const seen = new Set(prefs.get(KEY + '-solved', []));
  order = shuffle(list.map((_, i) => i));
  order.sort((x, y) => (seen.has(list[x][0]) ? 1 : 0) - (seen.has(list[y][0]) ? 1 : 0));
  pos = 0;
}
function nextPuzzle() {
  setTimeout(() => { const r = $('#board').getBoundingClientRect(); if (r.top < 60 || r.top > innerHeight * 0.5) window.scrollTo({ top: Math.max(0, scrollY + r.top - 70), behavior: 'smooth' }); }, 50);
  if (pos === -1) { curPool = 'all'; setPool('all'); $('#pzLabel').textContent = U.random; }
  else pos = (pos + 1) % order.length;
  load(order[pos]);
}

const saved = keepGame(() => (PZ ? { id: PZ[0], pool: curPool } : null));
let curPool = POOL;
async function startUp() {
  DB = await fetch(BASE + (box.dataset.file || 'ckpz.json')).then((r) => r.json());
  if (saved && saved.id) {
    const all = DB.p; const i = all.findIndex((p) => p[0] === saved.id);
    if (i >= 0) {
      curPool = saved.pool || POOL;
      if (curPool === 'daily') { list = all.filter((p) => p[3] <= 3); }
      else setPool(curPool);
      let j = list.indexOf(all[i]);
      if (j < 0) { setPool('all'); j = i; }
      if (curPool === 'daily') { pos = -1; $('#pzLabel').textContent = U.daily; }
      else { order = [j, ...order.filter((x) => x !== j)]; pos = 0; if (curPool !== POOL) $('#pzLabel').textContent = curPool === 'all' ? U.random : lvlName(curPool); }
      load(j); return;
    }
  }
  if (POOL === 'daily') {
    list = DB.p.filter((p) => p[3] <= 3);
    const i = today() % list.length;
    const label = new Date().toLocaleDateString(LANG, { day: 'numeric', month: 'long' });
    $('#pzLabel').textContent = `${U.daily} · ${label}`;
    pos = -1; load(i);
  } else { setPool(POOL); load(order[0]); }
}
$('#pzHint').addEventListener('click', hint);
$('#pzSolution').addEventListener('click', solution);
$('#pzNext').addEventListener('click', nextPuzzle);
$('#pzRetry').addEventListener('click', () => { if (PZ) { const i = list.indexOf(PZ); load(i); } });
document.querySelector('[data-act="rot90"]')?.addEventListener('click', () => board.rotate90());
$$('[data-level]').forEach((x) => x.addEventListener('click', () => {
  curPool = x.dataset.level; setPool(x.dataset.level); $('#pzLabel').textContent = lvlName(x.dataset.level);
  load(order[0]); $('#board').scrollIntoView({ behavior: 'smooth', block: 'center' });
}));
startUp();
