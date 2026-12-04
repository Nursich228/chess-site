// Recognise a chess position from a screenshot or photo of a 2D board, let the user fix it, find the best move.
// Everything runs in the browser: the picture is never uploaded anywhere.
import { Chess } from './chess.js';
import { Board } from './board.js';
import { Engine } from './engine.js';
import { $, $$, toast, copyText, keepGame } from './common.js';
import { recognizeImage2 as recognizeImage, toFen, loadModel } from './scan-core.js';

const BASE = new URL('./', import.meta.url).href;
const LANG = document.documentElement.lang || 'en';
const S = {
  pt: {"drop": "Solte aqui uma captura de tela do tabuleiro, cole-a (Ctrl+V) ou clique para escolher um arquivo", "reading": "Lendo a posição…", "found": "Posição reconhecida. Confira: se uma peça estiver errada, escolha a certa abaixo e clique na casa.", "not_found": "Não foi possível encontrar um tabuleiro na imagem. Recorte a captura para que o tabuleiro ocupe quase tudo e tente de novo.", "thinking": "O Stockfish está pensando…", "best": "Melhor lance: {m}", "eval": "Avaliação: {e}", "mate": "mate em {n}", "bad": "Posição impossível: {r}. Corrija a montagem.", "need_kings": "é preciso exatamente um rei de cada cor", "check": "o lado que não joga está em xeque", "pawns": "peões não podem ficar na primeira nem na última fileira", "open": "Abrir na análise", "copied": "FEN copiado", "sample": "Exemplo", "no_img": "Isto não é uma imagem", "unsure": "As casas com moldura laranja ({n}) precisam de uma olhada."},
  it: {"drop": "Trascina qui uno screenshot della scacchiera, incollalo (Ctrl+V) o clicca per scegliere un file", "reading": "Lettura della posizione…", "found": "Posizione riconosciuta. Controllala: se un pezzo è sbagliato, scegli quello giusto qui sotto e clicca la casa.", "not_found": "Nessuna scacchiera trovata nell’immagine. Ritaglia lo screenshot in modo che la scacchiera lo riempia quasi tutto e riprova.", "thinking": "Stockfish sta pensando…", "best": "Mossa migliore: {m}", "eval": "Valutazione: {e}", "mate": "matto in {n}", "bad": "Posizione impossibile: {r}. Correggi la disposizione.", "need_kings": "serve esattamente un re per colore", "check": "il lato che non ha il tratto è sotto scacco", "pawns": "i pedoni non possono stare sulla prima o sull’ultima traversa", "open": "Apri nell’analisi", "copied": "FEN copiato", "sample": "Esempio", "no_img": "Questa non è un’immagine", "unsure": "Le case con la cornice arancione ({n}) vanno controllate."},
  pl: {"drop": "Upuść tu zrzut ekranu planszy, wklej go (Ctrl+V) albo kliknij, aby wybrać plik", "reading": "Odczytuję pozycję…", "found": "Pozycja rozpoznana. Sprawdź ją: jeśli bierka jest zła, wybierz właściwą poniżej i kliknij pole.", "not_found": "Nie znaleziono planszy na obrazie. Przytnij zrzut ekranu tak, by plansza zajmowała prawie całość, i spróbuj ponownie.", "thinking": "Stockfish myśli…", "best": "Najlepszy ruch: {m}", "eval": "Ocena: {e}", "mate": "mat w {n}", "bad": "Niemożliwa pozycja: {r}. Popraw ustawienie.", "need_kings": "potrzebny jest dokładnie jeden król każdego koloru", "check": "strona bez ruchu jest szachowana", "pawns": "piony nie mogą stać na pierwszej ani ostatniej linii", "open": "Otwórz w analizie", "copied": "Skopiowano FEN", "sample": "Przykład", "no_img": "To nie jest obraz", "unsure": "Pola z pomarańczową ramką ({n}) wymagają sprawdzenia."},
  es: {"drop": "Arrastra aquí una captura del tablero, pégala (Ctrl+V) o pulsa para elegir un archivo", "reading": "Reconociendo la posición…", "found": "Posición reconocida. Revísala: si una pieza está mal, elige la correcta abajo y toca la casilla.", "not_found": "No se encontró el tablero en la imagen. Recorta la captura para que el tablero ocupe casi todo y prueba otra vez.", "thinking": "Stockfish está calculando…", "best": "Mejor jugada: {m}", "eval": "Evaluación: {e}", "mate": "mate en {n}", "bad": "Posición imposible: {r}. Corrige la posición.", "need_kings": "hace falta exactamente un rey de cada color", "check": "el bando que no mueve está en jaque", "pawns": "los peones no pueden estar en la primera ni en la última fila", "open": "Abrir en el análisis", "copied": "FEN copiado", "sample": "Ejemplo", "no_img": "Esto no es una imagen", "unsure": "Revisa con atención las casillas con marco naranja ({n})."},
  fr: {"drop": "Glissez ici une capture de l’échiquier, collez-la (Ctrl+V) ou cliquez pour choisir un fichier", "reading": "Reconnaissance de la position…", "found": "Position reconnue. Vérifiez-la : si une pièce est fausse, choisissez la bonne ci-dessous et touchez la case.", "not_found": "Échiquier introuvable sur l’image. Recadrez la capture pour que l’échiquier occupe presque tout et réessayez.", "thinking": "Stockfish calcule…", "best": "Meilleur coup : {m}", "eval": "Évaluation : {e}", "mate": "mat en {n}", "bad": "Position impossible : {r}. Corrigez la position.", "need_kings": "il faut exactement un roi de chaque couleur", "check": "le camp qui n’a pas le trait est en échec", "pawns": "les pions ne peuvent pas être sur la première ni la dernière rangée", "open": "Ouvrir dans l’analyse", "copied": "FEN copié", "sample": "Exemple", "no_img": "Ce n’est pas une image", "unsure": "Vérifiez bien les cases encadrées en orange ({n})."},
  de: {"drop": "Screenshot des Bretts hierher ziehen, einfügen (Strg+V) oder klicken, um eine Datei zu wählen", "reading": "Stellung wird erkannt…", "found": "Stellung erkannt. Prüfe sie: Ist eine Figur falsch, wähle unten die richtige und tippe auf das Feld.", "not_found": "Kein Brett im Bild gefunden. Schneide den Screenshot so zu, dass das Brett fast alles ausfüllt, und versuche es erneut.", "thinking": "Stockfish rechnet…", "best": "Bester Zug: {m}", "eval": "Bewertung: {e}", "mate": "Matt in {n}", "bad": "Unmögliche Stellung: {r}. Korrigiere die Stellung.", "need_kings": "es braucht genau einen König jeder Farbe", "check": "die Seite, die nicht am Zug ist, steht im Schach", "pawns": "Bauern dürfen nicht auf der ersten oder letzten Reihe stehen", "open": "In der Analyse öffnen", "copied": "FEN kopiert", "sample": "Beispiel", "no_img": "Das ist kein Bild", "unsure": "Prüfe die orange umrandeten Felder ({n}) besonders genau."},
  ru: { drop: 'Перетащите сюда скриншот доски, вставьте его (Ctrl+V) или нажмите, чтобы выбрать файл', reading: 'Распознаю позицию…',
    found: 'Позиция распознана. Проверьте расстановку: если фигура определилась неверно, выберите правильную ниже и нажмите на клетку.',
    not_found: 'Не получилось найти доску на картинке. Обрежьте скриншот, чтобы доска занимала большую часть, и попробуйте ещё раз.',
    thinking: 'Stockfish считает…', best: 'Лучший ход: {m}', eval: 'Оценка: {e}', mate: 'мат в {n}', bad: 'Позиция невозможна: {r}. Исправьте расстановку.',
    need_kings: 'нужен ровно один белый и один чёрный король', check: 'король стороны, которая не ходит, под шахом', pawns: 'пешки не могут стоять на первой и последней горизонтали',
    open: 'Открыть в анализе', copied: 'FEN скопирован', sample: 'Пример', no_img: 'Это не картинка', unsure: 'Клетки с оранжевой рамкой ({n}) проверьте особенно внимательно.' },
}[LANG] || { drop: 'Drop a screenshot of a board here, paste it (Ctrl+V) or click to choose a file', reading: 'Reading the position…',
  found: 'Position recognised. Check it: if a piece is wrong, pick the right one below and click the square.',
  not_found: 'Could not find a board in the picture. Crop the screenshot so the board fills most of it and try again.',
  thinking: 'Stockfish is thinking…', best: 'Best move: {m}', eval: 'Evaluation: {e}', mate: 'mate in {n}', bad: 'Impossible position: {r}. Fix the setup.',
  need_kings: 'exactly one king of each colour is needed', check: 'the side not to move is in check', pawns: 'pawns cannot stand on the first or last rank',
  open: 'Open in analysis', copied: 'FEN copied', sample: 'Example', no_img: 'This is not a picture', unsure: 'Squares with an orange frame ({n}) need a closer look.' };
