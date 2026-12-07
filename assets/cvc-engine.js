// "Chess vs Checkers" on one 8x8 board: sixteen checkers (white, ranks 2-3, move first) against the sixteen chess pieces
// (black, the usual army). Based on the "Chess vs checkers" variant by Daniil Frolov (chessvariants.com), balanced for
// play here:
//  - a checker man steps one square diagonally forward; it captures by jumping over an adjacent enemy piece in any of
//    the eight directions onto the empty square right behind it, several pieces in one move (pieces are removed after
//    the move, none can be jumped twice); a man reaching the 8th rank becomes a king (during a capture it goes on as a
//    king); a king moves and captures like a queen, any distance in eight directions;
//  - chess pieces move as in chess (no castling, no en passant); a pawn reaching the 1st rank becomes a queen;
//  - captures are compulsory for both sides (the choice between captures is free; a capture is finished to the end);
//  - checkers win by capturing the king; chess wins by capturing every checker; a side with no move loses;
//  - draw: the same position three times, or 50 moves in a row without a capture (tracked by the caller).
// Board: 64 squares, index = row*8 + col, row 0 = rank 8. 1/2 = checker man/king (side +1),
// 11..16 = chess pawn, knight, bishop, rook, queen, king (side -1).
export const FILES = 'abcdefgh';
export const sqName = (i) => FILES[i & 7] + (8 - (i >> 3));
export const sqIndex = (n) => (8 - parseInt(n[1], 10)) * 8 + FILES.indexOf(n[0]);
export const CK = 1, CH = -1;
export const MAN = 1, CKING = 2, P = 11, N = 12, B = 13, R = 14, Q = 15, K = 16;
export const sideOf = (p) => (p ? (p < 10 ? CK : CH) : 0);
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const ALL8 = [...DIAG, ...ORTHO];
const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

// setup: 'm12' twelve checkers on the dark squares vs the army without the f8 bishop;
// 'm16' sixteen checkers filling ranks 2-3 vs the full army; 'm24' ranks 1-3 full vs the full army
export function startBoard(setup = 'm16') {
  const b = new Array(64).fill(0);
  const back = setup.startsWith('m12') ? [R, N, B, Q, K, 0, N, R] : [R, N, B, Q, K, B, N, R];
  if (setup.endsWith('nq')) back[3] = 0;
  for (let c = 0; c < 8; c++) { b[c] = back[c]; b[8 + c] = P; }
  const dark = setup.startsWith('m12');
  const rows = dark || setup.startsWith('m24') ? [5, 6, 7] : [5, 6];
  for (const r of rows) for (let c = 0; c < 8; c++) if (!dark || (r + c) % 2 === 1) b[r * 8 + c] = MAN;
  return b;
}

// ---------- checkers moves (Russian rules) ----------
function ckCaptures(b, from, out, rules = RULES) {
  const piece = b[from];
  const DIRS = rules.ckOrtho ? ALL8 : DIAG;
  const taken = new Set();
  const dfs = (sq, isKing, path, caps) => {
    let found = false;
    const r0 = sq >> 3, c0 = sq & 7;
    for (const [dr, dc] of DIRS) {
      if (isKing) {
        let r = r0 + dr, c = c0 + dc;
        while (inside(r, c) && b[r * 8 + c] === 0) { r += dr; c += dc; }
        if (!inside(r, c)) continue;
        const v = r * 8 + c;
        if (sideOf(b[v]) !== CH || taken.has(v)) continue;
        let lr = r + dr, lc = c + dc;
        const lands = [];
        while (inside(lr, lc) && b[lr * 8 + lc] === 0) { lands.push(lr * 8 + lc); lr += dr; lc += dc; }
        if (!lands.length) continue;
        taken.add(v);
        // Russian rule: if some landing squares allow a further capture, only those may be used
        const further = [], plain = [];
        for (const l of lands) { const sub = []; probe(l, true, sub); (sub.length ? further : plain).push(l); }
        for (const l of (further.length ? further : plain)) { found = true; dfs(l, true, [...path, l], [...caps, v]); }
        taken.delete(v);
      } else {
        const r = r0 + dr, c = c0 + dc, lr = r + dr, lc = c + dc;
        if (!inside(lr, lc)) continue;
        const v = r * 8 + c, l = lr * 8 + lc;
        if (sideOf(b[v]) !== CH || taken.has(v) || b[l] !== 0) continue;
        taken.add(v);
        found = true;
        dfs(l, lr === 0, [...path, l], [...caps, v]);
        taken.delete(v);
      }
    }
    if (!found && caps.length) out.push({ from, to: sq, path, captured: caps, promote: !isKingAtStart && isKing, side: CK, piece });
  };
  // can the piece capture anything from square sq (one jump)?
  const probe = (sq, isKing, sub) => {
    const r0 = sq >> 3, c0 = sq & 7;
    for (const [dr, dc] of DIRS) {
      let r = r0 + dr, c = c0 + dc;
      if (isKing) while (inside(r, c) && b[r * 8 + c] === 0) { r += dr; c += dc; }
      if (!inside(r, c)) continue;
      const v = r * 8 + c;
      if (sideOf(b[v]) !== CH || taken.has(v)) continue;
      const lr = r + dr, lc = c + dc;
      if (inside(lr, lc) && b[lr * 8 + lc] === 0) { sub.push(v); return; }
    }
  };
  const isKingAtStart = piece === CKING;
  b[from] = 0; // the moving piece does not block its own path
  dfs(from, isKingAtStart, [from], []);
  b[from] = piece;
}
function ckQuiet(b, from, out, rules = RULES) {
  const piece = b[from], r0 = from >> 3, c0 = from & 7;
  if (piece === MAN) {
    for (const dc of [-1, 1]) {
      const r = r0 - 1, c = c0 + dc;
      if (inside(r, c) && b[r * 8 + c] === 0) out.push({ from, to: r * 8 + c, path: [from, r * 8 + c], captured: [], promote: r === 0, side: CK, piece });
    }
  } else {
    for (const [dr, dc] of (rules.ckOrtho ? ALL8 : DIAG)) {
      let r = r0 + dr, c = c0 + dc;
      while (inside(r, c) && b[r * 8 + c] === 0) { out.push({ from, to: r * 8 + c, path: [from, r * 8 + c], captured: [], promote: false, side: CK, piece }); r += dr; c += dc; }
    }
  }
}

