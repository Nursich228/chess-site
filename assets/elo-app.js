// Elo / FIDE rating calculator: rating change for one game or a whole tournament, expected score and performance.
// FIDE rules: a rating difference of more than 400 points counts as 400; change = K × (score − expected score).
import { $ } from './common.js';

const U = JSON.parse($('#ui').textContent);
const KEY = 'elo-calc-v1';
const nf1 = new Intl.NumberFormat(document.documentElement.lang || 'en', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat(document.documentElement.lang || 'en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sign = (x, f = nf1) => (x > 0 ? '+' : x < 0 ? '−' : '±') + f.format(Math.abs(x));
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let st = { r: 1500, k: '20', kc: 20, games: [{ o: 1500, s: 1 }] };
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && Array.isArray(s.games)) st = s; } catch { /* defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* private mode */ } };

export const expected = (r, o) => { const d = Math.max(-400, Math.min(400, r - o)); return 1 / (1 + Math.pow(10, -d / 400)); };
const perfDelta = (p) => (p >= 1 ? 800 : p <= 0 ? -800 : Math.max(-800, Math.min(800, 400 * Math.log10(p / (1 - p)))));

function rows() {
  const box = $('#eloGames');
  box.innerHTML = st.games.map((g, i) => `<div class="elo-row" data-i="${i}">
<span class="elo-n">${i + 1}</span>
<label class="elo-opp"><span class="sr">${esc(U.opp)} ${i + 1}</span><input type="number" inputmode="numeric" min="100" max="3500" step="1" value="${g.o === '' ? '' : g.o}" placeholder="${esc(U.opp)}" aria-label="${esc(U.opp)} ${i + 1}"></label>
<div class="seg elo-res" role="group" aria-label="${esc(U.result)}">${[[1, U.win], [0.5, U.draw], [0, U.loss]].map(([v, t]) => `<button type="button" data-s="${v}"${g.s === v ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'}>${esc(t)}</button>`).join('')}</div>
<button type="button" class="elo-x" aria-label="${esc(U.remove)} ${i + 1}" title="${esc(U.remove)}"${st.games.length < 2 ? ' disabled' : ''}>✕</button>
</div>`).join('');
  box.querySelectorAll('.elo-row').forEach((row) => {
    const i = +row.dataset.i;
    row.querySelector('input').addEventListener('input', (e) => { st.games[i].o = e.target.value === '' ? '' : +e.target.value; calc(); });
    row.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => { st.games[i].s = +b.dataset.s; rows(); calc(); }));
    row.querySelector('.elo-x').addEventListener('click', () => { st.games.splice(i, 1); rows(); calc(); });
  });
}

function kValue() { return st.k === 'custom' ? Math.max(1, Math.min(100, +st.kc || 20)) : +st.k; }

function calc() {
  save();
  const r = +st.r, K = kValue();
  const games = st.games.filter((g) => g.o !== '' && +g.o > 0);
  const out = $('#eloOut');
  if (!r || r < 100 || !games.length) { out.hidden = true; $('#eloEmpty').hidden = false; return; }
  out.hidden = false; $('#eloEmpty').hidden = true;
  let sum = 0, exp = 0, score = 0, opp = 0;
  const lines = games.map((g, i) => {
    const e = expected(r, +g.o), d = K * (g.s - e);
    sum += d; exp += e; score += g.s; opp += +g.o;
    return `<tr><td>${i + 1}</td><td>${+g.o}</td><td>${g.s === 1 ? '1' : g.s === 0 ? '0' : '½'}</td><td>${nf2.format(e)}</td><td class="${d >= 0 ? 'up' : 'down'}">${sign(d)}</td></tr>`;
  });
  const avg = opp / games.length;
  $('#eloDelta').textContent = sign(sum);
  $('#eloDelta').className = sum >= 0 ? 'up' : 'down';
  $('#eloNew').textContent = Math.round(r + sum);
  $('#eloScore').textContent = `${score % 1 ? nf1.format(score) : score} / ${games.length}`;
  $('#eloExp').textContent = nf2.format(exp);
  $('#eloAvg').textContent = Math.round(avg);
  $('#eloPerf').textContent = Math.round(avg + perfDelta(score / games.length));
  $('#eloTable tbody').innerHTML = lines.join('');
  $('#eloTableWrap').hidden = games.length < 2;
}

// inputs
const rIn = $('#eloR'), kIn = $('#eloK'), kcIn = $('#eloKc');
rIn.value = st.r; kIn.value = st.k; kcIn.value = st.kc; kcIn.hidden = st.k !== 'custom';
rIn.addEventListener('input', () => { st.r = rIn.value === '' ? '' : +rIn.value; calc(); });
kIn.addEventListener('change', () => { st.k = kIn.value; kcIn.hidden = st.k !== 'custom'; if (!kcIn.hidden) kcIn.focus(); calc(); });
kcIn.addEventListener('input', () => { st.kc = +kcIn.value; calc(); });
$('#eloAdd').addEventListener('click', () => {
  const last = st.games[st.games.length - 1];
  st.games.push({ o: last ? last.o : 1500, s: 1 });
  rows(); calc();
  const ins = $('#eloGames').querySelectorAll('input');
  ins[ins.length - 1].select();
});
$('#eloReset').addEventListener('click', () => { st.games = [{ o: '', s: 1 }]; rows(); calc(); $('#eloGames input').focus(); });

// quick win-chance check
const pA = $('#eloPa'), pB = $('#eloPb');
function chance() {
  const a = +pA.value, b = +pB.value;
  if (!a || !b) { $('#eloChance').textContent = '—'; return; }
  const e = expected(a, b);
  $('#eloChance').textContent = `${Math.round(e * 100)}% : ${Math.round((1 - e) * 100)}%`;
}
pA.addEventListener('input', chance); pB.addEventListener('input', chance);

rows(); calc(); chance();