const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const FILES = 'abcdefgh';

function checkPos(pos, turn) {
  const v = Object.values(pos);
  if (v.filter((c) => c === 'wk').length !== 1 || v.filter((c) => c === 'bk').length !== 1) return S.need_kings;
  for (const [sq, c] of Object.entries(pos)) if (c[1] === 'p' && (sq[1] === '1' || sq[1] === '8')) return S.pawns;
  try {
    const g = new Chess(toFen(pos, turn === 'w' ? 'b' : 'w'), { skipValidation: true });
    if (g.inCheck()) return S.check;
  } catch { /* checked below */ }
  return null;
}

// ---------------- page ----------------
let pos = {}, turn = 'w', paint = null, engine = null, unsure = new Set();
const markUnsure = () => board.setHighlights(Object.fromEntries([...unsure].map((q) => [q, 'unsure'])));
const board = new Board($('#board'), { pieceUrl: (c) => `${BASE}pieces/${c}.svg` });
board.opts.onSquare = (sq, phase) => {
  if (!paint) return;
  if (phase === 'down') paint.mode = paint.code === 'x' || pos[sq] === paint.code ? 'clear' : 'set';
  if (paint.mode === 'clear') delete pos[sq]; else pos[sq] = paint.code;
  unsure.delete(sq); markUnsure();
  board.setPosition(pos); changed();
};
board.setPosition(pos);

