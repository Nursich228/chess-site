// One analysis thread of ck-pool.js: searches the root items it is sent and reports each result.
import * as CK from './checkers-engine.js';
import { rules } from './draughts.js';
import { makeSearch } from './ck-search.js';

let S = null, variant = null, job = 0;
function use(v) {
  if (v === variant) return;
  variant = v;
  const C = ['english', 'intl', 'brazilian'].includes(v) ? rules(v) : CK;
  if (C.setVariant) C.setVariant(v);
  S = makeSearch(C, { giveaway: v === 'giveaway' });
}
self.onmessage = (e) => {
  const msg = e.data;
  if (msg.type === 'score') { // every legal move with its exact score (move rating)
    use(msg.variant);
    self.postMessage({ id: msg.id, result: S.scoreAll(msg.board, msg.side, msg.depth, msg.timeMs) });
    return;
  }
  if (msg.type === 'pos') {
    use(msg.variant);
    job = msg.id;
    S.setRoot(msg.board, msg.side, msg.deadline);
    return;
  }
  if (msg.type !== 'go' || msg.id !== job) return;
  // several items in one message: later ones use the bounds the earlier ones found
  let best = -Infinity;
  const mins = new Map();
  for (const it of msg.items) {
    let { a, b } = it;
    if (it.p.length === 1) a = Math.max(a, best);
    else if (mins.has(it.p[0])) b = Math.min(b, mins.get(it.p[0]));
    const r = S.item(it.p, msg.depth, a, b);
    if (!r) { self.postMessage({ id: job, stopped: true }); return; }
    if (it.p.length === 1) { if (r.exact && r.v > best) best = r.v; } else if (r.v < b) mins.set(it.p[0], r.v);
    self.postMessage({ id: job, k: it.k, v: r.v, exact: r.exact, a, b, pv: r.pv, nodes: r.nodes });
  }
  self.postMessage({ id: job, idle: true });
};
