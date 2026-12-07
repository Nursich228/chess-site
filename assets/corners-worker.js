import { bestMove, scoreMoves, makeRules } from './corners-engine.js';

self.onmessage = (e) => {
  const { id, type, board, side, size, diag, maxDepth, timeMs, random, seen } = e.data;
  const R = makeRules(size, diag);
  if (type === 'judge') { // values of all moves, for the move-quality badges and the hint
    const sc = scoreMoves(board, side, R, { maxDepth: maxDepth || 3, timeMs: timeMs || 900 });
    self.postMessage({ id, scores: sc.map((x) => ({ from: x.m.from, to: x.m.to, path: x.m.path, v: x.v })) });
    return;
  }
  const m = bestMove(board, side, R, { maxDepth, timeMs, random, seen: seen ? new Set(seen) : null });
  self.postMessage({ id, move: m });
};
