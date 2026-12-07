import * as CK from './checkers-engine.js';
import { rules } from './draughts.js';
import { Board } from './board.js';
import { CheckersJudge } from './checkers-judge.js';
import { icon, judgeLine, mountPanel, badgesOn, MT } from './moveclass.js';
import { T, $, $$, sound, toast, copyText, prefs, onboard, keepGame, oppSwitch, pageOpp, dock } from './common.js';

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
function stopThinking() { if (busy) { worker.terminate(); newWorker(); busy = false; } jobId++; jobCb = null; }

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
    return true;
  },
  targets: (sq) => [...new Set(legalFrom(sq).map((m) => C.sqName(m.to)))],
  onMove: (from, to) => {
    const ms = legalFrom(from).filter((m) => C.sqName(m.to) === to);
    if (ms.length) pushMove(ms.sort((a, b) => b.captured.length - a.captured.length)[0]);
  },
});

function pushMove(m) {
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

const timeEl = $('#thinkTime');
const multiEl = $('#multiPv');
const arrowsEl = $('#arrowsToggle');
if (timeEl) { timeEl.value = prefs.get('ckTime', 2); $('#thinkVal').textContent = timeEl.value; timeEl.oninput = () => { $('#thinkVal').textContent = timeEl.value; }; timeEl.onchange = () => { prefs.set('ckTime', +timeEl.value); analyse(); }; }
if (multiEl) { multiEl.value = prefs.get('multipv', 3); multiEl.onchange = () => { prefs.set('multipv', +multiEl.value); analyse(); }; }
if (arrowsEl) { arrowsEl.checked = prefs.get('arrows', true); arrowsEl.onchange = () => { prefs.set('arrows', arrowsEl.checked); drawArrows(); }; }

function analyse() {
  if (editing) return;
  const { board, side } = cur();
  const box = $('#lines');
  if (!C.generateMoves(board, side).length) { stopThinking(); setEvalBar(side === 1 ? -WIN : WIN); if (box) box.innerHTML = `<p class="muted">${$('#status').textContent}</p>`; lastLines = []; return; }
  if (box) box.innerHTML = `<p class="muted">${T.thinking}</p>`;
  const why = $('#stripWhy'); if (why) why.hidden = true;
  const snapshot = cur();
  think(board, side, { timeMs: (timeEl ? +timeEl.value : 2) * 1000, multiPv: multiEl ? +multiEl.value : 3 }, (res, partial) => {
    if (cur() !== snapshot || !res) return;
    paint(res, side);
    if (!partial) showWhy();
  });
}

function paint(res, side) {
  lastLines = res.lines.map((l) => ({ ...l, depth: res.depth, sw: whiteScore(l.score, side) }));
  if (!lastLines.length) return;
  const sb = $('#stripBest');
  if (sb) sb.innerHTML = `${C.moveToString(lastLines[0].move)} <span class="score">${fmt(lastLines[0].sw)}</span>`;
  setEvalBar(lastLines[0].sw);
  const d = $('#engineDepth'); if (d) d.textContent = res.depth;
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
async function judgePly(i) {
  const h = hist[i], prev = hist[i - 1];
  if (!h || !prev || !h.move || h.mc || h.mcBusy) return;
  h.mcBusy = true;
  mcUpdate();
  let r = null;
  try { r = await judge.judge({ board: prev.board, side: prev.side, move: h.move, ply: i }); } catch { r = null; }
  h.mcBusy = false;
  if (r) Object.assign(h, { mc: r.cls, acc: r.acc, best: r.best });
  if (!hist.includes(h)) return;
  renderMoves();
  if (hist.indexOf(h) === shownIdx()) refresh(true);
}
function judgeAll() { for (let i = 1; i < hist.length; i++) judgePly(i); }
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
const saved = keepGame(() => (hist.length > 1 ? { hist, ply, color: play.color, orient: boardUi.opts.orientation, opp: play.opp, rot: baseRot } : null));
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
    hist.forEach((x) => { delete x.mcBusy; });
    if (saved.orient) boardUi.setOrientation(saved.orient === 'black' ? 'black' : 'white');
  }
  refresh();
  judgeAll();
  setTimeout(onboard, 600);
}
