import * as K from './corners-engine.js';
import { Board } from './board.js';
import { $, $$, sound, prefs, keepGame, dock } from './common.js';
import { icon, judgeLine, mountPanel, badgesOn, MT } from './moveclass.js';

const LANG = document.documentElement.lang || 'en';
const S = {
  pt: {"your_move": "Sua vez", "thinking": "O computador está pensando…", "you_win": "Você venceu!", "cpu_win": "O computador venceu", "draw": "Empate", "r_corner": "todas as peças chegaram ao canto oposto", "r_both": "os dois jogadores preencheram os cantos no mesmo número de lances", "r_stall": "uma peça ainda estava no próprio canto depois do lance 40", "r_long": "a partida durou demais", "chance_you": "O computador preencheu o seu canto. Você tem um último lance: preencha o canto dele agora para empatar.", "chance_cpu": "Você preencheu o canto! O computador tem um último lance para empatar.", "home_left": "Ainda no seu canto: {k} · lance {n} de 40", "home_done": "Todas as peças saíram do seu canto · lance {n}", "no_moves": "Ainda não há lances", "pass": "passa"},
  it: {"your_move": "Tocca a te", "thinking": "Il computer sta pensando…", "you_win": "Hai vinto!", "cpu_win": "Vince il computer", "draw": "Patta", "r_corner": "tutti i pezzi hanno raggiunto l’angolo opposto", "r_both": "entrambi hanno riempito gli angoli nello stesso numero di mosse", "r_stall": "un pezzo era ancora nel proprio angolo dopo la mossa 40", "r_long": "la partita è durata troppo", "chance_you": "Il computer ha riempito il tuo angolo. Hai un’ultima mossa: riempi ora il suo angolo per pattare.", "chance_cpu": "Hai riempito l’angolo! Il computer ha un’ultima mossa per pattare.", "home_left": "Ancora nel tuo angolo: {k} · mossa {n} di 40", "home_done": "Tutti i pezzi hanno lasciato il tuo angolo · mossa {n}", "no_moves": "Ancora nessuna mossa", "pass": "passa"},
  pl: {"your_move": "Twój ruch", "thinking": "Komputer myśli…", "you_win": "Wygrałeś!", "cpu_win": "Wygrywa komputer", "draw": "Remis", "r_corner": "wszystkie pionki dotarły do przeciwległego rogu", "r_both": "obaj gracze wypełnili rogi w tej samej liczbie ruchów", "r_stall": "pionek wciąż był we własnym rogu po 40. ruchu", "r_long": "partia trwała zbyt długo", "chance_you": "Komputer wypełnił twój róg. Masz ostatni ruch: wypełnij teraz jego róg, by zremisować.", "chance_cpu": "Wypełniłeś róg! Komputer ma ostatni ruch na remis.", "home_left": "Wciąż w twoim rogu: {k} · ruch {n} z 40", "home_done": "Wszystkie pionki opuściły twój róg · ruch {n}", "no_moves": "Nie ma jeszcze ruchów", "pass": "pas"},
  ru: { your_move: 'Ваш ход', thinking: 'Компьютер думает…', you_win: 'Вы победили!', cpu_win: 'Победил компьютер', draw: 'Ничья',
    r_corner: 'все шашки заняли чужой угол', r_both: 'оба игрока заняли углы за одинаковое число ходов', r_stall: 'после 40-го хода в своём углу осталась шашка', r_long: 'партия слишком затянулась',
    chance_you: 'Компьютер занял ваш угол. У вас последний ход: займите свой угол — и будет ничья.', chance_cpu: 'Вы заняли угол! У компьютера последний ход, чтобы свести вничью.',
    home_left: 'В своём углу осталось: {k} · ход {n} из 40', home_done: 'Все шашки вышли из своего угла · ход {n}', no_moves: 'Ходов пока нет', pass: 'пропуск' },
  en: { your_move: 'Your move', thinking: 'Computer is thinking…', you_win: 'You win!', cpu_win: 'The computer wins', draw: 'Draw',
    r_corner: 'all pieces reached the opposite corner', r_both: 'both players filled the corners in the same number of moves', r_stall: 'a piece was still in its own corner after move 40', r_long: 'the game went on too long',
    chance_you: 'The computer has filled your corner. You have one last move: fill its corner now for a draw.', chance_cpu: 'You filled the corner! The computer has one last move to draw.',
    home_left: 'Still in your own corner: {k} · move {n} of 40', home_done: 'All pieces have left your corner · move {n}', no_moves: 'No moves yet', pass: 'pass' },
  es: { your_move: 'Tu turno', thinking: 'La computadora está pensando…', you_win: '¡Has ganado!', cpu_win: 'Gana la computadora', draw: 'Tablas',
    r_corner: 'todas las piezas llegaron a la esquina contraria', r_both: 'ambos llenaron las esquinas en el mismo número de jugadas', r_stall: 'quedó una pieza en su propia esquina después de la jugada 40', r_long: 'la partida se alargó demasiado',
    chance_you: 'La computadora llenó tu esquina. Te queda una jugada: llena la suya ahora y serán tablas.', chance_cpu: '¡Llenaste la esquina! La computadora tiene una última jugada para empatar.',
    home_left: 'Aún en tu esquina: {k} · jugada {n} de 40', home_done: 'Todas las piezas salieron de tu esquina · jugada {n}', no_moves: 'Aún no hay jugadas', pass: 'pasa' },
  fr: { your_move: 'À vous de jouer', thinking: "L'ordinateur réfléchit…", you_win: 'Vous avez gagné !', cpu_win: "L'ordinateur gagne", draw: 'Partie nulle',
    r_corner: 'tous les pions ont atteint le coin opposé', r_both: 'les deux joueurs ont rempli les coins en autant de coups', r_stall: 'un pion était encore dans son propre coin après le 40e coup', r_long: 'la partie a duré trop longtemps',
    chance_you: "L'ordinateur a rempli votre coin. Il vous reste un coup : remplissez le sien pour faire nulle.", chance_cpu: "Vous avez rempli le coin ! L'ordinateur a un dernier coup pour égaliser.",
    home_left: 'Encore dans votre coin : {k} · coup {n} sur 40', home_done: 'Tous les pions ont quitté votre coin · coup {n}', no_moves: 'Aucun coup pour le moment', pass: 'passe' },
  de: { your_move: 'Du bist am Zug', thinking: 'Der Computer denkt nach…', you_win: 'Du hast gewonnen!', cpu_win: 'Der Computer gewinnt', draw: 'Remis',
    r_corner: 'alle Steine haben die gegenüberliegende Ecke erreicht', r_both: 'beide haben die Ecken in gleich vielen Zügen gefüllt', r_stall: 'nach dem 40. Zug stand noch ein Stein in der eigenen Ecke', r_long: 'die Partie dauerte zu lange',
    chance_you: 'Der Computer hat deine Ecke gefüllt. Du hast noch einen Zug: Fülle jetzt seine Ecke für ein Remis.', chance_cpu: 'Du hast die Ecke gefüllt! Der Computer hat noch einen Zug für ein Remis.',
    home_left: 'Noch in deiner Ecke: {k} · Zug {n} von 40', home_done: 'Alle Steine haben deine Ecke verlassen · Zug {n}', no_moves: 'Noch keine Züge', pass: 'Pass' },
}[LANG] || {};

