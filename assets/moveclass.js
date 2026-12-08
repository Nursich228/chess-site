// Move classification shared by every chess and checkers mode:
// Brilliant !!, Great !, Best ★, Excellent, Good, Book, Inaccuracy ?!, Mistake ?, Blunder ??
// Pure helpers (thresholds, accuracy, icons, labels) + the "move quality" panel and badge drawing.
import { prefs } from './common.js';

export const CLASSES = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'blunder'];
export const COLORS = {
  brilliant: '#1BADA6', great: '#5B8BB0', best: '#7FB236', excellent: '#8FBF4E', good: '#8FAF86',
  book: '#B3916D', inaccuracy: '#EBB52E', mistake: '#E5872C', blunder: '#D9413A',
};
const GLYPH = {
  brilliant: '<text x="12" y="16.6" text-anchor="middle" font-size="12.5" font-weight="900" fill="#fff" font-family="Arial,Helvetica,sans-serif" letter-spacing="-1">!!</text>',
  great: '<text x="12" y="16.8" text-anchor="middle" font-size="13.5" font-weight="900" fill="#fff" font-family="Arial,Helvetica,sans-serif">!</text>',
  best: '<path d="M12 5.2l2.05 4.3 4.65.55-3.45 3.2.92 4.62L12 15.55l-4.17 2.32.92-4.62L5.3 10.05l4.65-.55z" fill="#fff"/>',
  excellent: '<path d="M7.2 11h2.6v6.8H7.2zM10.6 17.8V11.2l2.3-4.4c.3-.6 1.1-.8 1.6-.4.4.3.5.8.4 1.2l-.6 2.6h3.2c.9 0 1.5.8 1.3 1.7l-1.1 4.9c-.2.6-.7 1-1.3 1z" fill="#fff"/>',
  good: '<path d="M6.6 12.4l3.6 3.6 7.3-7.6" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
  book: '<path d="M5.6 7.4c2.4-.6 4.6-.3 6.4 1v9c-1.8-1.2-4-1.5-6.4-1zM18.4 7.4c-2.4-.6-4.6-.3-6.4 1v9c1.8-1.2 4-1.5 6.4-1z" fill="#fff"/>',
  inaccuracy: '<text x="12" y="16.6" text-anchor="middle" font-size="12.5" font-weight="900" fill="#fff" font-family="Arial,Helvetica,sans-serif" letter-spacing="-1">?!</text>',
  mistake: '<text x="12" y="16.8" text-anchor="middle" font-size="13.5" font-weight="900" fill="#fff" font-family="Arial,Helvetica,sans-serif">?</text>',
  blunder: '<text x="12" y="16.6" text-anchor="middle" font-size="12.5" font-weight="900" fill="#fff" font-family="Arial,Helvetica,sans-serif" letter-spacing="-1">??</text>',
};
export function icon(cls, size = 22) {
  if (!GLYPH[cls]) return '';
  return `<svg class="mc-ico mc-${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="${COLORS[cls]}"/>${GLYPH[cls]}</svg>`;
}

