import { Chess as ChessStd } from './chess.js';
import { Board } from './board.js';
import { Engine } from './engine.js';
import { Chess960, startFen960, random960, castleKingTarget } from './chess960.js';
import { ChessJudge } from './chess-judge.js';
import { icon, judgeLine, mountPanel, badgesOn, MT } from './moveclass.js';
import { T, $, $$, sound, toast, copyText, prefs, onboard, keepGame, oppSwitch, pageOpp, dock } from './common.js';

const MODE = document.body.dataset.tool; // analyze | best | play | import
const V960 = document.body.dataset.variant === 'chess960'; // Fischer random chess (play page)
const Chess = V960 ? Chess960 : ChessStd;
const BASE = new URL('./', import.meta.url).href;
const STD_START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
let START = V960 ? new Chess960(startFen960(prefs.get('n960', 518))).fen() : STD_START;
const FIG = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const engine = new Engine({ chess960: V960 });
let hist = [{ fen: START }];
let ply = 0;
let analysisToken = 0;
let lastLines = [];
let reviewing = false;
let playState = { color: 'w', level: 3, thinking: false, over: false, opp: pageOpp(), flip: prefs.get('autoFlip', true) };
let freeFen = null; // FEN of a free-setup position the engine can't analyse

const fig = (san) => san.replace(/[KQRBN]/g, (c) => FIG[c]);
const cur = () => new Chess(hist[ply].fen);
let view = null; // play mode: index of an earlier position being looked at (null = live game)
let baseRot = 0; // quarter turns chosen with the 90° button
const shownIdx = () => (MODE === 'play' && view !== null ? view : ply);

// ---------- board ----------
const board = new Board($('#board'), {
  captured: 'chess',
  pieceUrl: (c) => `${BASE}pieces/${c}.svg`,
  canDrag: (sq) => {
    if (editing) return false;
    const g = cur();
    const p = g.get(sq);
    if (!p || p.color !== g.turn()) return false;
    if (MODE === 'play') return view === null && !playState.thinking && !playState.over && (playState.opp === 'human' || g.turn() === playState.color);
    return true;
  },
  targets: (sq) => {
    const ms = cur().moves({ square: sq, verbose: true });
    const t = ms.map((m) => m.to);
    if (V960) for (const m of ms) if (/[kq]/.test(m.flags)) { const d = castleKingTarget(m.from, m.to); if (d !== m.from && !t.includes(d)) t.push(d); }
    return t;
  },
  onMove: (from, to) => userMove(from, to),
});

function posMap(g) {
  const map = {};
  g.board().forEach((row) => row.forEach((p) => { if (p) map[p.square] = p.color + p.type; }));
  return map;
}

async function userMove(from, to) {
  const g = cur();
  const all = g.moves({ square: from, verbose: true });
  let legal = all.filter((m) => m.to === to);
  if (!legal.length && V960) legal = all.filter((m) => /[kq]/.test(m.flags) && castleKingTarget(m.from, m.to) === to);
  if (!legal.length) return;
  let promotion;
  if (legal[0].promotion) promotion = await askPromotion(g.turn());
  pushMove({ from, to: legal[0].to, promotion });
}

function pushMove(mv) {
  const g = cur();
  let m;
  try { m = g.move(mv); } catch { return false; }
  hist = hist.slice(0, ply + 1);
  const castle = /[kq]/.test(m.flags);
  const to = V960 && castle ? castleKingTarget(m.from, m.to) : m.to;
  hist.push({ fen: g.fen(), san: m.san, uci: m.from + m.to + (m.promotion || ''), from: m.from, to, cap: !!m.captured, mover: m.color });
  ply++;
  view = null;
  sound(g.isCheck() ? 'check' : m.captured ? 'capture' : 'move');
  refresh();
  if (MODE !== 'import') judgePly(ply);
  return true;
}

