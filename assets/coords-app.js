// Chess board coordinates trainer: find the named square, or name the marked square, in 30 seconds.
import { Board } from './board.js';
import { $, $$, sound, dock } from './common.js';

const U = JSON.parse($('#ui').textContent);
const KEY = 'coords-v1';
const FILES = 'abcdefgh';
const ROUND = 30;
const BASE = new URL('./', import.meta.url).href;
const START = {};
FILES.split('').forEach((f, i) => { const p = 'rnbqkbnr'[i]; START[f + '1'] = 'w' + p; START[f + '2'] = 'wp'; START[f + '7'] = 'bp'; START[f + '8'] = 'b' + p; });

let st = { mode: 'find', side: 'w', coords: false, pieces: false, best: {} };
try { st = Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* private mode */ } };

const run = { on: false, score: 0, miss: 0, target: null, end: 0, timer: 0, orient: 'white', lock: false };
const randSq = () => FILES[Math.floor(Math.random() * 8)] + (1 + Math.floor(Math.random() * 8));
const bestKey = () => `${st.mode}-${st.side}`;

const board = new Board($('#board'), {
  coords: st.coords,
  pieceUrl: (c) => `${BASE}pieces/${c}.svg`,
  onSquare: (sq, phase) => { if (phase === 'down') clickSquare(sq); },
});
const overlay = document.createElement('div');
overlay.className = 'co-target';
overlay.setAttribute('aria-live', 'polite');
$('.board-wrap').appendChild(overlay);

function setBoard() {
  board.opts.coords = st.coords;
  board.setOrientation(run.orient);
  board.layout();
  board.setPosition(st.pieces ? START : {});
}

function next() {
  let sq;
  do { sq = randSq(); } while (sq === run.target);
  run.target = sq;
  if (st.mode === 'find') {
    overlay.textContent = sq;
    board.setHighlights({});
  } else {
    overlay.textContent = '';
    board.setHighlights({ [sq]: 'sel' });
    const opts = new Set([sq]);
    while (opts.size < 4) {
      // close neighbours make the choice harder than random squares
      const f = FILES.indexOf(sq[0]) + Math.floor(Math.random() * 5) - 2, r = +sq[1] + Math.floor(Math.random() * 5) - 2;
      if (f >= 0 && f < 8 && r >= 1 && r <= 8) opts.add(FILES[f] + r);
    }
    const list = [...opts].sort(() => Math.random() - 0.5);
    $('#coChoices').innerHTML = list.map((x) => `<button type="button" class="btn ghost" data-sq="${x}">${x}</button>`).join('');
  }
}

function flash(sq, ok) {
  board.setHighlights({ [sq]: ok ? 'mc-best' : 'mc-blunder', ...(ok ? {} : { [run.target]: 'mc-best' }) });
}

function answer(sq) {
  if (!run.on || run.lock) return;
  const ok = sq === run.target;
  if (ok) { run.score++; sound('move'); } else { run.miss++; sound('capture'); }
  flash(st.mode === 'find' ? sq : run.target, ok);
  showScore();
  run.lock = true;
  setTimeout(() => { run.lock = false; if (run.on) next(); }, ok ? 180 : 650);
}
function clickSquare(sq) { if (st.mode === 'find') answer(sq); }
$('#coChoices').addEventListener('click', (e) => { const b = e.target.closest('[data-sq]'); if (b) answer(b.dataset.sq); });
document.addEventListener('keydown', (e) => {
  if (!run.on || st.mode !== 'name' || e.target.closest('input, textarea, select')) return;
  const i = '1234'.indexOf(e.key);
  if (i >= 0) { const b = $$('#coChoices [data-sq]')[i]; if (b) answer(b.dataset.sq); }
});

function showScore() {
  $('#coScore').textContent = run.score;
  $('#coMiss').textContent = run.miss;
  $('#coBest').textContent = st.best[bestKey()] || 0;
}

function tick() {
  const left = Math.max(0, run.end - Date.now());
  $('#coBar').style.width = `${(left / (ROUND * 1000)) * 100}%`;
  $('#coTime').textContent = Math.ceil(left / 1000);
  if (left <= 0) stop();
}

function start() {
  run.orient = st.side === 'w' ? 'white' : st.side === 'b' ? 'black' : Math.random() < 0.5 ? 'white' : 'black';
  setBoard();
  Object.assign(run, { on: true, score: 0, miss: 0, target: null, lock: false, end: Date.now() + ROUND * 1000 });
  document.body.classList.add('co-running');
  $('#coStart').textContent = U.stop;
  $('#coResult').hidden = true;
  $('#coChoices').hidden = st.mode !== 'name';
  showScore();
  next();
  clearInterval(run.timer);
  run.timer = setInterval(tick, 100);
  tick();
}

function stop() {
  if (!run.on) return;
  run.on = false;
  clearInterval(run.timer);
  document.body.classList.remove('co-running');
  overlay.textContent = '';
  board.setHighlights({});
  $('#coChoices').hidden = true;
  $('#coStart').textContent = U.again;
  $('#coBar').style.width = '0%';
  $('#coTime').textContent = '0';
  const k = bestKey(), rec = run.score > (st.best[k] || 0) && Date.now() >= run.end;
  if (rec) { st.best[k] = run.score; save(); }
  const acc = run.score + run.miss ? Math.round((run.score / (run.score + run.miss)) * 100) : 0;
  const r = $('#coResult');
  r.hidden = false;
  r.innerHTML = `<b>${U.result.replace('{n}', run.score)}</b><span>${U.accuracy.replace('{p}', acc)}</span>${rec ? `<span class="co-rec">${U.record}</span>` : ''}`;
  showScore();
  if (Date.now() >= run.end) sound('end');
}

$('#coStart').addEventListener('click', () => (run.on ? stop() : start()));

// settings
function seg(id, key, onChange) {
  const box = $(id);
  const mark = () => $$('[data-v]', box).forEach((b) => { const on = b.dataset.v === String(st[key]); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $$('[data-v]', box).forEach((b) => b.addEventListener('click', () => {
    if (run.on) stop();
    st[key] = b.dataset.v; save(); mark(); onChange && onChange();
  }));
  mark();
}
seg('#coMode', 'mode', showScore);
seg('#coSide', 'side', () => { run.orient = st.side === 'b' ? 'black' : 'white'; setBoard(); showScore(); });
const cIn = $('#coCoords'), pIn = $('#coPieces');
cIn.checked = st.coords; pIn.checked = st.pieces;
cIn.addEventListener('change', () => { st.coords = cIn.checked; save(); setBoard(); if (run.on && st.mode === 'name') board.setHighlights({ [run.target]: 'sel' }); });
pIn.addEventListener('change', () => { st.pieces = pIn.checked; save(); setBoard(); });
$$('[data-act]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.act === 'flip') { run.orient = run.orient === 'white' ? 'black' : 'white'; board.setOrientation(run.orient); }
}));

// on phones the start button and the score sit right under the board
dock($('#coPlay'), (wide) => (wide ? [$('aside.panel'), $('aside.panel').firstElementChild] : [$('.boardcol'), $('.boardcol .bar')]));

run.orient = st.side === 'b' ? 'black' : 'white';
setBoard();
showScore();
