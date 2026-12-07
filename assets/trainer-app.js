// Opening trainer: the site plays one side of a known opening line, you find the moves of the other side.
// data-game="checkers" uses ck-trainer.json + ck-openings.js names; data-game="chess" uses op-trainer-<lang>.json.
import { Board } from './board.js';
import { $, $$, sound, prefs, keepGame } from './common.js';
import { showCount } from './counter.js';
import { icon, badgesOn, MT } from './moveclass.js';

const BASE = new URL('./', import.meta.url).href;
const box = $('.tool[data-game]');
const GAME = box.dataset.game;
const U = JSON.parse($('#trUi').textContent);
const LANG = document.documentElement.lang || 'en';
const P = LANG === 'en' ? '' : '/' + LANG;
const tpl = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => o[k]);

let LINES = [];            // [{id, name, moves: [...]}]
let G = null;              // game adapter
let line = null, ply = 0, user = 1, mistakes = 0, wrongHere = 0, busy = false, done = false, helped = false;
let sidePref = prefs.get('tr-side-' + GAME, 'w');

// ---------- game adapters ----------
async function checkersAdapter() {
  const C = await import('./checkers-engine.js');
  const { NAMES } = await import('./ck-openings.js');
  const data = await fetch(BASE + 'ck-trainer.json').then((r) => r.json());
  LINES = data.map(([id, mv]) => ({ id, name: (NAMES[id] && (NAMES[id][LANG] || NAMES[id].en)) || id, moves: mv.split(' '), url: P + '/checkers-openings/' + id }));
  let b = null, side = 1, hist = [];
  const code = (p) => (p > 0 ? 'cw' : 'cb') + Math.abs(p);
  return {
    reset() { b = C.startBoard(); side = 1; hist = []; },
    turn: () => (side === 1 ? 'w' : 'b'),
    map() { const m = {}; b.forEach((p, i) => { if (p) m[C.sqName(i)] = code(p); }); return m; },
    canDrag: (sq) => { const p = b[C.sqIndex(sq)]; return !!p && Math.sign(p) === side; },
    targets: (sq) => C.generateMoves(b, side).filter((m) => C.sqName(m.from) === sq).map((m) => C.sqName(m.to)),
    find(from, to) { return C.generateMoves(b, side).find((m) => C.sqName(m.from) === from && C.sqName(m.to) === to) || null; },
    byStr(s) { return C.generateMoves(b, side).find((m) => C.moveToString(m) === s) || null; },
    str: (m) => C.moveToString(m),
    play(m) { hist.push(b); b = C.applyMove(b, m); side = -side; return { from: C.sqName(m.from), to: C.sqName(m.to), path: m.path.map(C.sqName), cap: m.captured.length > 0 }; },
    undo() { b = hist.pop(); side = -side; },
    fromOf: (s) => s.split(/[-:]/)[0],
    analyze: () => P + '/checkers?pos=' + encodeURIComponent(C.toPosString(b, side)),
  };
}
async function chessAdapter() {
  const { Chess } = await import('./chess.js');
  const data = await fetch(BASE + 'op-trainer-' + LANG + '.json').then((r) => r.json());
  LINES = data.map(([id, name, mv]) => ({ id, name, moves: mv.split(' '), url: P + '/openings/' + id }));
  let g = null;
  return {
    reset() { g = new Chess(); },
    turn: () => g.turn(),
    map() { const m = {}; g.board().forEach((r) => r.forEach((p) => { if (p) m[p.square] = p.color + p.type; })); return m; },
    canDrag: (sq) => { const p = g.get(sq); return !!p && p.color === g.turn(); },
    targets: (sq) => g.moves({ square: sq, verbose: true }).map((m) => m.to),
    find(from, to) { return g.moves({ square: from, verbose: true }).find((m) => m.to === to) || null; },
    byStr(s) { return g.moves({ verbose: true }).find((m) => m.from + m.to + (m.promotion || '') === s || m.from + m.to === s) || null; },
    str: (m) => m.from + m.to + (m.promotion && m.promotion !== 'q' ? m.promotion : ''),
    play(m) { const r = g.move({ from: m.from, to: m.to, promotion: m.promotion || 'q' }); return { from: r.from, to: r.to, path: [r.from, r.to], cap: !!r.captured, check: g.inCheck() }; },
    undo() { g.undo(); },
    fromOf: (s) => s.slice(0, 2),
    analyze: () => P + '/chess?fen=' + encodeURIComponent(g.fen()),
  };
}

const board = new Board($('#board'), {
  pieceUrl: (c) => `${BASE}pieces/${c}.svg`,
  canDrag: (sq) => !busy && !done && G && isUserTurn() && G.canDrag(sq),
  targets: (sq) => G.targets(sq),
  onMove: (f, t) => tryMove(f, t),
});
const isUserTurn = () => (G.turn() === 'w' ? 1 : -1) === user;
const status = (t, cls = '') => { const el = $('#trStatus'); el.textContent = t; el.className = 'pz-status ' + cls; };
// mc: move-quality badge on the user's move: book move = theory, a move off the line = inaccuracy
function show(last, mc) {
  board.setPosition(G.map());
  const h = {};
  mc = last && mc && badgesOn() ? mc : '';
  if (last) last.path.forEach((s) => { h[s] = 'last'; });
  if (mc) h[last.to] = 'last mc-' + mc;
  board.setHighlights(h);
  board.setBadge(mc ? { sq: last.to, html: icon(mc, 26) } : null);
  $('#trAnalyze').href = G.analyze();
}
function stats() {
  const n = prefs.get('tr-done-' + GAME, 0);
  $('#trStats').textContent = tpl(U.count, { n });
}
function progress() {
  const total = line.moves.filter((_, i) => (i % 2 === 0 ? 1 : -1) === user).length;
  const doneN = line.moves.slice(0, ply).filter((_, i) => (i % 2 === 0 ? 1 : -1) === user).length;
  $('#trInfo').textContent = tpl(U.progress, { n: doneN, total }) + (mistakes ? ' · ' + tpl(U.mistakes, { n: mistakes }) : '');
}

