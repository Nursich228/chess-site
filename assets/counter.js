// Counter badges under the page title: number of the current puzzle/opening and how many are in the base.
const LANG = (document.documentElement.lang || 'en').slice(0, 2);
const PR = new Intl.PluralRules(LANG);
const W = {
  en: { pz: { one: 'puzzle', other: 'puzzles' }, op: { one: 'opening', other: 'openings' }, no: '#', pzN: 'Puzzle', opN: 'Opening', of: 'of', set: 'of {n} in this set', total: '{n} {w} in total' },
  ru: { pz: { one: 'задача', few: 'задачи', many: 'задач', other: 'задачи' }, op: { one: 'дебют', few: 'дебюта', many: 'дебютов', other: 'дебюта' }, no: '№ ', pzN: 'Задача', opN: 'Дебют', of: 'из', set: 'из {n} в подборке', total: 'всего в базе {n} {w}' },
  es: { pz: { one: 'problema', other: 'problemas' }, op: { one: 'apertura', other: 'aperturas' }, no: 'n.º ', pzN: 'Problema', opN: 'Apertura', of: 'de', set: 'de {n} en esta serie', total: '{n} {w} en total' },
  fr: { pz: { one: 'problème', other: 'problèmes' }, op: { one: 'ouverture', other: 'ouvertures' }, no: 'n° ', pzN: 'Problème', opN: 'Ouverture', of: 'sur', set: 'sur {n} dans cette série', total: '{n} {w} au total' },
  de: { pz: { one: 'Aufgabe', other: 'Aufgaben' }, op: { one: 'Eröffnung', other: 'Eröffnungen' }, no: 'Nr. ', pzN: 'Aufgabe', opN: 'Eröffnung', of: 'von', set: 'von {n} in dieser Reihe', total: '{n} {w} gesamt' },
  pt: { pz: { one: 'problema', other: 'problemas' }, op: { one: 'abertura', other: 'aberturas' }, no: 'n.º ', pzN: 'Problema', opN: 'Abertura', of: 'de', total: '{n} {w} no total' },
  it: { pz: { one: 'problema', other: 'problemi' }, op: { one: 'apertura', other: 'aperture' }, no: 'n. ', pzN: 'Problema', opN: 'Apertura', of: 'di', total: '{n} {w} in totale' },
  pl: { pz: { one: 'zadanie', few: 'zadania', many: 'zadań', other: 'zadania' }, op: { one: 'debiut', few: 'debiuty', many: 'debiutów', other: 'debiutu' }, no: 'nr ', pzN: 'Zadanie', opN: 'Debiut', of: 'z', total: 'w bazie {n} {w}' },
}[LANG] || null;
const fmt = (n) => Number(n).toLocaleString(LANG);
const word = (kind, n) => { const f = W[kind]; return f[PR.select(n)] || f.other; };

let row = null;
function el() {
  if (row) return row;
  const h1 = document.querySelector('.tool-intro h1, .intro h1');
  if (!W) return null;
  row = document.querySelector('.cnt-badges');
  if (row) return row;
  if (!h1) return null;
  row = document.createElement('div');
  row.className = 'cnt-badges';
  row.setAttribute('aria-live', 'polite');
  h1.after(row);
  return row;
}

// kind: 'pz' | 'op'; num: number of the current item within its set; of: size of that set; total: size of the whole base
export function showCount(kind, num, of, total = of) {
  const r = el(); if (!r) return;
  const setTxt = kind === 'pz' && W.set && of !== total ? W.set.replace('{n}', fmt(of)) : `${W.of} ${fmt(of)}`;
  const parts = [`<span class="cnt-badge main">${kind === 'pz' ? W.pzN : W.opN} ${W.no}${fmt(num)} ${setTxt}</span>`];
  parts.push(`<span class="cnt-badge">${W.total.replace('{n}', fmt(total)).replace('{w}', word(kind, total))}</span>`);
  r.innerHTML = parts.join('');
}
