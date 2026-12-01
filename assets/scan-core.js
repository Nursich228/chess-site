// Chess position recognition from a picture of a 2D board. Pure functions, no page UI.
const BASE = new URL('./', import.meta.url).href;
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

// how much an area looks like a chessboard: corners of the squares alternate between two colours
function cbScore(g, w, h, x, y, s) {
  if (x < -2 || y < -2 || x + s > w + 2 || y + s > h + 2 || s < 48) return -1;
  const q = s / 8, V = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const vs = [];
    for (const [fx, fy] of [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88], [0.5, 0.1], [0.1, 0.5]]) {
      const px = Math.min(w - 1, Math.max(0, Math.round(x + (c + fx) * q))), py = Math.min(h - 1, Math.max(0, Math.round(y + (r + fy) * q)));
      vs.push(g[py * w + px]);
    }
    vs.sort((a, b) => a - b);
    V.push((vs[2] + vs[3]) / 2);
  }
  const med = (v) => { const t = v.slice().sort((a, b) => a - b); return (t[(t.length - 1) >> 1] + t[t.length >> 1]) / 2; };
  const A = V.filter((_, i) => ((i >> 3) + (i & 7)) % 2 === 0), B = V.filter((_, i) => ((i >> 3) + (i & 7)) % 2 === 1);
  const ma = med(A), mb = med(B), sign = ma >= mb ? 1 : -1;
  const spread = (v, m) => med(v.map((t) => Math.abs(t - m)));
  // every row and every column must alternate: a row of the page outside the board does not
  let worst = Infinity;
  for (let k = 0; k < 8; k++) {
    const ra = [], rb = [], ca = [], cb = [];
    for (let j = 0; j < 8; j++) {
      ((k + j) % 2 ? rb : ra).push(V[k * 8 + j]);
      ((k + j) % 2 ? cb : ca).push(V[j * 8 + k]);
    }
    worst = Math.min(worst, sign * (med(ra) - med(rb)), sign * (med(ca) - med(cb)));
  }
  return Math.max(0, worst) / (spread(A, ma) + spread(B, mb) + 4);
}

export function findBoard(g, w, h) {
  const minD = Math.min(w, h);
  const [px0, py0] = profiles(g, w, h);
  const sMin0 = Math.max(64, Math.round(minD * 0.2)), sMax0 = minD - 2;
  const bx = combScores(px0, sMin0, sMax0), by = combScores(py0, sMin0, sMax0);
  // candidate sizes: the best comb fits
  const cands = [];
  for (let s = sMin0; s <= sMax0; s++) if (bx[s] && by[s]) cands.push({ sc: bx[s].s + by[s].s, s, x: bx[s].x, y: by[s].x });
  cands.sort((a, b) => b.sc - a.sc);
  const picked = [];
  for (const c of cands) { if (picked.length >= 6) break; if (picked.every((p) => Math.abs(p.s - c.s) > p.s * 0.04 || Math.abs(p.x - c.x) > 6 || Math.abs(p.y - c.y) > 6)) picked.push(c); }
  // plus a direct search for the checkerboard pattern on a small copy of the picture
  {
    const k = Math.min(1, 320 / Math.max(w, h)), sw = Math.max(8, Math.round(w * k)), sh = Math.max(8, Math.round(h * k));
    const sg = new Float32Array(sw * sh);
    for (let yy = 0; yy < sh; yy++) for (let xx = 0; xx < sw; xx++) sg[yy * sw + xx] = g[Math.min(h - 1, Math.round(yy / k)) * w + Math.min(w - 1, Math.round(xx / k))];
    const found = [];
    const smin = Math.min(sw, sh) * 0.2, smax = Math.min(sw, sh);
    for (let s = smax; s >= smin; s *= 0.96) {
      const st = Math.max(1, s / 16);
      const xs = [], ys = [];
      for (let x = 0; x + s <= sw + 1; x += st) xs.push(x);
      for (let y = 0; y + s <= sh + 1; y += st) ys.push(y);
      if (sw - s >= 0) xs.push(sw - s, (sw - s) / 2);
      if (sh - s >= 0) ys.push(sh - s, (sh - s) / 2);
      for (const y of ys) for (const x of xs) {
        const v = cbScore(sg, sw, sh, x, y, s);
        if (v > 0.5) found.push({ v, x, y, s });
      }
    }
    found.sort((a, b) => b.v - a.v);
    // local refinement of the best hits: quarter-square steps
    for (const f of found.slice(0, 6)) {
      const st = f.s / 32; let b = f;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const v = cbScore(sg, sw, sh, f.x + dx * st, f.y + dy * st, f.s); if (v > b.v) b = { v, x: f.x + dx * st, y: f.y + dy * st, s: f.s }; }
      Object.assign(f, b);
    }
    found.sort((a, b) => b.v - a.v);
    for (const f of found.slice(0, 4)) picked.push({ s: f.s / k, x: f.x / k, y: f.y / k, sc: 0 });
  }
  // refine each candidate: size steps of one square and shifts of one square, judged by the checkerboard pattern
  let best = null;
  for (const c of picked) {
    for (const ks of [1, 7 / 8, 8 / 7, 6 / 8, 8 / 6]) {
      const s = c.s * ks, q = s / 8;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = c.x + dx * q * (ks === 1 ? 1 : 0.5), y = c.y + dy * q * (ks === 1 ? 1 : 0.5);
        const v = cbScore(g, w, h, x, y, s);
        if (v > 0 && (!best || v > best.v)) best = { v, x, y, s };
      }
    }
  }
  if (!best || best.v < 0.4) return picked.length ? { x: picked[0].x, y: picked[0].y, s: picked[0].s, sc: 0 } : null;
  // fine alignment: the comb again, only around the chosen board
  const [px, py] = profiles(g, w, h, best.x, best.x + best.s, best.y, best.y + best.s);
  const lo = Math.max(48, Math.round(best.s * 0.97)), hi = Math.min(minD - 1, Math.round(best.s * 1.03));
  const fx = combScores(px, lo, hi), fy = combScores(py, lo, hi);
  let fine = null;
  for (let s = lo; s <= hi; s++) {
    if (!fx[s] || !fy[s]) continue;
    if (Math.abs(fx[s].x - best.x) > best.s / 16 || Math.abs(fy[s].x - best.y) > best.s / 16) continue;
    const sc = fx[s].s + fy[s].s;
    if (!fine || sc > fine.sc) fine = { sc, s, x: fx[s].x, y: fy[s].x };
  }
  if (fine && cbScore(g, w, h, fine.x, fine.y, fine.s) >= best.v * 0.9) return { x: fine.x, y: fine.y, s: fine.s, sc: best.v };
  return { x: best.x, y: best.y, s: best.s, sc: best.v };
}

