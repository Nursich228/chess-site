import * as D from './durak2-engine.js';
import { T, $, $$, sound, toast, prefs, keepGame } from './common.js';

const LANG = document.documentElement.lang || 'en';
const S = {
  pt: {"your_attack": "Sua vez: jogue uma carta", "your_throw": "Acrescente uma carta ou toque em “Pronto”", "your_defend": "Cubra as cartas ou pegue-as", "your_defend_tr": "Cubra, transfira ou pegue", "your_give": "Acrescente mais ou toque em “Deixa pegar”", "thinks": "{name} está pensando…", "attacks": "{name} ataca", "threw": "{name} acrescentou uma carta", "beat": "{name} cobriu a carta", "transfer": "{name} transferiu — agora {to} defende", "transfer_you": "{name} transferiu para você — defenda!", "takes": "{name} pega", "passes": "{name}: pronto", "you_transfer": "Você transferiu para {to}", "bito": "Descartadas", "took": "{name} pegou as cartas", "you_took": "Você pegou as cartas", "win": "Você saiu — você venceu!", "lose": "Você é o durak", "draw": "Empate", "durak_is": "O durak é {name}", "you_out": "Você saiu! Os computadores terminam a partida…", "take": "Pegar", "done": "Pronto", "give": "Deixa pegar", "transfer_btn": "Transferir", "bad_throw": "Só dá para acrescentar cartas de um valor que já está na mesa", "bad_limit": "Não dá para acrescentar mais cartas", "bad_beat": "Esta carta não cobre nenhuma carta da mesa", "not_turn": "Não é a sua vez", "pick_target": "Escolha qual carta cobrir", "you": "Você", "cpu": "Computador", "trump": "Trunfo", "none_out": "Nada descartado ainda", "first": "{name} começa: tem o trunfo mais baixo", "first_you": "Você tem o trunfo mais baixo, então começa", "role_att": "ataca", "role_def": "defende", "role_out": "saiu", "me_att": "seu ataque", "me_def": "você defende", "me_out": "você saiu", "trump_lbl": "trunfo", "wins": "Vitórias", "losses": "Derrotas"},
  it: {"your_attack": "Tocca a te: gioca una carta", "your_throw": "Aggiungi una carta o premi “Fatto”", "your_defend": "Copri le carte o prendile", "your_defend_tr": "Copri, passa o prendi", "your_give": "Aggiungi altre o premi “Lascia prendere”", "thinks": "{name} sta pensando…", "attacks": "{name} attacca", "threw": "{name} ha aggiunto una carta", "beat": "{name} ha coperto la carta", "transfer": "{name} ha passato — ora difende {to}", "transfer_you": "{name} ha passato a te — difenditi!", "takes": "{name} prende", "passes": "{name}: fatto", "you_transfer": "Hai passato a {to}", "bito": "Scartate", "took": "{name} ha preso le carte", "you_took": "Hai preso le carte", "win": "Sei uscito — hai vinto!", "lose": "Sei tu il durak", "draw": "Patta", "durak_is": "Il durak è {name}", "you_out": "Sei uscito! I computer finiscono la partita…", "take": "Prendi", "done": "Fatto", "give": "Lascia prendere", "transfer_btn": "Passa", "bad_throw": "Puoi aggiungere solo carte di un valore già sul tavolo", "bad_limit": "Non si possono aggiungere altre carte", "bad_beat": "Questa carta non copre nessuna carta sul tavolo", "not_turn": "Non è il tuo turno", "pick_target": "Scegli quale carta coprire", "you": "Tu", "cpu": "Computer", "trump": "Briscola", "none_out": "Ancora niente scartato", "first": "Inizia {name}: ha la briscola più bassa", "first_you": "Hai la briscola più bassa, quindi inizi tu", "role_att": "attacca", "role_def": "difende", "role_out": "uscito", "me_att": "tuo attacco", "me_def": "ti difendi", "me_out": "sei uscito", "trump_lbl": "briscola", "wins": "Vittorie", "losses": "Sconfitte"},
  pl: {"your_attack": "Twój ruch: zagraj kartę", "your_throw": "Dorzuć kartę albo naciśnij „Gotowe”", "your_defend": "Przebij karty albo je weź", "your_defend_tr": "Przebij, przekaż albo weź", "your_give": "Dorzuć więcej albo naciśnij „Niech bierze”", "thinks": "{name} myśli…", "attacks": "{name} atakuje", "threw": "{name} dorzucił kartę", "beat": "{name} przebił kartę", "transfer": "{name} przekazał — teraz broni się {to}", "transfer_you": "{name} przekazał tobie — broń się!", "takes": "{name} bierze", "passes": "{name}: gotowe", "you_transfer": "Przekazałeś do: {to}", "bito": "Odrzucone", "took": "{name} wziął karty", "you_took": "Wziąłeś karty", "win": "Wyszedłeś — wygrywasz!", "lose": "To ty jesteś durakiem", "draw": "Remis", "durak_is": "Durakiem jest {name}", "you_out": "Wyszedłeś! Komputery kończą partię…", "take": "Biorę", "done": "Gotowe", "give": "Niech bierze", "transfer_btn": "Przekaż", "bad_throw": "Możesz dorzucać tylko karty o wartości, która już jest na stole", "bad_limit": "Nie można dorzucić więcej kart", "bad_beat": "Ta karta nie przebija żadnej karty na stole", "not_turn": "To nie twój ruch", "pick_target": "Wybierz, którą kartę przebić", "you": "Ty", "cpu": "Komputer", "trump": "Atut", "none_out": "Nic jeszcze nie odrzucono", "first": "Zaczyna {name}: ma najniższy atut", "first_you": "Masz najniższy atut, więc zaczynasz", "role_att": "atakuje", "role_def": "broni się", "role_out": "wyszedł", "me_att": "twój atak", "me_def": "bronisz się", "me_out": "wyszedłeś", "trump_lbl": "atut", "wins": "Wygrane", "losses": "Przegrane"},
  es: {"your_attack": "Tu turno: juega una carta", "your_throw": "Añade una carta o pulsa «Descartar»", "your_defend": "Defiéndete o recoge las cartas", "your_defend_tr": "Defiéndete, transfiere o recoge", "your_give": "Añade más o pulsa «Que recoja»", "thinks": "{name} está pensando…", "attacks": "{name} ataca", "threw": "{name} ha añadido una carta", "beat": "{name} se ha defendido", "transfer": "{name} ha transferido: ahora se defiende {to}", "transfer_you": "{name} te ha transferido el ataque: ¡defiéndete!", "takes": "{name} recoge", "passes": "{name}: descartar", "you_transfer": "Has transferido: ahora se defiende {to}", "bito": "Descartadas", "took": "{name} ha recogido las cartas", "you_took": "Has recogido las cartas", "win": "Has salido del juego: ¡victoria!", "lose": "Te has quedado de durak", "draw": "Empate", "durak_is": "El durak es {name}", "you_out": "¡Has salido! Las computadoras terminan la partida…", "take": "Recoger", "done": "Descartar", "give": "Que recoja", "transfer_btn": "Transferir", "bad_throw": "Solo puedes añadir cartas del mismo valor que las de la mesa", "bad_limit": "No se pueden añadir más cartas", "bad_beat": "Esta carta no gana a ninguna de la mesa", "not_turn": "No es tu turno", "pick_target": "Elige qué carta cubrir", "you": "Tú", "cpu": "Computadora", "trump": "Triunfo", "none_out": "Aún no hay descartes", "first": "Empieza {name}: tiene el triunfo más bajo", "first_you": "Tienes el triunfo más bajo: empiezas tú", "role_att": "ataca", "role_def": "se defiende", "role_out": "fuera", "me_att": "tu turno", "me_def": "te defiendes", "me_out": "has salido", "trump_lbl": "triunfo", "wins": "Victorias", "losses": "Derrotas"},
  fr: {"your_attack": "À vous : posez une carte", "your_throw": "Rajoutez une carte ou appuyez sur « Défausser »", "your_defend": "Défendez-vous ou ramassez", "your_defend_tr": "Défendez-vous, transférez ou ramassez", "your_give": "Rajoutez ou appuyez sur « Qu’il ramasse »", "thinks": "{name} réfléchit…", "attacks": "{name} attaque", "threw": "{name} a rajouté une carte", "beat": "{name} s’est défendu", "transfer": "{name} a transféré : {to} se défend maintenant", "transfer_you": "{name} vous a transféré l’attaque : défendez-vous !", "takes": "{name} ramasse", "passes": "{name} : défausse", "you_transfer": "Vous avez transféré : {to} se défend maintenant", "bito": "Défaussé", "took": "{name} a ramassé les cartes", "you_took": "Vous avez ramassé les cartes", "win": "Vous êtes sorti : victoire !", "lose": "Vous êtes le durak", "draw": "Égalité", "durak_is": "Le durak est {name}", "you_out": "Vous êtes sorti ! Les ordinateurs finissent la partie…", "take": "Ramasser", "done": "Défausser", "give": "Qu’il ramasse", "transfer_btn": "Transférer", "bad_throw": "On ne peut rajouter que des cartes de même valeur que celles sur la table", "bad_limit": "Impossible de rajouter plus de cartes", "bad_beat": "Cette carte ne couvre aucune carte de la table", "not_turn": "Ce n’est pas votre tour", "pick_target": "Choisissez la carte à couvrir", "you": "Vous", "cpu": "Ordinateur", "trump": "Atout", "none_out": "Rien de défaussé pour le moment", "first": "{name} commence : il a le plus petit atout", "first_you": "Vous avez le plus petit atout : vous commencez", "role_att": "attaque", "role_def": "se défend", "role_out": "sorti", "me_att": "à vous", "me_def": "vous vous défendez", "me_out": "vous êtes sorti", "trump_lbl": "atout", "wins": "Victoires", "losses": "Défaites"},
  de: {"your_attack": "Du bist dran: Lege eine Karte", "your_throw": "Lege nach oder tippe auf „Abgelegt“", "your_defend": "Stich oder nimm die Karten", "your_defend_tr": "Stich, schieb weiter oder nimm", "your_give": "Lege nach oder tippe auf „Soll nehmen“", "thinks": "{name} denkt nach…", "attacks": "{name} greift an", "threw": "{name} hat nachgelegt", "beat": "{name} hat gestochen", "transfer": "{name} hat weitergeschoben — jetzt verteidigt {to}", "transfer_you": "{name} hat an dich weitergeschoben — verteidige dich!", "takes": "{name} nimmt", "passes": "{name}: abgelegt", "you_transfer": "Du hast weitergeschoben — jetzt verteidigt {to}", "bito": "Abgelegt", "took": "{name} hat die Karten genommen", "you_took": "Du hast die Karten genommen", "win": "Du bist raus — gewonnen!", "lose": "Du bist der Durak", "draw": "Unentschieden", "durak_is": "Durak ist {name}", "you_out": "Du bist raus! Die Computer spielen zu Ende…", "take": "Nehmen", "done": "Abgelegt", "give": "Soll nehmen", "transfer_btn": "Weiterschieben", "bad_throw": "Nachlegen darf man nur Karten mit einem Wert, der schon auf dem Tisch liegt", "bad_limit": "Es dürfen keine Karten mehr nachgelegt werden", "bad_beat": "Mit dieser Karte kann man keine Karte stechen", "not_turn": "Du bist nicht dran", "pick_target": "Wähle, welche Karte du stechen willst", "you": "Du", "cpu": "Computer", "trump": "Trumpf", "none_out": "Noch nichts abgelegt", "first": "{name} fängt an: niedrigster Trumpf", "first_you": "Du hast den niedrigsten Trumpf und fängst an", "role_att": "greift an", "role_def": "verteidigt", "role_out": "raus", "me_att": "du bist dran", "me_def": "du verteidigst", "me_out": "du bist raus", "trump_lbl": "Trumpf", "wins": "Siege", "losses": "Niederlagen"},
  ru: { your_attack: 'Ваш ход: положите карту', your_throw: 'Подкиньте карту или нажмите «Бито»', your_defend: 'Отбивайтесь или возьмите карты', your_defend_tr: 'Отбивайтесь, переведите или возьмите', your_give: 'Подкиньте ещё или нажмите «Пусть берёт»',
    thinks: '{name} думает…', attacks: '{name} ходит', threw: '{name} подкинул', beat: '{name} отбился', transfer: '{name} перевёл — теперь отбивается {to}', transfer_you: '{name} перевёл на вас — отбивайтесь!', takes: '{name} берёт', passes: '{name}: бито',
    you_transfer: 'Вы перевели — теперь отбивается {to}', bito: 'Бито', took: '{name} взял карты', you_took: 'Вы взяли карты',
    win: 'Вы вышли из игры — победа!', lose: 'Вы остались в дураках', draw: 'Ничья', durak_is: 'Дурак — {name}', you_out: 'Вы вышли! Доигрывают компьютеры…',
    take: 'Беру', done: 'Бито', give: 'Пусть берёт', transfer_btn: 'Перевести',
    bad_throw: 'Подкидывать можно только карты того же достоинства, что уже на столе', bad_limit: 'Больше карт подкинуть нельзя', bad_beat: 'Этой картой не побить ни одну карту', not_turn: 'Сейчас не ваш ход',
    pick_target: 'Выберите, какую карту побить', you: 'Вы', cpu: 'Компьютер', trump: 'Козырь', none_out: 'Пока ничего не вышло',
    first: 'Первым ходит {name} — у него младший козырь', first_you: 'У вас младший козырь — вы ходите первым',
    role_att: 'ходит', role_def: 'отбивается', role_out: 'вышел', me_att: 'ваш ход', me_def: 'вы отбиваетесь', me_out: 'вы вышли', trump_lbl: 'козырь', wins: 'Побед', losses: 'Поражений' },
}[LANG] || null;
const L = S || {
  your_attack: 'Your turn: lead a card', your_throw: 'Add a card or press “Done”', your_defend: 'Beat the cards or take them', your_defend_tr: 'Beat, transfer or take', your_give: 'Add more or press “Let him take”',
  thinks: '{name} is thinking…', attacks: '{name} leads', threw: '{name} added a card', beat: '{name} beat the card', transfer: '{name} transferred — {to} defends now', transfer_you: '{name} transferred to you — defend!', takes: '{name} takes', passes: '{name}: done',
  you_transfer: 'You transferred to {to}', bito: 'Discarded', took: '{name} took the cards', you_took: 'You took the cards',
  win: 'You are out — you win!', lose: 'You are the durak', draw: 'Draw', durak_is: 'The durak is {name}', you_out: 'You are out! The computers finish the game…',
  take: 'Take', done: 'Done', give: 'Let him take', transfer_btn: 'Transfer',
  bad_throw: 'You can only add cards of a rank already on the table', bad_limit: 'No more cards can be added', bad_beat: 'This card cannot beat any card on the table', not_turn: 'It is not your turn',
  pick_target: 'Choose which card to beat', you: 'You', cpu: 'Computer', trump: 'Trump', none_out: 'Nothing discarded yet',
  first: '{name} leads first: the lowest trump', first_you: 'You hold the lowest trump, so you lead first',
  role_att: 'attacks', role_def: 'defends', role_out: 'out', me_att: 'your attack', me_def: 'you defend', me_out: 'you are out', trump_lbl: 'trump', wins: 'Wins', losses: 'Losses' };
