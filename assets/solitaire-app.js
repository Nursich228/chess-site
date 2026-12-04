// Solitaire: Klondike («Косынка»), Spider («Паук»), FreeCell («Свободная ячейка»). No dependencies apart from common.js.
import { $, $$, sound, toast, prefs, keepGame } from './common.js';

const GAME = document.body.dataset.game || 'klondike';
const LANG = document.documentElement.lang || 'en';
const S = {
  pt: {"moves": "Jogadas", "time": "Tempo", "win": "Você venceu! 🎉", "win_sub": "Jogadas: {m}, tempo: {t}", "no_moves": "Sem jogadas — desfaça uma jogada ou recomece", "no_hint": "Sem dicas: vire uma carta do monte", "hint_deal": "Distribua mais cartas do monte", "deal_empty": "Não dá para distribuir com uma coluna vazia", "auto": "Concluir", "played": "Jogadas", "won": "Vitórias", "best": "Melhor tempo", "tip": "Toque numa carta e ela pula para o melhor lugar. Você também pode arrastá-la."},
  it: {"moves": "Mosse", "time": "Tempo", "win": "Hai vinto! 🎉", "win_sub": "Mosse: {m}, tempo: {t}", "no_moves": "Nessuna mossa — annulla una mossa o ricomincia", "no_hint": "Nessun suggerimento: gira una carta dal mazzo", "hint_deal": "Distribuisci altre carte dal mazzo", "deal_empty": "Non puoi distribuire con una colonna vuota", "auto": "Completa", "played": "Giocate", "won": "Vinte", "best": "Miglior tempo", "tip": "Tocca una carta e salta nel posto migliore. Puoi anche trascinarla."},
  pl: {"moves": "Ruchy", "time": "Czas", "win": "Wygrałeś! 🎉", "win_sub": "Ruchy: {m}, czas: {t}", "no_moves": "Brak ruchów — cofnij ruch albo zacznij od nowa", "no_hint": "Brak podpowiedzi: dobierz kartę z talii", "hint_deal": "Rozdaj więcej kart z talii", "deal_empty": "Nie można rozdawać, gdy kolumna jest pusta", "auto": "Dokończ", "played": "Rozegrane", "won": "Wygrane", "best": "Najlepszy czas", "tip": "Stuknij kartę, a przeskoczy w najlepsze miejsce. Możesz ją też przeciągnąć."},
  es: {"moves": "Movimientos", "time": "Tiempo", "win": "¡Has ganado! 🎉", "win_sub": "Movimientos: {m}, tiempo: {t}", "no_moves": "No quedan jugadas: deshaz un movimiento o empieza de nuevo", "no_hint": "No hay pistas: roba una carta del mazo", "hint_deal": "Reparte más cartas del mazo", "deal_empty": "No se puede repartir mientras haya columnas vacías", "auto": "Terminar", "played": "Jugadas", "won": "Ganadas", "best": "Mejor tiempo", "tip": "Toca una carta y irá sola al mejor sitio. También puedes arrastrarla."},
  fr: {"moves": "Coups", "time": "Temps", "win": "Gagné ! 🎉", "win_sub": "Coups : {m}, temps : {t}", "no_moves": "Plus de coups possibles : annulez un coup ou recommencez", "no_hint": "Pas d’indice : tirez une carte de la pioche", "hint_deal": "Distribuez la pioche", "deal_empty": "Impossible de distribuer tant qu’une colonne est vide", "auto": "Terminer", "played": "Parties", "won": "Gagnées", "best": "Meilleur temps", "tip": "Touchez une carte et elle se place toute seule. Vous pouvez aussi la faire glisser."},
  de: {"moves": "Züge", "time": "Zeit", "win": "Geschafft! 🎉", "win_sub": "Züge: {m}, Zeit: {t}", "no_moves": "Keine Züge mehr — nimm einen Zug zurück oder fang neu an", "no_hint": "Kein Tipp: Zieh eine Karte vom Stapel", "hint_deal": "Gib neue Karten vom Stapel", "deal_empty": "Geben geht nicht, solange eine Spalte leer ist", "auto": "Fertigstellen", "played": "Gespielt", "won": "Gewonnen", "best": "Bestzeit", "tip": "Tippe eine Karte an, sie springt an den besten Platz. Du kannst sie auch ziehen."},
  ru: { moves: 'Ходов', time: 'Время', win: 'Пасьянс сошёлся! 🎉', win_sub: 'Ходов: {m}, время: {t}', no_moves: 'Ходов больше нет — попробуйте отменить ход или начните заново',
    no_hint: 'Подсказок нет: возьмите карту из колоды', hint_deal: 'Раздайте ещё карты из колоды', deal_empty: 'Нельзя раздавать, пока есть пустые столбцы', auto: 'Собрать карты',
    played: 'Сыграно', won: 'Сошлось', best: 'Лучшее время', tip: 'Нажмите на карту — она сама встанет на лучшее место. Можно и перетащить.' },
  en: { moves: 'Moves', time: 'Time', win: 'You won! 🎉', win_sub: 'Moves: {m}, time: {t}', no_moves: 'No more moves — undo a move or start again',
    no_hint: 'No hints: draw a card from the stock', hint_deal: 'Deal more cards from the stock', deal_empty: 'You cannot deal while a column is empty', auto: 'Finish',
    played: 'Played', won: 'Won', best: 'Best time', tip: 'Tap a card and it jumps to the best place. You can also drag it.' },
}[LANG] || null;
const L = S || { moves: 'Moves', time: 'Time', win: 'You won! 🎉', win_sub: 'Moves: {m}, time: {t}', no_moves: 'No more moves', no_hint: 'No hints', hint_deal: 'Deal more cards', deal_empty: 'Fill empty columns first', auto: 'Finish', played: 'Played', won: 'Won', best: 'Best time', tip: 'Tap a card to move it' };
const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);