function start(l, side) {
  line = l; ply = 0; mistakes = 0; wrongHere = 0; done = false; helped = false; busy = false;
  user = side === 'b' ? -1 : side === 'w' ? 1 : (Math.random() < 0.5 ? 1 : -1);
  G.reset();
  board.setOrientation(user === 1 ? 'white' : 'black');
  const nm = $('#trName'); nm.innerHTML = '';
  const a = document.createElement('a'); a.href = line.url; a.textContent = line.name; nm.appendChild(a);
  $('#trPick').value = line.id;
  showCount('op', LINES.indexOf(line) + 1, LINES.length);
  show(null); progress();
  next();
}
function next() {
  if (ply >= line.moves.length) return finish();
  if (isUserTurn()) { wrongHere = 0; status(user === 1 ? U.your_w : U.your_b); progress(); return; }
  busy = true; status(MT.oppMoving);
  setTimeout(() => {
    const m = G.byStr(line.moves[ply]);
    if (!m) { busy = false; return finish(); }
    const r = G.play(m); ply++;
    sound(r.cap ? 'capture' : r.check ? 'check' : 'move');
    show(r); busy = false; next();
  }, 550);
}
function tryMove(from, to) {
  if (busy || done || !isUserTurn()) return;
  const m = G.find(from, to);
  if (!m) return;
  const want = line.moves[ply];
  const ok = G.str(m) === want || (GAME === 'chess' && m.from + m.to === want.slice(0, 4));
  const r = G.play(m);
  if (!ok) {
    show(r, 'inaccuracy'); sound('end'); mistakes++; wrongHere++;
    status(wrongHere >= 2 ? U.wrong_hint : U.wrong, 'bad'); busy = true; progress();
    setTimeout(() => { G.undo(); show(null); busy = false; if (wrongHere >= 2) hint(); }, 650);
    return;
  }
  sound(r.cap ? 'capture' : r.check ? 'check' : 'move');
  show(r, 'book'); ply++;
  status(U.right, 'good');
  progress();
  setTimeout(next, 250);
}
function hint() {
  if (done || busy || !isUserTurn()) return;
  helped = true;
  const h = {}; h[G.fromOf(line.moves[ply])] = 'hint';
  board.setHighlights(h);
}
function showMove() {
  if (done || busy || !isUserTurn()) return;
  helped = true; mistakes++;
  const m = G.byStr(line.moves[ply]);
  if (!m) return;
  const r = G.play(m); ply++; sound('move'); show(r); progress();
  setTimeout(next, 400);
}
function finish() {
  done = true;
  status(mistakes ? tpl(U.done_err, { n: mistakes }) : U.done_clean, 'good');
  if (!helped) prefs.set('tr-done-' + GAME, prefs.get('tr-done-' + GAME, 0) + 1);
  stats(); progress();
}
function pickRandom() {
  const pool = LINES.filter((l) => l.moves.length >= 3 && l.id !== (line && line.id));
  return pool[Math.floor(Math.random() * pool.length)];
}

// keep the current exercise when the language is switched or the page is reloaded
const saved = keepGame(() => (line ? { id: line.id, user } : null));

async function init() {
  G = GAME === 'chess' ? await chessAdapter() : await checkersAdapter();
  const sel = $('#trPick');
  LINES.forEach((l) => { const o = document.createElement('option'); o.value = l.id; o.textContent = l.name; sel.appendChild(o); });
  sel.addEventListener('change', () => { const l = LINES.find((x) => x.id === sel.value); start(l || pickRandom(), sidePref); });
  const want = new URLSearchParams(location.search).get('o');
  const first = (want && LINES.find((l) => l.id === want)) || (saved && LINES.find((l) => l.id === saved.id)) || pickRandom();
  const side0 = saved && saved.id === first.id ? (saved.user === 1 ? 'w' : 'b') : sidePref;
  $$('#trSide button').forEach((b) => b.classList.toggle('on', b.dataset.side === sidePref));
  stats();
  start(first, side0);
}
$$('#trSide button').forEach((b) => b.addEventListener('click', () => {
  sidePref = b.dataset.side; prefs.set('tr-side-' + GAME, sidePref);
  $$('#trSide button').forEach((x) => x.classList.toggle('on', x === b));
  if (line) start(line, sidePref);
}));
$('#trHint').addEventListener('click', hint);
$('#trShow').addEventListener('click', showMove);
$('#trNext').addEventListener('click', () => start(pickRandom(), sidePref));
$('#trRestart').addEventListener('click', () => line && start(line, user === 1 ? 'w' : 'b'));
document.querySelector('[data-act="flip"]')?.addEventListener('click', () => board.flip());
document.querySelector('[data-act="rot90"]')?.addEventListener('click', () => board.rotate90());
init();
