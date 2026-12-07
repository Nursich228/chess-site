import * as E from './cvc-engine.js';
self.onmessage = (e) => {
  const { id, board, side, maxDepth, timeMs } = e.data;
  const result = E.analyse(board, side, { maxDepth, timeMs, multiPv: 99 });
  self.postMessage({ id, result });
};