const SUIT = ['♠\uFE0E', '♥\uFE0E', '♦\uFE0E', '♣\uFE0E']; // text style, never emoji
const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
if (LANG === 'ru') { RANK[1] = 'Т'; RANK[11] = 'В'; RANK[12] = 'Д'; RANK[13] = 'К'; }
const red = (c) => c.s === 1 || c.s === 2;

// ---------- state ----------
let st = null;          // the game state
let hist = [];          // undo stack (JSON)
let opt = prefs.get('sol-' + GAME, GAME === 'spider' ? { suits: 1 } : GAME === 'klondike' ? { draw: 1 } : {});
const stats = prefs.get('sol-stats-' + GAME, { played: 0, won: 0, best: 0 });
let timer = null, t0 = 0;

function deck(nDecks = 1, suits = [0, 1, 2, 3]) {
  const d = [];
  let id = 0;
  for (let k = 0; k < nDecks; k++) for (const s of suits) for (let r = 1; r <= 13; r++) d.push({ id: id++, s, r, up: false });
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

function deal() {
  if (GAME === 'klondike') {
    const d = deck();
    const tab = Array.from({ length: 7 }, (_, i) => { const col = d.splice(0, i + 1); col[i].up = true; return col; });
    return { tab, stock: d, waste: [], found: [[], [], [], []], cells: [], moves: 0, time: 0, done: false, passes: 0 };
  }
  if (GAME === 'spider') {
    const suits = opt.suits === 4 ? [0, 1, 2, 3] : opt.suits === 2 ? [0, 1] : [0];
    const d = deck(8 / suits.length, suits);
    const tab = Array.from({ length: 10 }, (_, i) => { const col = d.splice(0, i < 4 ? 6 : 5); col[col.length - 1].up = true; return col; });
    return { tab, stock: d, waste: [], found: [], cells: [], moves: 0, time: 0, done: false };
  }
  const d = deck();
  d.forEach((c) => (c.up = true));
  const tab = Array.from({ length: 8 }, () => []);
  d.forEach((c, i) => tab[i % 8].push(c));
  return { tab, stock: [], waste: [], found: [[], [], [], []], cells: [null, null, null, null], moves: 0, time: 0, done: false };
}

const save = () => { hist.push(JSON.stringify(st)); if (hist.length > 300) hist.shift(); };

// ---------- rules ----------
// a pile reference: {t: 'tab'|'waste'|'found'|'cell'|'stock', i}
function pileArr(p) {
  if (p.t === 'tab') return st.tab[p.i];
  if (p.t === 'found') return GAME === 'spider' ? [] : st.found[p.i];
  if (p.t === 'cell') return st.cells[p.i] ? [st.cells[p.i]] : [];
  if (p.t === 'waste') return st.waste;
  return st.stock;
}

// may the cards from index k to the end be picked up together?
function canPick(p, k) {
  const a = pileArr(p);
  if (k < 0 || k >= a.length || !a[k].up) return false;
  if (p.t === 'waste' || p.t === 'found' || p.t === 'cell') return k === a.length - 1;
  if (p.t !== 'tab') return false;
  for (let j = k; j < a.length - 1; j++) {
    const x = a[j], y = a[j + 1];
    if (GAME === 'spider') { if (y.s !== x.s || y.r !== x.r - 1) return false; }
    else if (red(x) === red(y) || y.r !== x.r - 1) return false;
  }
  if (GAME === 'freecell') return a.length - k <= maxRun(false);
  return true;
}

function maxRun(toEmpty) {
  const free = st.cells.filter((c) => !c).length;
  const empty = st.tab.filter((c) => !c.length).length - (toEmpty ? 1 : 0);
  return (free + 1) * 2 ** Math.max(0, empty);
}

function canDrop(cards, p) {
  const c = cards[0];
  if (p.t === 'found') {
    if (GAME === 'spider' || cards.length !== 1) return false;
    const f = st.found[p.i];
    return f.length ? f[f.length - 1].s === c.s && f[f.length - 1].r === c.r - 1 : c.r === 1;
  }
  if (p.t === 'cell') return GAME === 'freecell' && cards.length === 1 && !st.cells[p.i];
  if (p.t !== 'tab') return false;
  const col = st.tab[p.i];
  if (!col.length) {
    if (GAME === 'klondike') return c.r === 13;
    if (GAME === 'freecell') return cards.length <= maxRun(true);
    return true;
  }
  const top = col[col.length - 1];
  if (!top.up) return false;
  if (GAME === 'spider') return top.r === c.r + 1;
  return top.r === c.r + 1 && red(top) !== red(c);
}

function take(p, k) {
  if (p.t === 'cell') { const c = st.cells[p.i]; st.cells[p.i] = null; return [c]; }
  return pileArr(p).splice(k);
}
function put(cards, p) {
  if (p.t === 'cell') st.cells[p.i] = cards[0];
  else pileArr(p).push(...cards);
}

function after() {
  // flip the top card of every column
  for (const col of st.tab) if (col.length && !col[col.length - 1].up) col[col.length - 1].up = true;
  if (GAME === 'spider') {
    for (const col of st.tab) {
      if (col.length < 13) continue;
      const run = col.slice(-13);
      if (run.every((c, i) => c.up && c.s === run[0].s && c.r === 13 - i)) {
        col.splice(-13);
        st.found.push(run[0].s);
        sound('capture');
        if (col.length && !col[col.length - 1].up) col[col.length - 1].up = true;
      }
    }
  }
  if (!st.done && isWon()) win();
}

function isWon() {
  if (GAME === 'spider') return st.found.length === 8;
  return st.found.every((f) => f.length === 13);
}

function move(from, k, to) {
  const cards = pileArr(from).slice(k);
  if (from.t === 'cell') cards.splice(0, cards.length, st.cells[from.i]);
  if (!cards.length || !canDrop(cards, to)) return false;
  save();
  put(take(from, k), to);
  st.moves++;
  sound('move');
  startTimer();
  after();
  return true;
}

function clickStock() {
  if (GAME === 'freecell') return;
  if (GAME === 'spider') {
    if (!st.stock.length) return;
    if (st.tab.some((c) => !c.length)) { toast(L.deal_empty); return; }
    save();
    for (const col of st.tab) { const c = st.stock.pop(); c.up = true; col.push(c); }
    st.moves++; sound('move'); startTimer(); after(); render(); return;
  }
  save();
  if (!st.stock.length) {
    st.stock = st.waste.reverse().map((c) => ({ ...c, up: false }));
    st.waste = [];
    st.passes++;
  } else {
    for (let k = 0; k < (opt.draw === 3 ? 3 : 1) && st.stock.length; k++) { const c = st.stock.pop(); c.up = true; st.waste.push(c); }
  }
  st.moves++; sound('move'); startTimer(); render();
}

// best destination for a click: foundation first (single card), then a non-empty column, then an empty one, then a cell
function autoDest(from, k) {
  const cards = from.t === 'cell' ? [st.cells[from.i]] : pileArr(from).slice(k);
  const dests = [];
  if (cards.length === 1 && GAME !== 'spider' && from.t !== 'found') for (let i = 0; i < 4; i++) dests.push({ t: 'found', i });
  const tabs = st.tab.map((_, i) => ({ t: 'tab', i })).filter((p) => !(from.t === 'tab' && p.i === from.i));
  if (GAME === 'spider') {
    // prefer a column whose top has the same suit
    tabs.sort((a, b) => score(b) - score(a));
    function score(p) { const col = st.tab[p.i]; if (!col.length) return 0; const t = col[col.length - 1]; return t.s === cards[0].s ? 2 : 1; }
  } else tabs.sort((a, b) => (st.tab[b.i].length ? 1 : 0) - (st.tab[a.i].length ? 1 : 0));
  dests.push(...tabs);
  if (GAME === 'freecell' && cards.length === 1 && from.t !== 'cell') for (let i = 0; i < 4; i++) dests.push({ t: 'cell', i });
  return dests.find((p) => canDrop(cards, p)) || null;
}

function hint() {
  const srcs = [];
  st.tab.forEach((col, i) => col.forEach((c, k) => { if (canPick({ t: 'tab', i }, k)) srcs.push({ p: { t: 'tab', i }, k }); }));
  if (st.waste.length) srcs.push({ p: { t: 'waste' }, k: st.waste.length - 1 });
  st.cells.forEach((c, i) => { if (c) srcs.push({ p: { t: 'cell', i }, k: 0 }); });
  for (const s of srcs) {
    const d = autoDest(s.p, s.k);
    if (!d) continue;
    // skip pointless moves: a whole column onto another column, or a run that is already on the right card
    const a = pileArr(s.p);
    if (s.p.t === 'tab' && d.t === 'tab' && (s.k === 0 ? !st.tab[d.i].length : a[s.k - 1].up && (GAME === 'spider' ? a[s.k - 1].s === a[s.k].s && a[s.k - 1].r === a[s.k].r + 1 : a[s.k - 1].r === a[s.k].r + 1 && red(a[s.k - 1]) !== red(a[s.k])))) continue;
    if (d.t === 'cell') continue;
    flash(s.p, s.k, d);
    return;
  }
  if (st.stock.length || st.waste.length) toast(GAME === 'spider' ? L.hint_deal : L.no_hint);
  else toast(L.no_moves);
}

function canAuto() {
  if (GAME === 'spider' || st.done) return false;
  if (GAME === 'klondike') return !st.stock.length && !st.waste.length && st.tab.every((c) => c.every((x) => x.up));
  return st.tab.every((col) => col.every((c, i) => i === 0 || col[i - 1].r > c.r)) ;
}
function autoFinish() {
  save();
  const stepOnce = () => {
    const srcs = [...st.tab.map((_, i) => ({ t: 'tab', i })), { t: 'waste' }, ...st.cells.map((_, i) => ({ t: 'cell', i }))];
    for (const p of srcs) {
      const a = pileArr(p);
      if (!a.length) continue;
      const k = a.length - 1;
      for (let i = 0; i < 4; i++) {
        const d = { t: 'found', i };
        if (canDrop([a[k]], d)) { put(take(p, p.t === 'cell' ? 0 : k), d); st.moves++; return true; }
      }
    }
    return false;
  };
  const tick = () => { if (stepOnce()) { sound('move'); render(); if (!isWon()) setTimeout(tick, 70); else after(), render(); } };
  tick();
}

function win() {
  st.done = true;
  stopTimer();
  stats.won++;
  if (!stats.best || st.time < stats.best) stats.best = st.time;
  prefs.set('sol-stats-' + GAME, stats);
  sound('end');
  setTimeout(() => {
    $('#winBox').hidden = false;
    $('#winSub').textContent = fmt(L.win_sub, { m: st.moves, t: clock(st.time) });
  }, 300);
}

// ---------- timer ----------
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function startTimer() {
  if (timer || st.done) return;
  t0 = Date.now() - st.time * 1000;
  timer = setInterval(() => { st.time = Math.floor((Date.now() - t0) / 1000); $('#slTime').textContent = clock(st.time); }, 1000);
}
function stopTimer() { clearInterval(timer); timer = null; }

// ---------- view ----------
const board = $('#slBoard');
let geo = null; // pile positions

function layout() {
  const W = board.clientWidth;
  const cols = GAME === 'klondike' ? 7 : GAME === 'spider' ? 10 : 8;
  const gap = W < 560 ? 3 : Math.max(4, Math.min(14, W * 0.012));
  const cw = Math.min(GAME === 'spider' ? 86 : 104, (W - gap * (cols + 1)) / cols);
  const ch = cw * 1.42;
  board.style.setProperty('--cw', cw + 'px');
  board.classList.toggle('small', cw < 58);
  board.style.setProperty('--ch', ch + 'px');
  const x = (i) => gap + i * (cw + gap);
  const topY = gap, tabY = topY + ch + gap * 2.2;
  const g = { cw, ch, gap, tabY, piles: [] };
  if (GAME === 'klondike') {
    g.piles.push({ p: { t: 'stock' }, x: x(0), y: topY });
    g.piles.push({ p: { t: 'waste' }, x: x(1), y: topY });
    for (let i = 0; i < 4; i++) g.piles.push({ p: { t: 'found', i }, x: x(3 + i), y: topY });
  } else if (GAME === 'freecell') {
    for (let i = 0; i < 4; i++) g.piles.push({ p: { t: 'cell', i }, x: x(i), y: topY });
    for (let i = 0; i < 4; i++) g.piles.push({ p: { t: 'found', i }, x: x(4 + i), y: topY });
  } else {
    g.piles.push({ p: { t: 'stock' }, x: x(cols - 1), y: topY });
    g.piles.push({ p: { t: 'done' }, x: x(0), y: topY });
  }
  for (let i = 0; i < cols; i++) g.piles.push({ p: { t: 'tab', i }, x: x(i), y: tabY });
  geo = g;
}

// vertical offsets of cards in a column, squeezed to fit the board height
function offsets(col) {
  const maxH = Math.max(window.innerHeight * 0.72, geo.ch * 4) - geo.tabY - geo.ch;
  let down = geo.ch * 0.12, up = geo.ch * (geo.cw < 58 ? 0.33 : 0.27);
  const need = () => col.reduce((s, c, i) => s + (i === col.length - 1 ? 0 : c.up ? up : down), 0);
  let n = need();
  if (n > maxH) { const f = maxH / n; down *= Math.max(0.45, f); up *= f; n = need(); }
  const out = []; let y = 0;
  col.forEach((c) => { out.push(y); y += c.up ? up : down; });
  return out;
}

const faceHtml = (c) => `<span class="sl-i"><i>${RANK[c.r]}</i><b>${SUIT[c.s]}</b></span><span class="sl-big">${SUIT[c.s]}</span><span class="sl-i sl-i2"><i>${RANK[c.r]}</i><b>${SUIT[c.s]}</b></span>`;

function render() {
  layout();
  const els = [];
  let maxBottom = geo.tabY + geo.ch;
  const slot = (x, y, cls, data, inner = '') => els.push(`<div class="sl-slot ${cls}" style="left:${x}px;top:${y}px" ${data}>${inner}</div>`);
  const card = (c, x, y, z, data, extra = '') =>
    els.push(`<div class="sl-card${c.up ? (red(c) ? ' red' : '') : ' back'}${extra}" style="left:${x}px;top:${y}px;z-index:${z}" ${data}>${c.up ? faceHtml(c) : ''}</div>`);
  for (const P of geo.piles) {
    const p = P.p;
    if (p.t === 'stock') {
      slot(P.x, P.y, 'stock', 'data-stock="1"', GAME === 'klondike' ? '<span>↻</span>' : '');
      const n = GAME === 'spider' ? Math.ceil(st.stock.length / 10) : Math.min(st.stock.length, 3);
      for (let k = 0; k < n; k++) card({ up: false }, P.x - (GAME === 'spider' ? k * geo.cw * 0.16 : 0), P.y, 2 + k, 'data-stock="1"');
      continue;
    }
    if (p.t === 'done') {
      st.found.forEach((s, k) => card({ up: true, s, r: 13 }, P.x + k * geo.cw * 0.18, P.y, 2 + k, ''));
      if (!st.found.length) slot(P.x, P.y, 'found', '');
      continue;
    }
    if (p.t === 'waste') {
      const w = st.waste, show = opt.draw === 3 ? w.slice(-3) : w.slice(-1);
      if (w.length > show.length) card(w[w.length - show.length - 1], P.x, P.y, 1, '');
      show.forEach((c, k) => card(c, P.x + k * geo.cw * 0.28, P.y, 2 + k, k === show.length - 1 ? `data-pile="waste" data-k="${w.length - 1}"` : ''));
      continue;
    }
    if (p.t === 'found') {
      slot(P.x, P.y, 'found', `data-pile="found" data-i="${p.i}"`, `<span>${GAME === 'freecell' || GAME === 'klondike' ? 'A' : ''}</span>`);
      const f = st.found[p.i];
      if (f.length > 1) card(f[f.length - 2], P.x, P.y, 1, '');
      if (f.length) card(f[f.length - 1], P.x, P.y, 2, `data-pile="found" data-i="${p.i}" data-k="${f.length - 1}"`);
      continue;
    }
    if (p.t === 'cell') {
      slot(P.x, P.y, 'cell', `data-pile="cell" data-i="${p.i}"`);
      if (st.cells[p.i]) card(st.cells[p.i], P.x, P.y, 2, `data-pile="cell" data-i="${p.i}" data-k="0"`);
      continue;
    }
    const col = st.tab[p.i];
    slot(P.x, P.y, 'tab', `data-pile="tab" data-i="${p.i}"`, GAME === 'klondike' ? '<span>K</span>' : '');
    const off = offsets(col);
    col.forEach((c, k) => card(c, P.x, P.y + off[k], 2 + k, `data-pile="tab" data-i="${p.i}" data-k="${k}"`));
    if (col.length) maxBottom = Math.max(maxBottom, P.y + off[col.length - 1] + geo.ch);
  }
  board.innerHTML = els.join('');
  board.style.height = maxBottom + geo.gap * 2 + 'px';
  $('#slMoves').textContent = st.moves;
  $('#slTime').textContent = clock(st.time);
  $('#slAuto').hidden = !canAuto();
  $('#slUndo').disabled = !hist.length;
  $('#slStats').textContent = `${L.played}: ${stats.played} · ${L.won}: ${stats.won}${stats.best ? ` · ${L.best}: ${clock(stats.best)}` : ''}`;
}

function flash(p, k, d) {
  render();
  const sel = p.t === 'cell' ? `[data-pile="cell"][data-i="${p.i}"][data-k]` : p.t === 'waste' ? `[data-pile="waste"]` : `[data-pile="tab"][data-i="${p.i}"][data-k="${k}"]`;
  const el = board.querySelector(sel);
  const dest = board.querySelector(d.t === 'tab' ? `.sl-slot[data-pile="tab"][data-i="${d.i}"]` : `.sl-slot[data-pile="${d.t}"][data-i="${d.i}"]`);
  [el, dest].forEach((e) => e && e.classList.add('hint'));
  setTimeout(() => [el, dest].forEach((e) => e && e.classList.remove('hint')), 1100);
}

// ---------- input: click or drag ----------
let drag = null;
board.addEventListener('pointerdown', (e) => {
  if (st.done) return;
  const el = e.target.closest('.sl-card, .sl-slot');
  if (!el) return;
  if (el.dataset.stock) { clickStock(); return; }
  if (!el.classList.contains('sl-card') || el.dataset.k === undefined) return;
  const p = { t: el.dataset.pile, i: el.dataset.i !== undefined ? +el.dataset.i : undefined };
  const k = +el.dataset.k;
  if (!canPick(p, k)) return;
  const group = p.t === 'tab' ? [...board.querySelectorAll(`.sl-card[data-pile="tab"][data-i="${p.i}"]`)].filter((x) => +x.dataset.k >= k) : [el];
  drag = { p, k, group, x0: e.clientX, y0: e.clientY, moved: false };
  board.setPointerCapture(e.pointerId);
  e.preventDefault();
});
board.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag.moved = true;
  drag.group.forEach((x, j) => { x.style.transform = `translate(${dx}px,${dy}px)`; x.style.zIndex = 500 + j; x.classList.add('drag'); });
});
board.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const d = drag; drag = null;
  if (!d.moved) { if (d.p.t === 'found') { render(); return; } const to = autoDest(d.p, d.k); if (to) move(d.p, d.k, to); render(); return; }
  // drop target: the pile whose area contains the centre of the first dragged card
  const r = d.group[0].getBoundingClientRect(), b = board.getBoundingClientRect();
  const cx = r.left + r.width / 2 - b.left, cy = r.top + r.height / 3 - b.top;
  let best = null, bd = Infinity;
  for (const P of geo.piles) {
    if (!['tab', 'found', 'cell'].includes(P.p.t)) continue;
    if (cx < P.x - geo.gap || cx > P.x + geo.cw + geo.gap) continue;
    const dist = Math.abs(cy - (P.y + geo.ch / 2)) * (P.p.t === 'tab' ? 0.2 : 1);
    if (cy > P.y - geo.ch * 0.5 && dist < bd) { bd = dist; best = P.p; }
  }
  if (best) move(d.p, d.k, best);
  render();
});

