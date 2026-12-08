import * as N from './nardy-engine.js';
import { $, $$, sound, toast, prefs, keepGame, oppSwitch, pageOpp } from './common.js';

let V = document.body.dataset.variant === 'long' ? 'long' : 'short';
const LANG = document.documentElement.lang || 'en';
const S = {
  pt: {"roll": "Jogar os dados", "your_roll": "Sua vez: jogue os dados", "your_move": "Sua vez: mova suas pedras", "pick": "Escolha para onde ir", "cpu": "O computador está pensando…", "cpu_moved": "O computador jogou: {d}", "no_moves": "Sem lances — a vez passa", "cpu_no_moves": "O computador não tem lances", "win": "Você venceu! 🎉", "lose": "O computador venceu", "mars": " Gamão — vitória dupla!", "undo": "Desfazer", "you": "Você", "cpu_name": "Computador", "pips": "Pontos", "off": "Retiradas", "wins": "Vitórias", "losses": "Derrotas", "first_you": "Você começa", "first_cpu": "O computador começa", "bar": "Barra", "home": "sua casa", "help_long": "Você joga com as brancas. As pedras andam no sentido anti-horário, da cabeça no canto superior direito até sua casa embaixo à direita.", "help_short": "Você joga com as brancas. As pedras andam no sentido anti-horário até sua casa embaixo à direita. Uma pedra inimiga sozinha pode ser batida.", "tap": "Toque numa pedra e depois num ponto destacado"},
  it: {"roll": "Lancia i dadi", "your_roll": "Tocca a te: lancia i dadi", "your_move": "Tocca a te: muovi le pedine", "pick": "Scegli dove andare", "cpu": "Il computer sta pensando…", "cpu_moved": "Il computer ha mosso: {d}", "no_moves": "Nessuna mossa — il turno passa", "cpu_no_moves": "Il computer non ha mosse", "win": "Hai vinto! 🎉", "lose": "Vince il computer", "mars": " Gammon — vittoria doppia!", "undo": "Annulla", "you": "Tu", "cpu_name": "Computer", "pips": "Punti", "off": "Portate fuori", "wins": "Vittorie", "losses": "Sconfitte", "first_you": "Inizi tu", "first_cpu": "Inizia il computer", "bar": "Barra", "home": "la tua casa", "help_long": "Giochi con il Bianco. Le pedine si muovono in senso antiorario dalla testa in alto a destra fino alla tua casa in basso a destra.", "help_short": "Giochi con il Bianco. Le pedine si muovono in senso antiorario fino alla tua casa in basso a destra. Una pedina avversaria isolata può essere colpita.", "tap": "Tocca una pedina e poi una punta evidenziata"},
  pl: {"roll": "Rzuć kośćmi", "your_roll": "Twój ruch: rzuć kośćmi", "your_move": "Twój ruch: przesuń pionki", "pick": "Wybierz, dokąd iść", "cpu": "Komputer myśli…", "cpu_moved": "Komputer zagrał: {d}", "no_moves": "Brak ruchów — kolejka przechodzi", "cpu_no_moves": "Komputer nie ma ruchów", "win": "Wygrałeś! 🎉", "lose": "Wygrywa komputer", "mars": " Gammon — podwójna wygrana!", "undo": "Cofnij", "you": "Ty", "cpu_name": "Komputer", "pips": "Oczka", "off": "Zdjęte", "wins": "Wygrane", "losses": "Przegrane", "first_you": "Zaczynasz ty", "first_cpu": "Zaczyna komputer", "bar": "Banda", "home": "twój dom", "help_long": "Grasz białymi. Pionki idą przeciwnie do ruchu wskazówek zegara: z głowy w prawym górnym rogu do twojego domu w prawym dolnym rogu.", "help_short": "Grasz białymi. Pionki idą przeciwnie do ruchu wskazówek zegara do twojego domu w prawym dolnym rogu. Samotny pionek przeciwnika można zbić.", "tap": "Stuknij pionek, a potem podświetlone pole"},
  es: {"roll": "Tirar los dados", "your_roll": "Tu turno: tira los dados", "your_move": "Tu turno: mueve tus fichas", "pick": "Elige adónde ir", "cpu": "La computadora está pensando…", "cpu_moved": "La computadora ha jugado: {d}", "no_moves": "No hay jugadas: pasa el turno", "cpu_no_moves": "La computadora no tiene jugadas", "win": "¡Has ganado! 🎉", "lose": "Ha ganado la computadora", "mars": " Mars: ¡victoria doble!", "undo": "Deshacer", "you": "Tú", "cpu_name": "Computadora", "pips": "Puntos", "off": "Sacadas", "wins": "Victorias", "losses": "Derrotas", "first_you": "Empiezas tú", "first_cpu": "Empieza la computadora", "bar": "Barra", "home": "tu casa", "help_long": "Tus fichas salen de la cabeza arriba a la derecha y avanzan en sentido antihorario: a la izquierda, abajo y a la derecha, hasta tu casa abajo a la derecha.", "help_short": "Tus fichas avanzan en sentido antihorario hasta tu casa abajo a la derecha. Una ficha sola del rival se puede comer.", "tap": "Toca una ficha y luego un punto resaltado"},
  fr: {"roll": "Lancer les dés", "your_roll": "À vous : lancez les dés", "your_move": "À vous : déplacez vos dames", "pick": "Choisissez où aller", "cpu": "L’ordinateur réfléchit…", "cpu_moved": "L’ordinateur a joué : {d}", "no_moves": "Aucun coup possible : le tour passe", "cpu_no_moves": "L’ordinateur ne peut pas jouer", "win": "Gagné ! 🎉", "lose": "L’ordinateur a gagné", "mars": " Mars : victoire double !", "undo": "Annuler", "you": "Vous", "cpu_name": "Ordinateur", "pips": "Points", "off": "Sorties", "wins": "Victoires", "losses": "Défaites", "first_you": "Vous commencez", "first_cpu": "L’ordinateur commence", "bar": "Barre", "home": "votre jan", "help_long": "Vos dames partent de la tête en haut à droite et tournent dans le sens inverse des aiguilles d’une montre : à gauche, en bas puis à droite, jusqu’à votre jan en bas à droite.", "help_short": "Vos dames tournent dans le sens inverse des aiguilles d’une montre jusqu’à votre jan en bas à droite. Une dame seule adverse peut être frappée.", "tap": "Touchez une dame, puis une flèche surlignée"},
  de: {"roll": "Würfeln", "your_roll": "Du bist dran: würfle", "your_move": "Du bist dran: ziehe deine Steine", "pick": "Wähle, wohin", "cpu": "Der Computer denkt nach…", "cpu_moved": "Der Computer hat gezogen: {d}", "no_moves": "Kein Zug möglich — der Zug geht weiter", "cpu_no_moves": "Der Computer kann nicht ziehen", "win": "Gewonnen! 🎉", "lose": "Der Computer hat gewonnen", "mars": " Mars — doppelter Sieg!", "undo": "Zurück", "you": "Du", "cpu_name": "Computer", "pips": "Augen", "off": "Abgetragen", "wins": "Siege", "losses": "Niederlagen", "first_you": "Du fängst an", "first_cpu": "Der Computer fängt an", "bar": "Bar", "home": "dein Heimfeld", "help_long": "Deine Steine starten am Kopf oben rechts und laufen gegen den Uhrzeigersinn — nach links, unten und rechts in dein Heimfeld unten rechts.", "help_short": "Deine Steine laufen gegen den Uhrzeigersinn in dein Heimfeld unten rechts. Einen einzelnen gegnerischen Stein kannst du schlagen.", "tap": "Tippe auf einen Stein, dann auf eine markierte Zunge"},
  ru: { roll: 'Бросить кубики', your_roll: 'Ваш ход: бросьте кубики', your_move: 'Ваш ход: передвиньте шашки', pick: 'Выберите, куда пойти', cpu: 'Компьютер думает…', cpu_moved: 'Компьютер сходил: {d}',
    no_moves: 'Ходов нет — ход переходит', cpu_no_moves: 'У компьютера нет ходов', win: 'Вы выиграли! 🎉', lose: 'Компьютер выиграл', mars: ' Марс — двойная победа!',
    undo: 'Отменить ход', you: 'Вы', cpu_name: 'Компьютер', pips: 'Пипсы', off: 'Выброшено', wins: 'Побед', losses: 'Поражений', first_you: 'Вы ходите первым', first_cpu: 'Компьютер ходит первым', bar: 'Бар', home: 'ваш дом',
    help_long: 'Ваши шашки стартуют с головы справа вверху и идут против часовой стрелки — влево, вниз и вправо, в дом справа внизу.',
    help_short: 'Ваши шашки идут против часовой стрелки в дом справа внизу. Одиночную шашку соперника можно сбить.',
    tap: 'Нажмите на шашку, а потом на подсвеченный пункт' },
  en: { roll: 'Roll the dice', your_roll: 'Your turn: roll the dice', your_move: 'Your turn: move your checkers', pick: 'Choose where to go', cpu: 'Computer is thinking…', cpu_moved: 'Computer moved: {d}',
    no_moves: 'No moves — the turn passes', cpu_no_moves: 'The computer has no moves', win: 'You win! 🎉', lose: 'The computer wins', mars: ' Gammon — double win!',
    undo: 'Undo', you: 'You', cpu_name: 'Computer', pips: 'Pips', off: 'Borne off', wins: 'Wins', losses: 'Losses', first_you: 'You move first', first_cpu: 'The computer moves first', bar: 'Bar', home: 'your home',
    help_long: 'You play White. Checkers move anticlockwise from the head at the top right to your home at the bottom right.',
    help_short: 'You play White. Checkers move anticlockwise to your home at the bottom right. A lone enemy checker can be hit.',
    tap: 'Tap a checker, then a highlighted point' },
}[['ru', 'es', 'fr', 'de', 'pt', 'it', 'pl'].includes(LANG) ? LANG : 'en'];
Object.assign(S, {"es": {"p1": "Jugador 1", "p2": "Jugador 2", "l_roll": "{p}: tira los dados", "l_move": "{p}: mueve tus fichas", "l_win": "¡Gana {p}! 🎉", "l_first": "Empieza {p}", "l_help": "Jugad por turnos: tirad los dados y moved. Se resaltan las fichas del jugador al que le toca.", "home1": "casa 1", "home2": "casa 2"}, "fr": {"p1": "Joueur 1", "p2": "Joueur 2", "l_roll": "{p} : lancez les dés", "l_move": "{p} : déplacez vos dames", "l_win": "{p} gagne ! 🎉", "l_first": "{p} commence", "l_help": "Jouez à tour de rôle : lancez les dés, puis déplacez. Les dames du joueur au trait sont surlignées.", "home1": "jan 1", "home2": "jan 2"}, "de": {"p1": "Spieler 1", "p2": "Spieler 2", "l_roll": "{p}: würfle", "l_move": "{p}: ziehe deine Steine", "l_win": "{p} gewinnt! 🎉", "l_first": "{p} fängt an", "l_help": "Zieht abwechselnd: würfeln, dann ziehen. Die Steine des Spielers am Zug sind markiert.", "home1": "Heim 1", "home2": "Heim 2"}, "ru": {"p1": "Игрок 1", "p2": "Игрок 2", "l_roll": "{p}: бросьте кубики", "l_move": "{p}: передвиньте шашки", "l_win": "{p} выиграл! 🎉", "l_first": "Первым ходит {p}", "l_help": "Ходите по очереди: бросьте кубики, потом передвиньте шашки. Подсвечены шашки того, чей сейчас ход.", "home1": "дом 1", "home2": "дом 2"}, "en": {"p1": "Player 1", "p2": "Player 2", "l_roll": "{p}: roll the dice", "l_move": "{p}: move your checkers", "l_win": "{p} wins! 🎉", "l_first": "{p} moves first", "l_help": "Take turns: roll the dice, then move. The checkers of the player to move are highlighted.", "home1": "home 1", "home2": "home 2"}, "pt": {"p1": "Jogador 1", "p2": "Jogador 2", "l_roll": "{p}: jogue os dados", "l_move": "{p}: mova suas pedras", "l_win": "{p} venceu! 🎉", "l_first": "{p} começa", "l_help": "Alternem a vez: joguem os dados e depois movam. As pedras de quem joga ficam destacadas.", "home1": "casa 1", "home2": "casa 2"}, "it": {"p1": "Giocatore 1", "p2": "Giocatore 2", "l_roll": "{p}: lancia i dadi", "l_move": "{p}: muovi le pedine", "l_win": "Vince {p}! 🎉", "l_first": "Inizia {p}", "l_help": "Giocate a turno: lanciate i dadi, poi muovete. Le pedine di chi deve muovere sono evidenziate.", "home1": "casa 1", "home2": "casa 2"}, "pl": {"p1": "Gracz 1", "p2": "Gracz 2", "l_roll": "{p}: rzuć kośćmi", "l_move": "{p}: przesuń pionki", "l_win": "{p} wygrywa! 🎉", "l_first": "Zaczyna {p}", "l_help": "Grajcie na zmianę: rzuć kośćmi, potem ruszaj. Pionki gracza, który ma ruch, są podświetlone.", "home1": "dom 1", "home2": "dom 2"}}[['ru', 'es', 'fr', 'de', 'pt', 'it', 'pl'].includes(LANG) ? LANG : 'en']);
Object.assign(S, {"ru": {"hint": "Подсказка", "hint_msg": "Подсказка: подсвечены шашки и пункты лучшего хода"}, "en": {"hint": "Hint", "hint_msg": "Hint: the best move is highlighted"}, "es": {"hint": "Pista", "hint_msg": "Pista: la mejor jugada está resaltada"}, "fr": {"hint": "Indice", "hint_msg": "Indice : le meilleur coup est surligné"}, "de": {"hint": "Tipp", "hint_msg": "Tipp: der beste Zug ist markiert"}, "pt": {"hint": "Dica", "hint_msg": "Dica: o melhor lance está destacado"}, "it": {"hint": "Suggerimento", "hint_msg": "Suggerimento: la mossa migliore è evidenziata"}, "pl": {"hint": "Podpowiedź", "hint_msg": "Podpowiedź: najlepszy ruch jest podświetlony"}}[['ru', 'es', 'fr', 'de', 'pt', 'it', 'pl'].includes(LANG) ? LANG : 'en']);
const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);