const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);

const RANKS = (T.cd_ranks || '2,3,4,5,6,7,8,9,10,J,Q,K,A').split(',').slice(4);
const cardHtml = (c, cls = '', attrs = '') => {
  const su = D.suitOf(c);
  return `<span class="mem-card dk-c${su >= 2 ? ' red' : ''}${cls ? ' ' + cls : ''}" ${attrs}><span class="r">${RANKS[D.rankOf(c)]}</span><span class="s">${D.SUITS[su]}\uFE0E</span></span>`;
};

const FIXED_MODE = document.body.dataset.mode || null; // a page can fix the mode
let mode = FIXED_MODE || prefs.get('dk2Mode', 'podkidnoy');
let players = prefs.get('dk2Players', 2);
let level = prefs.get('dkLevel', 2);
let g = null, sel = null, busy = false, msg = '', youOut = false;
const score = prefs.get('dk2Score', { w: 0, l: 0, d: 0 });
const name = (p) => (p === 0 ? L.you : g.n === 2 ? L.cpu : `${L.cpu} ${p}`);

function sortHand(h) {
  const key = (c) => (D.suitOf(c) === g.trump ? 100 : D.suitOf(c) * 10) + D.rankOf(c);
  return h.slice().sort((a, b) => key(a) - key(b));
}

