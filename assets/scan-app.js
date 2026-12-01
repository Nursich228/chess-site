// Recognise a chess position from a screenshot or photo of a 2D board, let the user fix it, find the best move.
// Everything runs in the browser: the picture is never uploaded anywhere.
import { Chess } from './chess.js';
import { Board } from './board.js';
import { Engine } from './engine.js';
import { $, $$, toast, copyText } from './common.js';

const BASE = new URL('./', import.meta.url).href;
const LANG = document.documentElement.lang || 'en';
const S = {
  es: {"drop": "Arrastra aquí una captura del tablero, pégala (Ctrl+V) o pulsa para elegir un archivo", "reading": "Reconociendo la posición…", "found": "Posición reconocida. Revísala: si una pieza está mal, elige la correcta abajo y toca la casilla.", "not_found": "No se encontró el tablero en la imagen. Recorta la captura para que el tablero ocupe casi todo y prueba otra vez.", "thinking": "Stockfish está calculando…", "best": "Mejor jugada: {m}", "eval": "Evaluación: {e}", "mate": "mate en {n}", "bad": "Posición imposible: {r}. Corrige la posición.", "need_kings": "hace falta exactamente un rey de cada color", "check": "el bando que no mueve está en jaque", "pawns": "los peones no pueden estar en la primera ni en la última fila", "open": "Abrir en el análisis", "copied": "FEN copiado", "sample": "Ejemplo", "no_img": "Esto no es una imagen"},
  fr: {"drop": "Glissez ici une capture de l’échiquier, collez-la (Ctrl+V) ou cliquez pour choisir un fichier", "reading": "Reconnaissance de la position…", "found": "Position reconnue. Vérifiez-la : si une pièce est fausse, choisissez la bonne ci-dessous et touchez la case.", "not_found": "Échiquier introuvable sur l’image. Recadrez la capture pour que l’échiquier occupe presque tout et réessayez.", "thinking": "Stockfish calcule…", "best": "Meilleur coup : {m}", "eval": "Évaluation : {e}", "mate": "mat en {n}", "bad": "Position impossible : {r}. Corrigez la position.", "need_kings": "il faut exactement un roi de chaque couleur", "check": "le camp qui n’a pas le trait est en échec", "pawns": "les pions ne peuvent pas être sur la première ni la dernière rangée", "open": "Ouvrir dans l’analyse", "copied": "FEN copié", "sample": "Exemple", "no_img": "Ce n’est pas une image"},
  de: {"drop": "Screenshot des Bretts hierher ziehen, einfügen (Strg+V) oder klicken, um eine Datei zu wählen", "reading": "Stellung wird erkannt…", "found": "Stellung erkannt. Prüfe sie: Ist eine Figur falsch, wähle unten die richtige und tippe auf das Feld.", "not_found": "Kein Brett im Bild gefunden. Schneide den Screenshot so zu, dass das Brett fast alles ausfüllt, und versuche es erneut.", "thinking": "Stockfish rechnet…", "best": "Bester Zug: {m}", "eval": "Bewertung: {e}", "mate": "Matt in {n}", "bad": "Unmögliche Stellung: {r}. Korrigiere die Stellung.", "need_kings": "es braucht genau einen König jeder Farbe", "check": "die Seite, die nicht am Zug ist, steht im Schach", "pawns": "Bauern dürfen nicht auf der ersten oder letzten Reihe stehen", "open": "In der Analyse öffnen", "copied": "FEN kopiert", "sample": "Beispiel", "no_img": "Das ist kein Bild"},
  ru: { drop: 'Перетащите сюда скриншот доски, вставьте его (Ctrl+V) или нажмите, чтобы выбрать файл', reading: 'Распознаю позицию…',
    found: 'Позиция распознана. Проверьте расстановку: если фигура определилась неверно, выберите правильную ниже и нажмите на клетку.',
    not_found: 'Не получилось найти доску на картинке. Обрежьте скриншот, чтобы доска занимала большую часть, и попробуйте ещё раз.',
    thinking: 'Stockfish считает…', best: 'Лучший ход: {m}', eval: 'Оценка: {e}', mate: 'мат в {n}', bad: 'Позиция невозможна: {r}. Исправьте расстановку.',
    need_kings: 'нужен ровно один белый и один чёрный король', check: 'король стороны, которая не ходит, под шахом', pawns: 'пешки не могут стоять на первой и последней горизонтали',
    open: 'Открыть в анализе', copied: 'FEN скопирован', sample: 'Пример', no_img: 'Это не картинка' },
}[LANG] || { drop: 'Drop a screenshot of a board here, paste it (Ctrl+V) or click to choose a file', reading: 'Reading the position…',
  found: 'Position recognised. Check it: if a piece is wrong, pick the right one below and click the square.',
  not_found: 'Could not find a board in the picture. Crop the screenshot so the board fills most of it and try again.',
  thinking: 'Stockfish is thinking…', best: 'Best move: {m}', eval: 'Evaluation: {e}', mate: 'mate in {n}', bad: 'Impossible position: {r}. Fix the setup.',
  need_kings: 'exactly one king of each colour is needed', check: 'the side not to move is in check', pawns: 'pawns cannot stand on the first or last rank',
  open: 'Open in analysis', copied: 'FEN copied', sample: 'Example', no_img: 'This is not a picture' };