const L = {
  ru: { oppMoving: 'Соперник делает ход…', brilliant: 'Блестящий', great: 'Замечательный', best: 'Лучший', excellent: 'Отличный', good: 'Неплохой', book: 'Теоретический', inaccuracy: 'Неточность', mistake: 'Ошибка', blunder: 'Зевок',
    title: 'Оценка ходов', accuracy: 'Точность', toggle: 'Значки на доске', wait: 'Считаю оценку ходов…', none: 'Сделайте ход — здесь появится его оценка.',
    move: 'Ход {m}', better: 'лучше было {b}', white: 'Белые', black: 'Чёрные', you: 'Вы', cpu: 'Компьютер', chess: 'Шахматы', checkers: 'Шашки' },
  en: { oppMoving: 'Opponent is moving…', brilliant: 'Brilliant', great: 'Great', best: 'Best', excellent: 'Excellent', good: 'Good', book: 'Book', inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder',
    title: 'Move quality', accuracy: 'Accuracy', toggle: 'Badges on the board', wait: 'Rating the moves…', none: 'Make a move and its rating will appear here.',
    move: 'Move {m}', better: 'better was {b}', white: 'White', black: 'Black', you: 'You', cpu: 'Computer', chess: 'Chess', checkers: 'Checkers' },
  es: { oppMoving: 'El rival está moviendo…', brilliant: 'Brillante', great: 'Genial', best: 'Mejor', excellent: 'Excelente', good: 'Bueno', book: 'Teoría', inaccuracy: 'Imprecisión', mistake: 'Error', blunder: 'Error grave',
    title: 'Calidad de las jugadas', accuracy: 'Precisión', toggle: 'Iconos en el tablero', wait: 'Valorando las jugadas…', none: 'Haz una jugada y aquí aparecerá su valoración.',
    move: 'Jugada {m}', better: 'era mejor {b}', white: 'Blancas', black: 'Negras', you: 'Tú', cpu: 'Ordenador', chess: 'Ajedrez', checkers: 'Damas' },
  fr: { oppMoving: 'L’adversaire joue…', brilliant: 'Brillant', great: 'Très bon', best: 'Meilleur', excellent: 'Excellent', good: 'Bon', book: 'Théorie', inaccuracy: 'Imprécision', mistake: 'Erreur', blunder: 'Gaffe',
    title: 'Qualité des coups', accuracy: 'Précision', toggle: 'Icônes sur l’échiquier', wait: 'Évaluation des coups…', none: 'Jouez un coup : son évaluation apparaîtra ici.',
    move: 'Coup {m}', better: 'mieux valait {b}', white: 'Blancs', black: 'Noirs', you: 'Vous', cpu: 'Ordinateur', chess: 'Échecs', checkers: 'Dames' },
  de: { oppMoving: 'Der Gegner zieht…', brilliant: 'Brillant', great: 'Großartig', best: 'Bester Zug', excellent: 'Exzellent', good: 'Gut', book: 'Theorie', inaccuracy: 'Ungenauigkeit', mistake: 'Fehler', blunder: 'Patzer',
    title: 'Zugbewertung', accuracy: 'Genauigkeit', toggle: 'Symbole auf dem Brett', wait: 'Züge werden bewertet…', none: 'Machen Sie einen Zug – hier erscheint seine Bewertung.',
    move: 'Zug {m}', better: 'besser war {b}', white: 'Weiß', black: 'Schwarz', you: 'Sie', cpu: 'Computer', chess: 'Schach', checkers: 'Dame' },
  pt: { oppMoving: 'O adversário está jogando…', brilliant: 'Brilhante', great: 'Ótimo', best: 'Melhor', excellent: 'Excelente', good: 'Bom', book: 'Teoria', inaccuracy: 'Imprecisão', mistake: 'Erro', blunder: 'Erro grave',
    title: 'Qualidade dos lances', accuracy: 'Precisão', toggle: 'Selos no tabuleiro', wait: 'Avaliando os lances…', none: 'Faça um lance e a avaliação dele aparece aqui.',
    move: 'Lance {m}', better: 'melhor era {b}', white: 'Brancas', black: 'Pretas', you: 'Você', cpu: 'Computador', chess: 'Xadrez', checkers: 'Damas' },
  it: { oppMoving: 'L’avversario sta muovendo…', brilliant: 'Brillante', great: 'Ottima', best: 'Migliore', excellent: 'Eccellente', good: 'Buona', book: 'Teoria', inaccuracy: 'Imprecisione', mistake: 'Errore', blunder: 'Grave errore',
    title: 'Qualità delle mosse', accuracy: 'Precisione', toggle: 'Etichette sulla scacchiera', wait: 'Valuto le mosse…', none: 'Fai una mossa e qui comparirà il suo giudizio.',
    move: 'Mossa {m}', better: 'era meglio {b}', white: 'Bianco', black: 'Nero', you: 'Tu', cpu: 'Computer', chess: 'Scacchi', checkers: 'Dama' },
  pl: { oppMoving: 'Przeciwnik wykonuje ruch…', brilliant: 'Genialny', great: 'Świetny', best: 'Najlepszy', excellent: 'Doskonały', good: 'Dobry', book: 'Teoria', inaccuracy: 'Niedokładność', mistake: 'Błąd', blunder: 'Gruby błąd',
    title: 'Jakość ruchów', accuracy: 'Dokładność', toggle: 'Znaczki na planszy', wait: 'Oceniam ruchy…', none: 'Wykonaj ruch, a tutaj pojawi się jego ocena.',
    move: 'Ruch {m}', better: 'lepszy był {b}', white: 'Białe', black: 'Czarne', you: 'Ty', cpu: 'Komputer', chess: 'Szachy', checkers: 'Warcaby' },
};
export const MT = L[document.documentElement.lang] || L.en;
export const label = (cls) => MT[cls] || cls;

// ---------- numbers ----------
// Expected points (0..1) for the side to move from a centipawn score; lichess curve.
export const epFromCp = (cp) => 1 / (1 + Math.exp(-0.00368208 * cp));
export const epFromScore = (sc) => (sc.mate !== null && sc.mate !== undefined ? (sc.mate > 0 ? 1 : 0) : epFromCp(sc.cp));
// accuracy of one move in % from the expected points before (best) and after (played), lichess formula
export function moveAccuracy(epBest, epPlayed) {
  const d = Math.max(0, epBest - epPlayed) * 100;
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * d) - 3.1669));
}
export function sideAccuracy(list) {
  if (!list.length) return null;
  const mean = list.reduce((a, b) => a + b, 0) / list.length;
  const harm = list.length / list.reduce((a, b) => a + 1 / Math.max(1, b), 0);
  return (mean + harm) / 2;
}

