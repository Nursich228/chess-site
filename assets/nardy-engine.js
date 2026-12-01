// Backgammon («короткие нарды») and long nardy («длинные нарды»): rules + computer player. No dependencies.
// Board: abs points 0..23. Each player walks its own path 0..23 (0 = start, 18..23 = home), then bears off.
// Player 0 = white (human by default), player 1 = black.
//   short: white path p → abs 23 - p, black path p → abs p.  Hitting, bar.
//   long:  white path p → abs 23 - p, black path p → abs (35 - p) % 24 (starts on the opposite side). No hitting.

export const OFF = 24, BAR = -1;

export function absOf(v, side, p) {
  if (v === 'short') return side === 0 ? 23 - p : p;
  return side === 0 ? 23 - p : (35 - p) % 24;
}
export function pathOf(v, side, a) {
  if (v === 'short') return side === 0 ? 23 - a : a;
  return side === 0 ? 23 - a : (35 - a) % 24;
}

export function newGame(variant = 'short') {
  const g = {
    v: variant, board: Array.from({ length: 24 }, () => ({ s: -1, n: 0 })), bar: [0, 0], off: [0, 0],
    turn: 0, dice: [], left: [], firstMove: [true, true], headUsed: 0, over: false, winner: null, mars: false,
  };
  const place = (side, p, n) => { const a = absOf(variant, side, p); g.board[a] = { s: side, n }; };
  if (variant === 'short') {
    for (const side of [0, 1]) { place(side, 0, 2); place(side, 11, 5); place(side, 16, 3); place(side, 18, 5); }
  } else {
    place(0, 0, 15); place(1, 0, 15);
  }
  return g;
}

export const clone = (g) => ({ ...g, board: g.board.map((x) => ({ ...x })), bar: [...g.bar], off: [...g.off], dice: [...g.dice], left: [...g.left], firstMove: [...g.firstMove] });

const at = (g, side, p) => g.board[absOf(g.v, side, p)];
const own = (g, side, p) => { const x = at(g, side, p); return x.n && x.s === side ? x.n : 0; };

function allHome(g, side) {
  if (g.bar[side]) return false;
  for (let p = 0; p < 18; p++) if (own(g, side, p)) return false;
  return true;
}

// can `side` land on path point q?
function canLand(g, side, q) {
  const x = at(g, side, q);
  if (!x.n || x.s === side) return true;
  return g.v === 'short' && x.n === 1; // a blot can be hit in backgammon
}

// single steps for one die value d: {from, to, d, hit}
export function stepsFor(g, side, d) {
  const out = [];
  if (g.v === 'short' && g.bar[side]) {
    const q = d - 1;
    if (canLand(g, side, q)) out.push({ from: BAR, to: q, d, hit: at(g, side, q).n === 1 && at(g, side, q).s !== side });
    return out;
  }
  const home = allHome(g, side);
  for (let p = 0; p < 24; p++) {
    if (!own(g, side, p)) continue;
    if (g.v === 'long' && p === 0 && !headAllowed(g, side)) continue;
    const q = p + d;
    if (q < 24) {
      if (canLand(g, side, q)) out.push({ from: p, to: q, d, hit: g.v === 'short' && at(g, side, q).n === 1 && at(g, side, q).s !== side });
    } else if (home) {
      // bear off: exact, or a higher die when no checker stands farther from home
      let farther = false;
      for (let r = 18; r < p; r++) if (own(g, side, r)) { farther = true; break; }
      if (q === 24 || !farther) out.push({ from: p, to: OFF, d, hit: false });
    }
  }
  return out;
}

// long nardy: one checker from the head per turn; two on the first move with 6-6, 4-4 or 3-3
function headAllowed(g, side) {
  if (g.headUsed === 0) return true;
  const d = g.dice;
  return g.firstMove[side] && d.length === 2 && d[0] === d[1] && [3, 4, 6].includes(d[0]) && g.headUsed < 2;
}

export function applyStep(g, side, s) {
  if (s.from === BAR) g.bar[side]--;
  else { const x = at(g, side, s.from); x.n--; if (!x.n) x.s = -1; }
  if (g.v === 'long' && s.from === 0) g.headUsed++;
  if (s.to === OFF) g.off[side]++;
  else {
    const x = at(g, side, s.to);
    if (x.n && x.s !== side) { x.n = 0; g.bar[1 - side]++; }
    x.s = side; x.n++;
  }
  const i = g.left.indexOf(s.d);
  g.left.splice(i, 1);
}

// long nardy: a block of six own points in a row is allowed only if an opponent checker is already past it
export function badBlock(g, side) {
  if (g.v !== 'long') return false;
  const opp = 1 - side;
  const mine = (a) => g.board[a].n && g.board[a].s === side;
  for (let a0 = 0; a0 < 24; a0++) {
    let ok = true;
    for (let k = 0; k < 6; k++) if (!mine((a0 + 24 - k) % 24)) { ok = false; break; } // abs a0, a0-1, ... a0-5 (direction of travel)
    if (!ok) continue;
    // the block occupies abs a0..a0-5; opponent path positions of its last cell
    const endPath = pathOf(g.v, opp, (a0 + 24 - 5) % 24), startPath = pathOf(g.v, opp, a0);
    const hi = Math.max(endPath, startPath);
    let ahead = false;
    for (let p = hi + 1; p < 24; p++) if (own(g, opp, p)) { ahead = true; break; }
    if (g.off[opp]) ahead = true;
    if (!ahead) return true;
  }
  return false;
}

