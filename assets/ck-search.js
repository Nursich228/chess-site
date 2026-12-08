// Depth-limited alpha-beta for checkers and draughts with a transposition table and history move ordering.
// Used by the analysis workers (ck-pool-worker.js). C is a rules module: checkers-engine.js or a draughts.js rules() object.
// Scores are from the point of view of the side to move, in centi-units; a win is SCORE_WIN minus the distance in plies.
export function makeSearch(C, { giveaway = false, ttBits = 18 } = {}) {
  const NN = (C.N || 8) * (C.N || 8);
  const WIN = C.SCORE_WIN, MATE = WIN - 1000;
  // 30-bit Zobrist keys (small integers stay unboxed)
  const ZL = new Int32Array(NN * 5), ZH = new Int32Array(NN * 5);
  let seed = 0x2545f491;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed & 0x3fffffff; };
  for (let i = 0; i < NN * 5; i++) { ZL[i] = rnd(); ZH[i] = rnd(); }
  const SL = rnd(), SH = rnd();
  let KL = 0, KH = 0;
  function hash(b, side) {
    let l = 0, h = 0;
    for (let i = 0; i < NN; i++) {
      const p = b[i];
      if (p) { const k = i * 5 + p + 2; l ^= ZL[k]; h ^= ZH[k]; }
    }
    if (side < 0) { l ^= SL; h ^= SH; }
    KL = l; KH = h;
  }

  const SIZE = 1 << ttBits, MASK = SIZE - 1;
  const tKey = new Int32Array(SIZE), tScore = new Int32Array(SIZE), tMove = new Int32Array(SIZE);
  const tDepth = new Int8Array(SIZE), tFlag = new Uint8Array(SIZE);
  const EXACT = 1, LOWER = 2, UPPER = 3;
  const histT = new Int32Array(NN * NN);
  const code = (m) => m.from * 128 + m.to + 1;

  let nodes = 0, deadline = Infinity, stopped = false;

  function order(moves, ttMv) {
    if (moves.length < 2) return moves;
    for (const m of moves) {
      m.k = ttMv && code(m) === ttMv ? 2e9 : m.captured.length * 1e7 + (m.promote ? 5e6 : 0) + histT[m.from * NN + m.to];
    }
    return moves.sort((a, b) => b.k - a.k);
  }

  function negamax(b, side, depth, alpha, beta, ply) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) stopped = true;
    if (stopped) return 0;
    hash(b, side);
    const kh = KH, idx = KL & MASK;
    let ttMv = 0;
    if (tFlag[idx] && tKey[idx] === kh) {
      ttMv = tMove[idx];
      if (tDepth[idx] >= depth) {
        let s = tScore[idx];
        if (s > MATE) s -= ply; else if (s < -MATE) s += ply;
        const f = tFlag[idx];
        if (f === EXACT || (f === LOWER && s >= beta) || (f === UPPER && s <= alpha)) return s;
      }
    }
    const moves = C.generateMoves(b, side);
    if (!moves.length) return giveaway ? WIN - ply : -WIN + ply;
    const forced = moves[0].captured.length > 0;
    if (depth <= 0 && !forced) return side * C.evaluate(b);
    if (depth <= -8) return side * C.evaluate(b);
    order(moves, ttMv);
    const a0 = alpha;
    let best = -Infinity, bestMv = 0;
    let first = true;
    for (const m of moves) {
      const nb = C.applyMove(b, m);
      let v;
      if (first) v = -negamax(nb, -side, depth - 1, -beta, -alpha, ply + 1);
      else { // principal variation search: prove the move is no better with a null window, re-search if it is
        v = -negamax(nb, -side, depth - 1, -alpha - 1, -alpha, ply + 1);
        if (!stopped && v > alpha && v < beta) v = -negamax(nb, -side, depth - 1, -beta, -alpha, ply + 1);
      }
      first = false;
      if (stopped) return 0;
      if (v > best) { best = v; bestMv = code(m); }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (!m.captured.length && depth > 0) { const h = m.from * NN + m.to; histT[h] = Math.min(4e6, histT[h] + depth * depth); }
        break;
      }
    }
    tKey[idx] = kh;
    tFlag[idx] = best <= a0 ? UPPER : best >= beta ? LOWER : EXACT;
    tDepth[idx] = Math.max(-128, Math.min(127, depth));
    tScore[idx] = best > MATE ? best + ply : best < -MATE ? best - ply : best;
    tMove[idx] = bestMv;
    return best;
  }

  // main line from the table, starting in position b with s to move
  function pvFrom(b, s, maxLen) {
    const out = [], seen = new Set();
    for (let k = 0; k < maxLen; k++) {
      hash(b, s);
      let idx = KL & MASK;
      if (!tFlag[idx] || tKey[idx] !== KH || !tMove[idx]) { // not in the table any more: a short search fills it
        if (!C.generateMoves(b, s).length) break;
        const kh = KH, i0 = idx, save = deadline;
        deadline = Infinity;
        negamax(b, s, 3, -Infinity, Infinity, 0);
        deadline = save;
        idx = i0;
        if (!tFlag[idx] || tKey[idx] !== kh || !tMove[idx]) break;
        hash(b, s);
      }
      const key = KL + ':' + KH;
      if (seen.has(key)) break;
      seen.add(key);
      const m = C.generateMoves(b, s).find((x) => code(x) === tMove[idx]);
      if (!m) break;
      out.push(m);
      b = C.applyMove(b, m); s = -s;
    }
    return out;
  }

  // Root items for the worker pool: a prefix is [rootMoveIndex] or [rootMoveIndex, replyIndex] (indices in
  // generateMoves order). item() returns the prefix's value from the root side's point of view, searched inside
  // the window (a, b), and its main line when the value is exact; null when the time limit was hit.
  let rootBoard = null, rootSide = 1, root = [], items = new Map();
  function setRoot(board, side, deadlineAt) {
    rootBoard = board; rootSide = side; root = C.generateMoves(board, side); items = new Map();
    deadline = deadlineAt || Infinity; stopped = false;
    for (let i = 0; i < histT.length; i++) histT[i] >>= 2;
  }
  function item(p, d, a, b) {
    const key = p.join(',');
    let it = items.get(key);
    if (!it) {
      const m = root[p[0]], b1 = C.applyMove(rootBoard, m);
      if (p.length === 1) it = { line: [m], b: b1, s: -rootSide };
      else { const r = C.generateMoves(b1, -rootSide)[p[1]]; it = { line: [m, r], b: C.applyMove(b1, r), s: rootSide }; }
      items.set(key, it);
    }
    nodes = 0;
    let v;
    if (it.line.length === 1) { // own move: is it better than a?
      if (a === -Infinity) v = -negamax(it.b, it.s, d - 1, -b, Infinity, 1);
      else {
        v = -negamax(it.b, it.s, d - 1, -a - 1, -a, 1);
        if (!stopped && v > a && v < b) v = -negamax(it.b, it.s, d - 1, -b, -a, 1);
      }
    } else { // opponent's reply: is it worse for us than b?
      if (b === Infinity) v = negamax(it.b, it.s, d - 2, a, Infinity, 2);
      else {
        v = negamax(it.b, it.s, d - 2, b - 1, b, 2);
        if (!stopped && v < b && v > a) v = negamax(it.b, it.s, d - 2, a, b, 2);
      }
    }
    if (stopped) return null;
    const exact = v > a && v < b;
    return { v, exact, nodes, pv: exact ? it.line.concat(pvFrom(it.b, it.s, Math.max(2, Math.min(d, 12)) - it.line.length)) : null };
  }

  // Exact score of every legal move (for rating moves), deepening up to maxDepth within timeMs.
  function scoreAll(board, side, maxDepth, timeMs) {
    deadline = Date.now() + (timeMs || 1e9); stopped = false;
    const root = C.generateMoves(board, side);
    let last = null;
    for (let d = 1; d <= maxDepth && root.length; d++) {
      const lines = [];
      for (const m of root) {
        const v = -negamax(C.applyMove(board, m), -side, d - 1, -Infinity, Infinity, 1);
        if (stopped) break;
        lines.push({ move: m, score: v });
      }
      if (stopped) break;
      lines.sort((x, y) => y.score - x.score);
      root.sort((x, y) => lines.findIndex((l) => l.move === y) < lines.findIndex((l) => l.move === x) ? 1 : -1);
      last = { depth: d, lines };
      if (lines.every((l) => Math.abs(l.score) > MATE)) break;
    }
    return last;
  }

  return { setRoot, item, scoreAll, negamax: (b, side, depth) => { deadline = Infinity; stopped = false; return negamax(b, side, depth, -Infinity, Infinity, 0); } };
}