let g = null, level = prefs.get('nbLevel', 2), busy = false, msg = '';
let turnStart = null, done = [], sel = null, fullBest = 0, hint = null; // hint: best steps for the rest of the turn
let score = prefs.get('nbScore-' + V, { w: 0, l: 0 });
let score2 = prefs.get('nbScore2-' + V, [0, 0]); // two players on one device: wins of player 1 and player 2
const HUMAN = 0; // against the computer the person plays side 0 (drawn at the bottom)
let local = pageOpp() === 'human'; // two people take turns on one device
const actor = () => (local ? g.turn : HUMAN); // the side whose checkers the person moves now
const humansTurn = () => local || g.turn === HUMAN;
const pname = (side) => `<i class="nb-dot ${side ? 'b' : 'w'}"></i> ${side ? S.p2 : S.p1}`;
const THEMES = { board: ['classic', 'oak', 'felt', 'night'], ck: ['classic', 'ivory', 'pearl', 'redblue'] };
let theme = prefs.get('nbTheme', { board: 'classic', ck: 'classic' });
let gameId = 0;
const later = (fn, ms) => { const id = gameId; setTimeout(() => { if (id === gameId) fn(); }, ms); };
const DICE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

// ---------- legal steps for the human, honouring "use as many dice as possible" ----------
function nextSteps() {
  if (!g.left.length) return [];
  const side = g.turn, out = [];
  const seen = new Set();
  for (const d of new Set(g.left)) {
    for (const s of N.stepsFor(g, side, d)) {
      const k = s.from + '>' + s.to + ':' + d;
      if (seen.has(k)) continue;
      seen.add(k);
      const n = N.clone(g);
      N.applyStep(n, side, s);
      const rest = N.turns(n);
      const ok = rest.best > 0 ? rest.length > 0 : !N.badBlock(n, side);
      if (!ok || done.length + 1 + rest.best !== fullBest) continue;
      // with a single playable die, the larger one is required
      if (fullBest === 1 && turnStart.left.length === 2 && turnStart.left[0] !== turnStart.left[1]) {
        const hi = Math.max(...turnStart.left);
        if (d !== hi && N.stepsFor(turnStart, side, hi).some((x) => { const m = N.clone(turnStart); N.applyStep(m, side, x); return !N.badBlock(m, side); })) continue;
      }
      out.push(s);
    }
  }
  return out;
}

