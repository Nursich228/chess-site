// Rates chess moves (Brilliant … Blunder) with its own Stockfish worker, so the main analysis is not disturbed.
// Positions are analysed once (MultiPV 2) and cached: the analysis after one move is reused for the next move.
import { Engine } from './engine.js';
import { classify, epFromScore, moveAccuracy } from './moveclass.js';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const posKey = (fen) => fen.split(' ').slice(0, 4).join(' ');

// Is the piece of `me` on `sq` en prise: taking it wins material for the opponent?
function hanging(g, sq, me) {
  const p = g.get(sq);
  if (!p) return false;
  const opp = me === 'w' ? 'b' : 'w';
  const att = g.attackers(sq, opp);
  if (!att.length) return false;
  const def = g.attackers(sq, me);
  const v = VAL[p.type];
  let minAtt = 99;
  for (const s of att) {
    const t = g.get(s).type;
    const a = t === 'k' ? (def.length ? 99 : 0) : VAL[t];
    if (a < minAtt) minAtt = a;
  }
  if (minAtt >= 99) return false;
  return !def.length || minAtt < v;
}

// A piece (not a pawn) is offered: the moved piece or another one can now be taken with loss of material.
export function isSacrifice(Game, fenBefore, mv, fenAfter) {
  if (mv.piece === 'k') return false;
  let g;
  try { g = new Game(fenAfter); } catch { return false; }
  if (g.isCheckmate()) return false;
  const me = mv.color;
  const gained = mv.captured ? VAL[mv.captured] : 0;
  const to = mv.kto || mv.to;
  if (mv.piece !== 'p' && VAL[mv.piece] >= 3 && VAL[mv.piece] - gained >= 2 && hanging(g, to, me)) return true;
  if (g.isCheck()) return false; // the opponent must answer the check first
  let b;
  try { b = new Game(fenBefore); } catch { return false; }
  for (const row of g.board()) for (const p of row) {
    if (!p || p.color !== me || p.square === to || VAL[p.type] < 3) continue;
    if (hanging(g, p.square, me) && !hanging(b, p.square, me) && VAL[p.type] - gained >= 2) return true;
  }
  return false;
}

export class ChessJudge {
  // Game: chess.js-compatible class; book: async () => {fenKey: [eco, name]} or null
  constructor({ Game, chess960 = false, depth = 12, movetime = 1200, book = null } = {}) {
    Object.assign(this, { Game, chess960, depth, movetime, bookLoader: book });
    this.cache = new Map();
    this.chain = Promise.resolve();
    this.engine = null;
    this.bookMap = null;
  }
  eng() { if (!this.engine) this.engine = new Engine({ chess960: this.chess960, hash: 16 }); return this.engine; }

  async book() {
    if (!this.bookLoader) return null;
    if (!this.bookMap) { try { this.bookMap = (await this.bookLoader()) || {}; } catch { this.bookMap = {}; } }
    return this.bookMap;
  }

  // {ep, ep2, best, bestSan} for the side to move; ep = expected points 0..1
  pos(fen) {
    const k = posKey(fen);
    if (this.cache.has(k)) return this.cache.get(k);
    const job = this.chain.then(() => this.run(fen));
    this.chain = job.catch(() => null);
    this.cache.set(k, job);
    job.then((r) => { if (!r) this.cache.delete(k); }).catch(() => this.cache.delete(k));
    return job;
  }

  async run(fen) {
    let g;
    try { g = new this.Game(fen); } catch { return null; }
    if (g.isCheckmate()) return { ep: 0, ep2: null, best: null, over: true };
    if (g.isStalemate() || g.isInsufficientMaterial() || g.isDrawByFiftyMoves()) return { ep: 0.5, ep2: null, best: null, over: true };
    const res = await this.eng().analyse(fen, { depth: this.depth, movetime: this.movetime, multipv: 2 });
    if (!res || !res.lines.length) return null;
    const l1 = res.lines[0], l2 = res.lines[1];
    let bestSan = '';
    try { bestSan = new this.Game(fen).move({ from: l1.pv[0].slice(0, 2), to: l1.pv[0].slice(2, 4), promotion: l1.pv[0][4] }).san; } catch { /* keep empty */ }
    return { ep: epFromScore(l1), ep2: l2 ? epFromScore(l2) : null, best: l1.pv[0] || res.bestmove, bestSan };
  }

  // o: {fenBefore, uci, ply (1-based index of the move in the game), prev: {to, captured}}
  async judge(o) {
    const before = await this.pos(o.fenBefore);
    if (!before || before.over) return null;
    let g;
    try { g = new this.Game(o.fenBefore); } catch { return null; }
    const legalCount = g.moves().length;
    let mv;
    try { mv = g.move({ from: o.uci.slice(0, 2), to: o.uci.slice(2, 4), promotion: o.uci[4] }); } catch { return null; }
    const fenAfter = g.fen();
    let epPlayed;
    if (g.isCheckmate()) epPlayed = 1;
    else if (g.isStalemate() || g.isInsufficientMaterial()) epPlayed = 0.5;
    else {
      const after = await this.pos(fenAfter);
      if (!after) return null;
      epPlayed = 1 - after.ep;
    }
    const isBest = before.best === o.uci;
    const epBest = Math.max(before.ep, epPlayed);
    let book = false;
    if (!this.chess960 && o.ply <= 30) { const bm = await this.book(); book = !!(bm && bm[posKey(fenAfter)]); }
    const near = isBest || epBest - epPlayed <= 0.02;
    const sacrifice = near && isSacrifice(this.Game, o.fenBefore, { ...mv, kto: o.kto }, fenAfter);
    const recapture = !!(o.prev && o.prev.captured && o.prev.to === mv.to);
    const mate = g.isCheckmate();
    const cls = mate ? 'best' : classify({ epBest, epPlayed, epSecond: isBest ? before.ep2 : null, isBest, book, sacrifice, forced: legalCount === 1, recapture });
    return { cls, acc: moveAccuracy(epBest, epPlayed), epBefore: before.ep, epAfter: epPlayed, best: before.best, bestSan: before.bestSan };
  }
}
