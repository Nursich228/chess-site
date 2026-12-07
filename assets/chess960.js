// Fischer random chess (Chess960) on top of chess.js.
// Castling follows the Chess960 rules: the king ends on g1/c1 (g8/c8), the rook on f1/d1 (f8/d8);
// every square between the king and its target and between the rook and its target must be empty
// (apart from the king and that rook), and the king may not be in check, pass or land on an attacked square.
// A castling move is stored as "king takes own rook" (e1h1), the same notation Stockfish uses with UCI_Chess960.
// FEN castling field: Shredder-FEN letters (HAha) on output; KQkq, X-FEN and Shredder-FEN are read.
import { Chess } from './chess.js';

const K_SIDE = 32, Q_SIDE = 64, CASTLE = K_SIDE | Q_SIDE;
const FILES = 'abcdefgh';
const idx = (a) => (8 - parseInt(a[1], 10)) * 16 + FILES.indexOf(a[0]); // 0x88 index
const span = (a, b) => { const r = []; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) r.push(i); return r; };

// Scharnagl numbering: 0..959, 518 is the classical position
export function backRank960(n) {
  n = ((Math.floor(n) % 960) + 960) % 960;
  const row = new Array(8).fill('');
  let k = n;
  row[(k % 4) * 2 + 1] = 'b'; k = Math.floor(k / 4); // light-squared bishop: b, d, f, h
  row[(k % 4) * 2] = 'b'; k = Math.floor(k / 4);     // dark-squared bishop: a, c, e, g
  const free = () => row.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0);
  row[free()[k % 6]] = 'q'; k = Math.floor(k / 6);
  const KN = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]][k];
  const e = free();
  row[e[KN[0]]] = 'n'; row[e[KN[1]]] = 'n';
  const r = free();
  row[r[0]] = 'r'; row[r[1]] = 'k'; row[r[2]] = 'r';
  return row.join('');
}
export const startFen960 = (n) => { const r = backRank960(n); return `${r}/pppppppp/8/8/8/8/PPPPPPPP/${r.toUpperCase()} w KQkq - 0 1`; };
export const random960 = () => Math.floor(Math.random() * 960);

