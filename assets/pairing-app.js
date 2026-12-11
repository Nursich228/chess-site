// Tournament pairings: Swiss system (Dutch-style: score groups, no rematches, colour balance) and round robin
// (Berger circle method, single or double). Results, standings with Buchholz and Sonneborn-Berger, print, files.
// The tournament is kept in this browser (localStorage) and can be saved to / opened from a file.
import { $, $$, toast, copyText } from './common.js';

const U = JSON.parse($('#ui').textContent);
const KEY = 'tp-v1';
const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o[k] !== undefined ? o[k] : m));
const half = (x) => (x % 1 ? (x === 0.5 ? '½' : Math.floor(x) + '½') : String(x));

let T = null;
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.v === 1 && Array.isArray(s.players)) T = s; } catch { /* none */ }
const save = () => { try { if (T) localStorage.setItem(KEY, JSON.stringify(T)); else localStorage.removeItem(KEY); } catch { /* private mode */ } };

// ---------- setup ----------
const form = { system: 'swiss', cycles: 1 };
function seg(box, key, cb) {
  const mark = () => $$('[data-v]', box).forEach((b) => { const on = b.dataset.v === String(form[key]); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $$('[data-v]', box).forEach((b) => b.addEventListener('click', () => { form[key] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v; mark(); cb && cb(); }));
  mark();
}
function parsePlayers(text) {
  const out = [];
  for (let line of String(text).split(/\r?\n/)) {
    line = line.replace(/^\s*\d+[.)]\s+/, '').trim();
    if (!line) continue;
    const m = line.match(/^(.*?)[\s,;\t]+(\d{3,4})\s*$/);
    const name = (m ? m[1] : line).replace(/[,;\t]+$/, '').trim().slice(0, 60);
    if (name) out.push({ name, rating: m ? +m[2] : 0 });
  }
  return out;
}
function suggestRounds(n) { return Math.max(1, Math.min(n - 1, Math.ceil(Math.log2(Math.max(2, n))) + 2)); }
function setupUpdate() {
  const n = parsePlayers($('#tpPlayers').value).length;
  $('#tpCount').textContent = fill(U.count, { n });
  $('#tpRoundsRow').hidden = form.system !== 'swiss';
  $('#tpCyclesRow').hidden = form.system !== 'rr';
  const r = $('#tpRounds');
  if (!r.dataset.touched && n > 1) r.value = suggestRounds(n);
  $('#tpStart').disabled = n < 2;
}
seg($('#tpSystem'), 'system', setupUpdate);
seg($('#tpCycles'), 'cycles', setupUpdate);
$('#tpPlayers').addEventListener('input', setupUpdate);
$('#tpRounds').addEventListener('input', (e) => { e.target.dataset.touched = '1'; });
$('#tpStart').addEventListener('click', () => {
  const list = parsePlayers($('#tpPlayers').value);
  if (list.length < 2) { toast(U.needTwo); return; }
  // seeds: by rating, then the order typed
  const players = list.map((p, i) => ({ ...p, i })).sort((a, b) => b.rating - a.rating || a.i - b.i).map((p, k) => ({ id: k + 1, name: p.name, rating: p.rating, seed: k + 1, out: false }));
  T = {
    v: 1, name: $('#tpName').value.trim().slice(0, 80) || U.defName, system: form.system,
    rounds: form.system === 'swiss' ? Math.max(1, Math.min(players.length - 1 || 1, +$('#tpRounds').value || suggestRounds(players.length))) : 0,
    cycles: form.cycles, bye: +$('#tpBye').value, players, R: [], view: 0,
  };
  if (T.system === 'rr') T.R = roundRobin(players);
  else T.R = [pairSwiss()];
  T.rounds = T.system === 'rr' ? T.R.length : T.rounds;
  save(); render();
  $('#tpRun').scrollIntoView({ block: 'start', behavior: 'smooth' });
});
$('#tpOpen').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  try {
    const s = JSON.parse(await f.text());
    if (!s || s.v !== 1 || !Array.isArray(s.players) || !Array.isArray(s.R)) throw new Error('bad');
    T = s; save(); render();
  } catch { toast(U.fileBad); }
  e.target.value = '';
});