let prevTable = new Set(), prevMine = new Set();
function render() {
  // opponents
  const actor = D.toAct(g);
  $('#opps').innerHTML = Array.from({ length: g.n - 1 }, (_, k) => k + 1).map((p) => {
    const out = !D.isActive(g, p), cnt = g.hands[p].length;
    const role = out ? L.role_out : p === g.defender && g.table.length ? L.role_def : p === g.attacker ? L.role_att : '';
    const backs = Array.from({ length: Math.min(cnt, 12) }, () => '<span class="mem-card back dk-c"></span>').join('');
    return `<div class="dk-opp${actor === p && !g.over ? ' act' : ''}${out ? ' out' : ''}"><div class="dk-who"><span>${name(p)}</span> <b>${cnt}</b>${role ? ` <em>${role}</em>` : ''}</div><div class="dk-hand opp">${backs}</div></div>`;
  }).join('');
  $$('#opps .dk-hand').forEach(fan);
  // deck & trump
  $('#deckCount').textContent = g.deck.length;
  $('#trumpCard').innerHTML = (g.deck.length ? cardHtml(g.trumpCard) : `<span class="dk-suit${g.trump >= 2 ? ' red' : ''}" title="${L.trump}">${D.SUITS[g.trump]}\uFE0E</span>`) + `<span class="dk-tl">${L.trump_lbl}</span>`;
  $('#deckPile').hidden = g.deck.length <= 1;
  $('#outCount').textContent = g.discard.length;
  $('#outBox').hidden = !g.discard.length;
  // table
  const targets = sel !== null ? D.legal(g, 0).filter((m) => m.type === 'beat' && m.card === sel).map((m) => m.target) : [];
  $('#table').innerHTML = g.table.map((x, i) => `<div class="dk-pair${targets.includes(i) ? ' target' : ''}" data-i="${i}">${cardHtml(x.a, 'a')}${x.d !== null ? cardHtml(x.d, 'd') : ''}</div>`).join('');
  $$('#table .dk-pair').forEach((el) => { el.onclick = () => clickTable(+el.dataset.i); });
  // cards that just landed on the table slide in from the hand they came from (eye can follow the move)
  {
    const nowT = [];
    g.table.forEach((x, i) => { nowT.push([x.a, i, 0]); if (x.d !== null) nowT.push([x.d, i, 1]); });
    const pairs = $$('#table .dk-pair');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) for (const [c, i, k] of nowT) {
      if (prevTable.has(c)) continue;
      const el = pairs[i] && pairs[i].children[k];
      if (!el || !el.animate) continue;
      const mine = prevMine.has(c);
      el.animate([{ transform: `translateY(${mine ? 140 : -140}px) scale(.8)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.3,.7,.3,1)' });
    }
    prevTable = new Set(nowT.map((x) => x[0]));
    prevMine = new Set(g.hands[0]);
  }
  // my hand
  const myTurn = actor === 0 && !busy;
  const Lg = myTurn ? D.legal(g, 0) : [];
  const playable = new Set(Lg.filter((m) => m.card !== undefined).map((m) => m.card));
  $('#myHand').innerHTML = sortHand(g.hands[0]).map((c) => cardHtml(c, (playable.has(c) ? 'can' : '') + (c === sel ? ' sel' : ''), `data-c="${c}" role="button" tabindex="0"`)).join('');
  $$('#myHand .dk-c').forEach((el) => {
    el.onclick = () => clickCard(+el.dataset.c);
    el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); clickCard(+el.dataset.c); } };
  });
  fan($('#myHand'));
  $('#meRole').textContent = !D.isActive(g, 0) ? L.me_out : g.defender === 0 && g.table.length ? L.me_def : g.attacker === 0 ? L.me_att : '';
  // buttons
  $('#btnTake').hidden = !Lg.some((m) => m.type === 'take');
  const done = $('#btnDone');
  done.hidden = !Lg.some((m) => m.type === 'done');
  done.textContent = g.taking ? L.give : L.done;
  $('#btnTransfer').hidden = !(sel !== null && Lg.some((m) => m.type === 'transfer' && m.card === sel));
  // status
  const st = $('#playStatus');
  if (g.over) st.textContent = g.loser === -1 ? L.draw : g.loser === 0 ? L.lose : (youOut ? L.win + ' ' : '') + fmt(L.durak_is, { name: name(g.loser) });
  else if (!D.isActive(g, 0)) st.textContent = L.you_out;
  else if (busy || actor !== 0) st.textContent = actor === null ? '' : fmt(L.thinks, { name: name(actor) });
  else if (g.defender !== 0) st.textContent = !g.table.length ? L.your_attack : g.taking ? L.your_give : L.your_throw;
  else st.textContent = sel !== null ? L.pick_target : g.mode === 'perevodnoy' ? L.your_defend_tr : L.your_defend;
  $('#dkMsg').textContent = msg;
  $('#score').innerHTML = `${L.wins}: <b>${score.w}</b> · ${L.losses}: <b>${score.l}</b>`;
  $('#outCards').innerHTML = g.discard.length ? sortHand(g.discard).map((c) => cardHtml(c, 'mini')).join('') : `<p class="muted">${L.none_out}</p>`;
}

function fan(el) {
  const n = el.children.length;
  if (!n) return;
  const w = el.clientWidth, cw = el.children[0].getBoundingClientRect().width || 64;
  const gap = n > 1 ? Math.min(6, (w - cw) / (n - 1) - cw) : 0;
  el.style.setProperty('--ov', Math.min(6, gap) + 'px');
}

function doAct(p, a) {
  const before = g.boutEnd, defBefore = g.defender;
  D.act(g, p, a);
  sound(a.type === 'take' || a.type === 'done' ? 'capture' : 'move');
  if (p === 0) msg = a.type === 'transfer' ? fmt(L.you_transfer, { to: name(g.defender) }) : '';
  else msg = fmt({ attack: g.table.length > 1 ? L.threw : L.attacks, beat: L.beat, transfer: g.defender === 0 ? L.transfer_you : L.transfer, take: L.takes, done: L.passes }[a.type], { name: name(p), to: name(g.defender) });
  if (g.boutEnd && g.boutEnd !== before) {
    const b = g.boutEnd;
    msg = b.taken ? (b.defender === 0 ? L.you_took : fmt(L.took, { name: name(b.defender) })) : L.bito;
  }
  if (!youOut && !D.isActive(g, 0) && !g.over) { youOut = true; }
  sel = null;
  if (g.over) finish();
  render();
  next();
  void defBefore;
}

function finish() {
  if (g.loser === 0) score.l++; else if (g.loser === -1) score.d++; else score.w++;
  if (!D.isActive(g, 0) && g.loser !== 0) youOut = true;
  prefs.set('dk2Score', score);
  sound('end');
}

function next() {
  if (g.over) return;
  const p = D.toAct(g);
  if (p === 0 || p === null) return;
  busy = true; render();
  const a = D.botAction(g, p, level);
  const wait = youOut ? 300 : a && a.type === 'done' ? 250 : 600;
  const game = g;
  setTimeout(() => { if (g !== game) return; busy = false; if (a && D.toAct(g) === p) doAct(p, a); }, wait);
}

function clickCard(c) {
  if (g.over) return;
  if (busy || D.toAct(g) !== 0) { toast(L.not_turn); return; }
  const acts = D.legal(g, 0).filter((m) => m.card === c);
  if (g.defender !== 0) {
    const a = acts.find((m) => m.type === 'attack');
    if (a) doAct(0, a);
    else toast(g.table.length >= g.limit ? L.bad_limit : L.bad_throw);
    return;
  }
  const bts = acts.filter((m) => m.type === 'beat');
  const tr = acts.find((m) => m.type === 'transfer');
  if (!bts.length && !tr) { toast(L.bad_beat); sel = null; render(); return; }
  if (bts.length === 1 && !tr) { doAct(0, bts[0]); return; }
  if (!bts.length && tr) { doAct(0, tr); return; }
  sel = sel === c ? null : c;
  render();
}

function clickTable(i) {
  if (sel === null || busy || D.toAct(g) !== 0) return;
  const a = D.legal(g, 0).find((m) => m.type === 'beat' && m.card === sel && m.target === i);
  if (a) doAct(0, a);
}

$('#btnTake').textContent = L.take;
$('#btnTransfer').textContent = L.transfer_btn;
$('#btnTake').onclick = () => { if (!busy && D.toAct(g) === 0) doAct(0, { type: 'take' }); };
$('#btnDone').onclick = () => { if (!busy && D.toAct(g) === 0) doAct(0, { type: 'done' }); };
$('#btnTransfer').onclick = () => { if (sel !== null && !busy && D.toAct(g) === 0) doAct(0, { type: 'transfer', card: sel }); };

function newGame() {
  g = D.newGame({ players, mode });
  sel = null; busy = false; youOut = false;
  msg = g.attacker === 0 ? L.first_you : fmt(L.first, { name: name(g.attacker) });
  $('.dk-area').dataset.n = g.n;
  render();
  next();
}
$('#newGame').onclick = newGame;

// keep the game when the language is switched or the page is reloaded
const saved = keepGame(() => (g && !g.over ? { g, msg, youOut } : null));
const savedOk = saved && saved.g && Array.isArray(saved.g.hands) && saved.g.hands.length >= 2 && saved.g.hands.length <= 4
  && Array.isArray(saved.g.deck) && Array.isArray(saved.g.table) && (!FIXED_MODE || saved.g.mode === FIXED_MODE);
if (savedOk) { players = saved.g.n; mode = saved.g.mode; }
const seg = (attr, cur, set) => $$(`button[${attr}]`).forEach((b) => {
  b.classList.toggle('on', b.getAttribute(attr) === String(cur));
  b.onclick = () => { set(b.getAttribute(attr)); $$(`button[${attr}]`).forEach((x) => x.classList.toggle('on', x === b)); };
});
seg('data-level', level, (v) => { level = +v; prefs.set('dkLevel', level); });
seg('data-players', players, (v) => { players = +v; prefs.set('dk2Players', players); newGame(); });
seg('data-mode', mode, (v) => { mode = v; prefs.set('dk2Mode', mode); newGame(); });
window.addEventListener('resize', () => { if (g) { fan($('#myHand')); $$('#opps .dk-hand').forEach(fan); } });
if (savedOk) {
  g = saved.g; sel = null; busy = false; youOut = !!saved.youOut; msg = saved.msg || '';
  $('.dk-area').dataset.n = g.n;
  render();
  next();
} else newGame();