const BASE = new URL('./', import.meta.url).href;
const LEVELS = [
  { maxDepth: 1, timeMs: 200, random: 0.6 },
  { maxDepth: 1, timeMs: 200, random: 0.25 },
  { maxDepth: 1, timeMs: 300, random: 0 },
  { maxDepth: 3, timeMs: 600, random: 0 },
  { maxDepth: 3, timeMs: 1500, random: 0 },
];

// ---------- worker ----------
let worker = null, jobId = 0, jobCb = null;
function newWorker() {
  worker = new Worker(new URL('./corners-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => { if (e.data.id === jobId && jobCb) { const cb = jobCb; jobCb = null; cb(e.data.move); } };
}
newWorker();
function think(board, side, lv, seen, cb) {
  if (jobCb) { worker.terminate(); newWorker(); }
  jobId++; jobCb = cb;
  worker.postMessage({ id: jobId, board, side, size: cfg.size, diag: cfg.diag, ...lv, seen });
}
function stopThinking() { if (jobCb) { worker.terminate(); newWorker(); } jobCb = null; jobId++; }

// ---------- state ----------
const cfg = { size: prefs.get('crSize', 9), diag: prefs.get('crDiag', false), color: 1, level: prefs.get('crLevel', 3) };
let R = K.makeRules(cfg.size, cfg.diag);
let hist = [];
let thinking = false, over = null;
const cur = () => hist[hist.length - 1];
let view = null; // index of an earlier position being looked at (null = live game)

const boardUi = new Board($('#board'), {
  pieceUrl: (c) => `${BASE}pieces/${c}.svg`,
  canDrag: (sq) => {
    const g = cur();
    return view === null && !thinking && !over && g.side === cfg.color && g.board[K.sqIndex(sq)] === cfg.color;
  },
  targets: (sq) => K.generateMoves(cur().board, cur().side, R).filter((m) => K.sqName(m.from) === sq).map((m) => K.sqName(m.to)),
  onMove: (from, to) => {
    const m = K.generateMoves(cur().board, cur().side, R).find((x) => K.sqName(x.from) === from && K.sqName(x.to) === to);
    if (m) push(m);
  },
});

function push(m) {
  const g = cur();
  const moves = { ...g.moves, [g.side]: g.moves[g.side] + 1 };
  const board = m ? K.applyMove(g.board, m) : g.board;
  hist.push({ board, side: -g.side, moves, move: m, mover: g.side });
  view = null;
  if (m) sound('move');
  refresh();
  judgePly(hist.length - 1);
}

function posMap(b) { const o = {}; b.forEach((p, i) => { if (p) o[K.sqName(i)] = p > 0 ? 'cw1' : 'cb1'; }); return o; }

function drawPos(i) {
  const g = hist[i];
  const near = [hist[i], hist[i + 1]].filter((x) => x && x.move).map((x) => x.move.path.map((q) => K.sqName(q)));
  boardUi.setPosition(posMap(g.board), { paths: near });
  const h = {};
  for (const i of R.home(1)) h[K.sqName(i)] = 'goalw';
  for (const i of R.home(-1)) h[K.sqName(i)] = 'goalb';
  if (g.move) for (const s of g.move.path) h[K.sqName(s)] = (h[K.sqName(s)] ? h[K.sqName(s)] + ' ' : '') + 'last';
  const mc = g.move && g.mc && badgesOn() ? g.mc : '';
  if (mc) { const t = K.sqName(g.move.to); h[t] += ' mc-' + mc; }
  boardUi.setHighlights(h);
  boardUi.setBadge(mc ? { sq: K.sqName(g.move.to), html: icon(mc, 26) } : null);
  showJudge(i);
  boardUi.setArrows(g.move && g.move.path.length > 2 ? [{ path: g.move.path.map(K.sqName), color: 'var(--arrow-2)', width: 9, opacity: 0.55 }] : []);
  renderMoves(i);
  const note = $('#viewNote'); if (note) note.hidden = view === null;
}

function goTo(i) {
  const last = hist.length - 1;
  i = Math.max(0, Math.min(last, i));
  view = i >= last ? null : i;
  drawPos(i);
}
const shownIdx = () => (view === null ? hist.length - 1 : view);

function refresh() {
  const g = cur();
  drawPos(hist.length - 1);
  const st = K.status(g, R);
  over = st.over ? st : null;
  const ps = $('#playStatus'), info = $('#status');
  if (over) {
    sound('end');
    ps.textContent = over.winner === 0 ? S.draw : over.winner === cfg.color ? S.you_win : S.cpu_win;
    info.textContent = S['r_' + over.reason] ? S['r_' + over.reason][0].toUpperCase() + S['r_' + over.reason].slice(1) + '.' : '';
    return;
  }
  const mine = g.moves[cfg.color];
  const left = R.home(cfg.color).filter((i) => g.board[i] === cfg.color).length;
  info.textContent = st.lastChance ? (cfg.color === -1 ? S.chance_you : S.chance_cpu)
    : (left ? S.home_left.replace('{k}', left).replace('{n}', mine) : S.home_done.replace('{n}', mine));
  if (g.side === cfg.color) {
    ps.textContent = S.your_move;
    if (!K.generateMoves(g.board, g.side, R).length) setTimeout(() => push(null), 400);
    return;
  }
  thinking = true;
  ps.textContent = S.thinking;
  const lv = LEVELS[cfg.level - 1];
  const seen = hist.filter((x) => x.mover === g.side).map((x) => x.board.join(''));
  const snap = g, t0 = Date.now();
  think(g.board, g.side, lv, seen, (m) => {
    if (cur() !== snap) return;
    setTimeout(() => { if (cur() !== snap) return; thinking = false; push(m); }, Math.max(0, 380 - (Date.now() - t0)));
  });
}

function renderMoves(on) {
  const box = $('#moves');
  if (hist.length < 2) { box.innerHTML = `<p class="muted">${S.no_moves}</p>`; mcUpdate(); return; }
  let html = '';
  for (let i = 1; i < hist.length; i++) {
    if (i % 2 === 1) html += `<span class="mnum">${(i + 1) / 2}.</span>`;
    const m = hist[i].move;
    const mc = hist[i].mc;
    html += `<button type="button" class="mv${i === on ? ' on' : ''}${mc ? ' mc-mv mc-t-' + mc : ''}" data-ply="${i}">${mc ? icon(mc, 15) : ''}${m ? K.moveToString(m) : S.pass}</button>`;
  }
  box.innerHTML = html;
  $$('.mv', box).forEach((b) => { b.onclick = () => goTo(+b.dataset.ply); });
  const el = $('.mv.on', box);
  if (el && on === hist.length - 1) box.scrollTop = box.scrollHeight;
  else if (el) { const b = box.getBoundingClientRect(), r = el.getBoundingClientRect(); if (r.top < b.top) box.scrollTop -= b.top - r.top; else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom; }
  mcUpdate();
}

// ---------- move quality: Brilliant ... Blunder ----------
// A second worker rates every move: all moves of the position are searched to the same depth and
// the played move is compared with the best one (values are in "steps to the goal").
let jWorker = null, jId = 0, jChain = Promise.resolve();
const jWait = new Map();
function scorePos(board, side) {
  if (!jWorker) {
    jWorker = new Worker(new URL('./corners-worker.js', import.meta.url), { type: 'module' });
    jWorker.onmessage = (e) => { const cb = jWait.get(e.data.id); if (cb) { jWait.delete(e.data.id); cb(e.data.scores || []); } };
  }
  const job = jChain.then(() => new Promise((res) => {
    const id = ++jId; jWait.set(id, res);
    jWorker.postMessage({ type: 'judge', id, board, side, size: cfg.size, diag: cfg.diag, maxDepth: 3, timeMs: 900 });
  }));
  jChain = job.catch(() => null);
  return job;
}
// The values are measured in "steps to the goal", so the rating uses the loss in steps directly
// (a lost or won position does not make every move look equally good or bad).
function rateMove(loss, o) {
  if (o.done || o.forced) return 'best';
  if (loss <= 0.3) {
    if (o.isBest && o.long) return 'brilliant';
    if (o.isBest && o.gap >= 3) return 'great';
    return o.isBest || loss < 0.05 ? 'best' : 'excellent';
  }
  if (loss <= 0.9) return 'good';
  if (loss <= 1.8) return 'inaccuracy';
  if (loss <= 3.5) return 'mistake';
  return 'blunder';
}
const stepAccuracy = (loss) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * 6 * Math.min(loss, 60)) - 3.1669));
function progress(m, side) { // how many squares the move brings the piece closer to the far vertex
  const vx = side === 1 ? 7 : 56;
  const d = (a) => { const dr = Math.abs(Math.floor(a / 8) - Math.floor(vx / 8)), dc = Math.abs((a % 8) - (vx % 8)); return cfg.diag ? Math.max(dr, dc) : dr + dc; };
  return d(m.from) - d(m.to);
}
async function judgePly(i) {
  const h = hist[i], prev = hist[i - 1];
  if (!h || !prev || !h.move || h.mc || h.mcBusy) return;
  h.mcBusy = true;
  mcUpdate();
  let sc = null;
  try { sc = await scorePos(prev.board, prev.side); } catch { sc = null; }
  h.mcBusy = false;
  const m = h.move;
  const mine = sc && sc.find((x) => x.from === m.from && x.to === m.to);
  if (mine) {
    const best = sc[0];
    const isBest = mine === best || mine.v >= best.v;
    const done = K.filled(K.applyMove(prev.board, m), prev.side, R);
    const loss = Math.max(0, best.v - mine.v);
    const long = m.path.length >= 4 && progress(m, prev.side) >= 5; // a long chain of jumps
    const gap = sc.length > 1 ? best.v - sc[1].v : 0;
    const cls = rateMove(loss, { done, forced: sc.length === 1, isBest, long, gap });
    Object.assign(h, { mc: cls, acc: stepAccuracy(loss), best: K.moveToString(best) });
  }
  if (!hist.includes(h)) return;
  if (hist.indexOf(h) === shownIdx()) drawPos(shownIdx()); else renderMoves(shownIdx());
}
function judgeAll() { for (let i = 1; i < hist.length; i++) judgePly(i); }
function showJudge(i) {
  const el = $('#stripJudge');
  if (!el) return;
  const h = hist[i];
  let t = '';
  if (h.mc) t = judgeLine(h.mc, K.moveToString(h.move), h.best || '');
  else if (i === 0) t = hist.length < 2 ? `<span class="muted">${MT.none}</span>` : '';
  else if (h.move) t = `<span class="muted">${MT.wait}</span>`;
  el.hidden = !t;
  el.innerHTML = t;
}
let mcPanel = null;
const mcSides = () => (cfg.color === 1 ? [MT.you, MT.cpu] : [MT.cpu, MT.you]);
function mcUpdate() {
  if (!mcPanel) return;
  mcPanel.setSides(mcSides());
  const moves = [];
  let waiting = false;
  for (let i = 1; i < hist.length; i++) {
    if (!hist[i].move) continue;
    moves.push({ side: hist[i].mover === 1 ? 0 : 1, mc: hist[i].mc, acc: hist[i].acc });
    if (hist[i].mcBusy) waiting = true;
  }
  mcPanel.update(moves, waiting);
}

