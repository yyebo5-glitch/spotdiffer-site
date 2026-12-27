/* 여러 화면이 함께 쓰는 것: 마스코트, 그림 비교판, 그림 이야기 카드 */
window.UI = (() => {
  'use strict';
  const {PICS} = window.SPOT_DATA;
  const sizeOf = pic => [PICS[pic].w || 1024, PICS[pic].h || 1024]; // 그림의 가로, 세로 픽셀
  const srcOf = (pic, side) => 'images/' + (PICS[pic].file || 'stage' + String(pic).padStart(2, '0')) + (side === 'b' ? 'b' : '') + '.webp';

  /* .webp를 못 읽으면 같은 이름의 .png를 읽는다. 실제로 읽힌 주소를 돌려준다 */
  const cache = new Map();
  function load(src) {
    if (!cache.has(src)) {
      const get = url => new Promise((ok, no) => {
        const im = new Image();
        im.onload = () => ok(url);
        im.onerror = () => no(new Error(url));
        im.src = url;
      });
      const job = get(src).catch(() => get(src.replace(/\.webp$/, '.png')));
      job.catch(() => cache.delete(src));
      cache.set(src, job);
    }
    return cache.get(src);
  }

  /* ---------- 마스코트: 돋보기를 든 두더지 큐레이터 모리 ---------- */
  const MOLE = `<svg viewBox="0 0 170 184" aria-hidden="true" focusable="false">
    <ellipse class="m-shadow" cx="82" cy="175" rx="46" ry="6"/>
    <g class="m-body">
      <ellipse class="m-skin" cx="60" cy="168" rx="17" ry="8"/><ellipse class="m-skin" cx="104" cy="168" rx="17" ry="8"/>
      <path class="m-fur" d="M82 14C44 14 26 56 26 106c0 42 20 62 56 62s56-20 56-62C138 56 120 14 82 14Z"/>
      <path class="m-vest" d="M27 116c2 35 22 52 55 52s53-17 55-52c-16 10-34 14-55 14s-39-4-55-14Z"/>
      <circle class="m-paper" cx="82" cy="144" r="2.6"/><circle class="m-paper" cx="82" cy="156" r="2.6"/>
      <path class="m-red" d="M82 126 64 116v20l18-10 18 10v-20Z"/>
      <ellipse class="m-skin" cx="82" cy="92" rx="27" ry="19"/>
      <ellipse class="m-red" cx="82" cy="81" rx="10" ry="7.5"/>
      <path class="m-line m-mouth" d="M74 98q8 7 16 0"/>
      <path class="m-line" d="M50 90 34 86M50 97l-16 3"/>
      <circle class="m-eye" cx="56" cy="62" r="4.5"/><path class="m-line m-smile" d="M49 64q7-9 14 0"/>
      <path class="m-skin" d="M30 118c-10 2-16 12-12 20 5 7 17 4 21-4Z"/>
      <g class="m-glass">
        <path class="m-handle" d="m125 80 17 30"/>
        <circle class="m-lens" cx="112" cy="58" r="25"/>
        <circle class="m-eye" cx="110" cy="60" r="10"/><circle class="m-paper" cx="114" cy="56" r="3.2"/>
        <path class="m-line m-smile" d="M97 64q14-17 28 0"/>
        <path class="m-skin" d="M131 104c8-5 19-1 20 8 0 9-13 14-21 8Z"/>
      </g>
    </g></svg>`;
  function mascot(el) {
    el.classList.add('mole');
    el.innerHTML = MOLE;
    let timer;
    return mood => { // 'happy' 또는 'oops'
      clearTimeout(timer);
      el.classList.remove('happy', 'oops');
      void el.getBoundingClientRect(); // 같은 동작을 이어서 해도 처음부터 다시 움직이게 한다
      el.classList.add(mood);
      timer = setTimeout(() => el.classList.remove(mood), 1300);
    };
  }

  /* ---------- 그림 비교판 ----------
     두 그림을 같은 위치와 배율로 보여 주고, 누른 자리를 onHit(순번) 또는 onMiss()로 알린다.
     use에 없는 차이는 B 그림 위에 원본 조각을 덮어 없앤다. */
  let serial = 0;
  class Board {
    constructor(el, {pic, use, urls, zoom = false, onHit, onMiss, onAgain = () => {}, onView = () => {}}) {
      Object.assign(this, {el, use, canZoom: zoom, onHit, onMiss, onAgain, onView, z: 1, x: 0, y: 0, pts: new Map(), moved: false, cur: null, open: true, found: [], missAt: -1e9});
      const [W, H] = sizeOf(pic);
      Object.assign(this, {W, H});
      el.style.setProperty('--ar', W / H);
      this.spots = PICS[pic].spots;
      this.last = {found: [], left: [], hint: null};
      const key = 'sp' + (++serial);
      const cover = this.spots.map((d, i) => use.includes(i) ? '' : `<circle cx="${d.x}" cy="${d.y}" r="${d.c || Math.round(d.r * 1.5)}" fill="url(#${key}g)"/>`).join('');
      const patch = cover && `<defs><radialGradient id="${key}g"><stop offset=".84" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
        <mask id="${key}m" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">${cover}</mask></defs>
        <image href="${urls[0]}" width="${W}" height="${H}" mask="url(#${key}m)"/>`;
      const pane = (name, fig, url, extra) => `<div class="fig"><div class="frame"><svg class="scene" viewBox="0 0 ${W} ${H}" tabindex="0" role="application"
        aria-label="${name} 그림. ${PICS[pic].alt}. 방향키로 자리를 옮기고 엔터로 고릅니다."><image href="${url}" width="${W}" height="${H}"/>${extra}<g class="marks"></g><g class="temp"></g></svg></div><p class="cap" aria-hidden="true">FIG. ${fig}</p></div>`;
      el.innerHTML = `<div class="pair">${pane('왼쪽 또는 위', 'A', urls[0], '')}${pane('오른쪽 또는 아래', 'B', urls[1], patch)}</div>`;
      this.svgs = [...el.querySelectorAll('.scene')];
      this.ro = new ResizeObserver(() => this.view());
      for (const svg of this.svgs) {
        this.ro.observe(svg);
        svg.addEventListener('pointerdown', e => this.down(e, svg));
        svg.addEventListener('pointermove', e => this.move(e, svg));
        svg.addEventListener('pointerup', e => this.up(e, svg));
        svg.addEventListener('pointercancel', e => { this.moved = true; this.drop(e); });
        svg.addEventListener('keydown', e => this.key(e, svg));
        svg.addEventListener('blur', () => { this.cur = null; this.paint(); });
        if (zoom) svg.addEventListener('wheel', e => {
          if (!this.open && !e.ctrlKey) return; // 판이 끝난 뒤에는 휠을 페이지 스크롤에 돌려준다
          e.preventDefault();
          const p = this.at(e, svg);
          this.zoomTo(this.z * Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0018)), p.x, p.y);
        }, {passive: false});
      }
      this.view();
    }
    destroy() { this.ro.disconnect(); this.el.innerHTML = ''; }
    at(e, svg) {
      const r = svg.getBoundingClientRect();
      return {x: this.x + (e.clientX - r.left) / r.width * this.W / this.z, y: this.y + (e.clientY - r.top) / r.height * this.H / this.z};
    }
    unit() { return this.W / this.z / (this.svgs[0].getBoundingClientRect().width || this.W); } // 화면 1px에 해당하는 그림 단위
    view() {
      const {W, H} = this, w = W / this.z, h = H / this.z, u = this.unit();
      this.x = Math.min(W - w, Math.max(0, this.x));
      this.y = Math.min(H - h, Math.max(0, this.y));
      for (const svg of this.svgs) {
        svg.setAttribute('viewBox', `${this.x} ${this.y} ${w} ${h}`);
        svg.style.setProperty('--u', u);
      }
      this.el.classList.toggle('zoomed', this.z > 1);
      this.onView(this.z);
    }
    zoomTo(z, px = this.x + this.W / this.z / 2, py = this.y + this.H / this.z / 2) {
      z = Math.min(4, Math.max(1, z));
      if (z < 1.02) z = 1;
      const k = this.z / z;
      this.x = px - (px - this.x) * k;
      this.y = py - (py - this.y) * k;
      this.z = z;
      this.view();
    }
    down(e, svg) {
      if (e.button) return;
      if (!this.pts.size) this.moved = false;
      this.pts.set(e.pointerId, {x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY});
      if (this.pts.size > 1) this.moved = true; // 두 손가락 동작은 오답으로 세지 않는다
      svg.setPointerCapture(e.pointerId);
    }
    move(e, svg) {
      const p = this.pts.get(e.pointerId);
      if (!p) return;
      if (!this.moved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 8) return; // 살짝 흔들린 탭은 탭으로 본다
      this.moved = true;
      const before = [...this.pts.values()].map(q => ({x: q.x, y: q.y}));
      const dx = e.clientX - p.x, dy = e.clientY - p.y, u = this.unit();
      p.x = e.clientX; p.y = e.clientY;
      if (!this.canZoom) return;
      if (before.length === 2) {
        const now = [...this.pts.values()], gap = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y);
        const mid = this.at({clientX: (now[0].x + now[1].x) / 2, clientY: (now[0].y + now[1].y) / 2}, svg);
        this.x -= dx * u / 2; this.y -= dy * u / 2;
        this.zoomTo(this.z * gap(now) / Math.max(1, gap(before)), mid.x, mid.y);
      } else if (this.z > 1) {
        this.x -= dx * u; this.y -= dy * u;
        this.view();
      }
    }
    drop(e) { this.pts.delete(e.pointerId); }
    up(e, svg) {
      if (!this.pts.has(e.pointerId)) return;
      const tap = !this.moved && this.pts.size === 1;
      this.drop(e);
      if (tap) { const p = this.at(e, svg); this.pick(p.x, p.y, svg); }
    }
    key(e, svg) {
      const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key];
      if (!this.open || (!d && e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      const {W, H} = this, w = W / this.z, h = H / this.z;
      if (!this.cur) this.cur = {x: this.x + w / 2, y: this.y + h / 2};
      else if (d) {
        const c = this.cur, step = 24 / this.z;
        c.x = Math.min(W, Math.max(0, c.x + d[0] * step));
        c.y = Math.min(H, Math.max(0, c.y + d[1] * step));
        if (c.x < this.x || c.x > this.x + w) this.x = c.x - w / 2;
        if (c.y < this.y || c.y > this.y + h) this.y = c.y - h / 2;
        this.view();
      } else { this.pick(this.cur.x, this.cur.y, svg); return; }
      this.paint();
    }
    pick(x, y, svg) {
      if (!this.open) return;
      const min = 22 * this.unit(); // 작은 화면에서도 손가락으로 누를 수 있는 최소 반경
      const near = this.use.flatMap(i => [[this.spots[i].x, this.spots[i].y, this.spots[i].r], ...(this.spots[i].more || [])].map(([a, b, r]) => ({i, d: Math.hypot(a - x, b - y), r: Math.max(r, min)}))) // more: 연줄처럼 길게 이어진 차이의 추가 자리
        .filter(o => o.d <= o.r).sort((a, b) => a.d - b.d);
      const hit = near.find(o => !this.last.found.includes(o.i));
      if (hit) return this.onHit(hit.i);
      if (near.length) return this.onAgain();
      const now = performance.now();
      if (now - this.missAt < 350) return; // 빠르게 두 번 눌린 오답은 한 번으로 센다
      this.missAt = now;
      const k = 9 * this.unit(), d = `M${x - k} ${y - k}L${x + k} ${y + k}M${x + k} ${y - k}L${x - k} ${y + k}`;
      svg.querySelector('.temp').innerHTML = `<path class="miss back" d="${d}"/><path class="miss" d="${d}"/>`;
      this.onMiss();
    }
    /* found: 찾은 순번, left: 정답으로 보여 줄 남은 순번, hint: 힌트로 켤 순번, fresh: 방금 찾은 순번 */
    draw(state) { this.last = {found: [], left: [], hint: null, ...state}; this.paint(state.fresh); }
    paint(fresh = -1) {
      const {found, left, hint} = this.last;
      const ring = (i, cls) => {
        const {x, y, r} = this.spots[i], a = `cx="${x}" cy="${y}" r="${r}" pathLength="1" transform="rotate(-100 ${x} ${y})"`;
        return `<circle class="halo ${cls}" ${a}/><circle class="ring ${cls}" ${a}/>`;
      };
      let h = found.map(i => ring(i, i === fresh ? 'new' : '')).join('') + left.map(i => ring(i, 'left')).join('');
      if (hint !== null) { const d = this.spots[hint], a = `cx="${d.x}" cy="${d.y}" r="${d.r * 1.5}"`; h += `<circle class="halo dark" ${a}/><circle class="hint" ${a}/>`; }
      if (this.cur) { const a = `cx="${this.cur.x}" cy="${this.cur.y}" r="${14 / this.z}"`; h += `<circle class="halo" ${a}/><circle class="cursor" ${a}/>`; }
      for (const svg of this.svgs) svg.querySelector('.marks').innerHTML = h;
    }
  }

  /* ---------- 그림 이야기 카드 ---------- */
  function story(pic, tag = 'h3') {
    const p = PICS[pic], s = p.source, [w, h] = sizeOf(pic);
    const rows = [['작가', s.artist], ['연도', s.year], ['소장처', s.museum], ['이용 조건', s.license],
      ['출처', s.links.map(l => `<a href="${l.url}" target="_blank" rel="noopener">${l.name}<span class="sr"> (새 창)</span></a>`).join(', ')]].filter(r => r[1]);
    return `<article class="story" id="pic-${pic}">
      <figure><div class="frame"><img src="${srcOf(pic, 'a')}" alt="${p.alt}" width="${w}" height="${h}" style="aspect-ratio: ${w} / ${h}" loading="lazy" decoding="async"></div>
        <figcaption>우리 그림 〈${p.title}〉, ${p.style}</figcaption></figure>
      <div class="story-text"><p class="kind">${{base: '이 그림의 원작', own: '직접 만든 그림'}[s.relation] || '창작 그림, 함께 보는 작품'}</p>
        <${tag}>${s.work}</${tag}>${s.set ? `<p class="set">${s.set}</p>` : ''}
        <p class="tale">${p.story}</p>
        <dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div></article>`;
  }
  // 이야기 카드의 그림도 .webp를 못 읽으면 .png로 한 번 바꾼다
  document.addEventListener('error', e => {
    const im = e.target;
    if (im.localName === 'img' && /\.webp$/.test(im.getAttribute('src') || '')) im.src = im.getAttribute('src').replace(/\.webp$/, '.png');
  }, true);

  return {load, srcOf, mascot, Board, story};
})();