const pal = $('#palette');
const codes = ['wk', 'wq', 'wr', 'wb', 'wn', 'wp', 'bk', 'bq', 'br', 'bb', 'bn', 'bp'];
pal.innerHTML = codes.map((c) => `<button type="button" data-code="${c}"><img src="${BASE}pieces/${c}.svg" alt="${c}"></button>`).join('') + '<button type="button" data-code="x" class="eraser">✕</button>';
$$('#palette button').forEach((b) => b.onclick = () => { paint = paint && paint.code === b.dataset.code ? null : { code: b.dataset.code }; $$('#palette button').forEach((x) => x.classList.toggle('on', paint && x === b)); });

$$('[data-turn]').forEach((b) => b.onclick = () => { turn = b.dataset.turn; $$('[data-turn]').forEach((x) => x.classList.toggle('on', x === b)); changed(); });
$('#flipPos').onclick = () => { const fp = {}; for (const [sq, c] of Object.entries(pos)) fp[FILES[7 - FILES.indexOf(sq[0])] + (9 - +sq[1])] = c; pos = fp; board.setPosition(pos); changed(); };
$('#copyFen').onclick = async () => { await copyText(toFen(pos, turn)); toast(S.copied); };

let timer = null;
function changed() {
  board.setArrows([]);
  $('#fenOut').value = toFen(pos, turn);
  $('#openLink').href = `${$('#openLink').dataset.base}?fen=${encodeURIComponent(toFen(pos, turn))}`;
  clearTimeout(timer);
  timer = setTimeout(analyse, 400);
}

async function analyse() {
  const bad = checkPos(pos, turn);
  const out = $('#bestOut');
  if (bad) { out.innerHTML = `<span class="muted">${fmt(S.bad, { r: bad })}</span>`; return; }
  engine = engine || new Engine();
  const fen = toFen(pos, turn);
  out.textContent = S.thinking;
  const res = await engine.analyse(fen, { depth: 18, onInfo: (info) => show(info, fen) });
  if (res && res.lines[0]) show(res.lines[0], fen);
}

function show(info, fen) {
  const uci = info.pv[0];
  if (!uci) return;
  let san = uci;
  try { const g = new Chess(fen); const m = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); san = m.san; } catch { /* keep uci */ }
  const sign = turn === 'w' ? 1 : -1;
  const e = info.mate !== null ? fmt(S.mate, { n: Math.abs(info.mate) }) : ((info.cp * sign) / 100 > 0 ? '+' : '') + ((info.cp * sign) / 100).toFixed(2);
  $('#bestOut').innerHTML = `<b>${fmt(S.best, { m: san })}</b><br><span class="muted">${fmt(S.eval, { e })} · d${info.depth}</span>`;
  board.setArrows([{ from: uci.slice(0, 2), to: uci.slice(2, 4), color: 'var(--arrow-best)', width: 17, opacity: 0.9 }]);
}