function newGame() {
  stopThinking(); thinking = false; over = null;
  R = K.makeRules(cfg.size, cfg.diag);
  const c = prefs.get('crColor', 1);
  cfg.color = c === 0 ? (Math.random() < 0.5 ? 1 : -1) : c;
  boardUi.setOrientation(cfg.color === 1 ? 'white' : 'black');
  hist = [{ board: K.startBoard(cfg.size), side: 1, moves: { 1: 0, '-1': 0 }, move: null }];
  view = null;
  refresh();
}

function undo() {
  stopThinking(); thinking = false; view = null;
  let i = hist.length - 1;
  while (i > 0 && hist[i].mover !== cfg.color) i--; // the player's last move
  hist = hist.slice(0, Math.max(1, i));
  refresh();
}

// ---------- keep the game when the language is switched or the page is reloaded ----------
const saved = keepGame(() => (hist.length > 1 ? { hist, size: cfg.size, diag: cfg.diag, color: cfg.color } : null));
const savedOk = saved && [9, 12].includes(saved.size) && Array.isArray(saved.hist) && saved.hist.length > 1
  && saved.hist.every((h) => h && Array.isArray(h.board) && h.board.length === 64 && h.moves);
if (savedOk) { cfg.size = saved.size; cfg.diag = !!saved.diag; }

