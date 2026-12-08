import * as CK from './checkers-engine.js';
import { rules } from './draughts.js';
import { Board } from './board.js';
import { CheckersJudge } from './checkers-judge.js';
import { icon, judgeLine, mountPanel, badgesOn, MT } from './moveclass.js';
import { T, $, $$, sound, toast, copyText, prefs, onboard, keepGame, oppSwitch, pageOpp, dock } from './common.js';
import { AnalysisPool } from './ck-pool.js';
import { readGames, replay, writeGame, lidraughtsId, fetchLidraughts, gameVariant } from './ck-pdn.js';
import { CT, fill } from './ck-text.js';
import { label as mcLabel } from './moveclass.js';

const MODE = document.body.dataset.tool; // checkers | checkers-play | giveaway-play
const PLAY = MODE.endsWith('-play');
// data-variant: english | intl | brazilian use draughts.js; otherwise Russian checkers (or giveaway)
const VARIANT = document.body.dataset.variant || (MODE === 'giveaway-play' ? 'giveaway' : 'russian');
const DV = ['english', 'intl', 'brazilian'].includes(VARIANT);
const C = DV ? rules(VARIANT) : CK;
C.setVariant(VARIANT);
const N = C.N || 8, FIRST = C.FIRST || 1;
const PK = { giveaway: 'gv', russian: 'ck', english: 'en', intl: 'id', brazilian: 'br' }[VARIANT]; // prefs key prefix
const BASE = new URL('./', import.meta.url).href;
const WIN = C.SCORE_WIN;

