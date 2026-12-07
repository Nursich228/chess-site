// "Chess vs Checkers" page: play the computer or a friend; every move gets a quality badge.
import * as E from './cvc-engine.js';
import { Board } from './board.js';
import { classify, moveAccuracy, icon, judgeLine, mountPanel, badgesOn, MT } from './moveclass.js';
import { $, $$, sound, prefs, keepGame, oppSwitch, pageOpp, dock } from './common.js';

const U = JSON.parse($('#cvcUi').textContent);
const BASE = new URL('./', import.meta.url).href;
const CODE = { 1: 'cw1', 2: 'cw2', 11: 'bp', 12: 'bn', 13: 'bb', 14: 'br', 15: 'bq', 16: 'bk' };
const SIDE_NAME = (s) => (s === E.CK ? U.checkers : U.chess);
const LEVELS = [
  { maxDepth: 1, timeMs: 200, random: 0.45 },
  { maxDepth: 2, timeMs: 400, random: 0.25 },
  { maxDepth: 3, timeMs: 800, random: 0.1 },
  { maxDepth: 4, timeMs: 1500, random: 0 },
  { maxDepth: 6, timeMs: 2600, random: 0 },
];

// ---------- workers: one plays, one rates the moves ----------
function makeWorker() {
  const w = { id: 0, cbs: new Map() };
  w.worker = new Worker(new URL('./cvc-worker.js', import.meta.url), { type: 'module' });
  w.worker.onmessage = (e) => { const cb = w.cbs.get(e.data.id); if (cb) { w.cbs.delete(e.data.id); cb(e.data.result); } };
  w.ask = (board, side, maxDepth, timeMs) => new Promise((resolve) => { const id = ++w.id; w.cbs.set(id, resolve); w.worker.postMessage({ id, board, side, maxDepth, timeMs }); });
  w.reset = () => { w.worker.terminate(); w.cbs.clear(); const n = makeWorker(); Object.assign(w, { worker: n.worker, ask: n.ask, cbs: n.cbs, id: 0 }); };
  return w;
}
let brain = makeWorker();
const judgeW = makeWorker();
let judgeChain = Promise.resolve();
const judgeCache = new Map();
function analyseForJudge(board, side) {
  const key = E.posKey(board, side);
  if (judgeCache.has(key)) return judgeCache.get(key);
  const job = judgeChain.then(() => judgeW.ask(board, side, 4, 900));
  judgeChain = job.catch(() => null);
  judgeCache.set(key, job);
  return job;
}

// ---------- state ----------
let hist = [{ board: E.startBoard(E.SETUP), side: E.CK }];
let ply = 0, view = null, thinking = false, token = 0;
const play = { opp: pageOpp(), user: prefs.get('cvcSide', E.CK), level: prefs.get('cvcLevel', 3), flip: prefs.get('autoFlip', true) };
const cur = () => hist[ply];
const shownIdx = () => (view !== null ? view : ply);

const boardUi = new Board($('#board'), {
  pieceUrl: (c) => `${BASE}pieces/${c}.svg`,
  canDrag: (sq) => {
    if (view !== null || thinking || over()) return false;
    const { board, side } = cur();
    const p = board[E.sqIndex(sq)];
    if (!p || E.sideOf(p) !== side) return false;
    return play.opp === 'human' || side === play.user;
  },
  targets: (sq) => [...new Set(legalFrom(sq).map((m) => E.sqName(m.to)))],
  onMove: (from, to) => {
    const ms = legalFrom(from).filter((m) => E.sqName(m.to) === to);
    if (ms.length) pushMove(ms.sort((a, b) => b.captured.length - a.captured.length)[0]);
  },
});
function legalFrom(sq) { const { board, side } = cur(); return E.generateMoves(board, side).filter((m) => E.sqName(m.from) === sq); }
function posMap(b) { const m = {}; b.forEach((p, i) => { if (p) m[E.sqName(i)] = CODE[p]; }); return m; }

// result of the game at ply i: {winner: 1|-1|0, reason}
function outcome(i = ply) {
  const { board, side } = hist[i];
  if (!E.hasKing(board)) return { winner: E.CK, reason: U.r_king };
  if (!E.countCk(board)) return { winner: E.CH, reason: U.r_all };
  if (!E.generateMoves(board, side).length) return { winner: -side, reason: U.r_nomove };
  let quiet = 0;
  for (let j = i; j > 0 && !hist[j].move.captured.length; j--) quiet++;
  if (quiet >= 100) return { winner: 0, reason: U.r_50 };
  const key = E.posKey(board, side);
  let rep = 0;
  for (let j = i; j >= 0; j--) if (E.posKey(hist[j].board, hist[j].side) === key) rep++;
  if (rep >= 3) return { winner: 0, reason: U.r_rep };
  return null;
}
const over = () => !!outcome();

