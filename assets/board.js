// Lightweight board renderer for chess and checkers.
// Squares are algebraic names ("e4"). Pieces are codes mapped to image URLs by opts.pieceUrl.
const FILES = 'abcdefghij';
const SVGNS = 'http://www.w3.org/2000/svg';

export class Board {
  constructor(el, opts = {}) {
    this.el = el;
    this.opts = Object.assign({
      orientation: 'white', coords: true, pieceUrl: (c) => c,
      canDrag: () => false, targets: () => [], onMove: () => false, onSquare: null,
      darkOnly: false, size: 8, labels: null,
    }, opts);
    this.N = this.opts.size;
    this.position = {};
    this.selected = null;
    this.highlights = {};
    this.arrows = [];
    this.build();
  }

  build() {
    this.el.classList.add('board');
    this.el.innerHTML = '';
    this.grid = document.createElement('div');
    this.grid.className = 'board-grid';
    this.squares = {};
    if (this.N !== 8) { this.el.classList.add('board-' + this.N); this.grid.style.gridTemplateColumns = `repeat(${this.N}, minmax(0, 1fr))`; this.grid.style.gridTemplateRows = `repeat(${this.N}, minmax(0, 1fr))`; }
    for (let i = 0; i < this.N * this.N; i++) {
      const sq = document.createElement('div');
      sq.className = 'sq';
      this.grid.appendChild(sq);
    }
    this.svg = document.createElementNS(SVGNS, 'svg');
    this.svg.setAttribute('viewBox', '0 0 800 800');
    this.svg.setAttribute('class', 'board-arrows');
    this.svg.setAttribute('aria-hidden', 'true');
    this.el.append(this.grid, this.svg);
    this.layout();
    this.bindPointer();
  }

  layout() {
    this.stopAnim();
    const flip = this.opts.orientation === 'black';
    const cells = this.grid.children;
    this.squares = {};
    const N = this.N, labels = this.opts.labels;
    for (let i = 0; i < N * N; i++) {
      const r = Math.floor(i / N), c = i % N;
      const file = flip ? N - 1 - c : c;
      const rank = flip ? r + 1 : N - r;
      const name = FILES[file] + rank;
      const cell = cells[i];
      cell.dataset.sq = name;
      const dark = (file + rank) % 2 === 1;
      cell.className = 'sq ' + (dark ? 'dark' : 'light');
      cell.innerHTML = '';
      if (labels) {
        const lb = dark && labels(name);
        if (lb) cell.insertAdjacentHTML('beforeend', `<span class="coord num">${lb}</span>`);
      } else if (this.opts.coords) {
        if (c === 0) cell.insertAdjacentHTML('beforeend', `<span class="coord rank">${rank}</span>`);
        if (r === N - 1) cell.insertAdjacentHTML('beforeend', `<span class="coord file">${FILES[file]}</span>`);
      }
      this.squares[name] = cell;
    }
    this.render();
  }

  setOrientation(o) { this.opts.orientation = o; this.layout(); }
  // Turn the whole board (pieces too) by quarter turns, like turning a real board on the table.
  // CSS keeps a running angle so the animation always takes the short way round.
  setRotation(deg) {
    const want = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
    const cur = this.rot || 0;
    let delta = want - cur;
    if (delta > 180) delta -= 360;
    if (delta <= -180) delta += 360;
    this.rot = want;
    this.rotCss = (this.rotCss || 0) + delta;
    this.el.style.setProperty('--board-rot', this.rotCss + 'deg');
    this.el.classList.toggle('rotated', want !== 0);
  }
  rotate90() { this.setRotation((this.rot || 0) + 90); }
  flip() { this.setOrientation(this.opts.orientation === 'white' ? 'black' : 'white'); }

  // opts.paths: optional lists of squares a piece travelled through (checkers multi-captures),
  // used to animate along the real route instead of a straight line.
  setPosition(pos, o = {}) {
    const old = this.position;
    this.position = Object.assign({}, pos);
    this.selected = null;
    const same = Object.keys(old).length === Object.keys(this.position).length && Object.keys(old).every((k) => old[k] === this.position[k]);
    if (!same) this.stopAnim();
    const plan = same ? null : (o.instant ? null : this.planAnim(old, this.position));
    this.render();
    if (plan) this.runAnim(plan, o.paths || []);
    this.drawCaptured();
  }