// ---------- engine worker (restartable so a new request cancels the old one) ----------
let worker = null, busy = false, jobId = 0, jobCb = null;
function newWorker() {
  worker = new Worker(new URL(DV ? './draughts-worker.js' : './checkers-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const { id, partial, result } = e.data;
    if (id !== jobId || !jobCb) return;
    if (!partial) busy = false;
    jobCb(result, partial);
  };
}
newWorker();
function think(board, side, opts, cb) {
  if (busy) { worker.terminate(); newWorker(); }
  busy = true;
  jobId++;
  jobCb = cb;
  worker.postMessage({ id: jobId, variant: VARIANT, board, side, timeMs: opts.timeMs || 1500, maxDepth: opts.maxDepth || 30, multiPv: opts.multiPv || 3 });
}
function stopThinking() { if (busy) { worker.terminate(); newWorker(); busy = false; } jobId++; jobCb = null; if (pool) pool.stop(); }
// analysis pages search to a chosen depth on several threads
const pool = PLAY ? null : new AnalysisPool(C, VARIANT);
const DEF_DEPTH = N === 10 ? 10 : 12;

// ---------- state ----------
let hist = [{ board: C.startBoard(), side: FIRST }];
let ply = 0;
let lastLines = [];
let editing = false, editBoard = null, editTool = 1, editSide = 1;
const play = { color: 1, level: 3, thinking: false, over: false, opp: pageOpp(), flip: prefs.get('autoFlip', true) };

const cur = () => hist[ply];
let view = null; // play mode: index of an earlier position being looked at (null = live game)
const shownIdx = () => (PLAY && view !== null ? view : ply);
let baseRot = 0; // quarter turns chosen with the 90° button
function rotate90() {
  baseRot = (baseRot + 90) % 360;
  const v = viewFor(cur().side);
  if (v) applyView(v); else boardUi.setRotation(baseRot);
  drawArrows();
}
const code = (p) => (p > 0 ? 'cw' : 'cb') + Math.abs(p);
function posMap(b) { const m = {}; b.forEach((p, i) => { if (p) m[C.sqName(i)] = code(p); }); return m; }

function legalFrom(sq) {
  const { board, side } = cur();
  return C.generateMoves(board, side).filter((m) => C.sqName(m.from) === sq);
}

const boardUi = new Board($('#board'), {
  captured: 'checkers',
  size: N, labels: DV ? (sq) => C.label(C.sqIndex(sq)) : null,
  pieceUrl: (c) => `${BASE}pieces/${c}.svg`,
  canDrag: (sq) => {
    if (editing) return false;
    const { board, side } = cur();
    const p = board[C.sqIndex(sq)];
    if (!p || Math.sign(p) !== side) return false;
    if (PLAY) return view === null && !play.thinking && !play.over && (play.opp === 'human' || side === play.color);
    if (rv) return rv.phase === 'ask';
    return true;
  },
  targets: (sq) => [...new Set(legalFrom(sq).map((m) => C.sqName(m.to)))],
  onMove: (from, to) => {
    const ms = legalFrom(from).filter((m) => C.sqName(m.to) === to);
    if (!ms.length) return;
    const m = ms.sort((a, b) => b.captured.length - a.captured.length)[0];
    if (rv) reviewTry(m); else pushMove(m);
  },
});

function pushMove(m) {
  if (rv) return;
  const { board, side } = cur();
  const nb = C.applyMove(board, m);
  hist = hist.slice(0, ply + 1);
  hist.push({ board: nb, side: -side, move: m, text: C.moveToString(m), mover: side });
  ply++;
  view = null;
  sound(m.captured.length ? 'capture' : 'move');
  refresh();
  judgePly(ply);
}

// ---------- rendering ----------
function refresh(viewOnly) {
  const { board, side, move } = hist[shownIdx()];
  const near = [hist[shownIdx()], hist[shownIdx() + 1]].filter((x) => x && x.move).map((x) => x.move.path.map((q) => C.sqName(q)));
  boardUi.setPosition(editing ? posMap(editBoard) : posMap(board), { paths: near });
  const h = {};
  const cur0 = hist[shownIdx()];
  const mc = !editing && move && cur0.mc && badgesOn() ? cur0.mc : '';
  if (move && !editing) {
    move.path.forEach((s) => { h[C.sqName(s)] = 'last'; });
    move.captured.forEach((s) => { h[C.sqName(s)] = 'last'; });
    if (mc) h[C.sqName(move.to)] = 'last mc-' + mc;
  }
  if (!editing) {
    const ms = C.generateMoves(board, side);
    if (ms.length && ms[0].captured.length) for (const m of ms) h[C.sqName(m.from)] = (h[C.sqName(m.from)] ? h[C.sqName(m.from)] + ' ' : '') + 'hint';
  }
  boardUi.setHighlights(h);
  boardUi.setArrows([]);
  boardUi.setBadge(mc ? { sq: C.sqName(move.to), html: icon(mc, 26) } : null);
  const pos = $('#pos');
  if (pos && document.activeElement !== pos) pos.value = C.toPosString(board, side);
  $$('input[name=turn]').forEach((r) => { r.checked = +r.value === side; });
  renderMoves();
  showOpening();
  showJudge(judgeHtml(shownIdx()));
  $('#viewNote') && ($('#viewNote').hidden = !(PLAY && view !== null));
  if (rv) drawReview();
  if (anBtn) anBtn.hidden = hist.length < 2;
  if (viewOnly) return;
  const over = C.generateMoves(board, side).length === 0;
  const st = $('#status');
  const whiteWon = VARIANT === 'giveaway' ? side === 1 : side === -1;
  if (st) st.textContent = over ? (whiteWon ? T.ck_white_wins : T.ck_black_wins) : (side === 1 ? T.white_to_move : T.black_to_move);
  if (over) sound('end');
  if (PLAY) { playTurn(); return; }
  analyse();
}

// ---------- opening names (Russian checkers) ----------
let OPN = null, opnLoading = null;
function loadOpenings() {
  if (!opnLoading) opnLoading = import('./ck-openings.js').then((m) => { OPN = { map: new Map(m.POS), names: m.NAMES }; }).catch(() => { OPN = { map: new Map(), names: {} }; });
  return opnLoading;
}
async function showOpening() {
  const box = $('#opening');
  if (!box || VARIANT !== 'russian') return;
  if (shownIdx() < 1) { box.hidden = true; return; }
  if (!OPN) await loadOpenings();
  const idx = shownIdx();
  let id = null;
  for (let i = Math.min(idx, hist.length - 1); i >= 1 && !id; i--) id = OPN.map.get(C.toPosString(hist[i].board, hist[i].side)) || null;
  box.hidden = !id;
  if (!id) return;
  const lang = document.documentElement.lang || 'en';
  const a = $('#openingName');
  a.textContent = (OPN.names[id] && (OPN.names[id][lang] || OPN.names[id].en)) || id;
  a.href = (lang !== 'en' ? '/' + lang : '') + '/checkers-openings/' + id;
}

function renderMoves() {
  const box = $('#moves');
  if (!box) return;
  if (hist.length < 2) { box.innerHTML = `<p class="muted">${T.no_moves}</p>`; mcUpdate(); return; }
  let html = '', num = 1;
  for (let i = 1; i < hist.length; i++) {
    const lead = hist[i - 1].side === FIRST; // the side that moves first in this game opens each numbered pair
    if (lead || i === 1) html += `<span class="mnum">${num}.${!lead ? '..' : ''}</span>`;
    const mc = hist[i].mc;
    html += `<button type="button" class="mv${i === shownIdx() ? ' on' : ''}${mc ? ' mc-mv mc-t-' + mc : ''}" data-ply="${i}">${mc ? icon(mc, 15) : ''}${hist[i].text}</button>`;
    if (!lead) num++;
  }
  box.innerHTML = html;
  mcUpdate();
  $$('.mv', box).forEach((b) => b.onclick = () => goTo(+b.dataset.ply));
  const on = $('.mv.on', box);
  if (on) { // scroll only the move list, never the whole page
    const b = box.getBoundingClientRect(), r = on.getBoundingClientRect();
    if (r.top < b.top) box.scrollTop -= b.top - r.top;
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
  }
}

function goTo(i) {
  if (rv) return; // the review decides which position is shown
  if (PLAY) { // look through the game without changing it; the last position is the live game
    i = Math.max(0, Math.min(ply, i));
    view = i >= ply ? null : i;
    refresh(true);
    return;
  }
  ply = Math.max(0, Math.min(hist.length - 1, i));
  refresh();
}

// ---------- evaluation display ----------
function whiteScore(score, side) { return score * side; }
function fmt(sw) {
  if (Math.abs(sw) > WIN - 1000) {
    const plies = WIN - Math.abs(sw);
    return (sw > 0 ? '+' : '−') + 'W' + Math.ceil(plies / 2);
  }
  const v = sw / 100;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
}
function setEvalBar(sw) {
  const bar = $('#evalbar');
  if (!bar) return;
  let pct = 50;
  if (sw !== null) pct = Math.abs(sw) > WIN - 1000 ? (sw > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.006 * sw)) - 1);
  $('.evalfill', bar).style.height = pct + '%';
  $('.evaltext', bar).textContent = sw === null ? '0.0' : fmt(sw).replace('+', '');
  bar.classList.toggle('black-better', pct < 50);
}