function pushMove(m) {
  const { board, side } = cur();
  hist = hist.slice(0, ply + 1);
  hist.push({ board: E.applyMove(board, m), side: -side, move: m, text: E.moveToString(m), mover: side });
  ply++;
  view = null;
  sound(m.captured.length ? 'capture' : 'move');
  refresh();
  judgePly(ply);
}

// ---------- drawing ----------
function refresh(viewOnly) {
  const i = shownIdx();
  const { board, move } = hist[i];
  const near = [hist[i], hist[i + 1]].filter((x) => x && x.move).map((x) => x.move.path.map(E.sqName));
  boardUi.setPosition(posMap(board), { paths: near });
  const h = {};
  const mc = move && hist[i].mc && badgesOn() ? hist[i].mc : '';
  if (move) { move.path.forEach((s) => { h[E.sqName(s)] = 'last'; }); move.captured.forEach((s) => { h[E.sqName(s)] = 'last'; }); if (mc) h[E.sqName(move.to)] = 'last mc-' + mc; }
  if (E.kingAttacked(board)) { const k = board.indexOf(E.K); if (k >= 0) h[E.sqName(k)] = (h[E.sqName(k)] ? h[E.sqName(k)] + ' ' : '') + 'check'; }
  if (i === ply && !over()) { // pieces that must capture
    const ms = E.generateMoves(board, hist[i].side);
    if (ms.length && ms[0].captured.length && ms.every((m) => m.captured.length)) for (const m of ms) { const q = E.sqName(m.from); h[q] = (h[q] ? h[q] + ' ' : '') + 'hint'; }
  }
  boardUi.setHighlights(h);
  boardUi.setArrows([]);
  boardUi.setBadge(mc ? { sq: E.sqName(move.to), html: icon(mc, 26) } : null);
  renderMoves();
  showJudge(i);
  $('#viewNote') && ($('#viewNote').hidden = view === null);
  if (viewOnly) return;
  status();
  if (!over() && play.opp === 'cpu' && cur().side !== play.user) computerMove();
  else if (play.opp === 'human' && play.flip) flipSoon(cur().side);
}
function status() {
  const o = outcome();
  const st = $('#playStatus'), sub = $('#status');
  if (o) {
    st.textContent = o.winner ? U.win.replace('{side}', SIDE_NAME(o.winner)) : U.draw;
    sub.textContent = o.reason;
    sound('end');
    return;
  }
  const { board, side } = cur();
  const notes = [];
  if (side === E.CH && E.RULES.chMust && E.generateMoves(board, side).some((m) => m.captured.length)) notes.push(U.must_take);
  if (side === E.CK && E.RULES.ckMust && E.generateMoves(board, side).some((m) => m.captured.length)) notes.push(U.must_take_ck);
  if (E.kingAttacked(board)) notes.push(U.king_hit);
  if (play.opp === 'cpu') st.textContent = side === play.user ? U.your_move : U.thinking;
  else st.textContent = U.to_move.replace('{side}', SIDE_NAME(side));
  sub.textContent = notes.join(' ');
}
function renderMoves() {
  const box = $('#moves');
  if (!box) return;
  if (hist.length < 2) { box.innerHTML = `<p class="muted">${U.no_moves}</p>`; mcUpdate(); return; }
  let html = '', num = 1;
  for (let i = 1; i < hist.length; i++) {
    const lead = hist[i - 1].side === E.CK;
    if (lead || i === 1) html += `<span class="mnum">${num}.${!lead ? '..' : ''}</span>`;
    const mc = hist[i].mc;
    html += `<button type="button" class="mv${i === shownIdx() ? ' on' : ''}${mc ? ' mc-mv mc-t-' + mc : ''}" data-ply="${i}">${mc ? icon(mc, 15) : ''}${hist[i].text}</button>`;
    if (!lead) num++;
  }
  box.innerHTML = html;
  $$('.mv', box).forEach((b) => b.onclick = () => goTo(+b.dataset.ply));
  const on = $('.mv.on', box);
  if (on) { const b = box.getBoundingClientRect(), r = on.getBoundingClientRect(); if (r.top < b.top) box.scrollTop -= b.top - r.top; else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom; }
  mcUpdate();
}
function goTo(i) { i = Math.max(0, Math.min(ply, i)); view = i >= ply ? null : i; refresh(true); }