export class Chess960 extends Chess {
  load(fen, opts = {}) {
    const t = String(fen).trim().split(/\s+/);
    const fill = ['w', '-', '-', '0', '1'];
    while (t.length < 6) t.push(fill[t.length - 1]);
    const rows = t[0].split('/');
    const at = (rank, f) => { // piece letter on a back rank square, '' if empty
      const row = rows[8 - rank] || '';
      let file = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) { file += +ch; continue; }
        if (file === f) return ch;
        file++;
      }
      return '';
    };
    const rights = { w: { k: -1, q: -1 }, b: { k: -1, q: -1 } };
    for (const ch of (t[2] === '-' ? '' : t[2])) {
      const color = ch === ch.toUpperCase() ? 'w' : 'b';
      const rank = color === 'w' ? 1 : 8;
      const K = color === 'w' ? 'K' : 'k', R = color === 'w' ? 'R' : 'r';
      let kf = -1;
      for (let f = 0; f < 8; f++) if (at(rank, f) === K) kf = f;
      if (kf < 0) continue;
      const c = ch.toLowerCase();
      let rf = -1;
      if (c === 'k') { for (let f = 7; f > kf; f--) if (at(rank, f) === R) { rf = f; break; } }
      else if (c === 'q') { for (let f = 0; f < kf; f++) if (at(rank, f) === R) { rf = f; break; } }
      else if (FILES.includes(c)) rf = FILES.indexOf(c);
      if (rf < 0 || rf === kf || at(rank, rf) !== R) continue;
      rights[color][rf > kf ? 'k' : 'q'] = idx(FILES[rf] + rank);
    }
    t[2] = (rights.w.k >= 0 ? 'K' : '') + (rights.w.q >= 0 ? 'Q' : '') + (rights.b.k >= 0 ? 'k' : '') + (rights.b.q >= 0 ? 'q' : '') || '-';
    super.load(t.join(' '), opts);
    this._r960 = rights;
  }

  fen(o) {
    const f = super.fen(o).split(' ');
    const r = this._r960;
    let c = '';
    if (r) {
      if (this._castling.w & K_SIDE && r.w.k >= 0) c += FILES[r.w.k & 15].toUpperCase();
      if (this._castling.w & Q_SIDE && r.w.q >= 0) c += FILES[r.w.q & 15].toUpperCase();
      if (this._castling.b & K_SIDE && r.b.k >= 0) c += FILES[r.b.k & 15];
      if (this._castling.b & Q_SIDE && r.b.q >= 0) c += FILES[r.b.q & 15];
    }
    f[2] = c || '-';
    return f.join(' ');
  }

  _moves(o = {}) {
    const { legal = true, piece, square } = o;
    const us = this._turn, them = us === 'w' ? 'b' : 'w';
    const saved = this._castling;
    this._castling = { w: 0, b: 0 }; // the standard generator must not castle
    let moves;
    try { moves = super._moves({ legal: false, piece, square }); } finally { this._castling = saved; }
    const ksq = this._kings[us];
    const forSq = square ? idx(square.toLowerCase()) : null;
    if (this._r960 && ksq >= 0 && (piece === undefined || piece.toLowerCase() === 'k') && (forSq === null || forSq === ksq)) {
      for (const side of ['k', 'q']) {
        const flag = side === 'k' ? K_SIDE : Q_SIDE;
        const rsq = this._r960[us][side];
        if (!(this._castling[us] & flag) || rsq < 0) continue;
        const rook = this._board[rsq];
        if (!rook || rook.type !== 'r' || rook.color !== us) continue;
        const base = ksq & 0xf0;
        const kTo = base + (side === 'k' ? 6 : 2), rTo = base + (side === 'k' ? 5 : 3);
        let ok = true;
        for (const s of new Set([...span(ksq, kTo), ...span(rsq, rTo)])) if (s !== ksq && s !== rsq && this._board[s]) { ok = false; break; }
        if (ok) for (const s of span(ksq, kTo)) if (this._attacked(them, s)) { ok = false; break; }
        if (ok) moves.push({ color: us, from: ksq, to: rsq, piece: 'k', flags: flag });
      }
    }
    if (!legal || ksq === -1) return moves;
    const out = [];
    for (const m of moves) {
      this._makeMove(m);
      if (!this._isKingAttacked(us)) out.push(m);
      this._undoMove();
    }
    return out;
  }

  _makeMove(move) {
    const us = this._turn, them = us === 'w' ? 'b' : 'w';
    if (!(move.flags & CASTLE)) {
      const before = { w: this._castling.w, b: this._castling.b };
      super._makeMove(move);
      // chess.js tracks rights for rooks on a1/h1 only: recompute them for the real castling rooks
      const c = { w: before.w, b: before.b };
      if (move.piece === 'k') c[us] = 0;
      if (this._r960) for (const side of ['k', 'q']) {
        const flag = side === 'k' ? K_SIDE : Q_SIDE;
        if (move.from === this._r960[us][side]) c[us] &= ~flag;
        if (move.to === this._r960[them][side]) c[them] &= ~flag;
      }
      this._castling = c;
      this._hash = this._computeHash();
      return;
    }
    this._push(move);
    const base = move.from & 0xf0, ks = move.flags & K_SIDE;
    const kTo = base + (ks ? 6 : 2), rTo = base + (ks ? 5 : 3);
    const king = this._board[move.from], rook = this._board[move.to];
    this._clear(move.from); this._clear(move.to);
    this._set(kTo, king); this._set(rTo, rook);
    this._kings[us] = kTo;
    this._castling[us] = 0;
    this._epSquare = -1;
    this._halfMoves++;
    if (us === 'b') this._moveNumber++;
    this._turn = them;
    this._hash = this._computeHash();
  }

  _undoMove() {
    const last = this._history[this._history.length - 1];
    if (!last || !(last.move.flags & CASTLE)) {
      const m = super._undoMove();
      this._hash = this._computeHash();
      return m;
    }
    const old = this._history.pop();
    const move = old.move;
    const base = move.from & 0xf0, ks = move.flags & K_SIDE;
    const kTo = base + (ks ? 6 : 2), rTo = base + (ks ? 5 : 3);
    const king = this._board[kTo], rook = this._board[rTo];
    this._clear(kTo); this._clear(rTo);
    this._set(move.from, king); this._set(move.to, rook);
    this._kings = old.kings; this._turn = old.turn; this._castling = old.castling;
    this._epSquare = old.epSquare; this._halfMoves = old.halfMoves; this._moveNumber = old.moveNumber;
    this._hash = this._computeHash();
    return move;
  }
}

// Where the king lands for a castling move given as king->rook (e1h1): g1 or c1 (g8 or c8)
export function castleKingTarget(from, rookSq) { return (rookSq[0] > from[0] ? 'g' : 'c') + from[1]; }