const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const FILES = 'abcdefgh';

// ---------------- image helpers ----------------
function toCanvas(img, maxDim = 1000) {
  const k = Math.min(1, maxDim / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

function grayOf(data, w, h) {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  return g;
}

// gradient profiles: px[x] = Σ|I(x+1,y)−I(x,y)| over rows y0..y1, py likewise over columns
function profiles(g, w, h, x0 = 0, x1 = w, y0 = 0, y1 = h) {
  const px = new Float32Array(w), py = new Float32Array(h);
  for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let x = 0; x < w - 1; x++) px[x] += Math.abs(g[y * w + x + 1] - g[y * w + x]);
  for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) for (let y = 0; y < h - 1; y++) py[y] += Math.abs(g[(y + 1) * w + x] - g[y * w + x]);
  return [px, py];
}

// the comb of 9 equally spaced lines (board edges + square borders) that fits a profile best, for every size
function combScores(P, sMin, sMax) {
  const n = P.length;
  let mean = 0; for (const v of P) mean += v; mean = mean / n || 1;
  const at = (i) => { i = Math.round(i); let m = 0; for (let d = -1; d <= 1; d++) if (i + d >= 0 && i + d < n) m = Math.max(m, P[i + d]); return m; };
  const mid = (i) => { i = Math.round(i); return i >= 0 && i < n ? P[i] : 0; };
  const best = {};
  for (let s = sMin; s <= sMax; s++) {
    let bs = -Infinity, bx = 0;
    const q = s / 8;
    for (let x0 = 0; x0 + s < n; x0++) {
      let t = 0, m = 0, inner = Infinity;
      for (let k = 0; k <= 8; k++) { const v = at(x0 + k * q); t += v; if (k > 0 && k < 8) inner = Math.min(inner, v); }
      for (let k = 0; k < 8; k++) m += mid(x0 + (k + 0.5) * q) + mid(x0 + (k + 0.25) * q) * 0.5 + mid(x0 + (k + 0.75) * q) * 0.5;
      const sc = (t / 9 - m / 16 + inner * 0.5) / mean;
      if (sc > bs) { bs = sc; bx = x0; }
    }
    best[s] = { s: bs, x: bx };
  }
  return best;
}