// ---------- move quality ----------
let mcPanel = null;
function mcSides() { return play.opp === 'cpu' ? (play.user === E.CK ? [MT.you, MT.cpu] : [MT.cpu, MT.you]) : [U.checkers, U.chess]; }
function mcUpdate() {
  if (!mcPanel) return;
  mcPanel.setSides(mcSides());
  const moves = []; let waiting = false;
  for (let i = 1; i < hist.length; i++) { moves.push({ side: hist[i].mover === E.CK ? 0 : 1, mc: hist[i].mc, acc: hist[i].acc }); if (hist[i].mcBusy) waiting = true; }
  mcPanel.update(moves, waiting);
}
function showJudge(i) {
  const el = $('#stripJudge'); if (!el) return;
  const h = hist[i];
  let t;
  if (h.mc) t = judgeLine(h.mc, h.text, h.best || '');
  else if (i === 0) t = hist.length < 2 ? `<span class="muted">${MT.none}</span>` : '';
  else t = `<span class="muted">${MT.wait}</span>`;
  el.hidden = !t; el.innerHTML = t || '';
}
const ep = (sc) => (Math.abs(sc) > E.WIN - 1000 ? (sc > 0 ? 1 : 0) : 1 / (1 + Math.exp(-0.004 * sc)));
async function judgePly(i) {
  const h = hist[i], prev = hist[i - 1];
  if (!h || !prev || !h.move || h.mc || h.mcBusy) return;
  h.mcBusy = true; mcUpdate();
  let res = null;
  try { res = await analyseForJudge(prev.board, prev.side); } catch { res = null; }
  h.mcBusy = false;
  if (res && res.lines && res.lines.length) {
    const lines = res.lines, txt = h.text;
    const played = lines.find((l) => E.moveToString(l.move) === txt);
    if (played) {
      const epBest = Math.max(ep(lines[0].score), ep(played.score)), epPlayed = ep(played.score);
      const isBest = played.score >= lines[0].score;
      // a sacrifice: the piece that moved (or captured) can be taken back at once
      const after = h.board, reply = E.generateMoves(after, -prev.side);
      const lostAtOnce = reply.some((r) => r.captured.includes(h.move.to));
      const sacrifice = lostAtOnce && isBest && !(h.move.captured.length > 1);
      const cls = classify({ epBest, epPlayed, epSecond: isBest && lines.length > 1 ? ep(lines[1].score) : null, isBest, book: false, sacrifice, forced: lines.length === 1, recapture: false });
      Object.assign(h, { mc: cls, acc: moveAccuracy(epBest, epPlayed), best: E.moveToString(lines[0].move) });
    }
  }
  if (!hist.includes(h)) return;
  renderMoves();
  if (hist.indexOf(h) === shownIdx()) refresh(true);
}
function judgeAll() { for (let i = 1; i < hist.length; i++) judgePly(i); }

// ---------- computer ----------
async function computerMove() {
  if (thinking) return;
  const snap = cur(), my = ++token;
  thinking = true; status();
  const lv = LEVELS[play.level - 1];
  const started = Date.now();
  const res = await brain.ask(snap.board, snap.side, lv.maxDepth, lv.timeMs);
  if (my !== token || cur() !== snap) return;
  thinking = false;
  if (!res || !res.lines.length) { status(); return; }
  let pick = res.lines[0];
  if (lv.random && res.lines.length > 1 && Math.random() < lv.random) {
    const ok = res.lines.filter((l) => l.score > res.lines[0].score - 300);
    pick = ok[Math.floor(Math.random() * ok.length)];
  }
  setTimeout(() => { if (cur() === snap) pushMove(pick.move); }, Math.max(0, 380 - (Date.now() - started)));
}
function stopComputer() { token++; if (thinking) { brain.reset(); thinking = false; } }

// ---------- board orientation ----------
let flipTimer = null, baseRot = 0;
const userOrient = () => (play.user === E.CH ? 'black' : 'white');
function flipSoon(side) {
  clearTimeout(flipTimer);
  const o = side === E.CH ? 'black' : 'white';
  if (boardUi.opts.orientation === o) return;
  const at = ply;
  flipTimer = setTimeout(() => { if (ply === at && view === null) boardUi.setOrientation(o); }, hist.length > 1 ? 450 : 0);
}