// ---------------- piece templates (rendered from our own piece set) ----------------
const TPL = {};
const NS = 28; // normalised mask size
export async function loadTemplates() {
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
export function toFen(pos, turn) {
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


// whole pipeline: picture -> {canvas, box, pos, flipped} (box is null when no board was found)
export async function recognizeImage(img) {
  await loadTemplates();
  const c = toCanvas(img);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  const g = grayOf(data, c.width, c.height);
  const box = findBoard(g, c.width, c.height);
  if (!box) return { canvas: c, box: null };
  const cells = classify(ctx, box);
  const res = assign(cells);
  return { canvas: c, box, cells, pos: res.pos, flipped: res.flipped };
}

// ---------------- learned classifier: features of one square ----------------
const FN = 32;
let fcv = null, fcx = null;
export const FEATURE_LEN = 256 + 64 + 144 + 8;
export function squareFeatures(src, x, y, q) {
  if (!fcv) { fcv = document.createElement('canvas'); fcv.width = fcv.height = FN; fcx = fcv.getContext('2d', { willReadFrequently: true }); }
  fcx.imageSmoothingQuality = 'high';
  fcx.clearRect(0, 0, FN, FN);
  fcx.drawImage(src, x, y, q, q, 0, 0, FN, FN);
  const d = fcx.getImageData(0, 0, FN, FN).data;
  const N = FN * FN, R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N), L = new Float32Array(N);
  for (let i = 0; i < N; i++) { R[i] = d[i * 4] / 255; G[i] = d[i * 4 + 1] / 255; B[i] = d[i * 4 + 2] / 255; L[i] = 0.299 * R[i] + 0.587 * G[i] + 0.114 * B[i]; }
  // background: median of a thin ring along the square's edge
  const ring = [];
  for (let yy = 0; yy < FN; yy++) for (let xx = 0; xx < FN; xx++) { const e = Math.min(xx, yy, FN - 1 - xx, FN - 1 - yy); if (e >= 1 && e <= 2) ring.push(yy * FN + xx); }
  const med = (A) => { const v = ring.map((i) => A[i]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const br = med(R), bg = med(G), bb = med(B), bl = 0.299 * br + 0.587 * bg + 0.114 * bb;
  const D = new Float32Array(N);
  for (let i = 0; i < N; i++) D[i] = Math.min(1, Math.hypot(R[i] - br, G[i] - bg, B[i] - bb) * 1.6);
  const f = new Float32Array(FEATURE_LEN);
  let o = 0;
  // 1) difference from the background, 16x16 (keeps size and position of the piece)
  for (let yy = 0; yy < 16; yy++) for (let xx = 0; xx < 16; xx++) { const i = yy * 2 * FN + xx * 2; f[o++] = (D[i] + D[i + 1] + D[i + FN] + D[i + FN + 1]) / 4; }
  // 2) brightness relative to the background, 8x8, only where the piece is
  for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 8; xx++) {
    let s = 0, w = 0;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const i = (yy * 4 + a) * FN + xx * 4 + b; s += (L[i] - bl) * D[i]; w += D[i]; }
    f[o++] = w > 0.5 ? s / w : 0;
  }
  // 3) HOG: 4x4 cells of 8x8 px, 9 orientation bins, on the brightness image
  const hog = new Float32Array(144);
  for (let yy = 1; yy < FN - 1; yy++) for (let xx = 1; xx < FN - 1; xx++) {
    const i = yy * FN + xx, gx = L[i + 1] - L[i - 1], gy = L[i + FN] - L[i - FN];
    const m = Math.hypot(gx, gy); if (m < 1e-4) continue;
    let ang = Math.atan2(gy, gx); if (ang < 0) ang += Math.PI;
    const bin = Math.min(8, Math.floor(ang / Math.PI * 9));
    hog[((yy >> 3) * 4 + (xx >> 3)) * 9 + bin] += m;
  }
  let hn = 0; for (const v of hog) hn += v * v; hn = Math.sqrt(hn) + 1e-6;
  for (const v of hog) f[o++] = v / hn;
  // 4) a few global numbers
  let occ = 0, bright = 0, dark = 0, sx0 = FN, sx1 = -1, sy0 = FN, sy1 = -1, inner = 0, innerL = 0;
  for (let yy = 0; yy < FN; yy++) for (let xx = 0; xx < FN; xx++) {
    const i = yy * FN + xx;
    if (D[i] > 0.2) { occ++; if (L[i] > 0.65) bright++; if (L[i] < 0.35) dark++; if (xx < sx0) sx0 = xx; if (xx > sx1) sx1 = xx; if (yy < sy0) sy0 = yy; if (yy > sy1) sy1 = yy; }
    if (xx > 8 && xx < 24 && yy > 8 && yy < 26 && D[i] > 0.2) { inner++; innerL += L[i]; }
  }
  f[o++] = occ / N; f[o++] = bright / (occ + 1); f[o++] = dark / (occ + 1); f[o++] = bl;
  f[o++] = sx1 >= 0 ? (sx1 - sx0) / FN : 0; f[o++] = sy1 >= 0 ? (sy1 - sy0) / FN : 0; f[o++] = inner ? innerL / inner - bl : 0; f[o++] = sy1 >= 0 ? sy0 / FN : 1;
  return f;
}

// ---------------- learned classifier: model and position ----------------
let MODEL = null, MODELS = [];
export async function loadModel() {
  if (MODEL) return MODEL;
  const deq = (o) => { const raw = Uint8Array.from(atob(o.q), (c) => c.charCodeAt(0)); const q = new Int8Array(raw.buffer); const [r, c] = o.shape; const w = new Float32Array(r * c); for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) w[i * c + j] = q[i * c + j] * o.scale[j]; return { w, r, c }; };
  const files = window.SCAN_MODELS || ['scan-model.json'];
  MODELS = await Promise.all(files.map(async (f) => { const m = await (await fetch(`${BASE}${f}`)).json(); return { classes: m.classes, mu: Float32Array.from(m.mu), sd: Float32Array.from(m.sd), W1: deq(m.W1), b1: Float32Array.from(m.b1), W2: deq(m.W2), b2: Float32Array.from(m.b2) }; }));
  MODEL = MODELS[0];
  return MODEL;
}
function predict(f) {
  if (MODELS.length > 1) { const ps = MODELS.map((m) => predictOne(m, f)); const out = ps[0]; for (let i = 1; i < ps.length; i++) for (let k = 0; k < out.length; k++) out[k] += ps[i][k]; for (let k = 0; k < out.length; k++) out[k] /= ps.length; return out; }
  return predictOne(MODEL, f);
}
function predictOne(M, f) {
  const D = M.W1.r, H = M.W1.c, C = M.W2.c;
  const x = new Float32Array(D); for (let i = 0; i < D; i++) x[i] = (f[i] - M.mu[i]) / M.sd[i];
  const h = new Float32Array(H);
  for (let j = 0; j < H; j++) { let s = M.b1[j]; for (let i = 0; i < D; i++) s += x[i] * M.W1.w[i * H + j]; h[j] = s > 0 ? s : 0; }
  const z = new Float32Array(C); let mx = -1e9;
  for (let k = 0; k < C; k++) { let s = M.b2[k]; for (let j = 0; j < H; j++) s += h[j] * M.W2.w[j * C + k]; z[k] = s; if (s > mx) mx = s; }
  let sum = 0; for (let k = 0; k < C; k++) { z[k] = Math.exp(z[k] - mx); sum += z[k]; }
  for (let k = 0; k < C; k++) z[k] /= sum;
  return z;
}