const key = (g) => g.board.map((x) => (x.n ? x.s * 100 + x.n : 0)).join(',') + '|' + g.bar + '|' + g.off;

// every legal full turn for the current dice: [{steps, g}] (the maximum number of dice must be used)
export function turns(g) {
  const side = g.turn, res = [], seen = new Map();
  let best = 0;
  const dfs = (cur, steps) => {
    const vals = [...new Set(cur.left)];
    let moved = false;
    for (const d of vals) {
      for (const s of stepsFor(cur, side, d)) {
        const n = clone(cur);
        applyStep(n, side, s);
        moved = true;
        dfs(n, [...steps, s]);
      }
    }
    if (!moved) {
      if (steps.length < best) return;
      if (badBlock(cur, side)) return;
      if (steps.length > best) { best = steps.length; res.length = 0; seen.clear(); }
      const k = key(cur);
      if (!seen.has(k)) { seen.set(k, true); res.push({ steps, g: cur }); }
    }
  };
  dfs(clone(g), []);
  // with only one die playable, the larger one must be used when possible
  let out = res;
  if (best === 1 && g.left.length === 2 && g.left[0] !== g.left[1]) {
    const hi = Math.max(...g.left);
    if (res.some((t) => t.steps[0].d === hi)) out = res.filter((t) => t.steps[0].d === hi);
  }
  if (best === 0) out = [];
  out.best = best;
  return out;
}

export function roll(g, rng = Math.random) {
  const a = 1 + Math.floor(rng() * 6), b = 1 + Math.floor(rng() * 6);
  g.dice = [a, b];
  g.left = a === b ? [a, a, a, a] : [a, b];
  g.headUsed = 0;
  return g.dice;
}

export function endTurn(g) {
  const side = g.turn;
  g.firstMove[side] = false;
  if (g.off[side] === 15) {
    g.over = true; g.winner = side;
    g.mars = g.off[1 - side] === 0; // «марс»: the loser has not borne off a single checker
    return;
  }
  g.turn = 1 - side; g.dice = []; g.left = [];
}

export const pips = (g, side) => {
  let s = g.bar[side] * 25;
  for (let p = 0; p < 24; p++) s += own(g, side, p) * (24 - p);
  return s;
};

// ---------------- computer player ----------------
function evaluate(g, side) {
  const opp = 1 - side;
  if (g.off[side] === 15) return 1e6;
  let s = (pips(g, opp) - pips(g, side)) * 1.0 + g.off[side] * 6;
  if (g.v === 'short') {
    s += g.bar[opp] * 14 - g.bar[side] * 14;
    // blots the opponent can hit, made points in front of the opponent
    for (let p = 0; p < 24; p++) {
      const n = own(g, side, p);
      if (n === 1 && p < 22) {
        let risk = 0;
        for (let q = 0; q < 24; q++) { const m = own(g, opp, q); if (!m) continue; const dist = 23 - p - q; if (dist > 0 && dist <= 12) risk += dist <= 6 ? 1 : 0.4; }
        if (g.bar[opp]) risk += 1;
        s -= Math.min(risk, 2.5) * (4 + p / 4);
      }
      if (n >= 2) s += p >= 12 ? 3.5 : 1.5;
    }
  } else {
    // long: occupy points (blocks), do not stack too much, bring checkers off the head
    let made = 0, run = 0, bestRun = 0;
    for (let a = 0; a < 24; a++) {
      const x = g.board[a];
      if (x.n && x.s === side) { made++; run++; bestRun = Math.max(bestRun, run); } else run = 0;
    }
    s += made * 2.2 + bestRun * bestRun * 0.9;
    s -= Math.max(0, own(g, side, 0) - 2) * 1.2;
    for (let p = 1; p < 24; p++) s -= Math.max(0, own(g, side, p) - 4) * 1.5;
  }
  return s;
}

// level 1: random-ish, 2: greedy, 3: greedy + a look at the opponent's best reply on average
export function botTurn(g, level = 2, rng = Math.random) {
  const ts = turns(g);
  if (!ts.length) return [];
  const side = g.turn;
  if (level === 1) {
    if (rng() < 0.5) return ts[Math.floor(rng() * ts.length)].steps;
  }
  let scored = ts.map((t) => ({ t, s: evaluate(t.g, side) + (level === 1 ? rng() * 8 : level === 2 ? rng() * 3 : 0) }));
  scored.sort((a, b) => b.s - a.s);
  if (level >= 3 && g.v === 'short' && scored.length > 1) {
    // check the best few candidates against a sample of opponent rolls
    const rolls = [];
    for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) rolls.push([a, b, a === b ? 1 : 2]);
    const cand = scored.slice(0, 4).map(({ t, s: own }) => {
      let tot = 0, w = 0;
      for (const [a, b, k] of rolls) {
        const o = clone(t.g); o.turn = 1 - side; o.dice = [a, b]; o.left = a === b ? [a, a, a, a] : [a, b]; o.headUsed = 0;
        const rs = turns(o);
        let worst = evaluate(o, side);
        if (rs.length) worst = Math.min(...rs.map((r) => evaluate(r.g, side)));
        tot += worst * k; w += k;
      }
      return { t, s: 0.35 * own + 0.65 * (tot / w) };
    });
    cand.sort((a, b) => b.s - a.s);
    return cand[0].t.steps;
  }
  return scored[0].t.steps;
}