// ---------- chess moves ----------
function chMoves(b, from, out) {
  const p = b[from], r0 = from >> 3, c0 = from & 7;
  const add = (to) => { const t = b[to]; out.push({ from, to, path: [from, to], captured: t ? [to] : [], promote: p === P && (to >> 3) === 7, side: CH, piece: p }); };
  if (p === P) {
    const r = r0 + 1;
    if (r > 7) return;
    if (b[r * 8 + c0] === 0) {
      add(r * 8 + c0);
      if (r0 === 1 && b[(r0 + 2) * 8 + c0] === 0) add((r0 + 2) * 8 + c0);
    }
    for (const dc of [-1, 1]) { const c = c0 + dc; if (inside(r, c) && sideOf(b[r * 8 + c]) === CK) add(r * 8 + c); }
    return;
  }
  if (p === N || p === K) {
    for (const [dr, dc] of (p === N ? KN : ALL8)) {
      const r = r0 + dr, c = c0 + dc;
      if (!inside(r, c)) continue;
      const t = b[r * 8 + c];
      if (!t || sideOf(t) === CK) add(r * 8 + c);
    }
    return;
  }
  const dirs = p === B ? DIAG : p === R ? ORTHO : ALL8;
  for (const [dr, dc] of dirs) {
    let r = r0 + dr, c = c0 + dc;
    while (inside(r, c)) {
      const t = b[r * 8 + c];
      if (!t) add(r * 8 + c);
      else { if (sideOf(t) === CK) add(r * 8 + c); break; }
      r += dr; c += dc;
    }
  }
}

// ckMust / chMust: is capturing compulsory for checkers / chess; ckOrtho: checkers also capture along files and ranks.
// The defaults were chosen after engine self-play: with 16 checkers capturing in all eight directions and captures
// compulsory for both sides the game is close (the plain diagonal version is a sure win for the chess pieces).
export const RULES = { ckMust: true, chMust: true, ckOrtho: true };
export const SETUP = 'm16';
export function generateMoves(b, side, rules = RULES) {
  const caps = [], quiet = [];
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || sideOf(p) !== side) continue;
    if (side === CK) { ckCaptures(b, i, caps, rules); ckQuiet(b, i, quiet, rules); }
    else {
      const ms = []; chMoves(b, i, ms);
      for (const m of ms) (m.captured.length ? caps : quiet).push(m);
    }
  }
  const must = side === CK ? rules.ckMust : rules.chMust;
  if (must && caps.length) return caps;
  return caps.concat(quiet);
}

export function applyMove(b, m) {
  const nb = b.slice();
  let p = nb[m.from];
  nb[m.from] = 0;
  for (const c of m.captured) nb[c] = 0;
  if (m.promote) p = p === P ? Q : CKING;
  nb[m.to] = p;
  return nb;
}

export function hasKing(b) { for (let i = 0; i < 64; i++) if (b[i] === K) return true; return false; }
export function countCk(b) { let n = 0; for (let i = 0; i < 64; i++) if (b[i] && b[i] < 10) n++; return n; }
// The king can be taken by the checkers on their next move
export function kingAttacked(b, rules = RULES) {
  let k = -1;
  for (let i = 0; i < 64; i++) if (b[i] === K) { k = i; break; }
  if (k < 0) return false;
  const caps = [];
  for (let i = 0; i < 64; i++) if (b[i] && b[i] < 10) ckCaptures(b, i, caps, rules);
  return caps.some((m) => m.captured.includes(k));
}
// winner: 1 checkers, -1 chess, 0 none yet (repetition / 50-move draws are tracked by the caller)
export function result(b, side, rules = RULES) {
  if (!hasKing(b)) return CK;
  if (!countCk(b)) return CH;
  if (!generateMoves(b, side, rules).length) return -side;
  return 0;
}

