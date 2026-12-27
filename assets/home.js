/* 첫 화면: 미니 퍼즐, 난이도 레버, 숨은 방, 이번 주 그림 */
(() => {
  'use strict';
  const {LEVELS} = Core, {MINI, PICS} = window.SPOT_DATA;
  const $ = id => document.getElementById(id);

  addEventListener('pageshow', e => { if (e.persisted) location.reload(); }); // 뒤로 가기로 돌아오면 새 기록을 반영한다

  /* ---------- 난이도 레버 ----------
     손잡이 위치는 --p(0~1)로만 정하고 모양은 style.css가 맡는다. 레일은 판 너비의 16%에서 84%까지다. */
  const STOPS = ['easy', 'hard', 'vhard'];
  const lever = $('lever'), labels = [...lever.querySelectorAll('.stop')];
  let at = 1, drag = null;

  const note = k => {
    const {count, passed} = Core.store, L = LEVELS[k];
    if (passed[k]) return k === 'vhard' ? '승급 완료. 숨은 방이 열렸어요.' : `승급 완료. ${LEVELS[L.next].name}에 도전해 보세요.`;
    return count[k] ? `도움 없이 ${count[k]}번 깸. ${Math.max(1, L.need - count[k])}번 더 깨면 승급` : `도움 없이 ${L.need}번 깨면 승급`;
  };
  function mark(i) { // 불이 들어오는 칸과 아래 안내를 바꾼다
    if (i !== at && navigator.vibrate) navigator.vibrate(12); // 휴대폰에서 칸에 걸리는 느낌
    at = i;
    const k = STOPS[i], L = LEVELS[k];
    labels.forEach((el, n) => el.classList.toggle('on', n === i));
    lever.setAttribute('aria-valuenow', i + 1);
    lever.setAttribute('aria-valuetext', `${L.name}, 차이 ${L.spots}곳, ${L.time}초`);
    $('spec').textContent = `차이 ${L.spots}곳 · ${L.time}초`;
    $('note').textContent = note(k);
    $('enter').href = `play.html?level=${k}`;
    $('enter').textContent = `${L.name} 시작하기`;
  }
  const place = (p, tilt = 0) => { lever.style.setProperty('--p', p); lever.style.setProperty('--tilt', tilt + 'deg'); };
  const snap = i => { mark(i); place(i / 2); };
  const where = e => {
    const r = lever.getBoundingClientRect();
    return Math.min(1, Math.max(0, ((e.clientX - r.left) / r.width - .16) / .68));
  };

  lever.addEventListener('pointerdown', e => {
    if (e.button || drag) return;
    drag = {id: e.pointerId, x: e.clientX, last: e.clientX, off: at / 2 - where(e), moved: false};
    lever.setPointerCapture(e.pointerId);
  });
  lever.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x) < 5) return;
    drag.moved = true;
    lever.classList.add('drag');
    const p = Math.min(1, Math.max(0, where(e) + drag.off));
    place(p, Math.max(-7, Math.min(7, (e.clientX - drag.last) * .8))); // 끄는 쪽으로 살짝 기운다
    drag.last = e.clientX;
    const i = Math.round(p * 2);
    if (i !== at) mark(i);
  });
  const release = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const tapped = !drag.moved && e.type === 'pointerup';
    drag = null;
    lever.classList.remove('drag');
    snap(tapped ? Math.round(where(e) * 2) : at);
  };
  lever.addEventListener('pointerup', release);
  lever.addEventListener('pointercancel', release);
  lever.addEventListener('keydown', e => {
    if (e.key === 'Enter') { $('enter').click(); return; }
    const to = {ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: 2}[e.key];
    if (to === undefined) return;
    e.preventDefault();
    snap(Math.min(2, Math.max(0, to)));
  });
  snap(1);

  /* ---------- 숨은 방 ---------- */
  const W = LEVELS.wow, thumb = `<img src="${UI.srcOf(7, 'a')}" alt="" width="1024" height="1024" loading="lazy" decoding="async">`;
  $('secret').innerHTML = Core.wowOpen()
    ? `<a class="secret open" href="play.html?level=wow">${thumb}<span><b>${W.name}</b><span>숨은 방 · 차이 ${W.spots}곳 · ${W.time}초</span></span><i aria-hidden="true">\u2192</i></a>`
    : `<div class="secret">${thumb}<span><b aria-label="숨은 난이도">???</b><span>아직 닫힌 방. ${LEVELS.vhard.name}을 넘으면 열려요.</span></span></div>`;

  /* ---------- 미니 퍼즐 ---------- */
  const mood = UI.mascot($('mole'));
  const say = t => { $('say').textContent = t; };
  const glow = () => { // 레버 테두리가 두 번 반짝인다
    lever.classList.remove('glow');
    void lever.offsetWidth;
    lever.classList.add('glow');
  };
  const found = [];
  const urls = [UI.srcOf(MINI.pic, 'a'), UI.srcOf(MINI.pic, 'b')];
  Promise.all(urls.map(UI.load)).then(ready => {
    const board = new UI.Board($('mini'), {pic: MINI.pic, use: MINI.use, urls: ready,
      onHit(i) {
        found.push(i);
        board.draw({found, fresh: i});
        [...$('count').children].forEach((dot, k) => dot.classList.toggle('on', k < found.length));
        mood('happy');
        const left = MINI.use.length - found.length;
        if (left) return say(`찾았어요! ${PICS[MINI.pic].spots[i].n}. ${left}곳 남았어요.`);
        board.open = false;
        say('눈썰미 좋네요! 진짜 게임 해볼까요?');
        $('toLevels').hidden = false;
        glow();
      },
      onAgain() { say('거긴 이미 찾았어요.'); },
      onMiss() { mood('oops'); say('음, 거긴 두 그림이 같아요.'); }
    });
  }).catch(() => say('그림을 불러오지 못했어요. 새로고침해 주세요.'));
  $('toLevels').addEventListener('click', glow);

  /* ---------- 이번 주 그림: 월요일마다 다음 그림으로 ---------- */
  const DAY = 864e5, now = new Date();
  const week = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY + 3) / 7);
  const pics = Object.keys(PICS);
  $('weekly').innerHTML = UI.story(pics[week % pics.length]);
})();