const depthEl = $('#ckDepth'), threadsEl = $('#ckThreads');
const arrowsEl = $('#arrowsToggle');
if (depthEl) {
  depthEl.value = prefs.get(PK + 'Depth', DEF_DEPTH);
  const show = () => { $('#ckDepthVal').textContent = depthEl.value; };
  show();
  depthEl.oninput = show;
  depthEl.onchange = () => { prefs.set(PK + 'Depth', +depthEl.value); analyse(); };
}
if (threadsEl && pool) {
  threadsEl.innerHTML = Array.from({ length: pool.max }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
  pool.setThreads(prefs.get('ckThreads', pool.auto));
  threadsEl.value = String(pool.size);
  threadsEl.onchange = () => { pool.setThreads(+threadsEl.value); prefs.set('ckThreads', pool.size); analyse(); };
}
if (arrowsEl) { arrowsEl.checked = prefs.get('arrows', true); arrowsEl.onchange = () => { prefs.set('arrows', arrowsEl.checked); drawArrows(); }; }

function analyse() {
  if (editing) return;
  if (rv) { stopThinking(); return; }
  const { board, side } = cur();
  const box = $('#lines');
  if (!C.generateMoves(board, side).length) { stopThinking(); setEvalBar(side === 1 ? -WIN : WIN); if (box) box.innerHTML = `<p class="muted">${$('#status').textContent}</p>`; lastLines = []; return; }
  if (box) box.innerHTML = `<p class="muted">${T.thinking}</p>`;
  const why = $('#stripWhy'); if (why) why.hidden = true;
  const snapshot = cur();
  const done = (res, partial) => {
    if (cur() !== snapshot || !res) return;
    paint(res, side, partial);
    if (!partial) showWhy();
  };
  if (pool) { stopThinking(); pool.start(board, side, { maxDepth: depthEl ? +depthEl.value : DEF_DEPTH }, done); }
  else think(board, side, { timeMs: 2000, multiPv: 1 }, done);
}

function paint(res, side, partial) {
  lastLines = res.lines.slice(0, 1).map((l) => ({ ...l, depth: res.depth, sw: whiteScore(l.score, side) }));
  if (!lastLines.length) return;
  const sb = $('#stripBest');
  if (sb) sb.innerHTML = `${C.moveToString(lastLines[0].move)} <span class="score">${fmt(lastLines[0].sw)}</span>`;
  setEvalBar(lastLines[0].sw);
  const d = $('#engineDepth'); if (d) d.textContent = partial && res.target ? `${res.depth}/${res.target}` : res.depth;
  const best = $('#bestMove'); if (best) best.innerHTML = `<b>${C.moveToString(lastLines[0].move)}</b> <span class="score">${fmt(lastLines[0].sw)}</span>`;
  const box = $('#lines');
  if (box) {
    box.innerHTML = lastLines.map((l, i) => `<button type="button" class="line" data-i="${i}"><span class="score ${l.sw >= 0 ? 'w' : 'b'}">${fmt(l.sw)}</span><span class="pv">${l.pv.map((m, j) => j === 0 ? `<b>${C.moveToString(m)}</b>` : C.moveToString(m)).join(' ')}</span></button>`).join('');
    $$('.line', box).forEach((b) => b.onclick = () => pushMove(lastLines[+b.dataset.i].move));
  }
  drawArrows();
}

function drawArrows() {
  if (arrowsEl && !arrowsEl.checked) { boardUi.setArrows([]); return; }
  const colors = ['var(--arrow-best)', 'var(--arrow-2)', 'var(--arrow-3)'];
  const arrows = lastLines.map((l, i) => ({ path: l.move.path.map(C.sqName), color: colors[i], width: i ? 11 : 17, opacity: i ? 0.7 : 0.9 })).reverse();
  boardUi.setArrows(arrows);
}

// ---------- judging the player's own move ----------
function showJudge(text) {
  const el = $('#stripJudge');
  if (!el) return;
  el.hidden = !text;
  el.innerHTML = text || '';
}
// ---------- move quality: Brilliant ... Blunder ----------
const judge = new CheckersJudge({ C, variant: VARIANT, dv: DV, book: VARIANT === 'russian' ? () => loadOpenings().then(() => OPN.map) : null });
let mcPanel = null;
function mcSides() {
  if (PLAY && play.opp === 'cpu') return play.color === 1 ? [MT.you, MT.cpu] : [MT.cpu, MT.you];
  return [MT.white, MT.black];
}
function mcUpdate() {
  if (!mcPanel) return;
  mcPanel.setSides(mcSides());
  let waiting = false;
  const moves = [];
  for (let i = 1; i < hist.length; i++) { moves.push({ side: hist[i].mover === -1 ? 1 : 0, mc: hist[i].mc, acc: hist[i].acc }); if (hist[i].mcBusy) waiting = true; }
  mcPanel.update(moves, waiting);
}
function judgeHtml(i) {
  const h = hist[i];
  if (editing) return '';
  if (h.mc) return judgeLine(h.mc, h.text, h.best || '');
  if (i === 0) return hist.length < 2 ? `<span class="muted">${MT.none}</span>` : '';
  return `<span class="muted">${MT.wait}</span>`;
}
const judging = new WeakMap(); // hist entry -> promise of its rating
function judgePly(i) {
  const h = hist[i], prev = hist[i - 1];
  if (!h || !prev || !h.move || h.mc) return Promise.resolve();
  if (judging.has(h)) return judging.get(h);
  h.mcBusy = true;
  mcUpdate();
  const job = (async () => {
    let r = null;
    try { r = await judge.judge({ board: prev.board, side: prev.side, move: h.move, ply: i }); } catch { r = null; }
    h.mcBusy = false;
    judging.delete(h);
    if (r) Object.assign(h, { mc: r.cls, acc: r.acc, best: r.best }); else h.mcFail = true;
    if (!hist.includes(h)) return;
    renderMoves();
    if (rv && rv.phase === 'wait') renderReview();
    if (hist.indexOf(h) === shownIdx()) refresh(true);
  })();
  judging.set(h, job);
  return job;
}
function judgeAll() { const jobs = []; for (let i = 1; i < hist.length; i++) jobs.push(judgePly(i)); return Promise.all(jobs); }
{
  const aside = $('aside.panel');
  if (aside) {
    const ms = $('#moves')?.closest('section');
    mcPanel = mountPanel({ host: aside, before: ms && ms.parentNode === aside ? ms : null, sides: mcSides(), onToggle: () => refresh(true) });
  }
  const strip = $('.strip'), col = $('.boardcol');
  if (strip && aside && col && $('#stripBest')) dock(strip, (wide) => { document.body.classList.toggle('strip-docked', wide); return wide ? [aside, aside.firstElementChild] : [col, $('.bar', col)]; });
  const ctl = $('#playStatus')?.closest('section');
  if (ctl && col && aside) dock(ctl, (wide) => { ctl.classList.toggle('play-ctl', !wide); return wide ? [aside, $('.mc-panel', aside) || $('#moves')?.closest('section') || null] : [col, $('.bar', col)]; });
}

// ---------- coach ----------
function explainLines() {
  const l = lastLines[0], m = l.move;
  const p = [];
  p.push(T.ck_ex_move.replace('{m}', C.moveToString(m)));
  if (m.captured.length) p.push(T.ck_ex_capture.replace('{n}', m.captured.length));
  if (m.promote) p.push(T.ck_ex_king);
  const after = C.applyMove(cur().board, m);
  const reply = C.generateMoves(after, -cur().side);
  if (!reply.length) p.push(T.ck_ex_wins_now);
  else if (reply[0].captured.length) p.push(T.ck_ex_forces);
  const sw = l.sw;
  if (Math.abs(sw) > WIN - 1000) p.push((sw > 0 ? T.ck_win_white : T.ck_win_black).replace('{n}', Math.ceil((WIN - Math.abs(sw)) / 2)));
  else {
    const a = Math.abs(sw) / 100, side = sw > 0 ? T.side_white : T.side_black;
    p.push((a < 0.3 ? T.ev_equal : a < 1 ? T.ev_slight : a < 2.5 ? T.ev_clear : T.ev_winning).replace('{side}', side) + '.');
  }
  return p;
}
function explain() {
  const out = $('#coachOut');
  if (!lastLines.length) { out.innerHTML = `<p class="muted">${T.wait_engine}</p>`; return; }
  out.innerHTML = explainLines().map((s) => `<p>${s}</p>`).join('');
}
function showWhy() {
  const box = $('#stripWhy');
  if (!box) return;
  const parts = lastLines.length ? explainLines().slice(1) : [];
  box.hidden = !parts.length;
  $('#stripWhyText').textContent = parts.join(' ');
}
function threats() {
  const out = $('#coachOut');
  const { board, side } = cur();
  const opp = C.generateMoves(board, -side);
  const lines = [];
  const mine = C.generateMoves(board, side);
  if (mine.length && mine[0].captured.length) lines.push(T.ck_th_must);
  if (opp.length && opp[0].captured.length) {
    const max = Math.max(...opp.map((m) => m.captured.length));
    const m = opp.find((x) => x.captured.length === max);
    lines.push(T.ck_th_threat.replace('{m}', C.moveToString(m)).replace('{n}', max));
  }
  if (!lines.length) lines.push(T.th_none);
  out.innerHTML = lines.map((s) => `<p>${s}</p>`).join('');
}
$('#coachExplain') && ($('#coachExplain').onclick = explain);
$('#coachThreats') && ($('#coachThreats').onclick = threats);

// ---------- toolbar ----------
function act(n) {
  switch (n) {
    case 'flip': boardUi.flip(); drawArrows(); break;
    case 'rot90': rotate90(); break;
    case 'undo': if (PLAY) playUndo(); else goTo(ply - 1); break;
    case 'redo': case 'next': goTo(shownIdx() + 1); break;
    case 'prev': goTo(shownIdx() - 1); break;
    case 'first': goTo(0); break;
    case 'last': goTo(PLAY ? ply : hist.length - 1); break;
    case 'start': setPosition(C.startBoard(), FIRST); break;
    case 'clear': startEditor(true); break;
    case 'edit': startEditor(false); break;
    case 'copyfen': copyText(C.toPosString(cur().board, cur().side)); break;
    case 'share': {
      const url = location.origin + location.pathname + '?pos=' + encodeURIComponent(C.toPosString(cur().board, cur().side));
      (async () => {
        if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ url, title: document.title }); return; } catch { /* copy instead */ } }
        try { await navigator.clipboard.writeText(url); toast(T.link_copied, 3500); } catch { prompt('', url); }
      })();
      break;
    }
    default:
  }
}
$$('[data-act]').forEach((b) => b.addEventListener('click', () => act(b.dataset.act)));
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select, dialog')) return;
  if (e.key === 'ArrowLeft') goTo(shownIdx() - 1);
  else if (e.key === 'ArrowRight') goTo(shownIdx() + 1);
});