function findBoard(g, w, h) {
  const minD = Math.min(w, h);
  let [px, py] = profiles(g, w, h);
  let sMin = Math.max(64, Math.round(minD * 0.28)), sMax = minD - 2;
  let cand = null;
  for (let pass = 0; pass < 3; pass++) {
    const bx = combScores(px, sMin, sMax), by = combScores(py, sMin, sMax);
    let best = null;
    for (let s = sMin; s <= sMax; s++) {
      if (!bx[s] || !by[s]) continue;
      const sc = bx[s].s + by[s].s;
      if (!best || sc > best.sc) best = { sc, s, x: bx[s].x, y: by[s].x };
    }
    if (!best) return null;
    cand = best;
    // refine: profiles restricted to the found area, sizes close to the found one
    [px, py] = profiles(g, w, h, best.x, best.x + best.s, best.y, best.y + best.s);
    sMin = Math.max(48, Math.round(best.s * 0.94)); sMax = Math.min(minD - 2, Math.round(best.s * 1.06));
  }
  return cand && cand.sc > 1.2 ? cand : null;
}

// ---------------- piece templates (rendered from our own piece set) ----------------
const TPL = {};
const NS = 28; // normalised mask size
async function loadTemplates() {
  if (TPL.ready) return;
  const codes = ['p', 'n', 'b', 'r', 'q', 'k'];
  for (const p of codes) TPL[p] = [];
  const maskOf = (draw) => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d', { willReadFrequently: true });
    draw(x);
    const d = x.getImageData(0, 0, 64, 64).data;
    const m = new Uint8Array(64 * 64);
    for (let i = 0; i < 64 * 64; i++) m[i] = d[i * 4 + 3] > 100 ? 1 : 0;
    fillHoles(m, 64);
    return m;
  };
  // 1) our own piece set (the same as Lichess uses by default)
  await Promise.all(codes.map((p) => new Promise((res) => {
    const img = new Image();
    img.onload = () => { const f = features(maskOf((x) => x.drawImage(img, 0, 0, 64, 64)), 64); if (f) TPL[p].push(f); res(); };
    img.onerror = res;
    img.src = `${BASE}pieces/w${p}.svg`;
  })));
  // 2) chess glyphs of the fonts installed on this device: more piece styles to compare with
  const glyph = { k: '\u265A', q: '\u265B', r: '\u265C', b: '\u265D', n: '\u265E', p: '\u265F' };
  const fonts = ['serif', 'sans-serif', '"DejaVu Sans"', '"Segoe UI Symbol"', '"Noto Sans Symbols2"', '"Apple Symbols"', '"Arial Unicode MS"'];
  const seen = new Set();
  for (const font of fonts) {
    const set = {};
    for (const p of codes) {
      const m = maskOf((x) => { x.font = `56px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000'; x.fillText(glyph[p], 32, 34); });
      set[p] = m;
    }
    const sig = codes.map((p) => set[p].reduce((a, v, i) => a + v * (i % 97), 0)).join(',');
    if (seen.has(sig)) continue; // the same font under another name
    seen.add(sig);
    const fs = Object.fromEntries(codes.map((p) => [p, features(set[p], 64)]));
    if (codes.some((p) => !fs[p] || fs[p].hRatio < 0.3)) continue; // no chess glyphs in this font
    for (const p of codes) TPL[p].push(fs[p]);
  }
  TPL.ready = true;
}

// shape features of a binary mask (size n×n): normalised silhouette + bbox proportions
function features(m, n) {
  let x0 = n, y0 = n, x1 = -1, y1 = -1, area = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y * n + x]) { area++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const side = Math.max(bw, bh);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const sil = new Float32Array(NS * NS);
  for (let j = 0; j < NS; j++) for (let i = 0; i < NS; i++) {
    const sx = Math.round(cx - side / 2 + (i + 0.5) * side / NS), sy = Math.round(cy - side / 2 + (j + 0.5) * side / NS);
    sil[j * NS + i] = sx >= 0 && sy >= 0 && sx < n && sy < n ? m[sy * n + sx] : 0;
  }
  // row widths profile (shape of the outline from top to bottom)
  const rows = new Float32Array(12);
  for (let k = 0; k < 12; k++) {
    const y = Math.round(y0 + (k + 0.5) * bh / 12); let c = 0;
    for (let x = 0; x < n; x++) c += m[y * n + x];
    rows[k] = c / bw;
  }
  return { sil, rows, hRatio: bh / n, aspect: bw / bh, fill: area / (bw * bh) };
}

function shapeDist(a, b) {
  let d = 0;
  for (let i = 0; i < a.sil.length; i++) d += Math.abs(a.sil[i] - b.sil[i]);
  d /= a.sil.length;
  let r = 0; for (let k = 0; k < 12; k++) r += Math.abs(a.rows[k] - b.rows[k]); r /= 12;
  return d * 1.0 + r * 0.9 + Math.abs(a.aspect - b.aspect) * 0.35 + Math.abs(a.fill - b.fill) * 0.4 + Math.abs(a.hRatio - b.hRatio) * 0.8;
}

// ---------------- classify the 64 squares ----------------
function classify(ctx, box) {
  const n = 64;
  const tmp = document.createElement('canvas'); tmp.width = tmp.height = n;
  const tx = tmp.getContext('2d', { willReadFrequently: true });
  const q = box.s / 8;
  const out = [];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    tx.clearRect(0, 0, n, n);
    tx.drawImage(ctx.canvas, box.x + f * q, box.y + r * q, q, q, 0, 0, n, n);
    const d = tx.getImageData(0, 0, n, n).data;
    // background: median colour of the outer ring
    const ring = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const e = Math.min(x, y, n - 1 - x, n - 1 - y);
      if (e >= 2 && e <= 5) ring.push(y * n + x);
    }
    const med = (ch) => { const v = ring.map((i) => d[i * 4 + ch]).sort((a, b) => a - b); return v[v.length >> 1]; };
    const bg = [med(0), med(1), med(2)];
    const m = new Uint8Array(n * n);
    let cnt = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (Math.min(x, y, n - 1 - x, n - 1 - y) < 3) continue;
      const dr = d[i * 4] - bg[0], dg = d[i * 4 + 1] - bg[1], db = d[i * 4 + 2] - bg[2];
      if (dr * dr + dg * dg + db * db > 42 * 42) { m[i] = 1; cnt++; }
    }
    // drop coordinate letters in the corners: keep the biggest connected blob only
    const blob = biggestBlob(m, n);
    let area = 0; for (const v of blob) area += v;
    if (area < n * n * 0.06) { out.push(null); continue; }
    fillHoles(blob, n);
    // colour: median brightness of the inside of the silhouette (the outline is skipped)
    const Ls = [];
    let bright = 0, dark = 0;
    for (let y = 4; y < n - 4; y++) for (let x = 4; x < n - 4; x++) {
      const i = y * n + x;
      if (!blob[i]) continue;
      let inner = true;
      for (let k = -3; k <= 3 && inner; k++) if (!blob[i + k] || !blob[i + k * n]) inner = false;
      if (!inner) continue;
      const Lv = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
      Ls.push(Lv); if (Lv > 150) bright++; else if (Lv < 110) dark++;
    }
    Ls.sort((a, b) => a - b);
    const color = Ls.length ? (Ls[Ls.length >> 1] > 135 ? 'w' : 'b') : 'w';
    const ft = features(blob, n);
    const scores = Object.fromEntries(['p', 'n', 'b', 'r', 'q', 'k'].map((p) => [p, TPL[p].length ? Math.min(...TPL[p].map((t) => shapeDist(ft, t))) : 9]));
    out.push({ color, scores, sq: FILES[f] + (8 - r) });
  }
  return out;
}

function biggestBlob(m, n) {
  const lab = new Int32Array(n * n), sizes = [0];
  let id = 0;
  for (let i = 0; i < n * n; i++) {
    if (!m[i] || lab[i]) continue;
    id++; let sz = 0; const st = [i]; lab[i] = id;
    while (st.length) {
      const k = st.pop(); sz++;
      const x = k % n, y = (k / n) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        const j = yy * n + xx; if (m[j] && !lab[j]) { lab[j] = id; st.push(j); }
      }
    }
    sizes.push(sz);
  }
  let best = 0; for (let k = 1; k < sizes.length; k++) if (sizes[k] > sizes[best]) best = k;
  const out = new Uint8Array(n * n);
  if (best) for (let i = 0; i < n * n; i++) out[i] = lab[i] === best ? 1 : 0;
  return out;
}

function fillHoles(m, n) {
  const outside = new Uint8Array(n * n), st = [];
  for (let i = 0; i < n; i++) for (const k of [i, (n - 1) * n + i, i * n, i * n + n - 1]) if (!m[k] && !outside[k]) { outside[k] = 1; st.push(k); }
  while (st.length) {
    const k = st.pop(), x = k % n, y = (k / n) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
      const j = yy * n + xx; if (!m[j] && !outside[j]) { outside[j] = 1; st.push(j); }
    }
  }
  for (let i = 0; i < n * n; i++) if (!outside[i]) m[i] = 1;
}

// pick piece types: best shape match, with exactly one king per colour and at most 8 pawns
function assign(cells) {
  const pos = {};
  const pieces = cells.filter(Boolean);
  for (const c of pieces) c.type = Object.entries(c.scores).sort((a, b) => a[1] - b[1])[0][0];
  const second = (c, not) => Object.entries(c.scores).filter(([p]) => !not.includes(p)).sort((a, b) => a[1] - b[1])[0][0];
  for (const c of pieces) if (c.type === 'p' && (c.sq[1] === '1' || c.sq[1] === '8')) c.type = second(c, ['p']);
  for (const color of ['w', 'b']) {
    const mine = pieces.filter((c) => c.color === color);
    if (!mine.length) continue;
    // at most 8 pawns: the least pawn-like extra ones take their second choice
    const gap = (c) => c.scores.p - c.scores[second(c, ['p'])];
    const pw = mine.filter((c) => c.type === 'p').sort((a, b) => gap(a) - gap(b));
    for (const c of pw.slice(8)) c.type = second(c, ['p']);
    const kings = mine.filter((c) => c.type === 'k');
    if (kings.length !== 1) {
      // the most king-like piece becomes the king, other "kings" take their second choice
      const k = mine.slice().sort((a, b) => a.scores.k - b.scores.k)[0];
      for (const c of kings) if (c !== k) c.type = Object.entries(c.scores).filter(([p]) => p !== 'k').sort((a, b) => a[1] - b[1])[0][0];
      k.type = 'k';
    }
  }
  for (const c of pieces) pos[c.sq] = c.color + c.type;
  // if White is at the top of the picture, the board is shown from Black's side
  const rowAvg = (col) => { const r = pieces.filter((c) => c.color === col).map((c) => +c.sq[1]); return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 4.5; };
  const flipped = rowAvg('w') > rowAvg('b') + 0.8;
  if (!flipped) return { pos, flipped };
  const fp = {};
  for (const [sq, code] of Object.entries(pos)) fp[FILES[7 - FILES.indexOf(sq[0])] + (9 - +sq[1])] = code;
  return { pos: fp, flipped };
}

// ---------------- FEN ----------------
function toFen(pos, turn) {
  let rows = [];
  for (let r = 8; r >= 1; r--) {
    let s = '', e = 0;
    for (let f = 0; f < 8; f++) {
      const c = pos[FILES[f] + r];
      if (!c) { e++; continue; }
      if (e) { s += e; e = 0; }
      s += c[0] === 'w' ? c[1].toUpperCase() : c[1];
    }
    rows.push(s + (e || ''));
  }
  let cs = '';
  if (pos.e1 === 'wk') { if (pos.h1 === 'wr') cs += 'K'; if (pos.a1 === 'wr') cs += 'Q'; }
  if (pos.e8 === 'bk') { if (pos.h8 === 'br') cs += 'k'; if (pos.a8 === 'br') cs += 'q'; }
  return `${rows.join('/')} ${turn} ${cs || '-'} - 0 1`;
}

function checkPos(pos, turn) {
  const v = Object.values(pos);
  if (v.filter((c) => c === 'wk').length !== 1 || v.filter((c) => c === 'bk').length !== 1) return S.need_kings;
  for (const [sq, c] of Object.entries(pos)) if (c[1] === 'p' && (sq[1] === '1' || sq[1] === '8')) return S.pawns;
  try {
    const g = new Chess(toFen(pos, turn === 'w' ? 'b' : 'w'), { skipValidation: true });
    if (g.inCheck()) return S.check;
  } catch { /* checked below */ }
  return null;
}

// ---------------- page ----------------
let pos = {}, turn = 'w', paint = null, engine = null;
const board = new Board($('#board'), { pieceUrl: (c) => `${BASE}pieces/${c}.svg` });
board.opts.onSquare = (sq, phase) => {
  if (!paint) return;
  if (phase === 'down') paint.mode = paint.code === 'x' || pos[sq] === paint.code ? 'clear' : 'set';
  if (paint.mode === 'clear') delete pos[sq]; else pos[sq] = paint.code;
  board.setPosition(pos); changed();
};
board.setPosition(pos);

const pal = $('#palette');
const codes = ['wk', 'wq', 'wr', 'wb', 'wn', 'wp', 'bk', 'bq', 'br', 'bb', 'bn', 'bp'];
pal.innerHTML = codes.map((c) => `<button type="button" data-code="${c}"><img src="${BASE}pieces/${c}.svg" alt="${c}"></button>`).join('') + '<button type="button" data-code="x" class="eraser">✕</button>';
$$('#palette button').forEach((b) => b.onclick = () => { paint = paint && paint.code === b.dataset.code ? null : { code: b.dataset.code }; $$('#palette button').forEach((x) => x.classList.toggle('on', paint && x === b)); });

$$('[data-turn]').forEach((b) => b.onclick = () => { turn = b.dataset.turn; $$('[data-turn]').forEach((x) => x.classList.toggle('on', x === b)); changed(); });
$('#flipPos').onclick = () => { const fp = {}; for (const [sq, c] of Object.entries(pos)) fp[FILES[7 - FILES.indexOf(sq[0])] + (9 - +sq[1])] = c; pos = fp; board.setPosition(pos); changed(); };
$('#copyFen').onclick = async () => { await copyText(toFen(pos, turn)); toast(S.copied); };

let timer = null;
function changed() {
  board.setArrows([]);
  $('#fenOut').value = toFen(pos, turn);
  $('#openLink').href = `${$('#openLink').dataset.base}?fen=${encodeURIComponent(toFen(pos, turn))}`;
  clearTimeout(timer);
  timer = setTimeout(analyse, 400);
}

async function analyse() {
  const bad = checkPos(pos, turn);
  const out = $('#bestOut');
  if (bad) { out.innerHTML = `<span class="muted">${fmt(S.bad, { r: bad })}</span>`; return; }
  engine = engine || new Engine();
  const fen = toFen(pos, turn);
  out.textContent = S.thinking;
  const res = await engine.analyse(fen, { depth: 18, onInfo: (info) => show(info, fen) });
  if (res && res.lines[0]) show(res.lines[0], fen);
}

function show(info, fen) {
  const uci = info.pv[0];
  if (!uci) return;
  let san = uci;
  try { const g = new Chess(fen); const m = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); san = m.san; } catch { /* keep uci */ }
  const sign = turn === 'w' ? 1 : -1;
  const e = info.mate !== null ? fmt(S.mate, { n: Math.abs(info.mate) }) : ((info.cp * sign) / 100 > 0 ? '+' : '') + ((info.cp * sign) / 100).toFixed(2);
  $('#bestOut').innerHTML = `<b>${fmt(S.best, { m: san })}</b><br><span class="muted">${fmt(S.eval, { e })} · d${info.depth}</span>`;
  board.setArrows([{ from: uci.slice(0, 2), to: uci.slice(2, 4), color: 'var(--arrow-best)', width: 17, opacity: 0.9 }]);
}

// ---------------- input ----------------
const drop = $('#drop');
const fileIn = $('#fileIn');
drop.onclick = () => fileIn.click();
fileIn.onchange = () => fileIn.files[0] && readFile(fileIn.files[0]);
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) readFile(f); });
window.addEventListener('paste', (e) => {
  const it = [...(e.clipboardData || {}).items || []].find((x) => x.type.startsWith('image/'));
  if (it) { e.preventDefault(); readFile(it.getAsFile()); }
});

function readFile(f) {
  if (!f.type.startsWith('image/')) { toast(S.no_img); return; }
  const url = URL.createObjectURL(f);
  const img = new Image();
  img.onload = () => { recognise(img); URL.revokeObjectURL(url); };
  img.src = url;
}

async function recognise(img) {
  $('#scanMsg').textContent = S.reading;
  await loadTemplates();
  await new Promise((r) => setTimeout(r, 30));
  const c = toCanvas(img);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  const g = grayOf(data, c.width, c.height);
  const box = findBoard(g, c.width, c.height);
  // preview with the detected grid
  const pv = $('#preview');
  pv.width = c.width; pv.height = c.height;
  const px = pv.getContext('2d');
  px.drawImage(c, 0, 0);
  pv.hidden = false;
  if (!box) { $('#scanMsg').textContent = S.not_found; return; }
  px.strokeStyle = '#E09A1F'; px.lineWidth = Math.max(2, c.width / 300);
  for (let k = 0; k <= 8; k++) {
    const t = box.s * k / 8;
    px.beginPath(); px.moveTo(box.x + t, box.y); px.lineTo(box.x + t, box.y + box.s); px.stroke();
    px.beginPath(); px.moveTo(box.x, box.y + t); px.lineTo(box.x + box.s, box.y + t); px.stroke();
  }
  const cells = classify(ctx, box);
  const res = assign(cells);
  pos = res.pos;
  board.setPosition(pos);
  $('#scanMsg').textContent = S.found;
  $('#result').hidden = false;
  changed();
  $('#board').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ---------------- example: draw a position the way many sites show it ----------------
$('#sampleBtn').onclick = async () => {
  const fen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5';
  const W = 760, M = 40, sq = (W - 2 * M) / 8;
  const c = document.createElement('canvas'); c.width = W; c.height = W;
  const x = c.getContext('2d');
  x.fillStyle = '#2b2a28'; x.fillRect(0, 0, W, W);
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { x.fillStyle = (r + f) % 2 ? '#B58863' : '#F0D9B5'; x.fillRect(M + f * sq, M + r * sq, sq, sq); }
  x.fillStyle = 'rgba(155,199,0,.41)'; x.fillRect(M + 5 * sq, M + 5 * sq, sq, sq); x.fillRect(M + 6 * sq, M + 7 * sq, sq, sq); // last-move highlight
  const rows = fen.split(' ')[0].split('/');
  const jobs = [];
  rows.forEach((row, r) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) { f += +ch; continue; } const code = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase(); const ff = f, rr = r; jobs.push(new Promise((res) => { const im = new Image(); im.onload = () => { x.drawImage(im, M + ff * sq, M + rr * sq, sq, sq); res(); }; im.src = `${BASE}pieces/${code}.svg`; })); f++; } });
  await Promise.all(jobs);
  const img = new Image();
  img.onload = () => recognise(img);
  img.src = c.toDataURL();
};
