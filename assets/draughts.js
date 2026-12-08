// Draughts variants with the same API as checkers-engine.js (Russian checkers):
//   english  — English draughts / American checkers: 8×8, Black moves first, men move and capture forward only,
//              kings move one square, any capture sequence may be chosen, a man crowned during a capture stops there.
//   intl     — International draughts: 10×10, 20 men each, White first, men capture backwards too, flying kings,
//              the capture that takes the most pieces is compulsory, a man is crowned only if it ends its move on the last row.
//   brazilian — international rules on an 8×8 board.
// Board: array of N*N, index = row*N+col, row 0 = top (Black's side). 1 white man, 2 white king, -1 black man, -2 black king.
// Squares are numbered 1..N*N/2 (standard notation) from the top left, row by row; dark squares have (row+col) odd.

const CONF = {
  english: { N: 8, rows: 3, first: -1, menBack: false, flying: false, majority: false, crownStops: true, king: 160 },
  intl: { N: 10, rows: 4, first: 1, menBack: true, flying: true, majority: true, crownStops: false, king: 320 },
  brazilian: { N: 8, rows: 3, first: 1, menBack: true, flying: true, majority: true, crownStops: false, king: 300 },
};
const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

export function rules(variant) {
  const R = CONF[variant];
  if (!R) throw new Error('unknown variant ' + variant);
  const N = R.N, NN = N * N, LAST = N - 1;
  const FILES = 'abcdefghij'.slice(0, N);
  const sqName = (i) => FILES[i % N] + (N - Math.floor(i / N));
  const sqIndex = (n) => (N - parseInt(n.slice(1), 10)) * N + FILES.indexOf(n[0]);
  const isDark = (i) => ((Math.floor(i / N) + (i % N)) % 2) === 1;
  const NUM = new Array(NN).fill(0), SQ = [0];
  for (let i = 0, k = 0; i < NN; i++) if (isDark(i)) { NUM[i] = ++k; SQ.push(i); }
  const label = (i) => NUM[i];
  const inside = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
  const promoRow = (side) => (side === 1 ? 0 : LAST);

  function startBoard() {
    const b = new Array(NN).fill(0);
    for (let i = 0; i < NN; i++) {
      if (!isDark(i)) continue;
      const r = Math.floor(i / N);
      if (r < R.rows) b[i] = -1; else if (r >= N - R.rows) b[i] = 1;
    }
    return b;
  }

  // capture steps from sq: [{over, lands:[...]}]
  function captureOptions(b, side, sq, isKing, captured) {
    const out = [];
    const r = Math.floor(sq / N), c = sq % N;
    const fwd = side === 1 ? -1 : 1;
    for (const [dr, dc] of DIRS) {
      if (!isKing || !R.flying) {
        if (!isKing && !R.menBack && dr !== fwd) continue;
        const mr = r + dr, mc = c + dc, lr = r + 2 * dr, lc = c + 2 * dc;
        if (!inside(lr, lc)) continue;
        const m = mr * N + mc, l = lr * N + lc;
        if (b[m] * side < 0 && !captured.includes(m) && b[l] === 0) out.push({ over: m, lands: [l] });
      } else {
        let nr = r + dr, nc = c + dc;
        while (inside(nr, nc) && b[nr * N + nc] === 0) { nr += dr; nc += dc; }
        if (!inside(nr, nc)) continue;
        const m = nr * N + nc;
        if (b[m] * side >= 0 || captured.includes(m)) continue;
        const lands = [];
        let lr = nr + dr, lc = nc + dc;
        while (inside(lr, lc) && b[lr * N + lc] === 0) { lands.push(lr * N + lc); lr += dr; lc += dc; }
        if (lands.length) out.push({ over: m, lands });
      }
    }
    return out;
  }

  function captureDfs(b, side, sq, isKing, path, captured, result, origin, startKing) {
    // English: a man that reaches the last row during a capture is crowned and the move ends
    if (R.crownStops && !isKing && captured.length && Math.floor(sq / N) === promoRow(side)) {
      result.push({ from: origin, to: sq, path: path.slice(), captured: captured.slice(), promote: true });
      return;
    }
    const opts = captureOptions(b, side, sq, isKing, captured);
    if (!opts.length) {
      if (captured.length) {
        const promote = !startKing && Math.floor(sq / N) === promoRow(side);
        result.push({ from: origin, to: sq, path: path.slice(), captured: captured.slice(), promote });
      }
      return;
    }
    for (const o of opts) {
      const cap2 = captured.concat(o.over);
      for (const l of o.lands) {
        path.push(l);
        captureDfs(b, side, l, isKing, path, cap2, result, origin, startKing);
        path.pop();
      }
    }
  }

  function generateMoves(board, side) {
    let caps = [];
    for (let i = 0; i < NN; i++) {
      const p = board[i];
      if (p * side <= 0) continue;
      const isKing = Math.abs(p) === 2;
      if (!captureOptions(board, side, i, isKing, []).length) continue;
      const b = board.slice();
      b[i] = 0;
      captureDfs(b, side, i, isKing, [i], [], caps, i, isKing);
    }
    if (caps.length) {
      if (R.majority) {
        const max = Math.max(...caps.map((m) => m.captured.length));
        caps = caps.filter((m) => m.captured.length === max);
      }
      // the same piece taking the same pieces to the same square by another route is one move
      const seen = new Set();
      return caps.filter((m) => { const k = m.from + '>' + m.to + ':' + m.captured.slice().sort((a, b) => a - b).join(','); if (seen.has(k)) return false; seen.add(k); return true; });
    }
    const moves = [];
    for (let i = 0; i < NN; i++) {
      const p = board[i];
      if (p * side <= 0) continue;
      const r = Math.floor(i / N), c = i % N;
      if (Math.abs(p) === 1) {
        const dr = side === 1 ? -1 : 1;
        for (const dc of [-1, 1]) {
          const nr = r + dr, nc = c + dc;
          if (inside(nr, nc) && board[nr * N + nc] === 0) {
            const to = nr * N + nc;
            moves.push({ from: i, to, path: [i, to], captured: [], promote: nr === promoRow(side) });
          }
        }
      } else {
        for (const [dr, dc] of DIRS) {
          let nr = r + dr, nc = c + dc;
          while (inside(nr, nc) && board[nr * N + nc] === 0) {
            const to = nr * N + nc;
            moves.push({ from: i, to, path: [i, to], captured: [], promote: false });
            if (!R.flying) break;
            nr += dr; nc += dc;
          }
        }
      }
    }
    return moves;
  }

  function applyMove(board, m) {
    const b = board.slice();
    let p = b[m.from];
    b[m.from] = 0;
    for (const c of m.captured) b[c] = 0;
    if (m.promote) p = p > 0 ? 2 : -2;
    b[m.to] = p;
    return b;
  }

  const moveToString = (m) => m.path.map(label).join(m.captured.length ? 'x' : '-');

  // PDN position: "B:W21,22,K30:B1,2" (side to move first)
  function toPosString(board, side) {
    const w = [], bl = [];
    for (let i = 0; i < NN; i++) {
      const p = board[i];
      if (!p) continue;
      (p > 0 ? w : bl).push((Math.abs(p) === 2 ? 'K' : '') + NUM[i]);
    }
    return `${side === 1 ? 'W' : 'B'}:W${w.join(',')}:B${bl.join(',')}`;
  }
  function fromPosString(str) {
    const parts = String(str).trim().toUpperCase().replace(/\.$/, '').split(':');
    if (parts.length !== 3 || !/^[WB]$/.test(parts[0])) return null;
    const board = new Array(NN).fill(0);
    for (const part of parts.slice(1)) {
      const color = part[0] === 'W' ? 1 : part[0] === 'B' ? -1 : 0;
      if (!color) return null;
      for (let t of part.slice(1).split(',').map((x) => x.trim()).filter(Boolean)) {
        let king = false;
        if (t[0] === 'K') { king = true; t = t.slice(1); }
        let i;
        if (/^\d+$/.test(t)) { const n = +t; if (n < 1 || n >= SQ.length) return null; i = SQ[n]; }
        else { t = t.toLowerCase(); if (!new RegExp(`^[a-${FILES[N - 1]}](10|[1-9])$`).test(t)) return null; i = sqIndex(t); if (!isDark(i)) return null; }
        board[i] = color * (king ? 2 : 1);
      }
    }
    return { board, side: parts[0] === 'W' ? 1 : -1 };
  }

  // ---------- evaluation & search ----------
  const MAN = 100, KING = R.king, WIN = 100000;
  const mid = (N - 1) / 2;
  const flyingDraws = R.flying; // flying kings: a lone king draws against one or two pieces (see lonely())
  function evaluate(b) {
    let s = 0, wn = 0, bn = 0, wk = 0, bk = 0, wr = 0, br = 0;
    for (let i = 0; i < NN; i++) {
      const p = b[i];
      if (!p) continue;
      const r = Math.floor(i / N), c = i % N;
      if (p > 0) { wn++; if (p === 2) wk++; if (r + c === LAST) wr++; } else { bn++; if (p === -2) bk++; if (r + c === LAST) br++; }
      const center = Math.abs(c - mid) <= 1.5 && Math.abs(r - mid) <= 1.5 ? 6 : 0;
      if (p === 1) s += MAN + (LAST - r) * (N === 10 ? 4 : 5) + center + (r === LAST ? 8 : 0);
      else if (p === -1) s -= MAN + r * (N === 10 ? 4 : 5) + center + (r === 0 ? 8 : 0);
      else if (p === 2) s += KING + (r - c === 0 || r + c === LAST ? 12 : 0);
      else s -= KING + (r - c === 0 || r + c === LAST ? 12 : 0);
    }
    if (flyingDraws) {
      if (wn === 1 && wk === 1 && (bn <= 2 || (bn === 3 && wr === 1 && br === 0))) return s >> 3;
      if (bn === 1 && bk === 1 && (wn <= 2 || (wn === 3 && br === 1 && wr === 0))) return s >> 3;
    }
    return s;
  }
  const gameResult = (board, side) => (generateMoves(board, side).length ? 0 : -side);
  const orderMoves = (moves) => moves.sort((a, b) => (b.captured.length - a.captured.length) || (b.promote - a.promote));

  let nodes = 0, deadline = 0, stopped = false;
  function negamax(b, side, depth, alpha, beta, ply) {
    if ((++nodes & 2047) === 0 && Date.now() > deadline) stopped = true;
    if (stopped) return 0;
    const moves = generateMoves(b, side);
    if (!moves.length) return -WIN + ply;
    const forced = moves[0].captured.length > 0;
    if (depth <= 0 && !forced) return side * evaluate(b);
    if (depth <= -8) return side * evaluate(b);
    orderMoves(moves);
    let best = -Infinity;
    for (const m of moves) {
      const v = -negamax(applyMove(b, m), -side, depth - 1, -beta, -alpha, ply + 1);
      if (stopped) return 0;
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }
  function principal(board, side, first, len) {
    const pv = [first];
    let b = applyMove(board, first), s = -side;
    const saveDeadline = deadline, saveStopped = stopped;
    for (let k = 1; k < len; k++) {
      const moves = orderMoves(generateMoves(b, s));
      if (!moves.length) break;
      deadline = Date.now() + 40; stopped = false;
      let best = moves[0], bv = -Infinity;
      for (const m of moves) {
        const v = -negamax(applyMove(b, m), -s, 2, -Infinity, Infinity, 1);
        if (v > bv) { bv = v; best = m; }
      }
      pv.push(best); b = applyMove(b, best); s = -s;
    }
    deadline = saveDeadline; stopped = saveStopped;
    return pv;
  }
  function analyse(board, side, { maxDepth = 12, timeMs = 1500, multiPv = 3, onDepth } = {}) {
    const rootMoves = orderMoves(generateMoves(board, side));
    if (!rootMoves.length) return { depth: 0, lines: [], result: -side };
    deadline = Date.now() + timeMs; stopped = false; nodes = 0;
    let last = null;
    let order = rootMoves.map((m) => ({ move: m, score: 0 }));
    for (let d = 1; d <= maxDepth; d++) {
      const scored = [];
      for (const item of order) {
        let alpha = -Infinity;
        if (scored.length >= multiPv) alpha = scored.map((x) => x.score).sort((a, b) => b - a)[multiPv - 1];
        const v = -negamax(applyMove(board, item.move), -side, d - 1, -Infinity, -alpha, 1);
        if (stopped) break;
        scored.push({ move: item.move, score: v });
      }
      if (stopped && d > 1) break;
      if (scored.length < order.length && d > 1) break;
      scored.sort((a, b) => b.score - a.score);
      order = scored.concat(order.filter((o) => !scored.some((x) => x.move === o.move)));
      last = { depth: d, lines: scored.slice(0, multiPv).map((s) => ({ ...s, pv: principal(board, side, s.move, Math.min(d, 6)) })) };
      if (onDepth) onDepth(last);
      if (Math.abs(scored[0].score) > WIN - 1000) break;
      if (rootMoves.length === 1 && d >= 3) break;
    }
    return last;
  }

  return {
    VARIANT: variant, N, FIRST: R.first, FILES, SCORE_WIN: WIN, sqName, sqIndex, isDark, label, startBoard,
    generateMoves, applyMove, moveToString, toPosString, fromPosString, evaluate, gameResult, analyse,
    setVariant() {}, getVariant: () => variant,
  };
}
