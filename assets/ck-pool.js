// Multi-threaded checkers / draughts analysis to a chosen depth.
// The root moves are the work items (when there are fewer moves than threads, each move is split into its replies).
// Every depth starts with the best move of the previous one; once its exact score is known, the other moves are
// shared out and only have to prove that they are not better. An item stays on the same thread from depth to depth,
// so the thread's transposition table keeps helping; an idle thread helps with the least promising moves.
export class AnalysisPool {
  constructor(C, variant) {
    this.C = C; this.variant = variant;
    const hc = Math.max(1, navigator.hardwareConcurrency || 4);
    this.max = Math.min(8, hc);
    this.auto = hc <= 2 ? hc : Math.min(6, hc - 1);
    this.size = this.auto;
    this.workers = [];
    this.job = 0;
    this.st = null;
  }
  setThreads(n) { this.size = Math.max(1, Math.min(this.max, n | 0 || this.auto)); }
  worker(k) {
    let w = this.workers[k];
    if (!w) {
      w = new Worker(new URL('./ck-pool-worker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => this.onMsg(k, e.data, w);
      w.busy = false;
      this.workers[k] = w;
    }
    return w;
  }
  stop() {
    this.job++;
    this.workers.forEach((w, k) => { if (w && w.busy) { w.terminate(); this.workers[k] = null; } });
    this.st = null;
  }
  // cb({depth, target, threads, nodes, lines:[{move, score, pv}]}, partial)
  start(board, side, { maxDepth = 12, timeMs = 180000 } = {}, cb) {
    this.stop();
    const { C } = this;
    const root = C.generateMoves(board, side);
    if (!root.length) return false;
    let prefixes = root.map((m, i) => [i]);
    if (root.length < this.size) {
      prefixes = [];
      root.forEach((m, i) => {
        const rs = C.generateMoves(C.applyMove(board, m), -side);
        if (!rs.length) prefixes.push([i]);
        else rs.forEach((r, j) => prefixes.push([i, j]));
      });
    }
    const n = Math.min(this.size, prefixes.length);
    const id = this.job;
    this.st = {
      id, n, root, cb, maxDepth, d: 0, nodes: 0, last: null,
      items: prefixes.map((p, k) => ({ k, p, m: p[0], aff: k % n, v: 0, exact: false, pv: null })),
    };
    const deadline = Date.now() + timeMs;
    for (let w = 0; w < n; w++) this.worker(w).postMessage({ type: 'pos', id, variant: this.variant, board, side, deadline });
    this.nextDepth();
    return true;
  }
  send(w, list) {
    const st = this.st, wk = this.worker(w);
    wk.busy = true;
    list.forEach((it) => { it.aff = w; it.sent = true; });
    wk.postMessage({ type: 'go', id: st.id, depth: st.d, items: list.map((it) => ({ k: it.k, p: it.p, a: it.a, b: it.b })) });
  }
  window(it) { // search window for an item from the current state
    const st = this.st;
    if (it.p.length === 2) { it.a = -Infinity; it.b = st.minM.has(it.m) ? st.minM.get(it.m) : Infinity; return it; }
    it.b = Infinity;
    it.a = it === st.pvItem ? -Infinity : st.alpha;
    return it;
  }
  nextDepth() {
    const st = this.st;
    st.d++;
    // the best move first, the rest by last score; replies weakest first
    const val = (m) => (st.mval && st.mval.has(m) ? st.mval.get(m) : 0);
    st.items.sort((x, y) => (val(y.m) - val(x.m)) || (x.m - y.m) || (x.v - y.v));
    st.queue = st.items.slice();
    st.items.forEach((it) => { it.sent = false; it.done = false; });
    st.alpha = -Infinity; st.minM = new Map(); st.pvM = new Map();
    st.pvItem = st.items[0].p.length === 1 ? st.items[0] : null;
    st.pvDone = !st.pvItem;
    if (st.d <= 4 || st.n === 1) { // shallow depths (and one thread): everything in one message
      st.queue.forEach((it) => this.window(it));
      st.pvDone = true;
      this.send(0, st.queue.splice(0));
      return;
    }
    this.dispatch();
  }
  dispatch() {
    const st = this.st;
    const idle = (w) => !this.workers[w].busy;
    const pv = st.pvItem;
    if (pv && !pv.sent && st.queue.includes(pv)) { // the best move first, on the thread that searched it before
      let w = idle(pv.aff) ? pv.aff : -1;
      for (let k = 0; w < 0 && k < st.n; k++) if (idle(k)) w = k;
      if (w < 0) return;
      st.queue.splice(st.queue.indexOf(pv), 1);
      this.send(w, [this.window(pv)]);
    }
    if (pv && !st.pvDone) return; // wait for the best move's exact score
    for (let w = 0; w < st.n && st.queue.length; w++) {
      if (!idle(w)) continue;
      let i = st.queue.findIndex((it) => it.aff === w);
      if (i < 0) i = st.queue.length - 1; // help with the least promising move
      this.send(w, [this.window(st.queue.splice(i, 1)[0])]);
    }
  }
  onMsg(w, msg, from) {
    if (this.workers[w] !== from) return; // a thread that was stopped
    const st = this.st, wk = from;
    if (msg.idle || msg.stopped) wk.busy = false;
    if (!st || msg.id !== st.id) return;
    if (msg.stopped) { // time limit: keep the last full depth
      const last = st.last;
      this.stop();
      if (last) st.cb(last, false);
      return;
    }
    if (msg.idle) {
      if (st.items.every((it) => it.done) && !this.workers.some((x, k) => k < st.n && x && x.busy)) this.finishDepth();
      else this.dispatch();
      return;
    }
    const it = st.items.find((x) => x.k === msg.k);
    if (!it) return;
    Object.assign(it, { v: msg.v, exact: msg.exact, a: msg.a, b: msg.b, done: true });
    st.nodes += msg.nodes || 0;
    if (msg.pv) it.pv = msg.pv;
    if (it.p.length === 1) {
      if (msg.exact && msg.v > st.alpha) st.alpha = msg.v;
      if (it === st.pvItem) st.pvDone = true;
    } else if (msg.v < (st.minM.has(it.m) ? st.minM.get(it.m) : Infinity)) {
      st.minM.set(it.m, msg.v);
      st.pvM.set(it.m, msg.pv);
    }
  }
  finishDepth() {
    const st = this.st;
    // value of each root move: an own move's score, or its weakest reply
    const mval = new Map(), mpv = new Map(), bound = new Map();
    for (const it of st.items) {
      if (it.p.length === 1) { mval.set(it.m, it.v); mpv.set(it.m, it.pv); if (!it.exact) bound.set(it.m, it); }
      else if (!mval.has(it.m) || st.minM.get(it.m) < mval.get(it.m)) { mval.set(it.m, st.minM.get(it.m)); mpv.set(it.m, st.pvM.get(it.m)); }
    }
    let best = -Infinity, bm = -1;
    mval.forEach((v, m) => { if (!bound.has(m) && v > best) { best = v; bm = m; } });
    // a move tested against a score higher than the final best is searched again against the real best
    const again = [...bound.values()].filter((it) => it.a > best && it.v <= it.a);
    if (again.length || bm < 0) {
      st.alpha = bm < 0 ? -Infinity : best; st.pvDone = true; st.pvItem = null;
      const redo = bm < 0 ? st.items.filter((it) => it.p.length === 1 && !it.exact) : again;
      redo.forEach((it) => { it.done = false; it.sent = false; });
      st.queue = redo.slice();
      this.dispatch();
      return;
    }
    st.mval = mval;
    const lines = [...mval.entries()].filter(([m]) => !bound.has(m)).map(([m, v]) => ({ move: st.root[m], score: v, pv: mpv.get(m) || [st.root[m]] })).sort((x, y) => y.score - x.score);
    const out = { depth: st.d, target: st.maxDepth, threads: st.n, nodes: st.nodes, lines };
    st.last = out;
    const WIN = this.C.SCORE_WIN;
    const decided = best > WIN - 1000 || [...mval.values()].every((v) => Math.abs(v) > WIN - 1000);
    if (st.d >= st.maxDepth || decided) { this.st = null; this.job++; st.cb(out, false); return; }
    st.cb(out, true);
    if (this.st === st) this.nextDepth();
  }
}