function setPosition(board, side) {
  if (rv) stopReview(true);
  tags = {}; showPlayers();
  hist = [{ board, side }]; ply = 0;
  if (editing) stopEditor(false);
  refresh();
}
const posBtn = $('#posLoad');
if (posBtn) posBtn.onclick = () => {
  const p = C.fromPosString($('#pos').value);
  if (!p) { toast(T.bad_pos_ck); return; }
  setPosition(p.board, p.side);
};
$$('input[name=turn]').forEach((r) => r.addEventListener('change', () => {
  if (editing) { editSide = +r.value; return; }
  setPosition(cur().board.slice(), +r.value);
}));

const playBest = $('#playBest');
if (playBest) playBest.onclick = () => { if (lastLines[0]) pushMove(lastLines[0].move); else toast(T.wait_engine); };

// ---------- editor ----------
function startEditor(clear) {
  if (PLAY) return;
  if (rv) stopReview(true);
  stopThinking();
  editing = true;
  editBoard = clear ? new Array(N * N).fill(0) : cur().board.slice();
  editSide = cur().side;
  document.body.classList.add('editing');
  $('#editorPanel').hidden = false;
  boardUi.opts.onSquare = (sq, phase) => {
    const i = C.sqIndex(sq);
    if (!C.isDark(i)) return;
    const row = Math.floor(i / N);
    let t = editTool;
    if (t === 1 && row === 0) t = 2;
    if (t === -1 && row === N - 1) t = -2;
    if (editTool === 0 || (phase === 'down' && editBoard[i] === t)) editBoard[i] = 0;
    else editBoard[i] = t;
    boardUi.setPosition(posMap(editBoard));
  };
  boardUi.setArrows([]); boardUi.setHighlights({});
  boardUi.setPosition(posMap(editBoard));
  setEvalBar(null);
}
function stopEditor(apply) {
  editing = false;
  boardUi.opts.onSquare = null;
  document.body.classList.remove('editing');
  $('#editorPanel').hidden = true;
  if (apply) {
    hist = [{ board: editBoard.slice(), side: editSide }]; ply = 0;
  }
  refresh();
}
$$('.spare').forEach((b) => b.addEventListener('click', () => { editTool = +b.dataset.p; $$('.spare').forEach((x) => x.classList.toggle('on', x === b)); }));
$('#edDone') && ($('#edDone').onclick = () => {
  if (!editBoard.some((p) => p > 0) || !editBoard.some((p) => p < 0)) { toast(T.ck_need_both); return; }
  stopEditor(true);
});
$('#edCancel') && ($('#edCancel').onclick = () => stopEditor(false));
$('#edStart') && ($('#edStart').onclick = () => { editBoard = C.startBoard(); boardUi.setPosition(posMap(editBoard)); });
$('#edClear') && ($('#edClear').onclick = () => { editBoard = new Array(N * N).fill(0); boardUi.setPosition(posMap(editBoard)); });