// ---------- scores ----------
function points(pair, id) {
  if (pair.b == null) return pair.w === id ? (pair.r === 'bye' ? T.bye : 0) : 0;
  if (!pair.r) return null;
  const w = pair.r === '1-0' ? 1 : pair.r === '0-1' ? 0 : 0.5;
  return pair.w === id ? w : 1 - w;
}
function stats(upto = T.R.length) {
  const S = {};
  for (const p of T.players) S[p.id] = { pts: 0, opps: [], colors: [], games: [], byes: 0, wins: 0 };
  T.R.slice(0, upto).forEach((round) => {
    for (const pr of round) {
      if (pr.b == null) { const s = S[pr.w]; if (!s) continue; s.byes++; if (pr.r === 'bye') s.pts += T.bye; continue; }
      const a = S[pr.w], b = S[pr.b];
      if (!a || !b) continue;
      a.opps.push(pr.b); b.opps.push(pr.w); a.colors.push('w'); b.colors.push('b');
      const pw = points(pr, pr.w);
      if (pw == null) continue;
      a.pts += pw; b.pts += 1 - pw;
      a.games.push({ o: pr.b, s: pw }); b.games.push({ o: pr.w, s: 1 - pw });
      if (pw === 1) a.wins++; else if (pw === 0) b.wins++;
    }
  });
  for (const id in S) {
    const s = S[id];
    s.buch = s.games.reduce((x, g) => x + S[g.o].pts, 0);
    s.sb = s.games.reduce((x, g) => x + S[g.o].pts * g.s, 0);
  }
  return S;
}

// ---------- Swiss ----------
function pref(s) { // colour preference: c = colour wanted, k = strength (3 absolute, 2 strong, 1 mild)
  const col = s.colors, d = col.filter((c) => c === 'w').length - col.filter((c) => c === 'b').length;
  const l1 = col[col.length - 1], l2 = col[col.length - 2];
  if (d <= -2 || (l1 === 'b' && l2 === 'b')) return { c: 'w', k: 3 };
  if (d >= 2 || (l1 === 'w' && l2 === 'w')) return { c: 'b', k: 3 };
  if (d === -1) return { c: 'w', k: 2 };
  if (d === 1) return { c: 'b', k: 2 };
  if (l1) return { c: l1 === 'w' ? 'b' : 'w', k: 1 };
  return { c: null, k: 0 };
}
function pairSwiss() {
  const S = stats();
  const rank = (a, b) => S[b.id].pts - S[a.id].pts || b.rating - a.rating || a.seed - b.seed;
  const list = T.players.filter((p) => !p.out).sort(rank);
  // Dutch-style target: inside each score group the top half meets the bottom half
  const pos = new Map();
  const groups = new Map();
  for (const p of list) { const g = S[p.id].pts; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); }
  for (const g of groups.values()) { const h = Math.floor(g.length / 2); g.forEach((p, i) => pos.set(p.id, { i, h, n: g.length })); }
  const rk = new Map(list.map((p, i) => [p.id, i]));
  const ok = (a, b, level) => {
    if (level < 2 && S[a.id].opps.includes(b.id)) return false;
    if (level < 1) { const pa = pref(S[a.id]), pb = pref(S[b.id]); if (pa.k === 3 && pb.k === 3 && pa.c === pb.c) return false; }
    return true;
  };
  const want = (a, b) => {
    const da = Math.abs(S[a.id].pts - S[b.id].pts);
    const A = pos.get(a.id), B = pos.get(b.id);
    const dutch = S[a.id].pts === S[b.id].pts ? Math.abs(B.i - (A.i < A.h ? A.i + A.h : A.i - A.h)) : 50 + rk.get(b.id);
    const pa = pref(S[a.id]), pb = pref(S[b.id]);
    const clash = pa.c && pa.c === pb.c ? 1 : 0;
    return da * 1000 + dutch * 2 + clash;
  };
  function search(rest, level, budget) {
    if (!rest.length) return [];
    const p = rest[0];
    const cands = rest.slice(1).filter((c) => ok(p, c, level)).sort((x, y) => want(p, x) - want(p, y));
    for (const c of cands) {
      if (--budget.n < 0) return null;
      const r = search(rest.filter((x) => x !== p && x !== c), level, budget);
      if (r) return [[p, c], ...r];
    }
    return null;
  }
  const match = (players) => {
    for (let level = 0; level < 3; level++) { const r = search(players, level, { n: 60000 }); if (r) return r; }
    return null;
  };
  let pairs = null, bye = null;
  if (list.length % 2) {
    const fromBottom = list.slice().reverse();
    const order = fromBottom.filter((p) => !S[p.id].byes).concat(fromBottom.filter((p) => S[p.id].byes));
    for (const c of order) { const r = match(list.filter((p) => p !== c)); if (r) { pairs = r; bye = c; break; } }
  } else pairs = match(list);
  pairs = pairs || [];
  const round1 = T.R.length === 0;
  const out = pairs.map(([a, b]) => {
    // a is the higher ranked player
    const pa = pref(S[a.id]), pb = pref(S[b.id]);
    let aWhite;
    if (pa.c && pb.c && pa.c !== pb.c) aWhite = pa.c === 'w';
    else if (pa.c && pb.c) aWhite = pa.k >= pb.k ? pa.c === 'w' : pb.c !== 'w';
    else if (pa.c) aWhite = pa.c === 'w';
    else if (pb.c) aWhite = pb.c !== 'w';
    else aWhite = null; // first round: decided by board below
    return { a, b, aWhite };
  });
  out.sort((x, y) => Math.max(S[y.a.id].pts, S[y.b.id].pts) - Math.max(S[x.a.id].pts, S[x.b.id].pts) || (S[y.a.id].pts + S[y.b.id].pts) - (S[x.a.id].pts + S[x.b.id].pts) || rk.get(x.a.id) - rk.get(y.a.id));
  const round = out.map((x, i) => {
    const aw = x.aWhite == null || round1 ? (x.aWhite == null ? i % 2 === 0 : x.aWhite) : x.aWhite;
    return aw ? { w: x.a.id, b: x.b.id, r: null } : { w: x.b.id, b: x.a.id, r: null };
  });
  if (bye) round.push({ w: bye.id, b: null, r: 'bye' });
  return round;
}

