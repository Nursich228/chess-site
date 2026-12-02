import { rules } from './draughts.js';
const cache = {};
self.onmessage = (e) => {
  const { id, board, side, timeMs, maxDepth, multiPv, variant } = e.data;
  const C = cache[variant] || (cache[variant] = rules(variant));
  const res = C.analyse(board, side, {
    timeMs, maxDepth, multiPv,
    onDepth: (r) => self.postMessage({ id, partial: true, result: r }),
  });
  self.postMessage({ id, partial: false, result: res });
};
