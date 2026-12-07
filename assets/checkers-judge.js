// Rates checkers / draughts moves (Brilliant … Blunder) with its own search worker.
// One search per position scores every legal move (MultiPV = all moves), so best, second best and the played move
// come from the same search.
import { classify, moveAccuracy } from './moveclass.js';

export class CheckersJudge {
  // C: rules module (checkers-engine.js or draughts.js rules), variant: 'russian' | 'giveaway' | 'english' | 'intl' | 'brazilian'
  // book: async () => Map(posString -> id) or null
  constructor({ C, variant, dv, timeMs = 650, maxDepth = 12, book = null }) {
    Object.assign(this, { C, variant, dv, timeMs, maxDepth, bookLoader: book });
    this.cache = new Map();
    this.chain = Promise.resolve();
    this.w = null; this.id = 0; this.waiters = new Map();
    this.WIN = C.SCORE_WIN;
  }
  worker() {
    if (!this.w) {
      this.w = new Worker(new URL(this.dv ? './draughts-worker.js' : './checkers-worker.js', import.meta.url), { type: 'module' });
      this.w.onmessage = (e) => {
        const { id, partial, result } = e.data;
        if (partial) return;
        const cb = this.waiters.get(id);
        if (cb) { this.waiters.delete(id); cb(result); }
      };
    }
    return this.w;
  }
  ep(sc) {
    if (Math.abs(sc) > this.WIN - 1000) return sc > 0 ? 1 : 0;
    return 1 / (1 + Math.exp(-0.006 * sc));
  }
  analyse(board, side) {
    const key = this.C.toPosString(board, side);
    if (this.cache.has(key)) return this.cache.get(key);
    const n = this.C.generateMoves(board, side).length;
    const job = this.chain.then(() => new Promise((resolve) => {
      const id = ++this.id;
      this.waiters.set(id, resolve);
      this.worker().postMessage({ id, variant: this.variant, board, side, timeMs: this.timeMs, maxDepth: this.maxDepth, multiPv: Math.max(2, n) });
    }));
    this.chain = job.catch(() => null);
    this.cache.set(key, job);
    return job;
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