const FIG = { 11: '', 12: '♞', 13: '♝', 14: '♜', 15: '♛', 16: '♚' };
export function moveToString(m) {
  if (m.side === CK) return m.path.map(sqName).join(m.captured.length ? ':' : '-');
  return FIG[m.piece] + sqName(m.from) + (m.captured.length ? '×' : '-') + sqName(m.to) + (m.promote ? '=♛' : '');
}
export const posKey = (b, side) => side + ':' + b.join(',');

// ---------- evaluation & search ----------
const VAL = { 1: 260, 2: 720, 11: 100, 12: 300, 13: 320, 14: 480, 15: 900, 16: 0 };
export const WIN = 100000;
// from the checkers' point of view
export function evaluate(b) {
  let s = 0, king = -1;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p) continue;
    const r = i >> 3, c = i & 7;
    if (p === MAN) s += VAL[1] + (7 - r) * 9 + (c > 0 && c < 7 ? 6 : 0);
    else if (p === CKING) s += VAL[2];
    else if (p === K) king = i;
    else {
      s -= VAL[p];
      if (p === P) s -= r * 7;
      else if (p !== R) s -= (r > 1 ? 10 : 0); // developed pieces
    }
  }
  return s;
}

function orderMoves(ms, b) {
  return ms.sort((x, y) => {
    const vx = x.captured.reduce((a, q) => a + (b[q] === K ? 50000 : VAL[b[q]] || 0), 0) + (x.promote ? 600 : 0);
    const vy = y.captured.reduce((a, q) => a + (b[q] === K ? 50000 : VAL[b[q]] || 0), 0) + (y.promote ? 600 : 0);
    return vy - vx;
  });
}

let nodes = 0, deadline = 0, stopped = false;
function search(b, side, depth, alpha, beta, ply, rules) {
  if ((++nodes & 1023) === 0 && Date.now() > deadline) stopped = true;
  if (stopped) return 0;
  if (!hasKing(b)) return side === CK ? WIN - ply : -WIN + ply;
  const moves = generateMoves(b, side, rules);
  if (!moves.length) return -WIN + ply;
  if (!countCk(b)) return side === CH ? WIN - ply : -WIN + ply;
  if (depth <= 0) {
    // quiescence: keep looking at captures (and forced capture sequences) a few plies deep
    const stand = side * evaluate(b);
    const caps = moves.filter((m) => m.captured.length);
    const forced = side === CH && rules.chMust && caps.length;
    if (depth <= -6 || (!caps.length)) return stand;
    let best = forced ? -Infinity : stand;
    if (!forced && best >= beta) return best;
    if (best > alpha) alpha = best;
    for (const m of orderMoves(caps, b)) {
      const v = -search(applyMove(b, m), -side, depth - 1, -beta, -alpha, ply + 1, rules);
      if (stopped) return 0;
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }
  let best = -Infinity;
  for (const m of orderMoves(moves, b)) {
    const v = -search(applyMove(b, m), -side, depth - 1, -beta, -alpha, ply + 1, rules);
    if (stopped) return 0;
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

// Scores every root move (side-to-move view, centi-units) with iterative deepening.
// Returns {depth, lines: [{move, score}]} best first.
export function analyse(b, side, { maxDepth = 6, timeMs = 1500, multiPv = 99, rules = RULES } = {}) {
  const root = orderMoves(generateMoves(b, side, rules), b);
  if (!root.length) return { depth: 0, lines: [] };
  deadline = Date.now() + timeMs; stopped = false; nodes = 0;
  let order = root.map((m) => ({ move: m, score: 0 }));
  let last = null;
  for (let d = 1; d <= maxDepth; d++) {
    const scored = [];
    for (const it of order) {
      let alpha = -Infinity;
      if (scored.length >= multiPv) alpha = scored.map((x) => x.score).sort((x, y) => y - x)[multiPv - 1];
      const v = -search(applyMove(b, it.move), -side, d - 1, -Infinity, -alpha, 1, rules);
      if (stopped) break;
      scored.push({ move: it.move, score: v });
    }
    if (stopped && last) break;
    if (scored.length < order.length) { if (!last) last = { depth: d, lines: scored.sort((x, y) => y.score - x.score) }; break; }
    scored.sort((x, y) => y.score - x.score);
    order = scored;
    last = { depth: d, lines: scored.map((x) => ({ ...x })) };
    if (Math.abs(scored[0].score) > WIN - 1000) break;
    if (root.length === 1 && d >= 2) break;
  }
  return last;
}