// ---------- controls ----------
function seg(attr, get, set) {
  $$(`[${attr}]`).forEach((b) => {
    b.classList.toggle('on', String(get()) === b.getAttribute(attr));
    b.onclick = () => { set(b.getAttribute(attr)); $$(`[${attr}]`).forEach((x) => x.classList.toggle('on', x === b)); };
  });
}
seg('data-level', () => cfg.level, (v) => { cfg.level = +v; prefs.set('crLevel', cfg.level); });
seg('data-color', () => ({ 1: 'w', '-1': 'b', 0: 'r' })[prefs.get('crColor', 1)], (v) => { prefs.set('crColor', { w: 1, b: -1, r: 0 }[v]); newGame(); });
seg('data-size', () => cfg.size, (v) => { cfg.size = +v; prefs.set('crSize', cfg.size); newGame(); });
const diagEl = $('#diag');
if (diagEl) { diagEl.checked = cfg.diag; diagEl.onchange = () => { cfg.diag = diagEl.checked; prefs.set('crDiag', cfg.diag); newGame(); }; }
$('#newGame').onclick = newGame;
$$('[data-act="undo"]').forEach((b) => { b.onclick = undo; });
$$('[data-act="flip"]').forEach((b) => { b.onclick = () => boardUi.flip(); });
$$('[data-act="rot90"]').forEach((b) => { b.onclick = () => boardUi.rotate90(); });
$$('[data-act="first"]').forEach((b) => { b.onclick = () => goTo(0); });
$$('[data-act="prev"]').forEach((b) => { b.onclick = () => goTo(shownIdx() - 1); });
$$('[data-act="next"]').forEach((b) => { b.onclick = () => goTo(shownIdx() + 1); });
$$('[data-act="last"]').forEach((b) => { b.onclick = () => goTo(hist.length - 1); });
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select, dialog')) return;
  if (e.key === 'ArrowLeft') goTo(shownIdx() - 1);
  else if (e.key === 'ArrowRight') goTo(shownIdx() + 1);
});
$('#hintBtn').onclick = () => {
  const g = cur();
  if (thinking || over || g.side !== cfg.color) return;
  const snap = g;
  scorePos(g.board, g.side).then((sc) => {
    if (cur() !== snap || !sc.length) return;
    if (view !== null) goTo(hist.length - 1);
    boardUi.setArrows([{ path: sc[0].path.map(K.sqName), color: 'var(--arrow-best)' }]);
  });
};

// panel "move quality" and the docking of the game controls under the board on phones
{
  const aside = $('aside.panel'), col = $('.boardcol');
  if (aside) {
    const ms = $('#moves')?.closest('section');
    mcPanel = mountPanel({ host: aside, before: ms && ms.parentNode === aside ? ms : null, sides: mcSides(), onToggle: () => drawPos(shownIdx()) });
  }
  const ctl = $('#playStatus')?.closest('section');
  if (ctl && col && aside) dock(ctl, (wide) => { ctl.classList.toggle('play-ctl', !wide); return wide ? [aside, $('.mc-panel', aside) || $('#moves')?.closest('section') || null] : [col, $('.bar', col)]; });
}

if (savedOk) {
  R = K.makeRules(cfg.size, cfg.diag);
  cfg.color = saved.color === -1 ? -1 : 1;
  boardUi.setOrientation(cfg.color === 1 ? 'white' : 'black');
  hist = saved.hist;
  hist.forEach((h) => { h.mcBusy = false; });
  refresh();
  judgeAll();
} else newGame();