// ---------- round robin ----------
function roundRobin(players) {
  const ids = players.map((p) => p.id);
  if (ids.length % 2) ids.push(null);
  const n = ids.length;
  let arr = ids.slice();
  const cycle = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) pairs.push([arr[i], arr[n - 1 - i]]);
    cycle.push(pairs);
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }
  // colours: fewer whites so far gets white; a tie goes to the one who had black last
  const whites = new Map(ids.map((id) => [id, 0])), last = new Map();
  const rounds = cycle.map((pairs, r) => pairs.map(([x, y], i) => {
    if (x == null || y == null) return { w: x == null ? y : x, b: null, r: 'bye' };
    let xWhite = whites.get(x) < whites.get(y) || (whites.get(x) === whites.get(y) && (last.get(x) === 'b' && last.get(y) !== 'b' ? true : last.get(y) === 'b' && last.get(x) !== 'b' ? false : (r + i) % 2 === 0));
    const w = xWhite ? x : y, b = xWhite ? y : x;
    whites.set(w, whites.get(w) + 1); last.set(w, 'w'); last.set(b, 'b');
    return { w, b, r: null };
  }));
  if (T && T.cycles === 2 || form.cycles === 2) rounds.push(...rounds.map((rd) => rd.map((p) => (p.b == null ? { ...p } : { w: p.b, b: p.w, r: null }))));
  return rounds;
}

