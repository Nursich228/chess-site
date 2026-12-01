// Chess clock: two halves, tap your half after your move. Fischer increment, pause, full-screen layout,
// keeps the screen awake while running, and survives a language switch or reload (resumes paused).
import { $, $$, prefs, keepGame, audioCtx } from './common.js';

const U = window.CLOCK_UI || {};
const fmt = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => o[k]);

// ---------- presets ----------
const PRESETS = [
  { m: 1, i: 0, cat: 'bullet' }, { m: 3, i: 0, cat: 'blitz' }, { m: 3, i: 2, cat: 'blitz' },
  { m: 5, i: 0, cat: 'blitz' }, { m: 5, i: 3, cat: 'blitz' }, { m: 10, i: 0, cat: 'rapid' },
  { m: 15, i: 10, cat: 'rapid' }, { m: 30, i: 0, cat: 'classical' }, { m: 60, i: 0, cat: 'classical' },
];
let pick = prefs.get('clockPick', '5+0');
const custom = prefs.get('clockCustom', { m: 10, i: 5 });

const grid = $('#ckPresets');
grid.innerHTML = PRESETS.map((p) => `<button type="button" class="ck-preset" data-pick="${p.m}+${p.i}"><b>${p.m} + ${p.i}</b><span>${U[p.cat] || p.cat}</span></button>`).join('')
  + `<button type="button" class="ck-preset" data-pick="custom"><b>⚙</b><span>${U.custom}</span></button>`;
const customBox = $('#ckCustom');
const cm = $('#ckMin'), ci = $('#ckInc');
cm.value = custom.m; ci.value = custom.i;
function markPick() {
  $$('.ck-preset').forEach((b) => { const on = b.dataset.pick === pick; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  customBox.hidden = pick !== 'custom';
}
$$('.ck-preset').forEach((b) => b.addEventListener('click', () => { pick = b.dataset.pick; prefs.set('clockPick', pick); markPick(); }));
markPick();
const clampNum = (v, lo, hi, d) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
function chosen() {
  if (pick === 'custom') {
    const m = clampNum(cm.value, 0.25, 600, 10), i = Math.round(clampNum(ci.value, 0, 600, 0));
    prefs.set('clockCustom', { m, i });
    return { ms: Math.round(m * 60000), inc: i * 1000 };
  }
  const [m, i] = pick.split('+').map(Number);
  return { ms: (m || 5) * 60000, inc: (i || 0) * 1000 };
}

// ---------- state ----------
// side 0 = bottom half (the person holding the phone), side 1 = top half (upside down on phones)
let st = null;          // { base, inc, left:[ms,ms], active:null|0|1, moves:[n,n], flag:null|0|1, running }
let last = 0, raf = 0, lock = null;
let soundOn = prefs.get('clockSound', true);

// ---------- sounds: louder and sharper than move sounds, with their own on/off switch ----------
// iPhone: the ring/silent switch mutes web sounds; while the clock runs with sound on we ask for "playback" (iOS 17+).
const session = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* not supported */ } };
function beep(freq, dur, vol = 0.4, type = 'square', when = 0) {
  if (!soundOn) return;
  const a = audioCtx(); if (!a) return;
  try {
    const t = a.currentTime + when;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + dur + 0.03);
  } catch { /* audio not available */ }
}
const sTap = () => { beep(1800, 0.045, 0.45, 'square'); beep(900, 0.06, 0.25, 'triangle', 0.01); if (navigator.vibrate) navigator.vibrate(12); };
const sWarn = () => beep(1046, 0.16, 0.35, 'sine');
const sTick = () => beep(1568, 0.07, 0.3, 'sine');
const sFlag = () => { beep(784, 0.22, 0.5, 'sawtooth'); beep(523, 0.5, 0.5, 'sawtooth', 0.26); };
const ov = $('#ckOverlay');
const half = [$('#ckP0'), $('#ckP1')];
const timeEl = [$('#ckT0'), $('#ckT1')];
const movesEl = [$('#ckM0'), $('#ckM1')];
const hintEl = [$('#ckH0'), $('#ckH1')];

function show(ms) {
  ms = Math.max(0, ms);
  if (ms < 10000) return (ms / 1000).toFixed(1).replace('.', U.dec || '.');
  const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}