function newGame() {
  stopComputer();
  clearTimeout(flipTimer);
  const pref = prefs.get('cvcSide', E.CK);
  play.user = play.opp === 'human' ? E.CK : pref === 0 ? (Math.random() < 0.5 ? E.CK : E.CH) : pref;
  boardUi.setOrientation(play.opp === 'human' ? 'white' : userOrient());
  hist = [{ board: E.startBoard(E.SETUP), side: E.CK }]; ply = 0; view = null;
  refresh();
}
function undo() {
  stopComputer();
  view = null;
  const back = play.opp === 'human' ? 1 : cur().side === play.user ? 2 : 1;
  ply = Math.max(0, ply - back);
  hist = hist.slice(0, ply + 1);
  refresh();
}

// ---------- controls ----------
$$('[data-level]').forEach((b) => {
  b.classList.toggle('on', +b.dataset.level === play.level);
  b.onclick = () => { play.level = +b.dataset.level; prefs.set('cvcLevel', play.level); $$('[data-level]').forEach((x) => x.classList.toggle('on', x === b)); };
});
$$('[data-side]').forEach((b) => {
  const val = { ck: E.CK, ch: E.CH, r: 0 }[b.dataset.side];
  b.classList.toggle('on', val === prefs.get('cvcSide', E.CK));
  b.onclick = () => { prefs.set('cvcSide', val); $$('[data-side]').forEach((x) => x.classList.toggle('on', x === b)); newGame(); };
});
$('#newGame').onclick = newGame;
const autoBtn = $('#autoTurn');
if (autoBtn) {
  const show = () => autoBtn.setAttribute('aria-pressed', play.flip ? 'true' : 'false');
  show();
  autoBtn.onclick = () => { play.flip = !play.flip; prefs.set('autoFlip', play.flip); show(); if (play.flip) flipSoon(cur().side); };
}
const oppApply = oppSwitch(play.opp, (v) => { play.opp = v; newGame(); });
$('#hintBtn').onclick = async () => {
  if (thinking || over()) return;
  if (view !== null) goTo(ply);
  const snap = cur();
  const res = await judgeW.ask(snap.board, snap.side, 4, 900);
  if (cur() === snap && res && res.lines[0]) boardUi.setArrows([{ path: res.lines[0].move.path.map(E.sqName), color: 'var(--arrow-best)' }]);
};
function act(n) {
  switch (n) {
    case 'flip': boardUi.flip(); break;
    case 'rot90': baseRot = (baseRot + 90) % 360; boardUi.setRotation(baseRot); break;
    case 'undo': undo(); break;
    case 'next': goTo(shownIdx() + 1); break;
    case 'prev': goTo(shownIdx() - 1); break;
    case 'first': goTo(0); break;
    case 'last': goTo(ply); break;
    default:
  }
}
$$('[data-act]').forEach((b) => b.addEventListener('click', () => act(b.dataset.act)));
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select, dialog')) return;
  if (e.key === 'ArrowLeft') goTo(shownIdx() - 1);
  else if (e.key === 'ArrowRight') goTo(shownIdx() + 1);
});

// ---------- layout & start ----------
{
  const aside = $('aside.panel'), col = $('.boardcol');
  if (aside) { const ms = $('#moves')?.closest('section'); mcPanel = mountPanel({ host: aside, before: ms && ms.parentNode === aside ? ms : null, sides: mcSides(), onToggle: () => refresh(true) }); }
  const ctl = $('#playStatus')?.closest('section');
  if (ctl && col && aside) dock(ctl, (wide) => { ctl.classList.toggle('play-ctl', !wide); return wide ? [aside, $('.mc-panel', aside) || $('#moves')?.closest('section') || null] : [col, $('.bar', col)]; });
}
const saved = keepGame(() => (hist.length > 1 ? { hist, ply, user: play.user, opp: play.opp } : null));
const ok = saved && Array.isArray(saved.hist) && saved.hist.length > 1 && saved.hist.every((h) => h && Array.isArray(h.board) && h.board.length === 64);
if (ok) {
  hist = saved.hist; ply = Math.min(saved.ply | 0, hist.length - 1);
  hist.forEach((h) => { delete h.mcBusy; });
  play.user = saved.user === E.CH ? E.CH : E.CK;
  if (saved.opp === 'human' || saved.opp === 'cpu') { play.opp = saved.opp; oppApply(play.opp); }
  boardUi.setOrientation(play.opp === 'human' ? 'white' : userOrient());
  refresh();
  judgeAll();
} else newGame();