// probabilities for the 64 squares (screen order: row 0 = top), with the position decided under chess constraints
export function readBoard(canvas, box) {
  const q = box.s / 8, P = [];
  // average over three slightly shifted crops: more robust to a board found a pixel or two off
  const offs = [[0, 0, 1], [-0.03, -0.03, 1.02], [0.03, 0.03, 0.98]];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    let acc = null;
    for (const [ox, oy, ks] of offs) {
      const qq = q * ks, p = predict(squareFeatures(canvas, box.x + c * q + ox * q + (q - qq) / 2, box.y + r * q + oy * q + (q - qq) / 2, qq));
      if (!acc) acc = p; else for (let k = 0; k < p.length; k++) acc[k] += p[k];
    }
    for (let k = 0; k < acc.length; k++) acc[k] /= offs.length;
    P.push(acc);
  }
  const cls = MODEL.classes;
  const lab = P.map((p) => { let b = 0; for (let k = 1; k < p.length; k++) if (p[k] > p[b]) b = k; return b; });
  // orientation: white pieces are mostly at the bottom of the picture unless the board is shown from Black's side
  let ws = 0, wn = 0, bs = 0, bn = 0;
  lab.forEach((k, i) => { const r = i >> 3; if (k >= 1 && k <= 6) { ws += r; wn++; } else if (k >= 7) { bs += r; bn++; } });
  // kings and pawns weigh more: they tell the side best
  let kw = -1, kb = -1;
  const flipped = wn && bn ? ws / wn < bs / bn - 0.3 : false;
  const rankOf = (i) => { const r = i >> 3; return flipped ? r + 1 : 8 - r; };
  const best = (p, banned) => { let b = 0, bv = -1; for (let k = 0; k < p.length; k++) if (!banned.includes(k) && p[k] > bv) { bv = p[k]; b = k; } return b; };
  // no pawns on the first or last rank
  lab.forEach((k, i) => { if ((k === 1 || k === 7) && (rankOf(i) === 1 || rankOf(i) === 8)) lab[i] = best(P[i], [1, 7]); });
  // exactly one king of each colour: the most king-like square among plausible ones
  for (const [K, others] of [[6, [6]], [12, [12]]]) {
    let bi = -1, bv = -1;
    P.forEach((p, i) => { if (p[K] > bv) { bv = p[K]; bi = i; } });
    lab.forEach((k, i) => { if (k === K && i !== bi) lab[i] = best(P[i], others); });
    if (bi >= 0 && bv > 0.02) lab[bi] = K;
  }
  // at most 8 pawns per colour
  for (const Pn of [1, 7]) {
    const idx = lab.map((k, i) => (k === Pn ? i : -1)).filter((i) => i >= 0).sort((a, b) => P[b][Pn] - P[a][Pn]);
    for (const i of idx.slice(8)) lab[i] = best(P[i], [Pn]);
  }
  const pos = {}, unsure = [];
  lab.forEach((k, i) => {
    const c = i & 7, sq = FILES[flipped ? 7 - c : c] + rankOf(i);
    if (P[i][k] < 0.75) unsure.push(sq);   // the model is not sure: ask the user to check this square
    if (k) pos[sq] = cls[k];
  });
  return { pos, flipped, unsure, probs: P };
}

export async function recognizeImage2(img) {
  await loadModel();
  const c = toCanvas(img);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  const box = findBoard(grayOf(data, c.width, c.height), c.width, c.height);
  if (!box) return { canvas: c, box: null };
  const res = readBoard(c, box);
  return { canvas: c, box, pos: res.pos, flipped: res.flipped, unsure: res.unsure };
}