// hue 130 (green) while more than 60 % is left, then down to 50 (yellow) at 30 %, then to 0 (red);
// under 10 seconds always red
function hueFor(k) {
  const r = Math.min(1, st.left[k] / st.base);
  if (st.left[k] < 10000) return 0;
  if (r >= 0.6) return 130;
  if (r >= 0.3) return 50 + (r - 0.3) / 0.3 * 80;
  return r / 0.3 * 50;
}
function paint(k) {
  const el = half[k];
  if (st.flag === k) { el.style.background = ''; el.style.color = ''; return; }
  const h = hueFor(k);
  const live = st.active === k && st.running;
  // the side whose clock runs is bright; a paused side keeps its colour, dimmed; the waiting side stays dark
  if (live) { el.style.background = `hsl(${h.toFixed(0)} 72% 46%)`; el.style.color = h > 28 && h < 75 ? '#1b1405' : '#fff'; }
  else if (st.active === k && st.flag === null) { el.style.background = `hsl(${h.toFixed(0)} 35% 32%)`; el.style.color = '#eef2f6'; }
  else { el.style.background = ''; el.style.color = ''; }
  // a thin bar along the edge shows how much time is left on the waiting side too
  el.style.setProperty('--left', (Math.max(0, Math.min(1, st.left[k] / st.base)) * 100).toFixed(1) + '%');
  el.style.setProperty('--bar', `hsl(${h.toFixed(0)} 72% 50%)`);
}
function draw() {
  if (!st) return;
  for (const k of [0, 1]) {
    paint(k);
    timeEl[k].textContent = show(st.left[k]);
    movesEl[k].textContent = fmt(U.moves, { n: st.moves[k] });
    half[k].classList.toggle('on', st.active === k && st.running);
    half[k].classList.toggle('wait', st.active === k && !st.running && st.flag === null);
    half[k].classList.toggle('flag', st.flag === k);
    half[k].setAttribute('aria-pressed', st.active === k && st.running ? 'true' : 'false');
    hintEl[k].textContent = st.flag === k ? U.flag : st.active === null ? (k === 1 ? U.tap_start : U.tap) : '';
  }
  $('#ckPause').textContent = st.running ? '⏸' : '▶';
  $('#ckPause').setAttribute('aria-label', st.running ? U.pause : U.resume);
  $('#ckPause').disabled = st.active === null || st.flag !== null;
  $('#ckSound').textContent = soundOn ? '🔊' : '🔇';
  ov.classList.toggle('paused', !st.running && st.active !== null && st.flag === null);
}
function tick(now) {
  if (!st || !st.running) return;
  const dt = now - last; last = now;
  const a = st.active;
  const before = st.left[a];
  st.left[a] -= dt;
  if (st.left[a] <= 0) {
    st.left[a] = 0; st.flag = a; st.running = false;
    sFlag();
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    releaseLock(); session('auto'); draw(); return;
  }
  // a beep at 10 seconds left, then a short tick on each of the last five seconds
  if (before > 10000 && st.left[a] <= 10000) sWarn();
  else if (st.left[a] <= 5000 && Math.ceil(before / 1000) !== Math.ceil(st.left[a] / 1000)) sTick();
  draw();
  raf = requestAnimationFrame(tick);
}
function run() {
  if (!st || st.running || st.active === null || st.flag !== null) return;
  st.running = true; last = performance.now();
  if (soundOn) session('playback');
  cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  getLock(); draw();
}
function pause() {
  if (!st || !st.running) return;
  tick(performance.now());
  st.running = false; cancelAnimationFrame(raf); releaseLock(); session('auto'); draw();
}
// the player on side k has made a move and taps their half
function press(k) {
  if (!st || st.flag !== null) return;
  if (st.active === null) { st.active = 1 - k; run(); sTap(); return; }
  if (st.active !== k) return;
  if (!st.running) { run(); return; }
  tick(performance.now());
  if (st.flag !== null) return;
  st.left[k] += st.inc; st.moves[k] += 1;
  st.active = 1 - k; last = performance.now();
  sTap();
  draw();
}
half.forEach((el, k) => el.addEventListener('pointerdown', (e) => { e.preventDefault(); press(k); }));
half.forEach((el, k) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') press(k); }));

async function getLock() {
  try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch { lock = null; }
}
function releaseLock() { try { if (lock) lock.release(); } catch { /* ignore */ } lock = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && st && st.running) getLock(); });

function open() {
  ov.hidden = false;
  document.documentElement.classList.add('ck-open');
  draw();
  setTimeout(() => half[0].focus({ preventScroll: true }), 30);
}
function close() {
  pause();
  ov.hidden = true;
  document.documentElement.classList.remove('ck-open');
  $('#ckStart').focus({ preventScroll: true });
}
function fresh() {
  const c = chosen();
  st = { base: c.ms, inc: c.inc, left: [c.ms, c.ms], active: null, moves: [0, 0], flag: null, running: false };
}
$('#ckStart').addEventListener('click', () => { audioCtx(); fresh(); open(); });
$('#ckPause').addEventListener('click', () => { if (!st) return; if (st.running) pause(); else run(); });
$('#ckSound').addEventListener('click', () => { soundOn = !soundOn; prefs.set('clockSound', soundOn); session(soundOn && st && st.running ? 'playback' : 'auto'); if (soundOn) sTap(); draw(); });
$('#ckExit').addEventListener('click', close);
const confirmBox = $('#ckConfirm');
$('#ckReset').addEventListener('click', () => {
  if (!st) return;
  if (st.active === null || st.flag !== null) { fresh(); draw(); return; }
  pause(); confirmBox.hidden = false; $('#ckYes').focus();
});
$('#ckYes').addEventListener('click', () => { confirmBox.hidden = true; fresh(); draw(); });
$('#ckNo').addEventListener('click', () => { confirmBox.hidden = true; draw(); });

document.addEventListener('keydown', (e) => {
  if (ov.hidden || !st) return;
  if (e.target.closest('input, textarea, select')) return;
  if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); press(st.active === null ? 1 : st.active); }
  else if (e.key === 'p' || e.key === 'P' || e.key === 'з' || e.key === 'З') { if (st.running) pause(); else run(); }
  else if (e.key === 'Escape') { if (!confirmBox.hidden) confirmBox.hidden = true; else close(); }
});

// keep a running game when the language is switched or the page is reloaded: it comes back paused
const saved = keepGame(() => (st && !ov.hidden && st.active !== null && st.flag === null
  ? { base: st.base, inc: st.inc, left: [...st.left], active: st.active, moves: [...st.moves] } : null));
if (saved && Array.isArray(saved.left) && saved.left.length === 2 && saved.left.every((x) => Number.isFinite(x) && x > 0) && (saved.active === 0 || saved.active === 1)) {
  st = { base: +saved.base || saved.left[0], inc: +saved.inc || 0, left: saved.left, active: saved.active, moves: Array.isArray(saved.moves) ? saved.moves : [0, 0], flag: null, running: false };
  open();
}
