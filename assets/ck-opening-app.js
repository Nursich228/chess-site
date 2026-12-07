// Checkers opening page: step through the opening line on a read-only board.
import * as C from './checkers-engine.js';
import { Board } from './board.js';
import { $, $$ } from './common.js';
import { icon, badgesOn } from './moveclass.js';

const BASE = new URL('./', import.meta.url).href;
const dataEl = $('#opData');
const line = JSON.parse(dataEl.textContent).moves;
const boards = [C.startBoard()];
const played = [null];
{
  let b = boards[0], side = 1;
  for (const [from, to] of line) {
    const m = C.generateMoves(b, side).find((x) => C.sqName(x.from) === from && C.sqName(x.to) === to);
    if (!m) break;
    b = C.applyMove(b, m); side = -side;
    boards.push(b); played.push(m);
  }
}
const N = boards.length - 1;
let ply = N;
const code = (p) => (p > 0 ? 'cw' : 'cb') + Math.abs(p);
const board = new Board($('#board'), { pieceUrl: (c) => `${BASE}pieces/${c}.svg` });

function show() {
  const map = {};
  boards[ply].forEach((p, i) => { if (p) map[C.sqName(i)] = code(p); });
  const near = [played[ply], played[ply + 1]].filter(Boolean).map((x) => x.path.map((q) => C.sqName(q)));
  board.setPosition(map, { paths: near });
  const h = {}; const m = played[ply];
  const bk = m && badgesOn();
  if (m) { m.path.forEach((s) => { h[C.sqName(s)] = 'last'; }); m.captured.forEach((s) => { h[C.sqName(s)] = 'last'; }); if (bk) h[C.sqName(m.to)] = 'last mc-book'; }
  board.setHighlights(h);
  board.setBadge(bk ? { sq: C.sqName(m.to), html: icon('book', 26) } : null);
  $$('#opMoves .ply').forEach((b) => b.classList.toggle('on', +b.dataset.ply === ply));
  // explanation of the move that led to this position, right under the board
  const now = $('#opNow');
  if (!now) return;
  const li = $(`#opSteps li[data-ply="${ply}"]`);
  $$('#opSteps li').forEach((x) => x.classList.toggle('on', x === li));
  if (li) {
    now.innerHTML = '';
    const head = document.createElement('div'); head.className = 'op-now-head';
    head.textContent = (dataEl.dataset.now || '') + ': ' + li.querySelector('.op-step-head').textContent.replace(/\s+/g, ' ').trim();
    now.appendChild(head);
    li.querySelectorAll('p').forEach((p) => now.appendChild(p.cloneNode(true)));
  } else {
    now.innerHTML = '';
    const p = document.createElement('p'); p.className = 'muted'; p.textContent = dataEl.dataset.start || '';
    now.appendChild(p);
  }
}
const go = (p) => { ply = Math.max(0, Math.min(N, p)); show(); };
$$('[data-op]').forEach((b) => b.addEventListener('click', () => {
  const a = b.dataset.op;
  if (a === 'first') go(0); else if (a === 'prev') go(ply - 1); else if (a === 'next') go(ply + 1); else if (a === 'last') go(N); else if (a === 'flip') board.flip();
}));
$$('#opMoves .ply').forEach((b) => b.addEventListener('click', () => go(+b.dataset.ply)));
$$('#opSteps .op-step-head').forEach((b) => b.addEventListener('click', () => { go(+b.dataset.ply); $('#board').scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea')) return;
  if (e.key === 'ArrowLeft') go(ply - 1); else if (e.key === 'ArrowRight') go(ply + 1);
});
show();
