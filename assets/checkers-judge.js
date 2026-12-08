// Rates checkers / draughts moves (Brilliant … Blunder) with its own search worker.
// One search per position scores every legal move (MultiPV = all moves), so best, second best and the played move
// come from the same search.
import { classify, moveAccuracy } from './moveclass.js';

export class CheckersJudge {
  // C: rules module (checkers-engine.js or draughts.js rules), variant: 'russian' | 'giveaway' | 'english' | 'intl' | 'brazilian'
  // book: async () => Map(posString -> id) or null. Positions are searched to a fixed depth (the same marks on every
  // device) on up to three threads, so a loaded game is rated quickly.
  constructor({ C, variant, dv, depth = 0, timeMs = 2500, book = null }) {
    Object.assign(this, { C, variant, dv, timeMs, bookLoader: book });
    this.depth = depth || ((C.N || 8) === 10 ? 8 : 10);
    this.cache = new Map();
    this.queue = [];
    this.ws = [];
    const hc = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2;
    this.size = Math.max(1, Math.min(3, hc - 1));
    this.id = 0;
    this.WIN = C.SCORE_WIN;
  }
  worker(k) {
    let w = this.ws[k];
    if (!w) {
      w = new Worker(new URL('./ck-pool-worker.js', import.meta.url), { type: 'module' });
      w.job = null;
      w.onmessage = (e) => {
        const job = w.job;
        w.job = null;
        if (job && e.data.id === job.id) job.resolve(e.data.result);
        this.pump();
      };
      this.ws[k] = w;
    }
    return w;
  }
  pump() {
    for (let k = 0; k < this.size && this.queue.length; k++) {
      const w = this.worker(k);
      if (w.job) continue;
      const job = this.queue.shift();
      w.job = job;
      w.postMessage({ type: 'score', id: job.id, variant: this.variant, board: job.board, side: job.side, depth: this.depth, timeMs: this.timeMs });
    }
  }
  ep(sc) {
    if (Math.abs(sc) > this.WIN - 1000) return sc > 0 ? 1 : 0;
    return 1 / (1 + Math.exp(-0.006 * sc));
  }
  // forget the positions that are still waiting (a new game was loaded)
  clear() {
    for (const job of this.queue) { this.cache.delete(job.key); job.resolve(null); }
    this.queue = [];
  }
  analyse(board, side) {
    const key = this.C.toPosString(board, side);
    if (this.cache.has(key)) return this.cache.get(key);
    const p = new Promise((resolve) => { this.queue.push({ id: ++this.id, key, board, side, resolve }); });
    this.cache.set(key, p);
    this.pump();
    return p;
  }
  async book() {
    if (!this.bookLoader) return null;
    if (!this.bookMap) { try { this.bookMap = (await this.bookLoader()) || new Map(); } catch { this.bookMap = new Map(); } }
    return this.bookMap;
  }
  // o: {board (before the move), side (mover: 1 white, -1 black), move, ply}
  async judge(o) {
    const { C } = this;
    const moves = C.generateMoves(o.board, o.side);
    if (!moves.length) return null;
    const res = await this.analyse(o.board, o.side);
    if (!res || !res.lines || !res.lines.length) return null;
    const txt = C.moveToString(o.move);
    const lines = res.lines;
    const played = lines.find((l) => C.moveToString(l.move) === txt);
    if (!played) return null;
    const epBest = this.ep(lines[0].score), epPlayed = this.ep(played.score);
    const isBest = played === lines[0] || played.score >= lines[0].score;
    const epSecond = lines.length > 1 ? this.ep(lines[1].score) : null;
    // a sacrifice: after the move the opponent must take more pieces than this move took
    let sacrifice = false;
    const after = C.applyMove(o.board, o.move);
    const reply = C.generateMoves(after, -o.side);
    if (reply.length && reply[0].captured.length) {
      const most = Math.max(...reply.map((m) => m.captured.length));
      sacrifice = most > o.move.captured.length && this.variant !== 'giveaway';
    }
    let book = false;
    if (this.variant === 'russian' && o.ply <= 16) { const bm = await this.book(); book = !!(bm && bm.get && bm.get(C.toPosString(after, -o.side))); }
    const forced = moves.length === 1;
    const cls = classify({ epBest: Math.max(epBest, epPlayed), epPlayed, epSecond: isBest ? epSecond : null, isBest, book, sacrifice, forced, recapture: false });
    return { cls, acc: moveAccuracy(Math.max(epBest, epPlayed), epPlayed), best: C.moveToString(lines[0].move), epAfter: epPlayed };
  }
}