// the model (~100 KB) loads in the background so the first picture is read without waiting
loadModel().catch(() => {});

// ---------------- input ----------------
const drop = $('#drop');
const fileIn = $('#fileIn');
drop.onclick = () => fileIn.click();
fileIn.onchange = () => fileIn.files[0] && readFile(fileIn.files[0]);
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) readFile(f); });
window.addEventListener('paste', (e) => {
  const it = [...(e.clipboardData || {}).items || []].find((x) => x.type.startsWith('image/'));
  if (it) { e.preventDefault(); readFile(it.getAsFile()); }
});

function readFile(f) {
  if (!f.type.startsWith('image/')) { toast(S.no_img); return; }
  const url = URL.createObjectURL(f);
  const img = new Image();
  img.onload = () => { recognise(img); URL.revokeObjectURL(url); };
  img.src = url;
}

async function recognise(img) {
  $('#scanMsg').textContent = S.reading;
  await new Promise((r) => setTimeout(r, 30));
  const res = await recognizeImage(img);
  const c = res.canvas, box = res.box;
  const pv = $('#preview');
  pv.width = c.width; pv.height = c.height;
  const px = pv.getContext('2d');
  px.drawImage(c, 0, 0);
  pv.hidden = false;
  if (!box) { $('#scanMsg').textContent = S.not_found; return; }
  px.strokeStyle = '#E09A1F'; px.lineWidth = Math.max(2, c.width / 300);
  for (let k = 0; k <= 8; k++) {
    const t = box.s * k / 8;
    px.beginPath(); px.moveTo(box.x + t, box.y); px.lineTo(box.x + t, box.y + box.s); px.stroke();
    px.beginPath(); px.moveTo(box.x, box.y + t); px.lineTo(box.x + box.s, box.y + t); px.stroke();
  }
  pos = res.pos;
  board.setPosition(pos);
  unsure = new Set(res.unsure || []);
  markUnsure();
  $('#scanMsg').textContent = unsure.size ? S.found + ' ' + fmt(S.unsure, { n: unsure.size }) : S.found;
  $('#result').hidden = false;
  changed();
  $('#board').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ---------------- example: draw a position the way many sites show it ----------------
$('#sampleBtn').onclick = async () => {
  const fen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5';
  const W = 760, M = 40, sq = (W - 2 * M) / 8;
  const c = document.createElement('canvas'); c.width = W; c.height = W;
  const x = c.getContext('2d');
  x.fillStyle = '#2b2a28'; x.fillRect(0, 0, W, W);
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { x.fillStyle = (r + f) % 2 ? '#B58863' : '#F0D9B5'; x.fillRect(M + f * sq, M + r * sq, sq, sq); }
  x.fillStyle = 'rgba(155,199,0,.41)'; x.fillRect(M + 5 * sq, M + 5 * sq, sq, sq); x.fillRect(M + 6 * sq, M + 7 * sq, sq, sq); // last-move highlight
  const rows = fen.split(' ')[0].split('/');
  const jobs = [];
  rows.forEach((row, r) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) { f += +ch; continue; } const code = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase(); const ff = f, rr = r; jobs.push(new Promise((res) => { const im = new Image(); im.onload = () => { x.drawImage(im, M + ff * sq, M + rr * sq, sq, sq); res(); }; im.src = `${BASE}pieces/${code}.svg`; })); f++; } });
  await Promise.all(jobs);
  const img = new Image();
  img.onload = () => recognise(img);
  img.src = c.toDataURL();
};

// keep the recognised position when the language is switched or the page is reloaded
const saved = keepGame(() => ($('#result').hidden ? null : { pos, turn, unsure: [...unsure] }));
if (saved && saved.pos && typeof saved.pos === 'object') {
  pos = {};
  for (const [sq, c] of Object.entries(saved.pos)) if (/^[a-h][1-8]$/.test(sq) && codes.includes(c)) pos[sq] = c;
  turn = saved.turn === 'b' ? 'b' : 'w';
  $$('[data-turn]').forEach((x) => x.classList.toggle('on', x.dataset.turn === turn));
  unsure = new Set((Array.isArray(saved.unsure) ? saved.unsure : []).filter((q) => /^[a-h][1-8]$/.test(q)));
  board.setPosition(pos);
  markUnsure();
  $('#scanMsg').textContent = unsure.size ? S.found + ' ' + fmt(S.unsure, { n: unsure.size }) : S.found;
  $('#result').hidden = false;
  changed();
}