// ---------- view ----------
const byId = (id) => T.players.find((p) => p.id === id);
const roundDone = (rd) => rd.every((p) => p.r);
function render() {
  $('#tpSetup').hidden = !!T;
  $('#tpRun').hidden = !T;
  if (!T) { setupUpdate(); return; }
  if (T.view == null || T.view >= T.R.length) T.view = T.R.length - 1;
  const S = stats();
  const last = T.R[T.R.length - 1];
  const sys = T.system === 'swiss' ? U.swiss : fill(U.rr, { c: T.cycles === 2 ? U.double : '' }).trim();
  $('#tpTitle').textContent = T.name;
  $('#tpMeta').textContent = fill(U.meta, { sys, n: T.players.length, r: T.rounds });
  $('#tpTabs').innerHTML = T.R.map((rd, i) => `<button type="button" class="${i === T.view ? 'on' : ''}${roundDone(rd) ? ' done' : ''}" data-r="${i}" aria-pressed="${i === T.view}">${esc(fill(U.round, { n: i + 1 }))}</button>`).join('');
  $$('#tpTabs [data-r]').forEach((b) => b.addEventListener('click', () => { T.view = +b.dataset.r; save(); render(); }));
  // pairings of the viewed round
  const rd = T.R[T.view];
  const SB = stats(T.view); // scores before this round, shown next to names
  $('#tpRoundTitle').textContent = fill(U.round, { n: T.view + 1 });
  let board = 0;
  $('#tpPairs tbody').innerHTML = rd.map((p, k) => {
    if (p.b == null) {
      const pl = byId(p.w);
      return `<tr class="bye"><td></td><td colspan="3">${esc(pl.name)} <span class="muted">(${half(SB[p.w].pts)})</span> — ${esc(U.bye)} (+${half(T.bye)})</td></tr>`;
    }
    board++;
    const w = byId(p.w), b = byId(p.b);
    const btn = (v, t) => `<button type="button" data-k="${k}" data-v="${v}" class="${p.r === v ? 'on' : ''}" aria-pressed="${p.r === v}">${t}</button>`;
    return `<tr><td class="num">${board}</td><td class="pl">${esc(w.name)} <span class="muted">(${half(SB[p.w].pts)})</span></td><td class="res"><div class="seg tp-res">${btn('1-0', '1–0')}${btn('d', '½–½')}${btn('0-1', '0–1')}</div><span class="print-only">${p.r === '1-0' ? '1–0' : p.r === '0-1' ? '0–1' : p.r === 'd' ? '½–½' : ''}</span></td><td class="pl">${esc(b.name)} <span class="muted">(${half(SB[p.b].pts)})</span></td></tr>`;
  }).join('');
  $$('#tpPairs [data-k]').forEach((b) => b.addEventListener('click', () => {
    const p = rd[+b.dataset.k];
    p.r = p.r === b.dataset.v ? null : b.dataset.v;
    save(); render();
  }));
  // next round / end
  const next = $('#tpNext'), undo = $('#tpUndo'), note = $('#tpNote');
  const swiss = T.system === 'swiss';
  const allDone = T.R.every(roundDone);
  next.hidden = !swiss || T.R.length >= T.rounds;
  next.disabled = !roundDone(last);
  next.textContent = fill(U.next, { n: T.R.length + 1 });
  undo.hidden = !swiss || T.R.length < 2 && !last.some((p) => p.r && p.r !== 'bye') && T.R.length === 1;
  undo.textContent = fill(U.undo, { n: T.R.length });
  note.textContent = allDone && T.R.length >= T.rounds ? U.finished : swiss && !roundDone(last) ? U.enterAll : '';
  // standings
  const order = T.players.slice().sort((a, b) => S[b.id].pts - S[a.id].pts
    || (swiss ? S[b.id].buch - S[a.id].buch || S[b.id].sb - S[a.id].sb : S[b.id].sb - S[a.id].sb || S[b.id].wins - S[a.id].wins)
    || S[b.id].wins - S[a.id].wins || b.rating - a.rating || a.seed - b.seed);
  $('#tpStand thead').innerHTML = `<tr><th>${esc(U.place)}</th><th class="pl">${esc(U.player)}</th><th>${esc(U.rating)}</th><th>${esc(U.pts)}</th>${swiss ? `<th title="${esc(U.buchT)}">${esc(U.buch)}</th>` : ''}<th title="${esc(U.sbT)}">${esc(U.sb)}</th><th>${esc(U.wins)}</th><th class="no-print"></th></tr>`;
  $('#tpStand tbody').innerHTML = order.map((p, i) => `<tr class="${p.out ? 'out' : ''}"><td class="num">${i + 1}</td><td class="pl">${esc(p.name)}${p.out ? ` <span class="muted">(${esc(U.out)})</span>` : ''}</td><td>${p.rating || ''}</td><td><b>${half(S[p.id].pts)}</b></td>${swiss ? `<td>${half(S[p.id].buch)}</td>` : ''}<td>${half(S[p.id].sb)}</td><td>${S[p.id].wins}</td><td class="no-print">${swiss && T.R.length < T.rounds ? `<button type="button" class="tp-out" data-id="${p.id}">${esc(p.out ? U.back : U.withdraw)}</button>` : ''}</td></tr>`).join('');
  $$('#tpStand .tp-out').forEach((b) => b.addEventListener('click', () => { const p = byId(+b.dataset.id); p.out = !p.out; save(); render(); }));
}

$('#tpNext').addEventListener('click', () => {
  if (!T || !roundDone(T.R[T.R.length - 1])) return;
  T.R.push(pairSwiss());
  T.view = T.R.length - 1;
  save(); render();
});
$('#tpUndo').addEventListener('click', () => {
  if (!T || T.R.length < 1 || !confirm(fill(U.undoAsk, { n: T.R.length }))) return;
  T.R.pop();
  if (!T.R.length) T.R = [pairSwiss()];
  T.view = T.R.length - 1;
  save(); render();
});
$('#tpNew').addEventListener('click', () => { if (confirm(U.newAsk)) { T = null; save(); render(); } });
$('#tpPrint').addEventListener('click', () => window.print());
$('#tpSave').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(T, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (T.name || 'tournament').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 40) + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
$('#tpCopy').addEventListener('click', () => {
  const S = stats();
  const rd = T.R[T.view];
  let txt = `${T.name}\n${fill(U.round, { n: T.view + 1 })}\n`;
  let board = 0;
  for (const p of rd) {
    if (p.b == null) { txt += `— ${byId(p.w).name}: ${U.bye}\n`; continue; }
    const r = p.r === '1-0' ? '1–0' : p.r === '0-1' ? '0–1' : p.r === 'd' ? '½–½' : '–';
    txt += `${++board}. ${byId(p.w).name} ${r} ${byId(p.b).name}\n`;
  }
  const rows = $$('#tpStand tbody tr').map((tr) => [...tr.children].slice(0, -1).map((td) => td.textContent.trim()).join(' · '));
  txt += `\n${U.standings}\n${rows.join('\n')}\n`;
  void S;
  copyText(txt);
});

render();