// ---------- drawing ----------
const board = $('#nbBoard');
const tool = board.closest('.tool');
function applyTheme() {
  tool.dataset.bt = theme.board; tool.dataset.ct = theme.ck;
  $$('[data-bt-pick]').forEach((b) => b.classList.toggle('on', b.dataset.btPick === theme.board));
  $$('[data-ct-pick]').forEach((b) => b.classList.toggle('on', b.dataset.ctPick === theme.ck));
}
$$('[data-bt-pick]').forEach((b) => b.onclick = () => { theme.board = b.dataset.btPick; prefs.set('nbTheme', theme); applyTheme(); });
$$('[data-ct-pick]').forEach((b) => b.onclick = () => { theme.ck = b.dataset.ctPick; prefs.set('nbTheme', theme); applyTheme(); });
applyTheme();
function colOf(a) { // 0..12 (6 = bar), top row abs 12..23, bottom row abs 11..0
  const idx = a >= 12 ? a - 12 : 11 - a;
  return idx < 6 ? idx : idx + 1;
}

// ---------- animation ----------
let geo = null;
const RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// centre of the k-th checker (from the edge) on abs point a holding n checkers
function ptPos(a, k, n) {
  const { u, pad, H, r, X } = geo;
  const top = a >= 12, cnt = Math.min(n, 8), gap = n > 5 ? (u * 4.2 - 2 * r) / (cnt - 1) : 2 * r;
  const kk = Math.min(k, cnt - 1);
  return { x: X(colOf(a)) + u / 2, y: top ? pad + r + kk * Math.min(gap, 2 * r) : H - pad - r - kk * Math.min(gap, 2 * r) };
}
function barPos(side, k) {
  const { u, H, r, X } = geo;
  return { x: X(6) + u / 2, y: side === HUMAN ? H / 2 + r * 1.3 + k * r * 0.8 : H / 2 - r * 1.3 - k * r * 0.8 };
}
function srcPos(side, from) {
  if (from === N.BAR) return barPos(side, g.bar[side] - 1);
  const a = N.absOf(V, side, from);
  return ptPos(a, g.board[a].n - 1, g.board[a].n);
}
function centre(el) { return { x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2 }; }
// slide an element from point p to where it stands now, with a small lift in the middle
function flyFrom(el, p, ms = 360) {
  if (RM || !el || !el.animate) return;
  const c = centre(el), dx = p.x - c.x, dy = p.y - c.y;
  const lift = Math.min(40, Math.hypot(dx, dy) * 0.18);
  el.style.zIndex = 20;
  const an = el.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(1)` },
    { transform: `translate(${dx / 2}px, ${dy / 2 - lift}px) scale(1.16)`, offset: 0.5 },
    { transform: 'translate(0, 0) scale(1)' },
  ], { duration: ms, easing: 'cubic-bezier(.35,.75,.3,1)' });
  an.onfinish = () => { el.style.zIndex = ''; };
}
// a checker that leaves the board: a copy flies into the tray
function flyOff(side, p) {
  if (RM || !geo) return;
  const tray = board.querySelector(`.nb-off[data-off="${side}"]`);
  if (!tray) return;
  const ghost = document.createElement('div');
  ghost.className = 'nb-ck ' + (side ? 'b' : 'w');
  const d = 2 * geo.r;
  Object.assign(ghost.style, { left: p.x - geo.r + 'px', top: p.y - geo.r + 'px', width: d + 'px', height: d + 'px', zIndex: 20 });
  board.appendChild(ghost);
  const t = centre(tray);
  const an = ghost.animate([
    { transform: 'translate(0,0) scale(1)', opacity: 1 },
    { transform: `translate(${(t.x - p.x) / 2}px, ${(t.y - p.y) / 2 - 30}px) scale(1.15)`, opacity: 1, offset: 0.5 },
    { transform: `translate(${t.x - p.x}px, ${t.y - p.y}px) scale(.35)`, opacity: 0 },
  ], { duration: 420, easing: 'ease-in' });
  an.onfinish = () => ghost.remove();
}
// apply one step with an animation (used for both players)
function stepAnimated(side, st) {
  const p0 = geo ? srcPos(side, st.from) : null;
  const hitAt = st.hit && geo ? ptPos(N.absOf(V, side, st.to), 0, 1) : null;
  N.applyStep(g, side, st);
  render();
  if (!p0) return;
  if (st.to === N.OFF) { flyOff(side, p0); const tray = board.querySelector(`.nb-off[data-off="${side}"] i:last-child`); if (tray && !RM) tray.animate([{ opacity: 0 }, { opacity: 0, offset: .7 }, { opacity: 1 }], { duration: 420 }); return; }
  const a = N.absOf(V, side, st.to);
  const els = board.querySelectorAll(`.nb-ck[data-a="${a}"]`);
  flyFrom(els[els.length - 1], p0);
  if (hitAt) {
    const bars = board.querySelectorAll(`.nb-ck[data-bar="${1 - side}"]`);
    const el = bars[bars.length - 1];
    if (el && !RM) { el.style.opacity = 0; setTimeout(() => { el.style.opacity = ''; flyFrom(el, hitAt, 420); }, 170); }
  }
}
function animateDice() {
  if (RM) return;
  const dice = [...board.querySelectorAll('.nb-die')];
  dice.forEach((d, i) => {
    const final = d.innerHTML;
    d.animate([
      { transform: `translate(${i % 2 ? 40 : -40}px, -46px) rotate(${i % 2 ? 300 : -300}deg) scale(.7)`, opacity: .3 },
      { transform: 'translate(0, 6px) rotate(0) scale(1.05)', opacity: 1, offset: .75 },
      { transform: 'none', opacity: 1 },
    ], { duration: 520, easing: 'cubic-bezier(.25,.8,.35,1)' });
    // faces flicker while the die tumbles
    let n = 0;
    const iv = setInterval(() => { if (++n > 5) { clearInterval(iv); d.innerHTML = final; return; } d.innerHTML = pipsHtml(1 + Math.floor(Math.random() * 6)); }, 70);
  });
}
async function celebrate() {
  if (RM) return;
  try {
    const { default: confetti } = await import('./vendor/confetti.module.js');
    const r = board.getBoundingClientRect();
    const o = { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight };
    confetti({ particleCount: 120, spread: 80, startVelocity: 38, origin: o, colors: ['#E09A1F', '#2F8F87', '#ffffff', '#C9443C'] });
    setTimeout(() => confetti({ particleCount: 80, spread: 110, origin: o }), 350);
  } catch { /* no network: no confetti */ }
}

function render() {
  // fit the board into the screen height too (desktop), not only the width
  const avail = board.parentElement.clientWidth - 0;
  const u = Math.min(avail / 14.4, Math.max(26, (window.innerHeight - 230) / 10.2)), pad = u * 0.2;
  board.style.width = u * 14.4 + 'px'; board.style.margin = '0 auto';
  const H = u * 10.2;
  board.style.height = H + 'px';
  const r = u * 0.46;
  const steps = !busy && humansTurn() && !g.over ? nextSteps() : [];
  const srcs = new Set(steps.map((s) => s.from));
  const dests = sel !== null ? steps.filter((s) => s.from === sel) : [];
  const destSet = new Set(dests.map((s) => s.to));
  const hintFrom = new Set((hint || []).map((s) => s.from)), hintTo = new Set((hint || []).map((s) => s.to));
  const out = [];
  const X = (c) => pad + c * u;
  // playing fields (left and right of the bar)
  out.push(`<div class="nb-field" style="left:${X(0) - u * 0.05}px;width:${u * 6.1}px;top:${pad}px;height:${H - 2 * pad}px"></div>`);
  out.push(`<div class="nb-field" style="left:${X(7) - u * 0.05}px;width:${u * 6.1}px;top:${pad}px;height:${H - 2 * pad}px"></div>`);
  // points
  for (let a = 0; a < 24; a++) {
    const top = a >= 12, c = colOf(a);
    const dark = (c + (top ? 0 : 1)) % 2 === 0;
    out.push(`<div class="nb-pt${top ? ' up' : ''}${dark ? ' dk' : ''}${destSet.has(N.pathOf(V, actor(), a)) ? ' dest' : ''}${hintTo.has(N.pathOf(V, actor(), a)) ? ' hint' : ''}" data-a="${a}" style="left:${X(c)}px;width:${u}px;height:${u * 4.3}px;${top ? 'top:' + pad + 'px' : 'bottom:' + pad + 'px'}"></div>`);
    // a full-height tap zone over the whole half-column, so a finger does not have to hit the triangle exactly
    out.push(`<div class="nb-hit" data-a="${a}" style="left:${X(c)}px;width:${u}px;height:${H / 2 - pad}px;${top ? 'top:' + pad + 'px' : 'bottom:' + pad + 'px'}"></div>`);
    const x = g.board[a];
    if (!x.n) continue;
    const cnt = Math.min(x.n, 8), gap = x.n > 5 ? (u * 4.2 - 2 * r) / (cnt - 1) : 2 * r;
    const myPath = N.pathOf(V, x.s, a);
    const canPick = x.s === actor() && srcs.has(myPath);
    for (let k = 0; k < cnt; k++) {
      const cy = top ? pad + r + k * Math.min(gap, 2 * r) : H - pad - r - k * Math.min(gap, 2 * r);
      const isTop = k === cnt - 1;
      out.push(`<div class="nb-ck ${x.s ? 'b' : 'w'}${isTop && canPick ? ' can' : ''}${isTop && sel === myPath && x.s === actor() ? ' sel' : ''}${isTop && x.s === actor() && hintFrom.has(myPath) ? ' hint' : ''}" data-a="${a}" style="left:${X(c) + u / 2 - r}px;top:${cy - r}px;width:${2 * r}px;height:${2 * r}px">${isTop && x.n > 5 ? x.n : ''}</div>`);
    }
  }
  // the human's home: path 18..23
  for (const hs of local ? [0, 1] : [HUMAN]) { const as = [18, 23].map((p) => N.absOf(V, hs, p)); const cs = as.map(colOf); const top = as[0] >= 12;
    const x0 = X(Math.min(...cs)), x1 = X(Math.max(...cs)) + u;
    out.push(`<div class="nb-home" style="left:${x0}px;width:${x1 - x0}px;${top ? 'top:' + pad : 'bottom:' + pad}px;height:${u * 4.45}px"><span style="${top ? 'bottom:-18px' : 'top:-18px'};left:auto;right:2px;transform:none">${local ? (hs ? S.home2 : S.home1) : S.home}</span></div>`); }
  // bar
  out.push(`<div class="nb-bar" data-bar="0" style="left:${X(6)}px;width:${u}px;top:${pad}px;height:${H - 2 * pad}px"></div>`);
  for (const side of [0, 1]) {
    for (let k = 0; k < g.bar[side]; k++) {
      const cy = side === HUMAN ? H / 2 + r * 1.3 + k * r * 0.8 : H / 2 - r * 1.3 - k * r * 0.8;
      out.push(`<div class="nb-ck ${side ? 'b' : 'w'}${side === actor() && srcs.has(N.BAR) && k === g.bar[side] - 1 ? ' can' : ''}${side === actor() && sel === N.BAR ? ' sel' : ''}${side === actor() && hintFrom.has(N.BAR) && k === g.bar[side] - 1 ? ' hint' : ''}" data-bar="${side}" style="left:${X(6) + u / 2 - r}px;top:${cy - r}px;width:${2 * r}px;height:${2 * r}px"></div>`);
    }
  }
  // off trays
  const ox = X(13) + u * 0.15, ow = u * 0.85;
  for (const side of [0, 1]) {
    const homeTop = N.absOf(V, side, 23) >= 12;
    const ty = homeTop ? pad : H / 2 + u * 0.3, th = H / 2 - pad - u * 0.3;
    out.push(`<div class="nb-off${side === actor() && destSet.has(N.OFF) ? ' dest' : ''}${side === actor() && hintTo.has(N.OFF) ? ' hint' : ''}" data-off="${side}" style="left:${ox}px;width:${ow}px;top:${ty}px;height:${th}px">${Array.from({ length: g.off[side] }, () => `<i class="${side ? 'b' : 'w'}"></i>`).join('')}</div>`);
  }
  // dice
  if (g.dice.length) {
    const used = [...g.dice.length === 2 && g.dice[0] === g.dice[1] ? [g.dice[0], g.dice[0], g.dice[0], g.dice[0]] : g.dice];
    const left = [...g.left];
    const html = used.map((d) => { const i = left.indexOf(d); const on = i >= 0; if (on) left.splice(i, 1); return `<span class="nb-die${on ? '' : ' used'}">${pipsHtml(d)}</span>`; }).join('');
    const dx = g.turn === HUMAN ? X(9.5) : X(3);
    out.push(`<div class="nb-dice" style="left:${dx}px;top:${H / 2}px">${html}</div>`);
  }
  board.innerHTML = out.join('');
  geo = { u, pad, H, r, X, ox, ow };
  // panel
  const st = $('#playStatus');
  if (local) {
    if (g.over) st.innerHTML = fmt(S.l_win, { p: pname(g.winner) }) + (g.mars ? S.mars : '');
    else if (!g.dice.length) st.innerHTML = fmt(S.l_roll, { p: pname(g.turn) });
    else st.innerHTML = sel !== null ? S.pick : fmt(S.l_move, { p: pname(g.turn) });
  } else if (g.over) st.textContent = (g.winner === HUMAN ? S.win : S.lose) + (g.mars ? S.mars : '');
  else if (busy || g.turn !== HUMAN) st.textContent = S.cpu;
  else if (!g.dice.length) st.textContent = S.your_roll;
  else st.textContent = sel !== null ? S.pick : S.your_move;
  $('#nbMsg').textContent = msg || (humansTurn() && g.dice.length && !busy && !g.over ? S.tap : '');
  const help = $('#nbHelp'); if (help) help.textContent = local ? S.l_help : V === 'long' ? S.help_long : S.help_short;
  $('#rollBtn').hidden = !(humansTurn() && !g.dice.length && !g.over && !busy);
  $('#undoBtn').hidden = !(humansTurn() && done.length && !busy);
  hintBtn.hidden = !(humansTurn() && g.dice.length && !busy && !g.over && fullBest > done.length);
  $('#pipW').textContent = N.pips(g, 0); $('#pipB').textContent = N.pips(g, 1);
  $('#offW').textContent = g.off[0]; $('#offB').textContent = g.off[1];
  $('#score').innerHTML = local ? `${S.p1}: <b>${score2[0]}</b> · ${S.p2}: <b>${score2[1]}</b>` : `${S.wins}: <b>${score.w}</b> · ${S.losses}: <b>${score.l}</b>`;
  const rows = $$('.nb-tab tr');
  if (rows.length > 2) { rows[1].cells[0].innerHTML = `<i class="nb-dot w"></i> ${local ? S.p1 : S.you}`; rows[2].cells[0].innerHTML = `<i class="nb-dot b"></i> ${local ? S.p2 : S.cpu_name}`; }
}

function pipsHtml(d) {
  const P = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }[d];
  return Array.from({ length: 9 }, (_, i) => `<i${P.includes(i + 1) ? ' class="on"' : ''}></i>`).join('');
}

// ---------- flow ----------
function humanRoll() {
  if (busy || !humansTurn() || g.dice.length || g.over) return;
  N.roll(g);
  sound('move');
  beginTurn();
  animateDice();
}

function beginTurn() {
  turnStart = N.clone(g); done = []; sel = null; hint = null;
  fullBest = N.turns(g).best;
  if (!fullBest) {
    msg = humansTurn() ? S.no_moves : S.cpu_no_moves;
    render();
    later(() => { N.endTurn(g); afterTurn(); }, 1300);
    return;
  }
  msg = '';
  render();
  if (!humansTurn()) cpuMove();
}

function humanStep(s) {
  done.push(s); sel = null; if (hint) { hint = null; msg = ""; }
  stepAnimated(g.turn, s);
  sound(s.hit ? 'capture' : 'move');
  // stepAnimated has already drawn the board; drawing again here would cut the animation short
  if (done.length === fullBest || !g.left.length) later(() => { N.endTurn(g); afterTurn(); }, 480);
}

function afterTurn() {
  done = []; sel = null; // the finished turn can no longer be undone
  if (g.over) {
    if (local) { score2[g.winner] += g.mars ? 2 : 1; prefs.set('nbScore2-' + V, score2); setTimeout(celebrate, 300); }
    else { if (g.winner === HUMAN) { score.w += g.mars ? 2 : 1; setTimeout(celebrate, 300); } else score.l += g.mars ? 2 : 1; prefs.set('nbScore-' + V, score); }
    sound('end'); render(); return;
  }
  if (!humansTurn()) { busy = true; render(); later(() => { busy = false; N.roll(g); beginTurn(); animateDice(); }, 500); }
  else render();
}

function cpuMove() {
  busy = true; render();
  later(() => {
    const steps = N.botTurn(g, level);
    let i = 0;
    const tick = () => {
      if (i < steps.length) { stepAnimated(g.turn, steps[i]); sound(steps[i].hit ? 'capture' : 'move'); i++; later(tick, 520); return; }
      busy = false;
      msg = fmt(S.cpu_moved, { d: g.dice.join('–') });
      N.endTurn(g); afterTurn();
    };
    tick();
  }, 600);
}

board.addEventListener('click', (e) => {
  if (busy || g.over || !humansTurn()) return;
  if (!g.dice.length) { humanRoll(); return; }
  const steps = nextSteps();
  const t = e.target.closest('[data-a], [data-bar], [data-off]');
  if (!t) return;
  let path = null;
  if (t.dataset.bar !== undefined) path = N.BAR;
  else if (t.dataset.off !== undefined) path = N.OFF;
  else path = N.pathOf(V, g.turn, +t.dataset.a);
  // a destination?
  if (sel !== null) {
    const s = steps.find((x) => x.from === sel && x.to === path);
    if (s) { humanStep(s); return; }
  }
  const from = steps.filter((x) => x.from === path);
  if (!from.length) { sel = null; render(); return; }
  const tos = [...new Set(from.map((x) => x.to))];
  if (tos.length === 1) { humanStep(from[0]); return; }
  sel = sel === path ? null : path;
  render();
});

// best-move hint for the person's dice (the same engine as the strongest computer level)
const hintBtn = document.createElement('button');
hintBtn.type = 'button'; hintBtn.className = 'btn ghost'; hintBtn.id = 'hintBtn'; hintBtn.textContent = S.hint; hintBtn.hidden = true;
$('#undoBtn').after(hintBtn);
hintBtn.onclick = () => {
  if (busy || g.over || !humansTurn() || !g.dice.length) return;
  const steps = N.botTurn(N.clone(g), 3);
  if (!steps.length) return;
  hint = steps; sel = null; msg = S.hint_msg;
  render();
};
$('#rollBtn').textContent = S.roll;
$('#undoBtn').textContent = S.undo;
$('#rollBtn').onclick = humanRoll;
$('#undoBtn').onclick = () => { if (!done.length) return; hint = null; const keep = done.slice(0, -1); g = N.clone(turnStart); done = []; for (const s of keep) { N.applyStep(g, g.turn, s); done.push(s); } sel = null; render(); };

function newGame() {
  gameId++;
  g = N.newGame(V);
  busy = false; sel = null; done = [];
  // who starts: each throws one die
  let a, b;
  do { a = 1 + Math.floor(Math.random() * 6); b = 1 + Math.floor(Math.random() * 6); } while (a === b);
  g.turn = a > b ? HUMAN : 1;
  msg = local ? fmt(S.l_first, { p: g.turn ? S.p2 : S.p1 }) : g.turn === HUMAN ? S.first_you : S.first_cpu;
  render();
  if (!humansTurn()) { busy = true; render(); later(() => { busy = false; N.roll(g); beginTurn(); animateDice(); }, 700); }
}
$('#newGame').onclick = newGame;
// computer or two players on one device
const oppApply = oppSwitch(local ? 'human' : 'cpu', (v) => { local = v === 'human'; newGame(); });
// long or short nardy (only on the page that offers both)
function setVariant(v) {
  V = v === 'long' ? 'long' : 'short';
  document.body.dataset.variant = V;
  score = prefs.get('nbScore-' + V, { w: 0, l: 0 }); score2 = prefs.get('nbScore2-' + V, [0, 0]);
  $$('[data-variant-pick]').forEach((b) => { const on = b.dataset.variantPick === V; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
}
if ($('[data-variant-pick]')) {
  setVariant(prefs.get('nbVariant2', V));
  $$('[data-variant-pick]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.variantPick === V) return; setVariant(b.dataset.variantPick); prefs.set('nbVariant2', V); newGame(); }));
}
$$('[data-level]').forEach((b) => {
  b.classList.toggle('on', +b.dataset.level === level);
  b.onclick = () => { level = +b.dataset.level; prefs.set('nbLevel', level); $$('[data-level]').forEach((x) => x.classList.toggle('on', x === b)); };
});
window.addEventListener('resize', () => g && render());

// keep the game when the language is switched or the page is reloaded
const saved = keepGame(() => {
  if (!g || g.over) return null;
  return g.dice.length && turnStart ? { base: turnStart, done: humansTurn() ? done : [], local } : { base: g, done: [], local };
});
if (saved && saved.base && $('[data-variant-pick]') && (saved.base.v === 'long' || saved.base.v === 'short')) setVariant(saved.base.v);
if (saved && typeof saved.local === 'boolean') { local = saved.local; oppApply(local ? 'human' : 'cpu'); }
const savedOk = saved && saved.base && saved.base.v === V && Array.isArray(saved.base.board) && saved.base.board.length === 24
  && Array.isArray(saved.base.dice) && Array.isArray(saved.base.left) && (saved.base.turn === 0 || saved.base.turn === 1);
if (savedOk) {
  gameId++;
  g = saved.base; busy = false; sel = null; done = []; msg = '';
  if (g.dice.length) {
    beginTurn();
    if (humansTurn()) {
      try { for (const st of saved.done || []) { N.applyStep(g, g.turn, st); done.push(st); } }
      catch { g = N.clone(turnStart); done = []; }
      render();
      if (done.length && (done.length === fullBest || !g.left.length)) later(() => { N.endTurn(g); afterTurn(); }, 480);
    }
  } else if (!humansTurn()) { busy = true; render(); later(() => { busy = false; N.roll(g); beginTurn(); animateDice(); }, 700); }
  else render();
} else newGame();
