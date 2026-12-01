// Durak for 2–4 players: «подкидной» (throw-in) and «переводной» (transfer). Rules + computer players.
// Cards: 0..35, suit = floor(c / 9) (0 ♠, 1 ♣, 2 ♦, 3 ♥), rank = c % 9 (0 = six … 8 = ace).
// Seat 0 is the human, seats 1..n-1 are computers; play goes clockwise 0 → 1 → 2 → 3 → 0.

export const suitOf = (c) => Math.floor(c / 9);
export const rankOf = (c) => c % 9;
export const SUITS = '♠♣♦♥';

export function shuffled(rng = Math.random) {
  const d = Array.from({ length: 36 }, (_, i) => i);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

export const beats = (a, d, trump) =>
  (suitOf(d) === suitOf(a) && rankOf(d) > rankOf(a)) || (suitOf(d) === trump && suitOf(a) !== trump);

// opts: { players: 2..4, mode: 'podkidnoy' | 'perevodnoy' }
export function newGame(opts = {}, rng = Math.random) {
  const n = Math.max(2, Math.min(4, opts.players || 2));
  const mode = opts.mode === 'perevodnoy' ? 'perevodnoy' : 'podkidnoy';
  const deck = shuffled(rng);
  const hands = Array.from({ length: n }, () => []);
  for (let k = 0; k < 6; k++) for (let p = 0; p < n; p++) hands[p].push(deck.pop());
  const trumpCard = deck[0], trump = suitOf(trumpCard);
  // the lowest trump leads first
  let attacker = 0, low = 99;
  for (let p = 0; p < n; p++) {
    const t = Math.min(99, ...hands[p].filter((c) => suitOf(c) === trump).map(rankOf));
    if (t < low) { low = t; attacker = p; }
  }
  if (low === 99) attacker = Math.floor(rng() * n);
  const g = {
    n, mode, deck, trump, trumpCard, hands, table: [], discard: [],
    attacker, defender: -1, limit: 6, taking: false, passed: [],
    out: [],                     // seats that finished (no cards left with an empty deck), in order
    known: hands.map(() => []),  // cards everyone saw going into a player's hand
    over: false, loser: null,    // loser: seat, or -1 for a draw
    first: attacker, last: null, boutEnd: null,
  };
  g.defender = nextActive(g, attacker);
  startBout(g);
  return g;
}

export const isActive = (g, p) => !g.out.includes(p);
export function nextActive(g, p) {
  for (let k = 1; k <= g.n; k++) { const q = (p + k) % g.n; if (isActive(g, q)) return q; }
  return p;
}

function startBout(g) {
  g.table = []; g.taking = false; g.passed = [];
  g.limit = Math.min(6, g.hands[g.defender].length);
}

const tableCards = (g) => g.table.flatMap((x) => (x.d === null ? [x.a] : [x.a, x.d]));
const tableRanks = (g) => new Set(tableCards(g).map(rankOf));
const unbeaten = (g) => g.table.map((x, i) => (x.d === null ? i : -1)).filter((i) => i >= 0);

// players who may add cards, in order: the main attacker first, then clockwise (not the defender)
export function throwers(g) {
  const out = [g.attacker];
  let q = nextActive(g, g.attacker);
  while (q !== g.attacker) { if (q !== g.defender && !out.includes(q)) out.push(q); q = nextActive(g, q); }
  return out;
}

export function canThrow(g, c) {
  if (!g.table.length) return true;
  return g.table.length < g.limit && tableRanks(g).has(rankOf(c));
}

export function canTransfer(g, c) {
  if (g.mode !== 'perevodnoy' || g.taking || !g.table.length || g.table.some((x) => x.d !== null)) return false;
  if (rankOf(c) !== rankOf(g.table[0].a)) return false;
  const next = nextActive(g, g.defender);
  if (next === g.defender) return false;
  return g.hands[next].length >= g.table.length + 1 && g.table.length + 1 <= 6;
}

// who has to act now
export function toAct(g) {
  if (g.over) return null;
  if (!g.table.length) return g.attacker;
  if (!g.taking && unbeaten(g).length) return g.defender;
  for (const p of throwers(g)) if (!g.passed.includes(p) && g.hands[p].some((c) => canThrow(g, c))) return p;
  return null; // nobody left to add — the bout ends (handled in autoEnd)
}

// legal actions of seat p: {type: 'attack'|'beat'|'transfer'|'take'|'done', card, target}
export function legal(g, p) {
  const out = [];
  if (toAct(g) !== p) return out;
  const hand = g.hands[p];
  if (p !== g.defender) {
    for (const c of hand) if (canThrow(g, c)) out.push({ type: 'attack', card: c });
    if (g.table.length) out.push({ type: 'done' });
  } else {
    const ub = unbeaten(g);
    for (const c of hand) {
      for (const i of ub) if (beats(g.table[i].a, c, g.trump)) out.push({ type: 'beat', card: c, target: i });
      if (canTransfer(g, c)) out.push({ type: 'transfer', card: c });
    }
    out.push({ type: 'take' });
  }
  return out;
}

const removeCard = (h, c) => { const i = h.indexOf(c); if (i < 0) throw new Error('no card ' + c); h.splice(i, 1); };

export function act(g, p, a) {
  if (toAct(g) !== p) throw new Error('not your turn');
  g.last = { p, ...a };
  if (a.type === 'attack') {
    if (!canThrow(g, a.card)) throw new Error('cannot throw');
    removeCard(g.hands[p], a.card);
    g.table.push({ a: a.card, d: null, by: p });
    g.passed = []; // a new card gives everybody a fresh chance to add
  } else if (a.type === 'beat') {
    const pair = g.table[a.target];
    if (!pair || pair.d !== null || !beats(pair.a, a.card, g.trump)) throw new Error('cannot beat');
    removeCard(g.hands[p], a.card);
    pair.d = a.card;
    g.passed = [];
  } else if (a.type === 'transfer') {
    if (!canTransfer(g, a.card)) throw new Error('cannot transfer');
    removeCard(g.hands[p], a.card);
    g.table.push({ a: a.card, d: null, by: p });
    g.attacker = g.defender;
    g.defender = nextActive(g, g.defender);
    g.limit = Math.min(6, g.hands[g.defender].length);
    g.passed = [];
  } else if (a.type === 'take') {
    g.taking = true; g.passed = [];
  } else if (a.type === 'done') {
    if (!g.passed.includes(p)) g.passed.push(p);
  }
  autoEnd(g);
  return g;
}

function autoEnd(g) {
  if (g.over || !g.table.length) return;
  if (!g.taking && unbeaten(g).length) {
    if (!g.hands[g.defender].length) endBout(g, true); // cannot happen in practice, safety
    return;
  }
  // the defender beat everything and has no cards left, or the table is full — nothing more can be added
  const full = g.table.length >= g.limit || (!g.taking && !g.hands[g.defender].length);
  const anyone = throwers(g).some((p) => !g.passed.includes(p) && g.hands[p].length && g.hands[p].some((c) => canThrow(g, c)));
  if (full || !anyone) endBout(g, g.taking);
}

function endBout(g, taken) {
  const cards = tableCards(g);
  const def = g.defender;
  if (taken) { g.hands[def].push(...cards); g.known[def].push(...cards); }
  else g.discard.push(...cards);
  g.boutEnd = { taken, cards, defender: def, id: (g.boutEnd ? g.boutEnd.id : 0) + 1 };
  // draw: throwers in order (main attacker first), the defender last
  for (const p of [...throwers(g), def]) {
    while (g.hands[p].length < 6 && g.deck.length) {
      const c = g.deck.pop();
      if (c === g.trumpCard) g.known[p].push(c);
      g.hands[p].push(c);
    }
  }
  for (let p = 0; p < g.n; p++) g.known[p] = g.known[p].filter((c) => g.hands[p].includes(c));
  // who is out
  if (!g.deck.length) for (let p = 0; p < g.n; p++) if (isActive(g, p) && !g.hands[p].length) g.out.push(p);
  const left = Array.from({ length: g.n }, (_, i) => i).filter((p) => isActive(g, p));
  g.table = [];
  if (left.length <= 1) { g.over = true; g.loser = left.length ? left[0] : -1; return; }
  // next attacker: after a take — the player after the defender, otherwise the defender
  g.attacker = taken || !isActive(g, def) ? nextActive(g, def) : def;
  const att = g.attacker;
  g.defender = nextActive(g, att);
  startBout(g);
}

// ---------------- computer player ----------------
const val = (c, trump) => rankOf(c) + (suitOf(c) === trump ? 10 : 0);

function unknownFor(g, p) {
  const seen = new Set([...g.hands[p], ...g.discard, ...tableCards(g)]);
  if (g.deck.length) seen.add(g.trumpCard);
  return Array.from({ length: 36 }, (_, i) => i).filter((c) => !seen.has(c));
}

// level: 1 easy, 2 normal, 3 hard
export function botAction(g, p, level = 2, rng = Math.random) {
  if (level === 2 && rng() < 0.15) level = 1;
  const moves = legal(g, p);
  if (!moves.length) return null;
  const T = g.trump, hand = g.hands[p];
  const v = (c) => val(c, T);
  const endgame = g.deck.length === 0;
  const def = g.defender;
  const defMay = level >= 3 ? (endgame ? unknownFor(g, p) : [...new Set([...g.known[def], ...unknownFor(g, p)])]) : null;
  const defCanBeat = (c) => !defMay || defMay.some((x) => beats(c, x, T));

  if (p !== def) {
    const throws = moves.filter((m) => m.type === 'attack');
    if (!g.table.length) {
      if (level === 1 && rng() < 0.35) return throws[Math.floor(rng() * throws.length)];
      const count = (r) => hand.filter((c) => rankOf(c) === r && suitOf(c) !== T).length;
      let best = null, bs = Infinity;
      for (const m of throws) {
        let s = v(m.card) - (suitOf(m.card) !== T ? (count(rankOf(m.card)) - 1) * 1.5 : 0);
        if (level >= 3 && endgame && !defCanBeat(m.card)) s -= 30;
        if (s < bs) { bs = s; best = m; }
      }
      return best;
    }
    if (!throws.length) return { type: 'done' };
    const pick = (ok) => throws.filter((m) => ok(m.card)).sort((a, b) => v(a.card) - v(b.card))[0] || null;
    if (level === 1) return rng() < 0.5 ? throws[0] : { type: 'done' };
    // with several players, do not help a weak neighbour too much: side throwers add only cheap cards
    const side = p !== g.attacker;
    if (g.taking) return pick((c) => suitOf(c) !== T && (endgame || rankOf(c) <= (side ? 4 : 6))) || { type: 'done' };
    const m = endgame
      ? pick((c) => suitOf(c) !== T || hand.length <= 2)
      : pick((c) => suitOf(c) !== T && rankOf(c) <= (g.deck.length > 8 ? (side ? 3 : 4) : 6));
    return m || { type: 'done' };
  }

  // defending
  const ub = g.table.map((x, i) => (x.d === null ? i : -1)).filter((i) => i >= 0);
  const transfers = moves.filter((m) => m.type === 'transfer');
  if (level === 1) {
    if (transfers.length && rng() < 0.5) return transfers[0];
    const b = moves.filter((m) => m.type === 'beat');
    return b.length && rng() < 0.85 ? b[0] : { type: 'take' };
  }
  const order = ub.slice().sort((a, b) => v(g.table[b].a) - v(g.table[a].a));
  const used = new Set(), plan = [];
  for (const i of order) {
    const opts = hand.filter((c) => !used.has(c) && beats(g.table[i].a, c, T)).sort((a, b) => v(a) - v(b));
    if (!opts.length) { plan.length = 0; break; }
    used.add(opts[0]); plan.push({ type: 'beat', card: opts[0], target: i });
  }
  const cheapTransfer = transfers.filter((m) => suitOf(m.card) !== T || rankOf(m.card) <= 1).sort((a, b) => v(a.card) - v(b.card))[0];
  if (cheapTransfer && (suitOf(cheapTransfer.card) !== T || !plan.length)) return cheapTransfer;
  if (!plan.length) return transfers.sort((a, b) => v(a.card) - v(b.card))[0] || { type: 'take' };
  const bigTrumps = plan.filter((m) => suitOf(m.card) === T && rankOf(m.card) >= 5).length;
  const tableLow = g.table.every((x) => suitOf(x.a) !== T && rankOf(x.a) <= 3);
  if (!endgame && g.deck.length > 6 && bigTrumps && tableLow && g.table.length <= 2 && hand.length <= 7) return { type: 'take' };
  return plan[0];
}