// ---------- keep the game when the language is switched or the page is reloaded ----------
const saved = keepGame(() => (st && st.moves > 0 && !st.done ? { st, hist: hist.slice(-60), opt } : null));
const savedOk = saved && saved.st && Array.isArray(saved.st.tab) && Array.isArray(saved.st.stock) && Array.isArray(saved.hist)
  && saved.st.tab.length === (GAME === 'klondike' ? 7 : GAME === 'spider' ? 10 : 8);
if (savedOk && saved.opt) opt = saved.opt;

// ---------- controls ----------
function newGame() {
  stopTimer();
  st = deal(); hist = [];
  stats.played++; prefs.set('sol-stats-' + GAME, stats);
  $('#winBox').hidden = true;
  render();
}
$('#slNew').onclick = newGame;
$('#slAgain') && ($('#slAgain').onclick = newGame);
$('#slUndo').onclick = () => { if (!hist.length) return; st = JSON.parse(hist.pop()); st.done = false; $('#winBox').hidden = true; render(); };
$('#slHint').onclick = hint;
$('#slAuto').onclick = autoFinish;
$$('[data-opt]').forEach((b) => {
  const [k, v] = b.dataset.opt.split(':');
  b.classList.toggle('on', String(opt[k]) === v);
  b.onclick = () => { opt[k] = +v; prefs.set('sol-' + GAME, opt); $$(`[data-opt^="${k}:"]`).forEach((x) => x.classList.toggle('on', x === b)); newGame(); };
});
window.addEventListener('resize', () => st && render());
if (savedOk) {
  st = saved.st; hist = saved.hist;
  $('#winBox').hidden = true;
  render();
  if (st.moves > 0) startTimer();
} else newGame();
if (!prefs.get('sol-tip', false)) { setTimeout(() => toast(L.tip, 4500), 700); prefs.set('sol-tip', true); }
// test hook for automated tests