// ---------- game: players, PDN import and export ----------
let tags = {}; // players and result of a loaded game
let rv = null; // mistake review state
const LANG = (location.pathname.match(/^\/(ru|es|fr|de)\//) || [])[1];
const PAGE = { russian: '/checkers', english: '/english-checkers-calculator', intl: '/international-draughts-calculator' };
const pageUrl = (v) => (LANG ? '/' + LANG : '') + PAGE[v] + (location.pathname.endsWith('.html') ? '.html' : '');
function showPlayers() {
  const el = $('.ck-players');
  if (!el) return;
  const w = tags.White && tags.White !== '?' ? tags.White : '', b = tags.Black && tags.Black !== '?' ? tags.Black : '';
  el.hidden = !(w || b);
  const res = tags.Result && tags.Result !== '*' ? `, ${tags.Result}` : '';
  el.textContent = `${w || '?'} — ${b || '?'}${res}${tags.Event && tags.Event !== '?' ? ' · ' + tags.Event : ''}`;
}
function gameMsg(html) { const el = $('#ckPdnMsg'); if (el) el.innerHTML = html || ''; }
function moveNo(i) { // "12. c3-d4" / "12... f6-g5" for the move that led to hist[i]
  const off = hist[0].side === FIRST ? 0 : 1;
  return Math.floor((i - 1 + off) / 2) + 1 + (hist[i - 1].side === FIRST ? '. ' : '... ') + hist[i].text;
}
function loadGame(game, vHint) {
  const v = vHint || gameVariant(game.tags) || VARIANT;
  if (v !== VARIANT) {
    if (PAGE[v]) gameMsg(fill(CT.wrongVariant, { v: CT['v_' + v], page: `<a href="${pageUrl(v)}">${CT['p_' + v]}</a>` }));
    else gameMsg(CT.otherVariant);
    return;
  }
  const r = replay(C, game);
  if (!r || (!r.moves.length && !game.tags.FEN)) { gameMsg(CT.empty); return; }
  if (rv) stopReview(true);
  if (editing) stopEditor(false);
  judge.clear();
  hist = [{ board: r.start.board, side: r.start.side }];
  for (const m of r.moves) {
    const prev = hist[hist.length - 1];
    hist.push({ board: C.applyMove(prev.board, m), side: -prev.side, move: m, text: C.moveToString(m), mover: prev.side });
  }
  ply = 0;
  const t = game.tags;
  tags = {};
  for (const k of ['White', 'Black', 'Result', 'Event', 'Date', 'Site']) if (t[k]) tags[k] = t[k];
  showPlayers();
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  gameMsg(r.bad ? esc(fill(CT.partial, { n: r.moves.length, total: r.total, tok: r.bad })) : fill(CT.loaded, { n: r.moves.length }));
  refresh();
  judgeAll();
}
async function importText(text) {
  text = String(text || '').trim();
  if (!text) { gameMsg(CT.empty); return; }
  const id = lidraughtsId(text);
  let games, vHint = null;
  if (id) {
    gameMsg(CT.ldLoading);
    try { const r = await fetchLidraughts(id); games = [r.game]; vHint = r.variant; } catch (e) {
      const code = e && e.code ? e.code : 'net';
      gameMsg(CT['ld' + code[0].toUpperCase() + code.slice(1)] || CT.ldNet);
      return;
    }
  } else games = readGames(text);
  if (!games.length) { gameMsg(CT.empty); return; }
  if (games.length === 1) { loadGame(games[0], vHint); return; }
  const esc = (x) => String(x || '?').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  gameMsg(`<label for="ckPick">${fill(CT.choose, { n: games.length })}</label><div class="field"><select id="ckPick">${games.map((g, i) => `<option value="${i}">${i + 1}. ${esc(g.tags.White)} — ${esc(g.tags.Black)}${g.tags.Result ? ' ' + esc(g.tags.Result) : ''}${g.tags.Date ? ' · ' + esc(g.tags.Date) : ''}</option>`).join('')}</select><button class="btn ghost" type="button" id="ckPickGo">${CT.load}</button></div>`);
  $('#ckPickGo').onclick = () => loadGame(games[+$('#ckPick').value], vHint);
}
async function readFile(f) {
  const buf = await f.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { /* not UTF-8 */ }
  try { return new TextDecoder('windows-1251').decode(buf); } catch { return new TextDecoder().decode(buf); }
}
function buildGameBox() {
  const aside = $('aside.panel');
  if (PLAY || !aside || $('.ck-game')) return;
  const sec = document.createElement('section');
  sec.className = 'ck-game';
  sec.innerHTML = `<h2>${CT.game}</h2><p class="ck-players" hidden></p>
<div class="row"><button class="btn" type="button" id="ckReview">${CT.review}</button></div>
<textarea id="ckPdn" rows="3" spellcheck="false" autocomplete="off" aria-label="PDN" placeholder="${CT.pdnPh}"></textarea>
<div class="row"><button class="btn ghost" type="button" id="ckPdnLoad">${CT.load}</button><label class="btn ghost ck-file">${CT.file}<input type="file" accept=".pdn,.txt,text/plain" hidden></label><button class="btn ghost" type="button" id="ckPdnCopy">${CT.copy}</button></div>
<div id="ckPdnMsg" aria-live="polite"></div><p class="muted ck-note">${CT.pdnNote}</p>`;
  const ms = $('#moves')?.closest('section');
  aside.insertBefore(sec, ms && ms.parentNode === aside ? ms.nextSibling : null);
  $('#ckReview').onclick = () => startReview();
  $('#ckPdnLoad').onclick = () => importText($('#ckPdn').value);
  $('#ckPdn').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) importText($('#ckPdn').value); });
  $('#ckPdn').addEventListener('paste', () => setTimeout(() => { const v = $('#ckPdn').value.trim(); if (lidraughtsId(v)) importText(v); }, 0));
  const fileIn = $('.ck-file input', sec);
  fileIn.onchange = async () => {
    const f = fileIn.files && fileIn.files[0];
    if (!f) return;
    const text = await readFile(f);
    $('#ckPdn').value = text.length > 20000 ? text.slice(0, 20000) + '\n…' : text;
    importText(text);
    fileIn.value = '';
  };
  $('#ckPdnCopy').onclick = () => copyText(writeGame(C, VARIANT, hist[0], hist.slice(1).map((h) => h.move), tags));
}
// play pages: open the finished (or current) game on the analysis page
const anBtn = (() => {
  const ng = $('#newGame');
  if (!PLAY || !ng || !PAGE[VARIANT]) return null;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn ghost'; b.id = 'ckAnalyse'; b.textContent = CT.analyseGame; b.hidden = true;
  ng.after(b);
  b.onclick = () => {
    const t = play.opp === 'cpu' ? (play.color === 1 ? { White: MT.you, Black: MT.cpu } : { White: MT.cpu, Black: MT.you }) : {};
    const state = { hist: hist.map((h) => { const x = { ...h }; delete x.mcBusy; return x; }), ply: hist.length - 1, orient: boardUi.opts.orientation, tags: t };
    try { sessionStorage.setItem('cpt-game:' + PAGE[VARIANT] + 'checkers', JSON.stringify(state)); } catch { /* storage full or off */ }
    location.href = pageUrl(VARIANT);
  };
  return b;
})();

