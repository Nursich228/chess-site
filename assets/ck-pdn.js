// PDN (Portable Draughts Notation): reading games from lidraughts, PlayOK and draughts programs, writing them back,
// and fetching a game from lidraughts.org by its link.
// C is a rules module (checkers-engine.js for Russian checkers or a draughts.js rules object).

const GAME_TYPES = { 20: 'intl', 21: 'english', 25: 'russian', 26: 'brazilian' };
const TYPE_OF = { intl: 20, english: 21, russian: 25, brazilian: 26 };
const RESULTS = /^(2-0|0-2|1-1|1-0|0-1|1\/2-1\/2|½-½|0-0|\*)$/;

// Split a PDN text into games: [{tags, moves:[tokens], result}]
export function readGames(text) {
  const src = String(text || '').replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
  const games = [];
  let cur = null, body = '';
  const finish = () => { if (cur && (body.trim() || Object.keys(cur.tags).length)) games.push(Object.assign(cur, movetext(body))); };
  const re = /\[\s*([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\s*\]/g;
  let last = 0, m;
  while ((m = re.exec(src))) {
    const between = src.slice(last, m.index);
    if (!cur) cur = { tags: {} };
    if (between.trim() && stripComments(between).trim()) { // moves came before this tag: a new game starts
      body += between;
      finish();
      cur = { tags: {} }; body = '';
    }
    cur.tags[m[1]] = m[2].replace(/\\(.)/g, '$1');
    last = re.lastIndex;
  }
  if (!cur) cur = { tags: {} };
  body += src.slice(last);
  finish();
  return games.filter((g) => g.moves.length || g.tags.FEN);
}

function stripComments(s) {
  let t = s.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
  let prev;
  do { prev = t; t = t.replace(/\([^()]*\)/g, ' '); } while (t !== prev); // variations, innermost first
  return t.replace(/\$\d+/g, ' ');
}

function movetext(body) {
  const moves = [];
  let result = null;
  for (let t of stripComments(body).split(/\s+/)) {
    if (!t) continue;
    if (RESULTS.test(t)) { result = t; continue; }
    t = t.replace(/^\d+\s*\.+/, '').replace(/^\.+/, '').replace(/[!?+#*]+$/, '');
    if (!t || /^\d+\.*$/.test(t)) continue;
    moves.push(t);
  }
  return { moves, result };
}

// Variant named by the GameType tag ("25" or "25,W,8,8,A0,0"), or null
export function gameVariant(tags) {
  const n = parseInt(String((tags && tags.GameType) || '').split(',')[0], 10);
  return GAME_TYPES[n] || (tags && tags.GameType ? 'other' : null);
}

// numbering of the dark squares, square number -> board index
function numberings(C) {
  const N = C.N || 8, NN = N * N;
  const dark = [];
  for (let i = 0; i < NN; i++) if (((Math.floor(i / N) + (i % N)) & 1) === 1) dark.push(i);
  const fromTop = [0, ...dark]; // 1 = first dark square of the top row (standard PDN)
  if (C.label) return [fromTop]; // English and International draughts: the standard numbering only
  // Russian checkers: programs differ, so try all four corners
  const rot = (arr) => arr.map((i, k) => (k ? NN - 1 - i : 0));
  const bl = [0];
  for (let r = N - 1; r >= 0; r--) for (let c = 0; c < N; c++) if (((r + c) & 1) === 1) bl.push(r * N + c);
  return [fromTop, rot(fromTop), bl, rot(bl)];
}

function squareIndex(C, tok, nums) {
  const N = C.N || 8;
  const t = tok.toLowerCase();
  const a = t.match(/^([a-j])(10|[1-9])$/);
  if (a) {
    const f = a[1].charCodeAt(0) - 97, r = +a[2];
    if (f >= N || r > N) return -1;
    const i = (N - r) * N + f;
    return ((Math.floor(i / N) + (i % N)) & 1) === 1 ? i : -1;
  }
  if (/^\d{1,2}$/.test(t)) { const n = +t; return n >= 1 && n < nums.length ? nums[n] : -1; }
  return -1;
}

// "W:W21,22,K30:B1-12" or "W:Wa1,c1,Kh8:Bb8" (extra fields such as H0:F1 are ignored)
function readFen(C, fen, nums) {
  const parts = String(fen).trim().replace(/\.$/, '').split(':').map((x) => x.trim());
  if (!/^[WB]$/i.test(parts[0] || '')) return null;
  const N = C.N || 8;
  const board = new Array(N * N).fill(0);
  for (const part of parts.slice(1)) {
    const color = /^W/i.test(part) ? 1 : /^B/i.test(part) ? -1 : 0;
    if (!color) continue;
    for (let t of part.slice(1).split(',').map((x) => x.trim()).filter(Boolean)) {
      const king = /^K/i.test(t);
      if (king) t = t.slice(1);
      const range = t.match(/^(\d+)-(\d+)$/);
      const list = range ? Array.from({ length: Math.max(0, +range[2] - +range[1] + 1) }, (_, k) => String(+range[1] + k)) : [t];
      for (const x of list) {
        const i = squareIndex(C, x, nums);
        if (i < 0) return null;
        board[i] = color * (king ? 2 : 1);
      }
    }
  }
  return { board, side: /^W/i.test(parts[0]) ? 1 : -1 };
}

function findMove(C, board, side, tok, nums) {
  const sq = tok.split(/[-x:×]/).filter(Boolean).map((t) => squareIndex(C, t, nums));
  if (sq.length < 2 || sq.some((i) => i < 0)) return null;
  const legal = C.generateMoves(board, side);
  let cands = legal.filter((m) => m.from === sq[0] && m.to === sq[sq.length - 1]);
  if (sq.length > 2) { // landing squares given: keep the routes that pass them in this order
    const exact = cands.filter((m) => { let k = 1; for (const p of m.path.slice(1, -1)) if (p === sq[k]) k++; return k === sq.length - 1; });
    if (exact.length) cands = exact;
  }
  return cands[0] || null;
}

// Play the game through. Returns {start:{board, side}, moves:[move objects], total, bad (first unreadable token or null)}
export function replay(C, game) {
  let best = null;
  for (const nums of numberings(C)) {
    let start = { board: C.startBoard(), side: C.FIRST || 1 };
    if (game.tags.FEN) { const f = readFen(C, game.tags.FEN, nums); if (!f) continue; start = f; }
    let { board, side } = start;
    const moves = [];
    let bad = null;
    for (const tok of game.moves) {
      const m = findMove(C, board, side, tok, nums);
      if (!m) { bad = tok; break; }
      moves.push(m);
      board = C.applyMove(board, m); side = -side;
    }
    if (!best || moves.length > best.moves.length) best = { start, moves, total: game.moves.length, bad };
    if (!bad) break;
  }
  return best;
}

const pdnMove = (C, board, side, m) => {
  const sep = m.captured.length ? 'x' : '-';
  const name = C.label ? (i) => C.label(i) : (i) => C.sqName(i);
  const same = C.generateMoves(board, side).filter((x) => x.from === m.from && x.to === m.to).length > 1;
  return (same ? m.path : [m.from, m.to]).map(name).join(sep);
};

// PDN text of a game: start {board, side}, moves, tags {White, Black, Event, Result, ...}
export function writeGame(C, variant, start, moves, tags = {}) {
  const std = C.startBoard();
  const custom = start.side !== (C.FIRST || 1) || start.board.some((p, i) => p !== std[i]);
  const d = new Date();
  const head = Object.assign({ Event: '?', Site: location.host, Date: `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`, White: '?', Black: '?', Result: '*' }, tags);
  if (TYPE_OF[variant]) head.GameType = String(TYPE_OF[variant]);
  if (custom) head.FEN = C.toPosString(start.board, start.side);
  let out = Object.entries(head).map(([k, v]) => `[${k} "${String(v).replace(/["\\]/g, '\\$&')}"]`).join('\n') + '\n\n';
  let { board, side } = start;
  const first = C.FIRST || 1;
  let num = 1, line = '';
  moves.forEach((m, k) => {
    if (side === first) line += `${num}. `;
    else if (k === 0) line += `${num}... `;
    line += pdnMove(C, board, side, m) + ' ';
    if (side !== first) num++;
    board = C.applyMove(board, m); side = -side;
  });
  line += head.Result;
  // wrap at about 80 characters
  const words = line.split(' ');
  let row = '';
  for (const w of words) { if (row && row.length + w.length + 1 > 80) { out += row + '\n'; row = w; } else row = row ? row + ' ' + w : w; }
  return out + row + '\n';
}

// ---------- lidraughts.org ----------
export function lidraughtsId(s) {
  const m = String(s || '').trim().match(/^(?:https?:\/\/)?(?:www\.)?lidraughts\.org\/(?:embed\/)?([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:[/?#].*)?$/);
  return m ? m[1] : null;
}
const LD_VARIANT = { standard: 'intl', russian: 'russian', brazilian: 'brazilian', english: 'english' };
function fail(code) { const e = new Error(code); e.code = code; return e; }

// lidraughts has no CORS-enabled single game export, so the game is looked up in its player's games around its start
export async function fetchLidraughts(id) {
  let info;
  try {
    const r = await fetch(`https://lidraughts.org/api/game/${id}`, { headers: { Accept: 'application/json' } });
    if (r.status === 404) throw fail('notfound');
    if (r.status === 429) throw fail('busy');
    if (!r.ok) throw fail('net');
    info = await r.json();
  } catch (e) { throw e.code ? e : fail('net'); }
  const variant = LD_VARIANT[info.variant] || 'other';
  const pl = info.players || {};
  const user = (pl.white && pl.white.userId) || (pl.black && pl.black.userId);
  if (!user) throw fail('anon');
  const t0 = +info.createdAt || 0;
  let text;
  try {
    const r = await fetch(`https://lidraughts.org/api/games/user/${encodeURIComponent(user)}?since=${t0 - 2000}&until=${t0 + 2000}&max=10`);
    if (r.status === 429) throw fail('busy');
    text = await r.text();
  } catch (e) { throw e.code ? e : fail('net'); }
  if (/too many/i.test(text)) throw fail('busy');
  const game = readGames(text).find((g) => String(g.tags.Site || '').replace(/\/+$/, '').endsWith('/' + id));
  if (!game) throw fail(info.status === 'started' || info.status === 'created' ? 'ongoing' : 'notfound');
  return { variant, game };
}