function askPromotion(color) {
  return new Promise((resolve) => {
    const dlg = $('#promoDialog');
    const box = $('.promo-choices', dlg);
    box.innerHTML = '';
    for (const p of ['q', 'r', 'b', 'n']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<img src="${BASE}pieces/${color}${p}.svg" alt="${p}">`;
      b.onclick = () => { dlg.close(); resolve(p); };
      box.appendChild(b);
    }
    dlg.onclose = () => resolve('q');
    dlg.showModal();
  });
}

// ---------- refresh ----------
function refresh(viewOnly) {
  const si = shownIdx();
  const g = new Chess(hist[si].fen);
  board.setPosition(editing ? editPos : posMap(g));
  decorate(si, g);
  board.setArrows([]);
  const fenInput = $('#fen');
  if (fenInput && document.activeElement !== fenInput) fenInput.value = hist[si].fen;
  $$('input[name=turn]').forEach((r) => { r.checked = r.value === g.turn(); });
  renderMoves();
  if (!viewOnly) updateGameStatus(g);
  showOpening();
  const note = $('#viewNote'); if (note) note.hidden = !(MODE === 'play' && view !== null);
  if (viewOnly) return;
  if (MODE === 'play') { playTurn(); return; }
  if (MODE === 'best') { clearBestCard(); runAnalysis(); return; }
  runAnalysis();
}

// last-move squares, check, move-quality badge and the one-line verdict under the board
function decorate(si, g) {
  const h = {};
  const last = hist[si];
  const mc = !editing && last.mc && badgesOn() ? last.mc : '';
  if (last.from && !editing) { h[last.from] = 'last'; h[last.to] = 'last' + (mc ? ' mc-' + mc : ''); }
  if (g.isCheck() && !editing) {
    const k = g.board().flat().find((p) => p && p.type === 'k' && p.color === g.turn());
    if (k) h[k.square] = (h[k.square] ? h[k.square] + ' ' : '') + 'check';
  }
  board.setHighlights(h);
  board.setBadge(mc ? { sq: last.to, html: icon(mc, 26) } : null);
  let jt = '';
  if (!editing) {
    if (last.mc) jt = judgeLine(last.mc, fig(last.san), last.bestSan ? fig(last.bestSan) : '');
    else if (si === 0 && hist.length < 2) jt = `<span class="muted">${MT.none}</span>`;
    else if (si > 0) jt = `<span class="muted">${MT.wait}</span>`;
  }
  showJudge(jt);
}

function updateGameStatus(g) {
  const el = $('#status');
  if (!el) return;
  let s = '';
  if (g.isCheckmate()) s = g.turn() === 'w' ? T.mate_black_wins : T.mate_white_wins;
  else if (g.isStalemate()) s = T.stalemate;
  else if (g.isThreefoldRepetition()) s = T.threefold;
  else if (g.isInsufficientMaterial()) s = T.insufficient;
  else if (g.isDraw()) s = T.draw;
  else s = g.turn() === 'w' ? T.white_to_move : T.black_to_move;
  el.textContent = s;
  if (g.isGameOver()) sound('end');
}

// ---------- move list ----------
function renderMoves() {
  const box = $('#moves');
  if (!box) return;
  if (hist.length < 2) { box.innerHTML = `<p class="muted">${T.no_moves}</p>`; mcUpdate(); return; }
  const startFen = hist[0].fen.split(' ');
  let num = parseInt(startFen[5], 10) || 1;
  let blackFirst = startFen[1] === 'b';
  let html = '';
  for (let i = 1; i < hist.length; i++) {
    const isWhite = blackFirst ? (i % 2 === 0) : (i % 2 === 1);
    if (isWhite || i === 1) html += `<span class="mnum">${num}.${!isWhite ? '..' : ''}</span>`;
    const mc = hist[i].mc;
    const cls = mc ? ' mc-mv mc-t-' + mc : '';
    html += `<button type="button" class="mv${i === shownIdx() ? ' on' : ''}${cls}" data-ply="${i}">${mc ? icon(mc, 15) : ''}${fig(hist[i].san)}</button>`;
    if (!isWhite) num++;
  }
  box.innerHTML = html;
  $$('.mv', box).forEach((b) => b.onclick = () => goTo(parseInt(b.dataset.ply, 10)));
  const on = $('.mv.on', box);
  if (on) scrollInBox(box, on);
  mcUpdate();
}

// Scroll only the move list itself, never the page: scrollIntoView() moved the whole page on phones.
function scrollInBox(box, el) {
  const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
  if (r.top < b.top) box.scrollTop -= b.top - r.top;
  else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
}

function goTo(i) {
  if (MODE === 'play') { // look through the game without changing it; the last position is the live game
    i = Math.max(0, Math.min(ply, i));
    view = i >= ply ? null : i;
    refresh(true);
    return;
  }
  ply = Math.max(0, Math.min(hist.length - 1, i));
  refresh();
}

// ---------- analysis ----------
const depthEl = $('#depthRange');
const multiEl = $('#multiPv');
const arrowsEl = $('#arrowsToggle');
if (depthEl) {
  depthEl.value = prefs.get('depth', MODE === 'best' ? 18 : 16);
  $('#depthVal').textContent = depthEl.value;
  depthEl.oninput = () => { $('#depthVal').textContent = depthEl.value; };
  depthEl.onchange = () => { prefs.set('depth', +depthEl.value); runAnalysis(); };
}
if (multiEl) { multiEl.value = prefs.get('multipv', 3); multiEl.onchange = () => { prefs.set('multipv', +multiEl.value); runAnalysis(); }; }
if (arrowsEl) { arrowsEl.checked = prefs.get('arrows', true); arrowsEl.onchange = () => { prefs.set('arrows', arrowsEl.checked); drawLineArrows(); }; }

function whiteScore(info, turn) {
  const s = turn === 'w' ? 1 : -1;
  return { cp: info.cp !== null ? info.cp * s : null, mate: info.mate !== null ? info.mate * s : null };
}

function fmtScore(sc) {
  if (sc.mate !== null) return (sc.mate > 0 ? '+' : '−') + 'M' + Math.abs(sc.mate);
  const v = sc.cp / 100;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2);
}

function setEvalBar(sc) {
  const bar = $('#evalbar');
  if (!bar) return;
  let pct;
  if (!sc) pct = 50;
  else if (sc.mate !== null) pct = sc.mate > 0 ? 100 : 0;
  else pct = 50 + 50 * (2 / (1 + Math.exp(-0.004 * sc.cp)) - 1);
  $('.evalfill', bar).style.height = pct + '%';
  $('.evaltext', bar).textContent = sc ? fmtScore(sc).replace('+', '') : '0.0';
  bar.classList.toggle('black-better', pct < 50);
}

function pvToSan(fen, uciList, max = 10) {
  const g = new Chess(fen);
  const out = [];
  for (const u of uciList.slice(0, max)) {
    try { const m = g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); out.push(m.san); } catch { break; }
  }
  return out;
}

function runAnalysis() {
  if (editing || reviewing) return;
  const g = cur();
  const fen = hist[ply].fen;
  const token = ++analysisToken;
  lastLines = [];
  const linesBox = $('#lines');
  if (g.isGameOver()) {
    engine.stop();
    setEvalBar(g.isCheckmate() ? { cp: null, mate: g.turn() === 'w' ? -0 : 0 } : { cp: 0, mate: null });
    if (g.isCheckmate()) setEvalBar({ cp: g.turn() === 'w' ? -10000 : 10000, mate: null });
    if (linesBox) linesBox.innerHTML = `<p class="muted">${$('#status')?.textContent || ''}</p>`;
    const sb = $('#stripBest'); if (sb) sb.textContent = '—';
    const why = $('#stripWhy'); if (why) why.hidden = true;
    return;
  }
  if (linesBox) linesBox.innerHTML = `<p class="muted">${T.thinking}</p>`;
  hideWhy();
  const depth = depthEl ? +depthEl.value : 16;
  const multipv = MODE === 'best' ? 1 : (multiEl ? +multiEl.value : 1);
  let lastPaint = 0;
  engine.analyse(fen, {
    depth, multipv,
    onInfo: (info, all) => {
      if (token !== analysisToken) return;
      const now = performance.now();
      if (now - lastPaint < 120 && info.depth < depth) return;
      lastPaint = now;
      paintLines(fen, g.turn(), Object.values(all).sort((a, b) => a.multipv - b.multipv), info.depth);
    },
  }).then((res) => {
    if (!res || token !== analysisToken) return;
    paintLines(fen, g.turn(), res.lines, depth, true);
    if (MODE === 'best') fillBestCard(fen, g.turn(), res.lines[0]);
  });
}

function paintLines(fen, turn, lines, depth, done) {
  lastLines = lines.map((l) => ({ ...l, sc: whiteScore(l, turn), san: pvToSan(fen, l.pv) }));
  if (!lastLines.length) return;
  const sb = $('#stripBest');
  if (sb && lastLines[0].san[0]) sb.innerHTML = `${fig(lastLines[0].san[0])} <span class="score">${fmtScore(lastLines[0].sc)}</span>`;
  if (done) showWhy(fen, lastLines[0]);
  setEvalBar(lastLines[0].sc);
  const dEl = $('#engineDepth');
  if (dEl) dEl.textContent = depth;
  const best = $('#bestMove');
  if (best && lastLines[0].san[0]) best.innerHTML = `<b>${fig(lastLines[0].san[0])}</b> <span class="score">${fmtScore(lastLines[0].sc)}</span>`;
  const box = $('#lines');
  if (box) {
    box.innerHTML = lastLines.map((l, i) => `
      <button type="button" class="line" data-i="${i}">
        <span class="score ${l.sc.mate !== null ? (l.sc.mate > 0 ? 'w' : 'b') : (l.sc.cp >= 0 ? 'w' : 'b')}">${fmtScore(l.sc)}</span>
        <span class="pv">${l.san.map((s, j) => j === 0 ? `<b>${fig(s)}</b>` : fig(s)).join(' ')}</span>
      </button>`).join('');
    $$('.line', box).forEach((b) => b.onclick = () => {
      const l = lastLines[+b.dataset.i];
      if (l && l.pv[0]) pushMove({ from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4), promotion: l.pv[0][4] });
    });
  }
  drawLineArrows();
}

function drawLineArrows() {
  if (arrowsEl && !arrowsEl.checked) { board.setArrows([]); return; }
  const colors = ['var(--arrow-best)', 'var(--arrow-2)', 'var(--arrow-3)'];
  const arrows = [];
  lastLines.slice().reverse().forEach((l) => {
    const i = lastLines.indexOf(l);
    if (l.pv[0]) arrows.push({ from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4), color: colors[i], width: i === 0 ? 17 : 11, opacity: i === 0 ? 0.9 : 0.7 });
  });
  board.setArrows(arrows);
}

// ---------- best move page ----------
function clearBestCard() {
  const c = $('#bestCard');
  if (!c) return;
  c.classList.add('pending');
  $('#bestSan').textContent = '…';
  $('#bestEval').textContent = '';
  $('#bestLine').textContent = T.thinking;
  $('#bestWhy').textContent = '';
}
function fillBestCard(fen, turn, line) {
  const c = $('#bestCard');
  if (!c || !line) return;
  const sc = whiteScore(line, turn);
  const san = pvToSan(fen, line.pv);
  c.classList.remove('pending');
  $('#bestSan').textContent = fig(san[0] || '—');
  $('#bestEval').textContent = fmtScore(sc);
  $('#bestLine').textContent = san.slice(0, 8).map(fig).join(' ');
  $('#bestWhy').textContent = explainMove(fen, line.pv[0], sc).join(' ');
}

// ---------- coach: explanations in plain words ----------
const PNAME = () => ({ p: T.p_pawn, n: T.p_knight, b: T.p_bishop, r: T.p_rook, q: T.p_queen, k: T.p_king });

function evalWords(sc) {
  if (sc.mate !== null) return (sc.mate > 0 ? T.ev_mate_white : T.ev_mate_black).replace('{n}', Math.abs(sc.mate));
  const v = sc.cp / 100, a = Math.abs(v);
  const side = v > 0 ? T.side_white : T.side_black;
  if (a < 0.3) return T.ev_equal;
  if (a < 1) return T.ev_slight.replace('{side}', side);
  if (a < 2.5) return T.ev_clear.replace('{side}', side);
  return T.ev_winning.replace('{side}', side);
}

function explainMove(fen, uci, sc) {
  if (!uci) return [];
  const names = PNAME();
  const g = new Chess(fen);
  let m;
  try { m = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return []; }
  const out = [];
  out.push(T.ex_move.replace('{san}', fig(m.san)).replace('{piece}', names[m.piece]));
  if (g.isCheckmate()) { out.push(T.ex_mate); return out; }
  if (m.isKingsideCastle() || m.isQueensideCastle()) out.push(T.ex_castle);
  if (m.captured) out.push(T.ex_capture.replace('{p}', names[m.captured]));
  if (m.promotion) out.push(T.ex_promo.replace('{p}', names[m.promotion]));
  if (g.isCheck()) out.push(T.ex_check);
  // what does the moved piece attack now?
  const targets = [];
  for (const row of g.board()) for (const p of row) {
    if (p && p.color !== m.color && p.type !== 'p' && VALUE[p.type] >= VALUE[m.piece] - 0 && g.attackers(p.square, m.color).includes(m.to)) targets.push(p);
  }
  const bigTargets = targets.filter((p) => p.type === 'k' || VALUE[p.type] >= 3);
  if (bigTargets.length >= 2) out.push(T.ex_fork.replace('{list}', bigTargets.map((p) => names[p.type]).join(', ')));
  else if (bigTargets.length === 1 && bigTargets[0].type !== 'k') out.push(T.ex_attack.replace('{p}', names[bigTargets[0].type]));
  const before = new Chess(fen);
  const moveNo = parseInt(fen.split(' ')[5], 10);
  if (moveNo <= 12 && ['n', 'b'].includes(m.piece) && (m.from[1] === '1' || m.from[1] === '8')) out.push(T.ex_develop);
  if (['d4', 'e4', 'd5', 'e5'].includes(m.to) && m.piece === 'p') out.push(T.ex_center);
  // sacrifice: piece lands on attacked, undefended square
  const attacked = g.attackers(m.to, m.color === 'w' ? 'b' : 'w').length > 0;
  const defended = g.attackers(m.to, m.color).length > 0;
  if (attacked && !defended && VALUE[m.piece] >= 3 && !g.isCheck()) out.push(T.ex_sac);
  if (before.isCheck()) out.push(T.ex_escape);
  out.push(evalWords(sc) + '.');
  return out;
}

function hangingPieces(fen) {
  const g = new Chess(fen);
  const me = g.turn(), opp = me === 'w' ? 'b' : 'w';
  const res = [];
  for (const row of g.board()) for (const p of row) {
    if (!p || p.color !== me || p.type === 'k') continue;
    const att = g.attackers(p.square, opp);
    if (!att.length) continue;
    const def = g.attackers(p.square, me).length;
    const cheapest = Math.min(...att.map((s) => VALUE[g.get(s).type] || 0));
    if (!def || cheapest < VALUE[p.type]) res.push(p);
  }
  return res;
}

async function explainThreats() {
  const out = $('#coachOut');
  const fen = hist[ply].fen;
  const g = new Chess(fen);
  const names = PNAME();
  const lines = [];
  if (g.isGameOver()) { out.textContent = $('#status').textContent; return; }
  if (g.isCheck()) lines.push(T.th_in_check);
  const hang = hangingPieces(fen);
  if (hang.length) lines.push(T.th_hanging.replace('{list}', hang.map((p) => `${names[p.type]} ${p.square}`).join(', ')));
  if (!g.isCheck()) {
    out.innerHTML = `<p class="muted">${T.thinking}</p>`;
    const parts = fen.split(' ');
    parts[1] = parts[1] === 'w' ? 'b' : 'w';
    parts[3] = '-';
    const nullFen = parts.join(' ');
    let ok = true;
    try { new Chess(nullFen); } catch { ok = false; }
    if (ok) {
      const res = await engine.analyse(nullFen, { depth: 12, multipv: 1 });
      if (res && res.lines[0]) {
        const l = res.lines[0];
        const san = pvToSan(nullFen, l.pv, 3);
        const ng = new Chess(nullFen);
        let mv = null;
        try { mv = ng.move(san[0]); } catch { /* ignore */ }
        if (l.mate !== null && l.mate > 0) lines.push(T.th_mate.replace('{san}', fig(san[0])).replace('{n}', l.mate));
        else if (mv && (mv.captured || ng.isCheck() || (l.cp !== null && l.cp > 150))) {
          let txt = T.th_threat.replace('{san}', fig(san[0]));
          if (mv.captured) txt += ' ' + T.th_wins.replace('{p}', names[mv.captured]);
          lines.push(txt);
        }
        runAnalysis();
      }
    }
  }
  if (!lines.length) lines.push(T.th_none);
  out.innerHTML = lines.map((l) => `<p>${l}</p>`).join('');
}

const explainBtn = $('#coachExplain');
if (explainBtn) explainBtn.onclick = () => {
  const out = $('#coachOut');
  if (!lastLines.length || !lastLines[0].pv[0]) { out.innerHTML = `<p class="muted">${T.wait_engine}</p>`; return; }
  const l = lastLines[0];
  out.innerHTML = explainMove(hist[ply].fen, l.pv[0], l.sc).map((s) => `<p>${s}</p>`).join('');
};
const threatBtn = $('#coachThreats');
if (threatBtn) threatBtn.onclick = () => explainThreats();

// ---------- one-line reason under the board ----------
function showWhy(fen, line) {
  const box = $('#stripWhy');
  if (!box) return;
  const parts = line && line.pv[0] ? explainMove(fen, line.pv[0], line.sc).slice(1) : [];
  box.hidden = !parts.length;
  box.classList.remove('pending');
  // keep it short: up to two reasons plus the overall assessment
  const reasons = parts.slice(0, -1).slice(0, 2);
  $('#stripWhyText').textContent = [...reasons, parts[parts.length - 1]].filter(Boolean).join(' ');
}
// While the engine thinks, keep the line in place (dimmed) instead of hiding it,
// so the buttons under the board do not jump up and down on every move.
function hideWhy() {
  const b = $('#stripWhy');
  if (!b || b.hidden) return;
  b.classList.add('pending');
  $('#stripWhyText').textContent = T.thinking;
}

// ---------- judging the player's own move ----------
function showJudge(text) {
  const el = $('#stripJudge');
  if (!el) return;
  el.hidden = !text;
  el.innerHTML = text || '';
}
// ---------- move quality: Brilliant, Great, Best ... Blunder ----------
const judge = new ChessJudge({ Game: Chess, chess960: V960, book: V960 ? null : () => loadOpenings().then(() => openings) });
let mcPanel = null;
function mcSides() {
  if (MODE === 'play' && playState.opp === 'cpu') return playState.color === 'w' ? [MT.you, MT.cpu] : [MT.cpu, MT.you];
  return [MT.white, MT.black];
}
function mcSetup() {
  const aside = $('aside.panel');
  if (!aside) return;
  let before = null;
  if (MODE === 'import') before = $('#reviewArea')?.nextElementSibling || null;
  else { const ms = $('#moves')?.closest('section'); if (ms && ms.parentNode === aside) before = ms; }
  mcPanel = mountPanel({ host: aside, before, sides: mcSides(), onToggle: () => decorate(shownIdx(), new Chess(hist[shownIdx()].fen)) });
  mcUpdate();
}
function mcUpdate() {
  if (!mcPanel) return;
  mcPanel.setSides(mcSides());
  const moves = [];
  let waiting = false;
  for (let i = 1; i < hist.length; i++) {
    moves.push({ side: hist[i].mover === 'b' ? 1 : 0, mc: hist[i].mc, acc: hist[i].acc });
    if (hist[i].mcBusy) waiting = true;
  }
  mcPanel.update(moves, waiting);
}
async function judgePly(i) {
  const h = hist[i], prev = hist[i - 1];
  if (!h || !prev || !h.uci || h.mc || h.mcBusy) return;
  h.mcBusy = true;
  mcUpdate();
  let r = null;
  try { r = await judge.judge({ fenBefore: prev.fen, uci: h.uci, ply: i, kto: h.to, prev: i > 1 ? { to: prev.to, captured: prev.cap } : null }); } catch { r = null; }
  h.mcBusy = false;
  if (r) Object.assign(h, { mc: r.cls, acc: r.acc, ep: r.epAfter, bestSan: r.bestSan });
  if (!hist.includes(h)) return;
  renderMoves();
  mcUpdate();
  if (hist.indexOf(h) === shownIdx() && !editing) decorate(shownIdx(), new Chess(hist[shownIdx()].fen));
}
function judgeAll() { for (let i = 1; i < hist.length; i++) judgePly(i); }

// ---------- opening names (Lichess chess-openings, CC0) ----------
let openings = null, openingsLoading = null;
function loadOpenings() {
  if (!openingsLoading) openingsLoading = fetch(BASE + (['ru', 'es', 'fr', 'de', 'pt', 'it', 'pl'].includes(document.documentElement.lang) ? 'openings-' + document.documentElement.lang + '.json' : 'openings.json')).then((r) => r.json()).then((d) => { openings = d; }).catch(() => { openings = {}; });
  return openingsLoading;
}
function translateOpening(name) {
  const OPN = window.OPN || {};
  const [family, ...rest] = name.split(': ');
  const tr = OPN[family];
  if (!tr) return name;
  return rest.length ? `${tr} · ${rest.join(': ')}` : tr;
}
async function showOpening() {
  const box = $('#opening');
  if (!box) return;
  if (!openings) await loadOpenings();
  let found = null;
  for (let i = ply; i >= 0 && !found; i--) {
    const key = hist[i].fen.split(' ').slice(0, 4).join(' ');
    if (openings[key]) found = openings[key];
  }
  box.hidden = !found;
  if (found) $('#openingName').textContent = `${found[0]} ${translateOpening(found[1])}`;
}

// ---------- share a position ----------
async function sharePosition(param, value) {
  const url = location.origin + location.pathname + '?' + param + '=' + encodeURIComponent(value);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ url, title: document.title }); return; } catch { /* fall back to copying */ }
  }
  try { await navigator.clipboard.writeText(url); toast(T.link_copied, 3500); }
  catch { prompt('', url); }
}

// ---------- toolbar ----------
function act(name) {
  switch (name) {
    case 'flip': board.flip(); drawLineArrows(); break;
    case 'rot90': rotate90(); break;
    case 'undo':
      if (MODE === 'play') { playUndo(); break; }
      goTo(ply - 1); break;
    case 'redo': case 'next': goTo(shownIdx() + 1); break;
    case 'prev': goTo(shownIdx() - 1); break;
    case 'first': goTo(0); break;
    case 'last': goTo(MODE === 'play' ? ply : hist.length - 1); break;
    case 'start': loadFen(START); break;
    case 'clear': startEditor(true); break;
    case 'edit': startEditor(false); break;
    case 'copyfen': copyText(hist[ply].fen); break;
    case 'copypgn': copyText(toPgn()); break;
    case 'pgn': $('#pgnDialog').showModal(); break;
    case 'share': sharePosition('fen', hist[ply].fen); break;
    default:
  }
}
$$('[data-act]').forEach((b) => b.addEventListener('click', () => act(b.dataset.act)));
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select, dialog')) return;
  if (e.key === 'ArrowLeft') goTo(shownIdx() - 1);
  else if (e.key === 'ArrowRight') goTo(shownIdx() + 1);
  else if (e.key === 'f') act('flip');
});

function toPgn() {
  const g = new Chess(hist[0].fen);
  for (let i = 1; i < hist.length; i++) g.move(hist[i].san);
  if (V960) { g.setHeader('Variant', 'Chess960'); g.setHeader('SetUp', '1'); g.setHeader('FEN', hist[0].fen); }
  return g.pgn();
}

export function loadFen(fen) {
  try { new Chess(fen); } catch { toast(T.bad_fen); return false; }
  hist = [{ fen }];
  ply = 0;
  hideFreeNote();
  if (editing) stopEditor(false);
  refresh();
  return true;
}

function loadPgn(text) {
  const g = new Chess();
  try { g.loadPgn(text.trim()); } catch { toast(T.bad_pgn); return false; }
  const moves = g.history({ verbose: true });
  const head = g.getHeaders();
  const start = head.FEN || START;
  hist = [{ fen: start }];
  for (const m of moves) hist.push({ fen: m.after, san: m.san, uci: m.from + m.to + (m.promotion || ''), from: m.from, to: m.to, cap: !!m.captured, mover: m.color });
  ply = hist.length - 1;
  if (MODE === 'import') { ply = 0; showGameHeader(head); }
  refresh();
  if (MODE !== 'import') judgeAll(); else mcUpdate();
  return true;
}

const fenBtn = $('#fenLoad');
if (fenBtn) fenBtn.onclick = () => loadFen($('#fen').value.replace(/\s+/g, ' ').trim());
const fenInput = $('#fen');
if (fenInput) fenInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); loadFen(fenInput.value.replace(/\s+/g, ' ').trim()); } });
const pgnApply = $('#pgnApply');
if (pgnApply) pgnApply.onclick = () => { if (loadPgn($('#pgnText').value)) $('#pgnDialog').close(); };

$$('input[name=turn]').forEach((r) => r.addEventListener('change', () => {
  if (editing) { editTurn = r.value; return; }
  const parts = hist[ply].fen.split(' ');
  parts[1] = r.value; parts[3] = '-';
  const f = parts.join(' ');
  try { new Chess(f); loadFen(f); } catch { toast(T.bad_turn); refresh(); }
}));

document.addEventListener('paste', (e) => {
  if (e.target.closest('input, textarea')) return;
  const text = (e.clipboardData || window.clipboardData).getData('text').trim();
  if (!text) return;
  if (/^[1-8pnbrqkPNBRQK/]+\s+[wb]\b/.test(text)) loadFen(text);
  else if (/\d\.\s*\S/.test(text)) loadPgn(text);
});

// ---------- board editor ----------
let editing = false, editPos = {}, editTool = 'wp', editTurn = 'w';
function startEditor(clear) {
  if (MODE === 'play') return;
  hideFreeNote();
  engine.stop();
  analysisToken++;
  editing = true;
  const fromFree = !clear && freeFen;
  editPos = clear ? {} : fromFree ? editPos : posMap(cur());
  editTurn = fromFree ? freeFen.split(' ')[1] : cur().turn();
  document.body.classList.add('editing');
  const panel = $('#editorPanel');
  if (panel) panel.hidden = false;
  board.opts.onSquare = (sq, phase) => {
    if (editTool === 'x') delete editPos[sq];
    else if (phase === 'down' && editPos[sq] === editTool) delete editPos[sq];
    else editPos[sq] = editTool;
    if (editTool[1] === 'k' && !freeSetup()) for (const [s, c] of Object.entries(editPos)) if (c === editTool && s !== sq) delete editPos[s];
    board.setPosition(editPos);
    syncCastling();
  };
  board.setArrows([]);
  board.setHighlights({});
  board.setPosition(editPos);
  const rights = clear ? '' : (fromFree ? freeFen : hist[ply].fen).split(' ')[2];
  freeFen = null;
  ['K', 'Q', 'k', 'q'].forEach((k) => { const el = $('#c' + k); if (el) el.checked = rights.includes(k); });
  $$('input[name=turn]').forEach((r) => { r.checked = r.value === editTurn; });
  syncCastling();
  setEvalBar(null);
}
function syncCastling() {
  const can = { K: editPos.e1 === 'wk' && editPos.h1 === 'wr', Q: editPos.e1 === 'wk' && editPos.a1 === 'wr', k: editPos.e8 === 'bk' && editPos.h8 === 'br', q: editPos.e8 === 'bk' && editPos.a8 === 'br' };
  for (const [k, ok] of Object.entries(can)) {
    const el = $('#c' + k);
    if (!el) continue;
    el.disabled = !ok;
    if (!ok) el.checked = false;
  }
}
function editorFen() {
  let rows = [];
  for (let r = 8; r >= 1; r--) {
    let row = '', empty = 0;
    for (const f of 'abcdefgh') {
      const c = editPos[f + r];
      if (!c) { empty++; continue; }
      if (empty) { row += empty; empty = 0; }
      row += c[0] === 'w' ? c[1].toUpperCase() : c[1];
    }
    if (empty) row += empty;
    rows.push(row);
  }
  let castle = ['K', 'Q', 'k', 'q'].filter((k) => $('#c' + k)?.checked).join('') || '-';
  return `${rows.join('/')} ${editTurn} ${castle} - 0 1`;
}
// Free setup: any position at all (10 knights, no king, pawns on the edge...).
// Strict setup (default): only positions that can happen in a real game.
const freeBox = $('#edFree');
const freeSetup = () => !!(freeBox && freeBox.checked);
if (freeBox) { freeBox.checked = prefs.get('freeSetup', false); freeBox.onchange = () => prefs.set('freeSetup', freeBox.checked); }

function countPieces(pos) {
  const n = {};
  for (const c of Object.values(pos)) n[c] = (n[c] || 0) + 1;
  return (c) => n[c] || 0;
}
// Material that a real game can reach: at most 8 pawns, extra pieces only from promoted pawns.
function realisticMaterial(pos) {
  const n = countPieces(pos);
  for (const s of ['w', 'b']) {
    const pawns = n(s + 'p');
    const extra = Math.max(0, n(s + 'q') - 1) + Math.max(0, n(s + 'r') - 2) + Math.max(0, n(s + 'b') - 2) + Math.max(0, n(s + 'n') - 2);
    if (pawns > 8 || extra > 8 - pawns) return false;
  }
  return true;
}
// Why the engine can't look at this position (or '' if it can).
function engineProblem(pos, fen, turn) {
  const n = countPieces(pos);
  if (n('wk') !== 1 || n('bk') !== 1) return T.free_r_kings;
  if (Object.entries(pos).some(([sq, c]) => c[1] === 'p' && (sq[1] === '1' || sq[1] === '8'))) return T.free_r_pawns;
  // Stockfish crashes beyond these numbers: 16 pieces and 8 pawns per side, 10 of one kind
  for (const s of ['w', 'b']) {
    const kinds = ['p', 'n', 'b', 'r', 'q', 'k'].map((k) => n(s + k));
    if (kinds[0] > 8 || kinds.reduce((a, x) => a + x, 0) > 16 || Math.max(...kinds) > 10) return T.free_r_many;
  }
  let test;
  try { test = new Chess(fen); } catch { return T.free_r_other; }
  const opp = turn === 'w' ? 'b' : 'w';
  const oppKing = Object.entries(pos).find(([, c]) => c === opp + 'k')[0];
  if (test.attackers(oppKing, turn).length) return T.free_r_check;
  return '';
}
function closeEditorUi() {
  board.opts.onSquare = null;
  document.body.classList.remove('editing');
  const p = $('#editorPanel');
  if (p) p.hidden = true;
}
function showFreeNote(reason) {
  const box = $('#freeNote');
  if (!box) return;
  box.hidden = false;
  lastLines = [];
  $('#freeReason').textContent = T.free_no_engine.replace('{reason}', reason);
  setEvalBar(null);
  const sb = $('#stripBest'); if (sb) sb.textContent = '—';
  const bm = $('#bestMove'); if (bm) bm.textContent = '—';
  const lines = $('#lines'); if (lines) lines.innerHTML = `<p class="muted">${T.free_title}</p>`;
}
function hideFreeNote() { const box = $('#freeNote'); if (box) box.hidden = true; }

function stopEditor(apply) {
  hideFreeNote();
  if (apply) {
    const fen = editorFen();
    const free = freeSetup();
    const n = countPieces(editPos);
    if (!free) {
      if (n('wk') !== 1 || n('bk') !== 1) { toast(T.need_kings); return; }
      if (!realisticMaterial(editPos)) { toast(T.bad_material, 6000); return; }
    }
    const problem = engineProblem(editPos, fen, editTurn);
    if (problem) {
      if (!free) { toast(problem === T.free_r_check ? T.bad_check : T.bad_position); return; }
      // free setup: show the position as it is; the engine can't analyse it
      closeEditorUi();
      board.setArrows([]); board.setHighlights({}); board.setPosition(editPos);
      freeFen = fen;
      showFreeNote(problem);
      return;
    }
    freeFen = null;
    editing = false;
    closeEditorUi();
    hist = [{ fen }]; ply = 0;
    refresh();
    return;
  }
  freeFen = null;
  editing = false;
  closeEditorUi();
}
const freeEdit = $('#freeEdit'); if (freeEdit) freeEdit.onclick = () => startEditor(false);
const freeCopy = $('#freeCopy'); if (freeCopy) freeCopy.onclick = () => { if (freeFen) copyText(freeFen); };
$$('.spare').forEach((b) => b.addEventListener('click', () => {
  editTool = b.dataset.p;
  $$('.spare').forEach((x) => x.classList.toggle('on', x === b));
}));
const edDone = $('#edDone'); if (edDone) edDone.onclick = () => stopEditor(true);
const edCancel = $('#edCancel'); if (edCancel) edCancel.onclick = () => { stopEditor(false); refresh(); };
const edStart = $('#edStart'); if (edStart) edStart.onclick = () => { editPos = posMap(new Chess()); board.setPosition(editPos); syncCastling(); ['K', 'Q', 'k', 'q'].forEach((k) => { const el = $('#c' + k); if (el) el.checked = true; }); };
const edClear = $('#edClear'); if (edClear) edClear.onclick = () => { editPos = {}; board.setPosition(editPos); syncCastling(); };

// ---------- play vs computer ----------
const LEVELS = [
  { skill: 0, depth: 1, movetime: 60 },
  { skill: 4, depth: 4, movetime: 150 },
  { skill: 9, depth: 8, movetime: 300 },
  { skill: 15, depth: 12, movetime: 700 },
  { skill: 20, depth: 18, movetime: 1500 },
];
function setPlayStatus(txt) { const el = $('#playStatus'); if (el) el.textContent = txt; }

async function playTurn() {
  const g = cur();
  playState.over = g.isGameOver();
  if (playState.over) { setPlayStatus($('#status').textContent); setEvalBar(null); return; }
  if (playState.opp === 'human') { // two players on one device: no engine, the board turns to the side to move
    setPlayStatus(g.turn() === 'w' ? T.white_to_move : T.black_to_move);
    const st = $('#status'); if (st) st.textContent = '';
    if (playState.flip) flipSoon(g.turn());
    return;
  }
  if (g.turn() === playState.color) { setPlayStatus(T.your_move); return; }
  playState.thinking = true;
  setPlayStatus(T.computer_thinking);
  const lv = LEVELS[playState.level - 1];
  const fen = hist[ply].fen;
  const token = ++analysisToken;
  const res = await engine.analyse(fen, { depth: lv.depth, movetime: lv.movetime, skill: lv.skill, multipv: 1 });
  if (!res || token !== analysisToken || hist[ply].fen !== fen) return;
  playState.thinking = false;
  const u = res.bestmove;
  if (u && u !== '(none)') {
    await new Promise((r) => setTimeout(r, 200));
    pushMove({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  }
}
let flipTimer = null;
// What the board should look like when it is `turn`'s move and the automatic turn is on.
// Board upright (no quarter turn): the phone is passed between players, so the board flips with pieces upright.
// Board turned by hand: the phone lies on the table between the players, so the whole board turns 180° to the mover.
function viewFor(turn) {
  if (!(MODE === 'play' && playState.opp === 'human' && playState.flip)) return null;
  if (baseRot === 0) return { orient: turn === 'w' ? 'white' : 'black', rot: 0 };
  return { orient: 'white', rot: (baseRot + (turn === 'w' ? 0 : 180)) % 360 };
}
function applyView(v) {
  if (!v) return;
  if (board.opts.orientation !== v.orient) board.setOrientation(v.orient);
  if ((board.rot || 0) !== v.rot) board.setRotation(v.rot);
}
function flipSoon(turn) {
  clearTimeout(flipTimer);
  const v = viewFor(turn);
  if (!v || (board.opts.orientation === v.orient && (board.rot || 0) === v.rot)) return;
  const at = ply;
  // a short pause, so the player sees the move land before the board turns
  flipTimer = setTimeout(() => { if (ply === at && view === null) applyView(viewFor(turn)); }, hist.length > 1 ? 450 : 0);
}
function rotate90() {
  baseRot = (baseRot + 90) % 360;
  const v = viewFor(cur().turn());
  if (v) applyView(v); else board.setRotation(baseRot);
  drawLineArrows();
}
function newGame() {
  analysisToken++;
  engine.stop();
  clearTimeout(flipTimer);
  const c = prefs.get('playColor', 'w');
  playState.color = playState.opp === 'human' ? 'w' : c === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : c;
  playState.thinking = false;
  board.setOrientation(playState.color === 'w' ? 'white' : 'black');
  if (V960) { START = pos960(prefs.get('n960fix', false) ? prefs.get('n960', 518) : random960()); show960(); }
  hist = [{ fen: START }]; ply = 0; view = null;
  refresh();
}
// ---------- Fischer random chess: which of the 960 start positions ----------
let n960 = prefs.get('n960', 518);
function pos960(n) {
  n960 = ((n | 0) % 960 + 960) % 960;
  prefs.set('n960', n960);
  return new Chess960(startFen960(n960)).fen();
}
function show960() {
  const el = $('#n960'); if (el) el.textContent = n960;
  const r = $('#r960');
  if (r) r.innerHTML = START.split('/')[7].split(' ')[0].replace(/[KQRBN]/g, (c) => `<img src="${BASE}pieces/w${c.toLowerCase()}.svg" alt="${c}">`);
}
if (V960) {
  const set = $('#set960'), inp = $('#n960in'), rnd = $('#new960'), std = $('#std960');
  if (rnd) rnd.onclick = () => { prefs.set('n960fix', false); newGame(); };
  if (std) std.onclick = () => { prefs.set('n960fix', true); prefs.set('n960', 518); newGame(); };
  const apply = () => {
    const v = parseInt(inp.value, 10);
    if (!(v >= 0 && v <= 959)) { toast(T.bad_960 || '0–959'); return; }
    prefs.set('n960fix', true); prefs.set('n960', v); inp.value = ''; newGame();
  };
  if (set) set.onclick = apply;
  if (inp) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
  const q = parseInt(new URLSearchParams(location.search).get('n'), 10);
  if (q >= 0 && q <= 959) { prefs.set('n960fix', true); prefs.set('n960', q); }
}
function playUndo() {
  if (V960 && ply === 0) return;
  view = null;
  analysisToken++;
  engine.stop();
  playState.thinking = false;
  let back = playState.opp === 'human' ? 1 : cur().turn() === playState.color ? 2 : 1;
  ply = Math.max(0, ply - back);
  hist = hist.slice(0, ply + 1);
  refresh();
}
if (MODE === 'play') {
  playState.level = prefs.get('playLevel', 3);
  $$('[data-level]').forEach((b) => {
    b.classList.toggle('on', +b.dataset.level === playState.level);
    b.onclick = () => { playState.level = +b.dataset.level; prefs.set('playLevel', playState.level); $$('[data-level]').forEach((x) => x.classList.toggle('on', x === b)); };
  });
  $$('[data-color]').forEach((b) => {
    b.classList.toggle('on', b.dataset.color === prefs.get('playColor', 'w'));
    b.onclick = () => { prefs.set('playColor', b.dataset.color); $$('[data-color]').forEach((x) => x.classList.toggle('on', x === b)); newGame(); };
  });
  $('#newGame').onclick = newGame;
  var oppApply = oppSwitch(playState.opp, (v) => { playState.opp = v; newGame(); });
  const autoBtn = $('#autoTurn');
  const showAuto = () => { if (autoBtn) autoBtn.setAttribute('aria-pressed', playState.flip ? 'true' : 'false'); };
  if (autoBtn) {
    showAuto();
    autoBtn.onclick = () => { playState.flip = !playState.flip; prefs.set('autoFlip', playState.flip); showAuto(); if (playState.flip) applyView(viewFor(cur().turn())); };
  }
  $('#hintBtn').onclick = async () => {
    if (playState.thinking || playState.over) return;
    if (view !== null) goTo(ply);
    const fen = hist[ply].fen;
    const res = await engine.analyse(fen, { depth: 14, multipv: 1 });
    if (res && res.bestmove && hist[ply].fen === fen) board.setArrows([{ from: res.bestmove.slice(0, 2), to: res.bestmove.slice(2, 4), color: 'var(--arrow-best)' }]);
  };
}

// ---------- import & review ----------
function showGameHeader(h) {
  const el = $('#gameHead');
  if (!el) return;
  el.hidden = false;
  const ok = (v) => v && !/^\?+[?.]*$/.test(v);
  const names = ok(h.White) || ok(h.Black) ? `${ok(h.White) ? h.White : '?'} – ${ok(h.Black) ? h.Black : '?'}` : '';
  el.textContent = [names, ok(h.Result) && h.Result !== '*' ? h.Result : '', ok(h.Date) ? '(' + h.Date + ')' : ''].filter(Boolean).join('  ');
  el.hidden = !el.textContent;
  for (let i = 1; i < hist.length; i++) { delete hist[i].mc; delete hist[i].acc; delete hist[i].ep; }
  const rb = $('#reviewBtn'); if (rb) rb.hidden = false;
  $('#reviewOut') && ($('#reviewOut').innerHTML = '');
}

async function fetchGames() {
  const src = $('input[name=src]:checked').value;
  const user = $('#username').value.trim();
  const list = $('#gamesList');
  if (!user) { toast(T.need_user); return; }
  list.innerHTML = `<p class="muted">${T.loading}</p>`;
  let games = [];
  try {
    if (src === 'lichess') {
      const r = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=12&pgnInJson=true&opening=true`, { headers: { Accept: 'application/x-ndjson' } });
      if (!r.ok) throw new Error(r.status);
      const txt = await r.text();
      games = txt.split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((g) => ({
        white: g.players.white.user?.name || 'AI', black: g.players.black.user?.name || 'AI',
        result: g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : '½-½',
        date: new Date(g.createdAt).toLocaleDateString(), speed: g.speed, pgn: g.pgn,
      }));
    } else {
      const r = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}/games/archives`);
      if (!r.ok) throw new Error(r.status);
      const arch = (await r.json()).archives || [];
      for (let i = arch.length - 1; i >= 0 && games.length < 12; i--) {
        const m = await (await fetch(arch[i])).json();
        const gs = (m.games || []).filter((g) => g.rules === 'chess').reverse();
        for (const g of gs) {
          if (games.length >= 12) break;
          const res = g.white.result === 'win' ? '1-0' : g.black.result === 'win' ? '0-1' : '½-½';
          games.push({ white: g.white.username, black: g.black.username, result: res, date: new Date(g.end_time * 1000).toLocaleDateString(), speed: g.time_class, pgn: g.pgn });
        }
      }
    }
  } catch {
    list.innerHTML = `<p class="err">${T.fetch_failed}</p>`;
    return;
  }
  if (!games.length) { list.innerHTML = `<p class="muted">${T.no_games}</p>`; return; }
  list.innerHTML = games.map((g, i) => `<button type="button" class="game" data-i="${i}"><span>${g.white} – ${g.black}</span><span class="res">${g.result}</span><span class="muted">${g.date} · ${g.speed || ''}</span></button>`).join('');
  $$('.game', list).forEach((b) => b.onclick = () => {
    $$('.game', list).forEach((x) => x.classList.toggle('on', x === b));
    loadPgn(games[+b.dataset.i].pgn);
    $('#reviewArea')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

async function reviewGame() {
  if (hist.length < 2) return;
  reviewing = true;
  analysisToken++;
  engine.stop();
  const btn = $('#reviewBtn');
  btn.disabled = true;
  const out = $('#reviewOut');
  const game = hist;
  for (let i = 1; i < game.length; i++) {
    if (hist !== game) break;
    out.innerHTML = `<p class="muted">${T.reviewing.replace('{n}', i).replace('{t}', game.length - 1)}</p><div class="progress"><span style="width:${(i / game.length) * 100}%"></span></div>`;
    await judgePly(i);
  }
  if (hist === game) {
    const ws = [0.5]; // White's expected points after each move
    for (let i = 1; i < hist.length; i++) { const h = hist[i]; ws.push(typeof h.ep === 'number' ? (h.mover === 'w' ? h.ep : 1 - h.ep) : ws[ws.length - 1]); }
    out.innerHTML = graphSvg(ws);
    $$('#reviewOut .gpt').forEach((p) => p.onclick = () => goTo(+p.dataset.i));
  }
  reviewing = false;
  btn.disabled = false;
  renderMoves();
  mcUpdate();
  runAnalysis();
}

function graphSvg(ws) {
  const W = 600, H = 120;
  const n = ws.length;
  const pts = ws.map((e, i) => [n > 1 ? (i / (n - 1)) * W : 0, H - e * H]);
  const area = `M0,${H} ` + pts.map((p) => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ` L${W},${H} Z`;
  const dots = pts.map((p, i) => {
    const c = hist[i]?.mc;
    if (!['blunder', 'mistake', 'brilliant', 'great'].includes(c)) return '';
    return `<circle class="gdot mcd-${c}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.5"/>`;
  }).join('');
  const hits = pts.map((p, i) => `<rect class="gpt" data-i="${i}" x="${(p[0] - W / n / 2).toFixed(1)}" y="0" width="${(W / n).toFixed(1)}" height="${H}"/>`).join('');
  return `<svg class="graph" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${T.graph_label}"><rect width="${W}" height="${H}" class="gbg"/><path d="${area}" class="garea"/><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="gmid"/>${dots}${hits}</svg>`;
}

if (MODE === 'import') {
  $('#fetchGames').onclick = fetchGames;
  $('#username').addEventListener('keydown', (e) => { if (e.key === 'Enter') fetchGames(); });
  $('#reviewBtn').onclick = reviewGame;
  const pgnLoad = $('#pgnLoadInline');
  if (pgnLoad) pgnLoad.onclick = () => loadPgn($('#pgnInline').value);
}

const playBest = $('#playBest');
if (playBest) playBest.onclick = () => {
  const l = lastLines[0];
  if (l && l.pv[0]) pushMove({ from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4), promotion: l.pv[0][4] });
  else toast(T.wait_engine);
};