// ---------- learn from mistakes ----------
const BAD = ['mistake', 'blunder'];
function reviewBox() {
  let box = $('#ckReviewBox');
  if (!box) {
    box = document.createElement('div');
    box.id = 'ckReviewBox'; box.className = 'ck-review-box'; box.setAttribute('aria-live', 'polite');
    const wrap = $('.board-wrap');
    if (wrap) wrap.after(box); else document.body.append(box);
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-rv]');
      if (!b || !rv) return;
      const a = b.dataset.rv;
      if (a === 'exit') stopReview();
      else if (a === 'next' || a === 'skip') reviewNext();
      else if (a === 'show') reviewShow();
      else if (a === 'other') startReview(-rv.side);
    });
  }
  return box;
}
async function startReview(side) {
  if (hist.length < 2) { gameMsg(CT.noMoves); return; }
  if (editing) stopEditor(false);
  if (side !== 1 && side !== -1) side = boardUi.opts.orientation === 'black' ? -1 : 1;
  const orient = side === 1 ? 'white' : 'black';
  if (boardUi.opts.orientation !== orient) boardUi.setOrientation(orient);
  stopThinking();
  const token = {};
  rv = { side, list: null, i: 0, phase: 'wait', tries: 0, first: 0, msg: '', token };
  document.body.classList.add('ck-review');
  renderReview();
  reviewBox().scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  await judgeAll();
  if (!rv || rv.token !== token) return;
  rv.list = [];
  for (let i = 1; i < hist.length; i++) if (hist[i].mover === side && BAD.includes(hist[i].mc)) rv.list.push(i);
  if (!rv.list.length) { rv.phase = 'none'; refresh(true); renderReview(); return; }
  gotoMistake(0);
}
function gotoMistake(k) {
  Object.assign(rv, { i: k, phase: 'ask', tries: 0, try: null, msg: '', bestMove: null });
  ply = rv.list[k] - 1;
  refresh();
  renderReview();
}
function stopReview(silent) {
  rv = null;
  document.body.classList.remove('ck-review');
  const box = $('#ckReviewBox');
  if (box) box.remove();
  if (!silent) refresh();
}
function reviewNext() {
  if (rv.i + 1 < rv.list.length) { gotoMistake(rv.i + 1); return; }
  rv.phase = 'end'; rv.try = null;
  refresh(true);
  renderReview();
}
function reviewShow() {
  const p = rv.list[rv.i], prev = hist[p - 1];
  rv.bestMove = C.generateMoves(prev.board, prev.side).find((x) => C.moveToString(x) === hist[p].best) || null;
  rv.phase = 'shown'; rv.try = null;
  rv.msg = fill(CT.solution, { m: hist[p].best || '?' });
  refresh(true);
  renderReview();
}
async function reviewTry(m) {
  if (!rv || rv.phase !== 'ask') return;
  const k = rv.i, p = rv.list[k], prev = hist[p - 1];
  rv.try = { move: m, after: C.applyMove(prev.board, m), cls: null };
  rv.phase = 'judging';
  sound(m.captured.length ? 'capture' : 'move');
  drawReview();
  let r = null;
  try { r = await judge.judge({ board: prev.board, side: prev.side, move: m, ply: p }); } catch { r = null; }
  if (!rv || rv.i !== k || rv.phase !== 'judging') return;
  const txt = C.moveToString(m), cls = r ? r.cls : 'mistake';
  rv.try.cls = cls;
  if (txt !== hist[p].text && !BAD.includes(cls) && cls !== 'inaccuracy') {
    rv.phase = 'ok';
    if (!rv.tries) rv.first++;
    rv.msg = fill(CT.right, { m: txt, cls: mcLabel(cls) });
  } else {
    rv.tries++;
    rv.msg = fill(CT.wrong, { m: txt, cls: mcLabel(cls) });
    setTimeout(() => { if (rv && rv.i === k && rv.phase === 'judging') { rv.phase = 'ask'; rv.try = null; refresh(true); renderReview(); } }, 900);
  }
  drawReview();
  renderReview();
}
function drawReview() {
  if (!rv || !rv.list || rv.i >= rv.list.length || rv.phase === 'end') return;
  const p = rv.list[rv.i];
  if (rv.phase === 'ask') boardUi.setArrows([{ path: hist[p].move.path.map(C.sqName), color: '#d64545', width: 13, opacity: 0.85 }]);
  else if (rv.phase === 'shown' && rv.bestMove) boardUi.setArrows([{ path: rv.bestMove.path.map(C.sqName), color: 'var(--arrow-best)', width: 17, opacity: 0.9 }]);
  if (rv.try && (rv.phase === 'judging' || rv.phase === 'ok')) {
    const path = rv.try.move.path.map(C.sqName);
    boardUi.setPosition(posMap(rv.try.after), { paths: [path] });
    const h = {};
    path.forEach((q) => { h[q] = 'last'; });
    boardUi.setHighlights(h);
    boardUi.setArrows([]);
    boardUi.setBadge(rv.try.cls ? { sq: C.sqName(rv.try.move.to), html: icon(rv.try.cls, 26) } : null);
  }
}
function renderReview() {
  if (!rv) return;
  const box = reviewBox();
  const sideName = rv.side === 1 ? CT.sideW : CT.sideB, other = rv.side === 1 ? CT.sideB : CT.sideW;
  const btn = (a, text, main) => `<button type="button" class="btn${main ? '' : ' ghost'}" data-rv="${a}">${text}</button>`;
  let html = `<div class="rv-head"><b>${fill(CT.mistakesOf, { side: sideName })}</b>`;
  if (rv.list && rv.list.length && rv.phase !== 'end') html += `<span class="muted">${fill(CT.counter, { i: rv.i + 1, n: rv.list.length })}</span>`;
  html += '</div>';
  if (rv.phase === 'wait') {
    const done = hist.filter((h, i) => i && (h.mc || h.mcFail)).length;
    html += `<p>${fill(CT.rating, { done, total: hist.length - 1 })}</p><div class="row">${btn('exit', CT.exit)}</div>`;
  } else if (rv.phase === 'none' || rv.phase === 'end') {
    html += `<p>${rv.phase === 'none' ? fill(CT.noMistakes, { side: sideName }) : fill(CT.done, { n: rv.list.length, k: rv.first })}</p><div class="row">${btn('other', fill(CT.reviewOther, { side: other }), true)}${btn('exit', CT.exit)}</div>`;
  } else {
    const p = rv.list[rv.i];
    html += `<p class="rv-task">${icon(hist[p].mc, 18)} ${fill(CT.task, { m: moveNo(p), cls: mcLabel(hist[p].mc) })}</p>`;
    if (rv.msg) html += `<p class="rv-msg${rv.phase === 'ok' ? ' ok' : rv.phase === 'shown' ? '' : ' bad'}">${rv.msg}</p>`;
    html += rv.phase === 'ok' || rv.phase === 'shown' ? `<div class="row">${btn('next', CT.next, true)}${btn('exit', CT.exit)}</div>` : `<div class="row">${btn('show', CT.show)}${btn('skip', CT.skip)}${btn('exit', CT.exit)}</div>`;
  }
  box.innerHTML = html;
}