  // ---------- move animation ----------
  static colorOf(c) { return c && c[0] === 'c' ? c[1] : c && c[0]; }
  planAnim(a, b) {
    if (typeof Element === 'undefined' || !Element.prototype.animate) return null;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    const gone = [], came = [];
    for (const s of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (a[s] === b[s]) continue;
      if (a[s]) gone.push(s);
      if (b[s]) came.push(s);
    }
    if (!came.length || came.length > 14 || gone.length > 14) return null; // jumps of many moves: no animation
    const moves = [], used = new Set(), appear = [];
    const dist = (x, y) => Math.abs(FILES.indexOf(x[0]) - FILES.indexOf(y[0])) + Math.abs(parseInt(x.slice(1), 10) - parseInt(y.slice(1), 10));
    for (const to of came) {
      const code = b[to], col = Board.colorOf(code);
      let best = null;
      for (const pass of [0, 1]) { // same piece first; then same colour (promotion / crowning)
        for (const from of gone) {
          if (used.has(from) || b[from] === a[from]) continue;
          if (pass === 0 ? a[from] !== code : Board.colorOf(a[from]) !== col) continue;
          if (a[from] && b[from] && Board.colorOf(b[from]) === col) continue;
          if (!best || dist(from, to) < dist(best, to)) best = from;
        }
        if (best) break;
      }
      if (!best) { appear.push(to); continue; }
      used.add(best);
      moves.push({ from: best, to, code: a[best] });
    }
    if (!moves.length || moves.length > 2) return null;
    if (this.dragged) {
      const d = this.dragged; this.dragged = null;
      for (const m of moves) if (m.from === d.from && m.to === d.to) m.skip = true;
    }
    // pieces that disappeared (captured), including the one that stood on the capture square
    const fades = [];
    for (const s of gone) if (!used.has(s)) fades.push({ sq: s, code: a[s] });
    return { moves, fades, appear };
  }
  layer() {
    if (!this.animLayer) {
      this.animLayer = document.createElement('div');
      this.animLayer.className = 'board-anim';
      this.el.appendChild(this.animLayer);
    }
    return this.animLayer;
  }
  box(sq) { const c = this.squares[sq]; return c ? [c.offsetLeft, c.offsetTop, c.offsetWidth] : null; }
  runAnim(plan, paths) {
    const L = this.layer();
    this.anims = [];
    const D = Board.SPEED, routes = [];
    const mk = (code, b) => {
      const img = document.createElement('img');
      img.className = 'piece anim'; img.alt = ''; img.draggable = false; img.src = this.opts.pieceUrl(code);
      const pad = b[2] * 0.04;
      Object.assign(img.style, { left: b[0] + pad + 'px', top: b[1] + pad + 'px', width: b[2] * 0.92 + 'px', height: b[2] * 0.92 + 'px' });
      L.appendChild(img);
      return img;
    };
    for (const m of plan.moves) {
      if (m.skip) continue;
      const bTo = this.box(m.to), bFrom = this.box(m.from);
      if (!bTo || !bFrom) continue;
      const real = this.squares[m.to].querySelector('.piece');
      if (real) real.style.visibility = 'hidden';
      const img = mk(m.code, bTo);
      // route: a matching checkers path (forwards or backwards), otherwise a straight line
      let route = [m.from, m.to];
      for (const p of paths) {
        if (!p || p.length < 3) continue;
        if (p[0] === m.from && p[p.length - 1] === m.to) route = p;
        else if (p[p.length - 1] === m.from && p[0] === m.to) route = [...p].reverse();
      }
      const kf = route.map((s) => { const b = this.box(s); return { transform: `translate(${b[0] - bTo[0]}px, ${b[1] - bTo[1]}px)` }; });
      const dur = D * Math.min(3, Math.max(1, (route.length - 1) * 0.75));
      routes.push({ route, dur });
      const an = img.animate(kf, { duration: dur, easing: route.length > 2 ? 'linear' : 'cubic-bezier(.4,0,.2,1)', fill: 'both' });
      const done = () => { if (real) real.style.visibility = ''; img.remove(); };
      an.onfinish = done;
      this.anims.push({ an, img, real });
    }
    // captured pieces fade out when the moving piece passes over them
    const xy = (q) => [FILES.indexOf(q[0]), parseInt(q.slice(1), 10)];
    const over = (r, sq) => {
      const [x, y] = xy(sq);
      for (let i = 0; i + 1 < r.length; i++) {
        const [x1, y1] = xy(r[i]), [x2, y2] = xy(r[i + 1]);
        const dx = x2 - x1, dy = y2 - y1;
        if (Math.abs(dx) !== Math.abs(dy) || !dx) continue;
        const t = (x - x1) / dx;
        if (t > 0 && t < 1 && y1 + dy * t === y) return (i + 0.6) / (r.length - 1);
      }
      return -1;
    };
    for (const f of plan.fades) {
      const b = this.box(f.sq); if (!b) continue;
      const img = mk(f.code, b);
      img.classList.add('gone');
      L.prepend(img);
      let at = 0.5, dur = D;
      for (const r of routes) { const k = over(r.route, f.sq); if (k >= 0) { at = k; dur = r.dur; } else if (r.route[r.route.length - 1] === f.sq) dur = r.dur; }
      const an = img.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.6)' }], { duration: Math.min(D, 220), delay: dur * at, easing: 'ease-in', fill: 'both' });
      this.anims.push({ an, img });
    }
    // pieces coming back when stepping backwards (un-capture)
    for (const sq of plan.appear || []) {
      const real = this.squares[sq] && this.squares[sq].querySelector('.piece');
      if (!real) continue;
      const an = real.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)' }], { duration: Math.min(D, 220), delay: D * 0.4, easing: 'ease-out', fill: 'backwards' });
      this.anims.push({ an, img: { remove() {} } });
    }
    for (const x of this.anims) if (!x.an.onfinish) x.an.onfinish = () => x.img.remove();
  }
  stopAnim() {
    if (!this.anims) return;
    for (const x of this.anims) { try { x.an.cancel(); } catch (e) { /* ignore */ } x.img.remove(); if (x.real) x.real.style.visibility = ''; }
    this.anims = null;
  }

  // ---------- captured pieces under the board ----------
  // opts.captured: 'chess' | 'checkers' (count from the full starting set)
  drawCaptured() {
    const kind = this.opts.captured;
    if (!kind) return;
    if (!this.capEl) {
      this.capEl = document.createElement('div');
      this.capEl.className = 'captured';
      this.capEl.setAttribute('aria-label', 'Captured');
      const anchor = this.el.closest('.board-wrap') || this.el;
      anchor.after(this.capEl);
    }
    const P = Object.values(this.position);
    const url = (c) => this.opts.pieceUrl(c);
    const side = (taken, adv) => `<span class="cap-side${taken ? ' has' : ''}">${taken}${adv > 0 ? `<b class="cap-adv">+${adv}</b>` : ''}</span>`;
    let html;
    if (kind === 'chess') {
      const INIT = { p: 8, n: 2, b: 2, r: 2, q: 1 }, VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };
      const cnt = (col, t) => P.filter((c) => c === col + t).length;
      const lost = (col) => Object.keys(INIT).map((t) => {
        const k = Math.max(0, INIT[t] - cnt(col, t));
        return k ? `<span class="cap-grp">${Array.from({ length: k }, () => `<img src="${url(col + t)}" alt="">`).join('')}</span>` : '';
      }).join('');
      const mat = (col) => Object.keys(VAL).reduce((s, t) => s + VAL[t] * cnt(col, t), 0);
      const d = mat('w') - mat('b');
      // left: black pieces taken by White, right: white pieces taken by Black
      html = side(lost('b'), d) + side(lost('w'), -d);
    } else {
      const start = this.N === 10 ? 20 : 12;
      const cnt = (col) => P.filter((c) => Board.colorOf(c) === col).length;
      const lostOf = (col) => Math.max(0, start - cnt(col));
      const one = (col) => { const k = lostOf(col); return k ? `<span class="cap-grp"><img src="${url('c' + col + '1')}" alt=""><b class="cap-n">×${k}</b></span>` : ''; };
      html = side(one('b'), lostOf('b') - lostOf('w')) + side(one('w'), lostOf('w') - lostOf('b'));
    }
    this.capEl.innerHTML = html;
    this.capEl.hidden = !this.capEl.querySelector('img');
  }

  setHighlights(h) { this.highlights = h || {}; this.render(); }

  setArrows(arrows) { this.arrows = arrows || []; this.drawArrows(); }

  render() {
    for (const [name, cell] of Object.entries(this.squares)) {
      const existing = cell.querySelector('.piece');
      const code = this.position[name];
      if (code) {
        const url = this.opts.pieceUrl(code);
        if (existing) {
          if (existing.dataset.code !== code) { existing.src = url; existing.dataset.code = code; }
        } else {
          const img = document.createElement('img');
          img.className = 'piece'; img.src = url; img.alt = ''; img.draggable = false; img.dataset.code = code;
          cell.appendChild(img);
        }
      } else if (existing) existing.remove();
      for (const k of [...cell.classList]) if (k.startsWith('hl-')) cell.classList.remove(k);
      const h = this.highlights[name];
      if (h) for (const k of h.split(' ')) cell.classList.add('hl-' + k);
    }
    if (this.selected) {
      this.squares[this.selected]?.classList.add('hl-sel');
      for (const t of this.opts.targets(this.selected)) {
        const cell = this.squares[t];
        if (cell) cell.classList.add(this.position[t] ? 'hl-capture' : 'hl-target');
      }
    }
    this.drawArrows();
    this.drawBadge();
  }

  // ---------- move-quality badge (Brilliant, Blunder ...) on the corner of a square ----------
  // b: {sq, html} or null. Sizes are in % of the board, so nothing needs redrawing on resize.
  setBadge(b) { this.badge = b || null; this.drawBadge(); }
  drawBadge() {
    if (!this.badgeLayer || !this.badgeLayer.isConnected) {
      this.badgeLayer = document.createElement('div');
      this.badgeLayer.className = 'board-badges';
      this.el.appendChild(this.badgeLayer);
    }
    const b = this.badge;
    if (!b || !b.sq || !b.html || !this.squares[b.sq]) { this.badgeLayer.innerHTML = ''; return; }
    const flip = this.opts.orientation === 'black', N = this.N;
    const file = FILES.indexOf(b.sq[0]), rank = parseInt(b.sq.slice(1), 10);
    const c = flip ? N - 1 - file : file, r = flip ? rank - 1 : N - rank;
    const k = 100 / N, size = k * (N > 8 ? 0.5 : 0.46);
    let x = (c + 1) * k - size * 0.62, y = r * k - size * 0.38;
    x = Math.max(0.3, Math.min(x, 100 - size - 0.3)); y = Math.max(0.3, Math.min(y, 100 - size - 0.3));
    this.badgeLayer.innerHTML = `<span class="mc-badge" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;width:${size.toFixed(2)}%">${b.html}</span>`;
  }

  center(name) {
    const flip = this.opts.orientation === 'black';
    const file = FILES.indexOf(name[0]);
    const rank = parseInt(name.slice(1), 10);
    const N = this.N, k = 800 / N;
    const c = flip ? N - 1 - file : file;
    const r = flip ? rank - 1 : N - rank;
    return [c * k + k / 2, r * k + k / 2];
  }

  drawArrows() {
    this.svg.innerHTML = '';
    const defs = document.createElementNS(SVGNS, 'defs');
    this.svg.appendChild(defs);
    this.arrows.forEach((a, idx) => {
      const pts = (a.path || [a.from, a.to]).map((s) => this.center(s));
      const color = a.color || 'var(--arrow-best)';
      const id = 'ah' + idx;
      const marker = document.createElementNS(SVGNS, 'marker');
      marker.setAttribute('id', id);
      marker.setAttribute('viewBox', '0 0 10 10');
      marker.setAttribute('refX', '5'); marker.setAttribute('refY', '5');
      marker.setAttribute('markerWidth', '3.2'); marker.setAttribute('markerHeight', '3.2');
      marker.setAttribute('orient', 'auto-start-reverse');
      const tip = document.createElementNS(SVGNS, 'path');
      tip.setAttribute('d', 'M0,0 L10,5 L0,10 z');
      tip.setAttribute('fill', color);
      marker.appendChild(tip);
      defs.appendChild(marker);
      // shorten last segment so the head lands inside the target square
      const last = pts[pts.length - 1], prev = pts[pts.length - 2];
      const dx = last[0] - prev[0], dy = last[1] - prev[1];
      const len = Math.hypot(dx, dy) || 1;
      const end = [last[0] - dx / len * 28, last[1] - dy / len * 28];
      const start = pts[0];
      const sdx = pts[1][0] - start[0], sdy = pts[1][1] - start[1], sl = Math.hypot(sdx, sdy) || 1;
      const begin = [start[0] + sdx / sl * 18, start[1] + sdy / sl * 18];
      const all = [begin, ...pts.slice(1, -1), end];
      const line = document.createElementNS(SVGNS, 'polyline');
      line.setAttribute('points', all.map((p) => p.join(',')).join(' '));
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', color);
      line.setAttribute('stroke-width', a.width || 16);
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('stroke-linejoin', 'round');
      line.setAttribute('opacity', a.opacity ?? 0.85);
      line.setAttribute('marker-end', `url(#${id})`);
      this.svg.appendChild(line);
    });
  }

  squareAt(x, y) {
    const el = document.elementFromPoint(x, y);
    const cell = el && el.closest && el.closest('.sq');
    return cell && this.grid.contains(cell) ? cell.dataset.sq : null;
  }

  bindPointer() {
    let drag = null;
    this.grid.addEventListener('pointerdown', (e) => {
      const cell = e.target.closest('.sq');
      if (!cell) return;
      const name = cell.dataset.sq;
      if (this.opts.onSquare) { e.preventDefault(); this.painting = true; this.opts.onSquare(name, 'down'); return; }
      if (this.selected && this.selected !== name && this.opts.targets(this.selected).includes(name)) {
        const from = this.selected; this.selected = null;
        this.opts.onMove(from, name); this.render();
        return;
      }
      if (this.position[name] && this.opts.canDrag(name)) {
        e.preventDefault();
        this.selected = name; this.render();
        const img = cell.querySelector('.piece');
        const rect = cell.getBoundingClientRect();
        drag = { from: name, img, size: rect.width, moved: false, x0: e.clientX, y0: e.clientY };
        this.grid.setPointerCapture(e.pointerId);
      } else {
        this.selected = null; this.render();
      }
    });
    this.grid.addEventListener('pointermove', (e) => {
      if (this.painting && this.opts.onSquare) {
        const n = this.squareAt(e.clientX, e.clientY);
        if (n) this.opts.onSquare(n, 'move');
        return;
      }
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 4) return;
      if (!drag.moved) {
        drag.moved = true;
        drag.ghost = drag.img.cloneNode();
        drag.ghost.className = 'piece ghost';
        drag.ghost.style.width = drag.ghost.style.height = drag.size + 'px';
        document.body.appendChild(drag.ghost);
        drag.img.style.opacity = '0.25';
      }
      drag.ghost.style.left = (e.clientX - drag.size / 2) + 'px';
      drag.ghost.style.top = (e.clientY - drag.size / 2) + 'px';
    });
    const end = (e) => {
      this.painting = false;
      if (!drag) return;
      const d = drag; drag = null;
      if (!d.moved) return; // simple click: keep selection
      this.dragged = null;
      d.ghost.remove();
      d.img.style.opacity = '';
      const to = this.squareAt(e.clientX, e.clientY);
      this.selected = null;
      if (to && to !== d.from && this.opts.targets(d.from).includes(to)) { this.dragged = { from: d.from, to }; this.opts.onMove(d.from, to); setTimeout(() => { this.dragged = null; }, 400); }
      this.render();
    };
    this.grid.addEventListener('pointerup', end);
    this.grid.addEventListener('pointercancel', end);
  }
}
Board.SPEED = 330; // ms per move: slow enough for the eye to follow
