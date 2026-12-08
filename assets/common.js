// Shared UI: theme, board style, sound, language menu, feedback form, toasts.
export const T = window.T || {};
// Second Yandex Metrika counter (114879777, account nursnekr), runs alongside 114186873 from the page <head>.
try { if (window.ym) window.ym(114879777, 'init', { clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: true }); } catch (e) {}
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const store = {
  get(k, d) { try { const v = localStorage.getItem('cpt-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cpt-' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};
export const prefs = store;

// ---- theme & board colours ----
function applyTheme() {
  const t = store.get('theme', 'auto');
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
  document.documentElement.setAttribute('data-board', store.get('board', 'slate'));
}
applyTheme();

// ---- sound ----
// Phones allow audio only after a "full" tap (touchend/click/keydown). A context first made on pointerdown stays
// suspended for good, so the context is made and resumed on the first such gesture, and resumed again before each sound.
let actx = null;
export function audioCtx() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch { actx = null; }
  return actx;
}
const unlockAudio = () => {
  const a = audioCtx();
  if (a && a.state === 'running') ['touchend', 'click', 'keydown'].forEach((ev) => document.removeEventListener(ev, unlockAudio, true));
};
['touchend', 'click', 'keydown'].forEach((ev) => document.addEventListener(ev, unlockAudio, true));
export function sound(kind = 'move') {
  if (!store.get('sound', true)) return;
  try {
    const a = audioCtx(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    const f = { move: 520, capture: 330, check: 760, end: 220 }[kind] || 520;
    o.type = kind === 'capture' ? 'triangle' : 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.22, a.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + (kind === 'end' ? 0.5 : 0.12));
    o.connect(g).connect(a.destination);
    o.start(); o.stop(a.currentTime + 0.55);
  } catch { /* audio not available */ }
}

// ---- toast ----
export function toast(msg, ms = 2600) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), ms);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast(T.copied || 'Copied'); }
  catch { prompt('', text); }
}

// ---- header menus ----
function closeMenus() {
  $$('.menu.open').forEach((m) => m.classList.remove('open'));
  $$('[data-menu]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
}
function initMenus() {
  const navBtn = $('#navToggle');
  if (navBtn) navBtn.addEventListener('click', () => {
    const open = document.body.classList.toggle('nav-open');
    navBtn.setAttribute('aria-expanded', open);
    // phone menu: unfold the section of the current page
    if (open) setTimeout(() => {
      const g = $('.nav .navgrp.on') || $('.nav .navgrp');
      if (g && !$('.nav .menu.open')) { $('#' + g.dataset.menu)?.classList.add('open'); g.setAttribute('aria-expanded', 'true'); }
    }, 0);
  });
  $$('[data-menu]').forEach((btn) => {
    const menu = $('#' + btn.dataset.menu);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = !menu.classList.contains('open');
      closeMenus();
      menu.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open);
    });
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.menu') || e.target.closest('.menu [data-act]')) closeMenus();
  });
  // settings menu
  const themeSel = $('#setTheme'), boardSel = $('#setBoard'), soundChk = $('#setSound');
  if (themeSel) { themeSel.value = store.get('theme', 'auto'); themeSel.onchange = () => { store.set('theme', themeSel.value); applyTheme(); }; }
  if (boardSel) { boardSel.value = store.get('board', 'slate'); boardSel.onchange = () => { store.set('board', boardSel.value); applyTheme(); }; }
  if (soundChk) { soundChk.checked = store.get('sound', true); soundChk.onchange = () => store.set('sound', soundChk.checked); }
  const largeChk = $('#setLarge');
  if (largeChk) {
    largeChk.checked = store.get('large', false);
    largeChk.onchange = () => {
      store.set('large', largeChk.checked);
      document.documentElement.toggleAttribute('data-large', largeChk.checked);
    };
  }
  // remember chosen language
  $$('.lang-list a').forEach((a) => a.addEventListener('click', () => store.set('lang', a.getAttribute('hreflang'))));
}

// Offer (never force) the visitor's browser language.
function suggestLanguage() {
  const here = document.documentElement.lang;
  if (store.get('lang', null) || store.get('langDismiss', false)) return;
  const want = (navigator.language || '').slice(0, 2);
  const link = $(`.lang-list a[hreflang="${want}"]`);
  if (!link || want === here) return;
  const bar = document.createElement('div');
  bar.className = 'lang-suggest';
  bar.innerHTML = `<a href="${link.href}">${link.dataset.offer}</a><button type="button" aria-label="×">×</button>`;
  bar.querySelector('button').onclick = () => { store.set('langDismiss', true); bar.remove(); };
  document.body.prepend(bar);
}