// ---------- start ----------
const params = new URLSearchParams(location.search);
mcSetup();
// layout: on wide screens the best-move strip sits at the top of the side panel (always in view);
// on phones the game controls sit right under the board.
{
  const strip = $('.strip'), aside = $('aside.panel'), col = $('.boardcol');
  if (strip && aside && col && $('#stripBest')) dock(strip, (wide) => { document.body.classList.toggle('strip-docked', wide); return wide ? [aside, aside.firstElementChild] : [col, $('.bar', col)]; });
  const ctl = $('#playStatus')?.closest('section');
  if (ctl && col && aside) dock(ctl, (wide) => { ctl.classList.toggle('play-ctl', !wide); return wide ? [aside, $('.mc-panel', aside) || $('#moves')?.closest('section') || null] : [col, $('.bar', col)]; });
}
if (MODE === 'analyze' || MODE === 'best') setTimeout(onboard, 600);
const saved = keepGame(() => (hist.length > 1 || hist[0].fen !== START)
  ? { hist, ply, orient: board.opts.orientation, color: playState.color, opp: playState.opp, rot: baseRot, n960 } : null);
const okSaved = saved && Array.isArray(saved.hist) && saved.hist.length && saved.hist.every((h) => h && typeof h.fen === 'string');
if (okSaved && !params.get('fen') && !params.get('pgn')) {
  hist = saved.hist; ply = Math.min(Math.max(0, saved.ply | 0), hist.length - 1);
  hist.forEach((h) => { delete h.mcBusy; });
  if (V960) { START = hist[0].fen; if (saved.n960 >= 0) n960 = saved.n960; show960(); }
  if ([90, 180, 270].includes(saved.rot)) { baseRot = saved.rot; board.setRotation(baseRot); }
  if (MODE === 'play') {
    playState.color = saved.color === 'b' ? 'b' : 'w';
    if (saved.opp === 'human' || saved.opp === 'cpu') { playState.opp = saved.opp; if (oppApply) oppApply(playState.opp); }
    if (playState.opp === 'human') board.setOrientation(saved.orient === 'black' ? 'black' : 'white');
    else board.setOrientation(playState.color === 'w' ? 'white' : 'black');
  } else if (saved.orient) board.setOrientation(saved.orient === 'black' ? 'black' : 'white');
  refresh();
  if (MODE !== 'import') judgeAll();
}
else if (MODE === 'play') newGame();
else if (params.get('fen')) { if (!loadFen(params.get('fen'))) refresh(); }
else refresh();