// The classification itself. All expected points are from the mover's point of view.
// o: { epBest, epPlayed, epSecond (second-best move, or null), isBest, book, sacrifice, forced, recapture }
export function classify(o) {
  const loss = Math.max(0, o.epBest - o.epPlayed);
  if (o.forced) return 'best';
  if (o.book && loss <= 0.05) return 'book';
  if (o.isBest || loss <= 0.02) {
    const second = o.epSecond === null || o.epSecond === undefined ? null : o.epSecond;
    const crushing = second !== null && second >= 0.97; // any move wins anyway: nothing special
    if (o.sacrifice && o.epPlayed >= 0.5 && !crushing) return 'brilliant';
    if (second !== null && !o.recapture && o.epBest - second >= 0.15 && o.epPlayed >= 0.35 && second < 0.9) return 'great';
    return o.isBest || loss < 0.005 ? 'best' : 'excellent';
  }
  if (loss <= 0.05) return 'good';
  if (loss <= 0.10) return 'inaccuracy';
  if (loss <= 0.20) return 'mistake';
  return 'blunder';
}

// ---------- settings ----------
export const badgesOn = () => prefs.get('mcOn', true);

// ---------- panel ("move quality" like a game review) ----------
// host: element to append the panel to (or insert before `before`). sides: [label for first side, label for second side]
export function mountPanel({ host, before = null, sides, onToggle }) {
  if (!host) return null;
  const sec = document.createElement('section');
  sec.className = 'mc-panel';
  sec.innerHTML = `<div class="mc-head"><h2>${MT.title}</h2><label class="mc-tg"><input type="checkbox"${badgesOn() ? ' checked' : ''}> ${MT.toggle}</label></div>
<div class="mc-acc"><span class="mc-a mc-a1">–</span><span class="mc-al">${MT.accuracy}</span><span class="mc-a mc-a2">–</span></div>
<div class="mc-sides"><span class="mc-s1"></span><span></span><span class="mc-s2"></span></div>
<div class="mc-rows">${CLASSES.map((c) => `<div class="mc-row" data-c="${c}"><b class="mc-n1">0</b><span class="mc-lbl">${icon(c, 20)}<span>${label(c)}</span></span><b class="mc-n2">0</b></div>`).join('')}</div>
<p class="mc-wait muted" hidden>${MT.wait}</p>`;
  if (before && before.parentNode === host) host.insertBefore(sec, before); else host.appendChild(sec);
  const chk = sec.querySelector('.mc-tg input');
  chk.onchange = () => { prefs.set('mcOn', chk.checked); sec.classList.toggle('mc-off', !chk.checked); onToggle && onToggle(chk.checked); };
  sec.classList.toggle('mc-off', !badgesOn());
  const setSides = (s) => { sec.querySelector('.mc-s1').textContent = s[0]; sec.querySelector('.mc-s2').textContent = s[1]; };
  setSides(sides);
  // moves: [{side: 0|1, mc, acc}]
  const update = (moves, waiting) => {
    const n = [{}, {}], acc = [[], []];
    for (const m of moves) {
      if (!m || !m.mc) continue;
      n[m.side][m.mc] = (n[m.side][m.mc] || 0) + 1;
      if (typeof m.acc === 'number') acc[m.side].push(m.acc);
    }
    for (const c of CLASSES) {
      const row = sec.querySelector(`.mc-row[data-c="${c}"]`);
      row.querySelector('.mc-n1').textContent = n[0][c] || 0;
      row.querySelector('.mc-n2').textContent = n[1][c] || 0;
      row.classList.toggle('mc-has', !!(n[0][c] || n[1][c]));
    }
    const a1 = sideAccuracy(acc[0]), a2 = sideAccuracy(acc[1]);
    sec.querySelector('.mc-a1').textContent = a1 === null ? '–' : Math.round(a1) + '%';
    sec.querySelector('.mc-a2').textContent = a2 === null ? '–' : Math.round(a2) + '%';
    sec.querySelector('.mc-wait').hidden = !waiting;
  };
  return { el: sec, update, setSides };
}

// One line for the strip under the board: "Move Nf3 — Best" (+ "better was …").
export function judgeLine(cls, moveText, bestText) {
  const bad = ['inaccuracy', 'mistake', 'blunder'].includes(cls);
  const lbl = document.documentElement.lang === 'de' ? label(cls) : label(cls).toLowerCase();
  let html = `<span class="mc-line">${icon(cls, 20)}<span class="jm mc-t-${cls}">${MT.move.replace('{m}', moveText)} — ${lbl}</span></span>`;
  if (bad && bestText) html += ` <span class="mc-better">${MT.better.replace('{b}', '<b>' + bestText + '</b>')}</span>`;
  return html;
}