// ---- feedback form (works on the feedback page and in the floating dialog) ----
const FEEDBACK_ENDPOINT = window.FEEDBACK_ENDPOINT || '';
function initFeedback() {
  const dlg = $('#fbDialog');
  $$('[data-open-feedback]').forEach((b) => b.addEventListener('click', () => dlg && dlg.showModal()));
  $$('.fb-close').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
  $$('form.feedback').forEach((form) => {
    const stars = $$('.stars button', form);
    stars.forEach((s, i) => s.addEventListener('click', () => {
      form.rating.value = i + 1;
      stars.forEach((x, j) => x.classList.toggle('on', j <= i));
    }));
    const text = form.message, count = $('.count', form);
    if (text && count) text.addEventListener('input', () => { count.textContent = `${text.value.length} / 2000`; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      if (!data.message && !data.rating) { toast(T.fb_empty); return; }
      data.page = location.pathname;
      data.lang = document.documentElement.lang;
      data._subject = 'Chess/Checkers feedback: ' + (data.kind || '');
      const btn = $('button[type=submit]', form);
      btn.disabled = true;
      try {
        const r = await fetch(FEEDBACK_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
        if (!r.ok) throw new Error(r.status);
        form.hidden = true;
        $('.fb-thanks', form.parentElement).hidden = false;
      } catch {
        const mail = `mailto:${window.CONTACT_EMAIL}?subject=${encodeURIComponent(data._subject)}&body=${encodeURIComponent((data.rating ? '★' + data.rating + '\n' : '') + (data.message || ''))}`;
        toast(T.fb_error, 5000);
        location.href = mail;
      } finally { btn.disabled = false; }
    });
  });
}

// ---- first-visit tips over the board (shown once) ----
export function onboard() {
  if (store.get('onboarded', false)) return;
  const wrap = $('.board-wrap');
  if (!wrap) return;
  let step = 1;
  const box = document.createElement('div');
  box.className = 'ob';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', T.ob_title);
  wrap.appendChild(box);
  const finish = () => { store.set('onboarded', true); box.remove(); $$('.ob-glow').forEach((x) => x.classList.remove('ob-glow')); };
  const draw = () => {
    $$('.ob-glow').forEach((x) => x.classList.remove('ob-glow'));
    if (step === 3) $('#playBest')?.classList.add('ob-glow');
    if (step === 1) $('[data-act="edit"]')?.classList.add('ob-glow');
    const dots = [1, 2, 3].map((i) => `<span class="${i === step ? 'on' : ''}"></span>`).join('');
    box.innerHTML = `<div class="ob-card"><div class="ob-step">${T.ob_step.replace('{n}', step)}</div><div class="ob-num">${step}</div><p>${T['ob_' + step]}</p><div class="ob-dots">${dots}</div><div class="ob-btns"><button type="button" class="btn ghost ob-skip">${T.ob_skip}</button><button type="button" class="btn ob-next">${step < 3 ? T.ob_next : T.ob_done}</button></div></div>`;
    $('.ob-skip', box).onclick = finish;
    $('.ob-next', box).onclick = () => { if (step < 3) { step++; draw(); } else finish(); };
    $('.ob-next', box).focus({ preventScroll: true });
  };
  draw();
}


// ---- opponent switch on play pages: the computer or two players taking turns on one device ----
// Buttons: button[data-opp="cpu|human"]; elements marked data-cpu-only / data-human-only are shown for that mode only.
export function oppSwitch(initial, onChange) {
  const btns = $$('button[data-opp]');
  const apply = (v) => {
    btns.forEach((b) => { const on = b.dataset.opp === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    $$('[data-cpu-only]').forEach((el) => { el.hidden = v === 'human'; });
    $$('[data-human-only]').forEach((el) => { el.hidden = v !== 'human'; });
    document.body.classList.toggle('vs-human', v === 'human');
  };
  btns.forEach((b) => b.addEventListener('click', () => { if (b.classList.contains('on')) return; apply(b.dataset.opp); onChange(b.dataset.opp); }));
  apply(initial);
  return apply;
}
export const pageOpp = () => (document.body.dataset.opp === 'human' ? 'human' : 'cpu');

// ---- keep the game in progress when the page is left: language switch, reload, going to another page and back ----
// The key is the page without its language folder, so /ru/play.html and /play.html share one saved game.
const GAME_KEY = 'cpt-game:' + location.pathname.replace(/^\/(ru|es|fr|de)(?=\/)/, '').replace(/(\.html|\/index\.html|\/)$/, '') + (document.body.dataset.tool || '');
let gameGetter = null;
export function saveGame() {
  if (!gameGetter) return;
  try {
    const s = gameGetter();
    if (s) sessionStorage.setItem(GAME_KEY, JSON.stringify(s)); else sessionStorage.removeItem(GAME_KEY);
  } catch { /* storage full or unavailable */ }
}
// getState() returns plain data (or null when there is nothing worth keeping); returns the saved state, if any
export function keepGame(getState) {
  gameGetter = getState;
  try { const raw = sessionStorage.getItem(GAME_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
document.addEventListener('click', (e) => { if (e.target.closest('a[hreflang], .lang-list a, .lang-suggest a')) saveGame(); }, true);
addEventListener('pagehide', saveGame);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveGame(); });

initMenus();
initFeedback();
if (/\/feedback(\.html)?$/.test(location.pathname)) document.body.classList.add('page-feedback');

// ---- move an element between two places by screen width (one copy of the markup, listeners kept) ----
// place(wide) returns [parent, beforeNode] for the current layout.
export function dock(el, place, query = '(min-width: 861px)') {
  if (!el) return;
  const mq = matchMedia(query);
  const apply = () => {
    const [parent, before] = place(mq.matches);
    if (!parent || (el.parentNode === parent && (before === el || el.nextSibling === (before || null)))) return;
    parent.insertBefore(el, before === el ? el.nextSibling : before || null);
  };
  apply();
  mq.addEventListener ? mq.addEventListener('change', apply) : mq.addListener(apply);
}

// ---- "Help us get better" card: shared like/dislike counters (Abacus) + idea button ----
function initVoteCard() {
  const card = $('#fbCard');
  if (!card) return;
  if (store.get('fbc-hidden', false)) { card.hidden = true; return; }
  $('.fbc-x', card).addEventListener('click', () => { store.set('fbc-hidden', true); card.hidden = true; });
  const API = 'https://abacus.jasoncameron.dev/', NS = 'chess-practicetap-com', KEY = { like: 'site-like', dislike: 'site-dislike' };
  let my = store.get('fbc-vote', '');
  const render = () => {
    $$('.fbc-v', card).forEach((b) => { const on = b.dataset.v === my; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    $('.fbc-msg', card).hidden = !my;
  };
  const read = (v) => fetch(API + 'get/' + NS + '/' + KEY[v]).then((r) => (r.status === 404 ? { value: 0 } : r.json())).then((d) => d.value ?? 0);
  const put = (v, n) => { const el = $(`[data-c="${v}"]`, card); if (el) el.textContent = n; };
  ['like', 'dislike'].forEach((v) => read(v).then((n) => put(v, n)).catch(() => put(v, '–')));
  $$('.fbc-v', card).forEach((b) => b.addEventListener('click', () => {
    if (my) return;
    my = b.dataset.v; store.set('fbc-vote', my); render();
    fetch(API + 'hit/' + NS + '/' + KEY[my]).then((r) => r.json()).then((d) => put(my, d.value)).catch(() => {});
  }));
  render();
}
initVoteCard();

// feedback button: keep its name as a tooltip when only the icon is shown
document.querySelectorAll('.fab').forEach((b) => { const t = b.textContent.trim(); if (t) { if (!b.title) b.title = t; b.setAttribute('aria-label', t); } });

// phone: one line with the game settings right under the status (they live further down the page)
(function settingsChip() {
  const status = document.getElementById('playStatus');
  const aside = document.querySelector('aside.panel');
  if (!status || !aside) return;
  const lang = document.documentElement.lang || 'en';
  const L = { ru: ['уровень', 'изменить'], en: ['level', 'change'], es: ['nivel', 'cambiar'], fr: ['niveau', 'modifier'], de: ['Stufe', 'ändern'], pt: ['nível', 'mudar'], it: ['livello', 'cambia'], pl: ['poziom', 'zmień'] }[lang] || ['level', 'change'];
  const groups = () => [...aside.querySelectorAll('section')].filter((sec) => !sec.hidden && !sec.contains(status) && sec.querySelector(':scope > .seg'));
  if (!groups().length) return;
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'set-chip';
  let last = '';
  const upd = () => {
    const parts = groups().map((sec) => {
      const on = sec.querySelector(':scope > .seg > .on');
      if (!on) return '';
      const t = on.textContent.trim();
      return sec.querySelector(':scope > .seg.levels') ? `${L[0]} ${t}` : t;
    }).filter(Boolean);
    const html = parts.length ? parts.join(' · ') + ` · <u>${L[1]}</u>` : '';
    if (html !== last) { last = html; chip.innerHTML = html; }
    if (chip.hidden !== !parts.length) chip.hidden = !parts.length;
  };
  chip.onclick = () => { const g = groups()[0]; if (g) g.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  status.insertAdjacentElement('afterend', chip);
  upd();
  new MutationObserver(upd).observe(aside, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
})();

// phone: the feedback button steps aside while the page is scrolled down
(function fabOnScroll() {
  const fab = document.querySelector('.fab');
  if (!fab || !matchMedia('(max-width: 860px)').matches) return;
  let y0 = scrollY, t = 0;
  addEventListener('scroll', () => {
    const y = scrollY;
    if (Math.abs(y - y0) < 8) return;
    fab.classList.toggle('fab-away', y > y0 && y > 120);
    y0 = y;
    clearTimeout(t);
    t = setTimeout(() => fab.classList.remove('fab-away'), 1500);
  }, { passive: true });
})();

// contact address: kept out of the HTML (spam bots), shown to people by script
document.querySelectorAll('a.eml[data-m]').forEach((a) => { try { const m = atob(a.dataset.m); a.href = 'mailto:' + m; a.textContent = m; } catch { /* keep the link to the feedback page */ } });