// ---------- play vs computer ----------
const LEVELS = [
  { maxDepth: 1, timeMs: 150, random: 0.5 },
  { maxDepth: 3, timeMs: 300, random: 0.25 },
  { maxDepth: 5, timeMs: 600, random: 0.1 },
  { maxDepth: 8, timeMs: 1200, random: 0 },
  { maxDepth: 30, timeMs: 2500, random: 0 },
];
function setPlayStatus(t) { const el = $('#playStatus'); if (el) el.textContent = t; }
function playTurn() {
  const { board, side } = cur();
  play.over = C.generateMoves(board, side).length === 0;
  if (play.over) { setPlayStatus($('#status').textContent); return; }
  if (play.opp === 'human') { // two players on one device
    setPlayStatus(side === 1 ? T.white_to_move : T.black_to_move);
    const st = $('#status'); if (st) st.textContent = '';
    if (play.flip) flipSoon(side);
    return;
  }
  if (side === play.color) { setPlayStatus(T.your_move); return; }
  play.thinking = true;
  setPlayStatus(T.computer_thinking);
  const lv = LEVELS[play.level - 1];
  const snapshot = cur();
  const started = Date.now();
  think(board, side, { maxDepth: lv.maxDepth, timeMs: lv.timeMs, multiPv: 3 }, (res, partial) => {
    if (partial || cur() !== snapshot) return;
    play.thinking = false;
    let pick = res.lines[0];
    if (lv.random && res.lines.length > 1 && Math.random() < lv.random) pick = res.lines[1 + Math.floor(Math.random() * (res.lines.length - 1))];
    setTimeout(() => { if (cur() === snapshot) pushMove(pick.move); }, Math.max(0, 350 - (Date.now() - started)));
  });
}
let flipTimer = null;
// upright board: the phone is passed, the board flips; board turned by hand: the phone lies between the players
function viewFor(side) {
  if (!(PLAY && play.opp === 'human' && play.flip)) return null;
  if (baseRot === 0) return { orient: side === 1 ? 'white' : 'black', rot: 0 };
  return { orient: 'white', rot: (baseRot + (side === 1 ? 0 : 180)) % 360 };
}
function applyView(v) {
  if (!v) return;
  if (boardUi.opts.orientation !== v.orient) boardUi.setOrientation(v.orient);
  if ((boardUi.rot || 0) !== v.rot) boardUi.setRotation(v.rot);
}
function flipSoon(side) {
  clearTimeout(flipTimer);
  const v = viewFor(side);
  if (!v || (boardUi.opts.orientation === v.orient && (boardUi.rot || 0) === v.rot)) return;
  const at = ply;
  flipTimer = setTimeout(() => { if (ply === at && view === null) applyView(viewFor(side)); }, hist.length > 1 ? 450 : 0);
}
function newGame() {
  stopThinking();
  clearTimeout(flipTimer);
  const c = prefs.get(PK + 'Color', 1);
  play.color = play.opp === 'human' ? 1 : c === 0 ? (Math.random() < 0.5 ? 1 : -1) : c;
  play.thinking = false;
  boardUi.setOrientation(play.color === 1 ? 'white' : 'black');
  hist = [{ board: C.startBoard(), side: FIRST }]; ply = 0; view = null;
  refresh();
}
function playUndo() {
  stopThinking();
  view = null;
  play.thinking = false;
  const back = play.opp === 'human' ? 1 : cur().side === play.color ? 2 : 1;
  ply = Math.max(0, ply - back);
  hist = hist.slice(0, ply + 1);
  refresh();
}
// keep the game when the language is switched or the page is reloaded
const saved = keepGame(() => (hist.length > 1 ? { hist, ply, color: play.color, orient: boardUi.opts.orientation, opp: play.opp, rot: baseRot, tags } : null));
if (saved && [90, 180, 270].includes(saved.rot)) { baseRot = saved.rot; boardUi.setRotation(baseRot); }
const savedOk = saved && Array.isArray(saved.hist) && saved.hist.length > 1 && saved.hist.every((h) => h && Array.isArray(h.board) && h.board.length === hist[0].board.length && (h.side === 1 || h.side === -1));
if (PLAY) {
  play.level = prefs.get(PK + 'Level', 3);
  $$('[data-level]').forEach((b) => {
    b.classList.toggle('on', +b.dataset.level === play.level);
    b.onclick = () => { play.level = +b.dataset.level; prefs.set(PK + 'Level', play.level); $$('[data-level]').forEach((x) => x.classList.toggle('on', x === b)); };
  });
  $$('[data-color]').forEach((b) => {
    const val = { w: 1, b: -1, r: 0 }[b.dataset.color];
    b.classList.toggle('on', val === prefs.get(PK + 'Color', 1));
    b.onclick = () => { prefs.set(PK + 'Color', val); $$('[data-color]').forEach((x) => x.classList.toggle('on', x === b)); newGame(); };
  });
  $('#newGame').onclick = newGame;
  var oppApply = oppSwitch(play.opp, (v) => { play.opp = v; newGame(); });
  const autoBtn = $('#autoTurn');
  const showAuto = () => { if (autoBtn) autoBtn.setAttribute('aria-pressed', play.flip ? 'true' : 'false'); };
  if (autoBtn) {
    showAuto();
    autoBtn.onclick = () => { play.flip = !play.flip; prefs.set('autoFlip', play.flip); showAuto(); if (play.flip) applyView(viewFor(cur().side)); };
  }
  $('#hintBtn').onclick = () => {
    if (play.thinking || play.over) return;
    if (view !== null) goTo(ply);
    const { board, side } = cur();
    const snap = cur();
    think(board, side, { timeMs: 1200, multiPv: 1 }, (res, partial) => {
      if (partial || cur() !== snap || !res) return;
      boardUi.setArrows([{ path: res.lines[0].move.path.map(C.sqName), color: 'var(--arrow-best)' }]);
    });
  };
  if (savedOk) {
    play.color = saved.color === -1 ? -1 : 1;
    if (saved.opp === 'human' || saved.opp === 'cpu') { play.opp = saved.opp; oppApply(play.opp); }
    boardUi.setOrientation(play.opp === 'human' ? (saved.orient === 'black' ? 'black' : 'white') : play.color === 1 ? 'white' : 'black');
    hist = saved.hist; ply = Math.min(saved.ply | 0, hist.length - 1);
    hist.forEach((x) => { delete x.mcBusy; });
    refresh();
    judgeAll();
  } else newGame();
} else {
  const shared = new URLSearchParams(location.search).get('pos');
  const p = shared && C.fromPosString(shared);
  if (p) hist = [{ board: p.board, side: p.side }];
  else if (savedOk) {
    hist = saved.hist; ply = Math.min(saved.ply | 0, hist.length - 1);
    hist.forEach((x) => { delete x.mcBusy; delete x.mcFail; });
    if (saved.orient) boardUi.setOrientation(saved.orient === 'black' ? 'black' : 'white');
    if (saved.tags && typeof saved.tags === 'object') tags = saved.tags;
  }
  buildGameBox();
  showPlayers();
  refresh();
  judgeAll();
  setTimeout(onboard, 600);
}
