/* 게임 화면. 주소: play.html?level=easy 또는 play.html?id=e-01 */
(() => {
  'use strict';
  const {LEVELS} = Core, {PICS} = window.SPOT_DATA;
  const LIVES = 3;
  const $ = id => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const q = new URLSearchParams(location.search);
  const level = Object.hasOwn(LEVELS, q.get('level') || '') ? q.get('level') : 'easy';
  const stage = Core.byId(q.get('id')) || Core.next(level);
  const L = LEVELS[stage.level];
  const link = s => `play.html?id=${s.id}`;

  /* 숨은 난이도는 주소를 직접 넣어도 열리지 않는다 */
  if (stage.level === 'wow' && !Core.wowOpen()) {
    $('title').textContent = '???';
    $('game').innerHTML = `<div class="shut-room"><div id="shutMole"></div><h2>아직 닫힌 방이에요</h2><p>${LEVELS.vhard.name}을 넘으면 문이 열려요.</p><a class="btn main" href="play.html?level=vhard">${LEVELS.vhard.name} 하러 가기</a></div>`;
    UI.mascot($('shutMole'));
    return;
  }

  // 새로고침해도 같은 판이 나오도록 주소를 고정한다. file://에서 막는 브라우저가 있어도 게임은 계속된다
  try { history.replaceState(null, '', link(stage)); } catch (e) { /* 주소만 그대로 남는다 */ }
  document.title = `${stage.title} | Spotdiffer`;
  $('lv').textContent = `${L.name}, 차이 ${L.spots}곳`;
  $('title').textContent = stage.title;
  const mood = UI.mascot($('mole'));
  const say = t => { $('say').textContent = t; };

  /* ---------- 한 판의 상태 ---------- */
  let g, urls, board, last = 0, timers = [];
  const later = (f, t) => { timers.push(setTimeout(f, t)); };
  const total = stage.parts.reduce((n, p) => n + p.use.length, 0);
  const foundCount = () => g.found.reduce((n, f) => n + f.length, 0);
  const leftIn = k => stage.parts[k].use.filter(i => !g.found[k].includes(i));

  function start() {
    timers.forEach(clearTimeout);
    timers = [];
    g = {ms: 0, lives: LIVES, hintLeft: 1, hint: null, help: false, found: stage.parts.map(() => []), part: 0, over: null, shown: false, warned: 0, fresh: Core.isFresh(stage.id)};
    last = performance.now();
    hideWarn();
    $('room').classList.remove('quake');
    document.body.classList.add('live');
    $('result').hidden = true;
    $('result').innerHTML = '';
    resetAnswer();
    mount(0);
    say(stage.parts.length > 1 ? `그림 두 쌍에 ${total}곳이 숨어 있어요.` : `다른 곳 ${total}군데를 찾아보세요.`);
  }

  function mount(k) {
    g.part = k;
    if (board) board.destroy();
    board = new UI.Board($('board'), {pic: stage.parts[k].pic, use: stage.parts[k].use, urls: urls[k], zoom: true,
      onHit: hit, onMiss: miss, onAgain: () => say('거긴 이미 찾았어요.'),
      onView: z => { $('zval').textContent = Math.round(z * 100) + '%'; $('zout').disabled = z <= 1; $('zin').disabled = z >= 4; }});
    board.open = !g.over;
    draw();
  }

  function draw(fresh) {
    const k = g.part;
    board.draw({found: g.found[k], left: g.shown ? leftIn(k) : [], hint: g.hint && g.hint.part === k ? g.hint.i : null, fresh});
    $('lives').innerHTML = Array.from({length: LIVES}, (_, i) => `<svg class="${i < g.lives ? '' : 'gone'}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.500C5 15.500 3 12.300 3 8.800 3 6.100 5 4.200 7.400 4.200c1.900 0 3.500 1 4.600 2.800 1.100-1.800 2.700-2.800 4.600-2.800C19 4.200 21 6.100 21 8.800c0 3.500-2 6.700-9 11.700Z"/></svg>`).join('');
    $('lives').setAttribute('aria-label', `목숨 ${g.lives}개 남음`);
    const n = foundCount();
    $('dots').innerHTML = `<span class="dots" aria-hidden="true">${Array.from({length: total}, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span><b class="num"><span class="sr">찾은 곳 </span>${n}/${total}</b>`;
    $('tabs').innerHTML = stage.parts.length < 2 ? '' : stage.parts.map((p, i) => `<button type="button" data-k="${i}" aria-pressed="${i === k}">그림 ${i + 1} <span class="num">${g.found[i].length}/${p.use.length}</span></button>`).join('');
    $('hint').textContent = g.hintLeft ? '힌트 1번' : '힌트 다 씀';
    $('hint').disabled = !!g.over || !g.hintLeft;
    $('answer').disabled = !!g.over;
    $('again').disabled = false;
    clock();
  }
  function clock() {
    const s = Math.max(0, Math.ceil(L.time - g.ms / 1000));
    $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    $('clock').classList.toggle('low', s <= 10);
  }

  /* 시간은 화면이 보이는 동안만 흐른다 */
  function tick() {
    const now = performance.now(), gap = now - last;
    last = now;
    if (!g || g.over || document.hidden) return;
    g.ms += gap;
    clock();
    if (g.ms >= L.time * 1000) return end('time');
    const w = Core.warnFor(g.ms, L.time, g.warned);
    if (w) { g.warned = w; showWarn(w); }
  }

  /* ---------- 시간 경고: 30, 50, 70%가 지나면 큐레이터가 화면에 겹쳐 나타난다 ----------
     시간은 계속 흐르고, 덧그림은 누르기를 통과시키므로 게임은 멈추지 않는다. */
  const WARN = {30: '벌써 30%나 지났어요. 제대로 보고 있는 거 맞죠?', 50: '절반이나 지났잖아요! 저 진짜 삐질 거예요.', 70: '시간이 얼마 없어요! 빨리요, 빨리!'};
  const warnSrc = w => `images/warn${w}.webp`;
  let warnTimers = [];
  function hideWarn() {
    warnTimers.forEach(clearTimeout);
    warnTimers = [];
    $('warn').hidden = true;
    $('warn').innerHTML = '';
    $('warnLive').textContent = '';
  }
  function showWarn(w) {
    hideWarn();
    const box = $('warn');
    box.className = `warn w${w}`;
    box.innerHTML = `<p class="warn-say"><b class="num">${w}%</b>${WARN[w]}</p><div class="warn-fig"><div class="warn-crop"><img src="${warnSrc(w)}" alt="" width="864" height="1152"></div></div>`;
    box.hidden = false;
    $('warnLive').textContent = WARN[w];
    warnTimers = [setTimeout(() => box.classList.add('bye'), 3600), setTimeout(hideWarn, 4100)];
  }
  setInterval(tick, 200);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && g && !g.over) g.ms += performance.now() - last; // 가려지기 직전까지의 시간
    last = performance.now();
  });

  /* ---------- 누르기 ---------- */
  function hit(i) {
    tick();
    if (g.over) return;
    const k = g.part;
    g.found[k].push(i);
    Core.reveal(stage.id); // 이제 자리를 하나 알았으니, 다시 시작한 판에는 10초 승급이 없다
    if (g.hint && g.hint.part === k && g.hint.i === i) g.hint = null;
    mood('happy');
    say(`찾았어요! ${PICS[stage.parts[k].pic].spots[i].n}.`);
    draw(i);
    if (foundCount() === total) return end('win');
    if (!leftIn(k).length) {
      const other = stage.parts.findIndex((_, n) => leftIn(n).length);
      later(() => { if (!g.over && g.part === k) { mount(other); say(`그림 ${k + 1}은 다 찾았어요. 그림 ${other + 1}에서 이어 찾으세요.`); } }, 800);
    }
  }
  function miss() {
    tick();
    if (g.over) return;
    g.lives--;
    if (navigator.vibrate) navigator.vibrate(60);
    mood('oops');
    if (!g.lives) return end('lives');
    say(`거긴 두 그림이 같아요. 목숨이 ${g.lives}개 남았어요.`);
    draw();
  }

  $('hint').onclick = () => {
    tick();
    if (g.over || !g.hintLeft) return;
    const k = leftIn(g.part).length ? g.part : stage.parts.findIndex((_, n) => leftIn(n).length);
    g.hintLeft = 0;
    g.help = true;
    g.hint = {part: k, i: leftIn(k)[0]};
    if (k !== g.part) mount(k);
    board.zoomTo(1);
    say('흰 동그라미 안을 살펴보세요.');
    draw();
  };
  /* 정답 보기는 판을 끝내므로 한 번 더 눌러야 한다 */
  let sure = 0;
  function resetAnswer() { clearTimeout(sure); sure = 0; $('answer').textContent = '정답 보기'; }
  $('answer').onclick = () => {
    if (g.over) return;
    if (!sure) {
      $('answer').textContent = '한 번 더 누르면 공개';
      sure = setTimeout(resetAnswer, 3000);
      return;
    }
    tick();
    if (!g.over) end('answer');
  };
  $('again').onclick = () => { start(); scrollTo({top: 0}); };
  $('tabs').onclick = e => { const b = e.target.closest('button'); if (b && Number(b.dataset.k) !== g.part) mount(Number(b.dataset.k)); };
  $('zin').onclick = () => { if (board) board.zoomTo(board.z * 1.5); };
  $('zout').onclick = () => { if (board) board.zoomTo(board.z / 1.5); };

  /* ---------- 판이 끝났을 때 ---------- */
  function end(kind) {
    g.over = kind;
    g.hint = null;
    hideWarn();
    g.shown = kind !== 'lives'; // 목숨이 끝난 판은 다시 도전할 수 있게 정답을 바로 펼치지 않는다
    board.open = false;
    document.body.classList.remove('live');
    resetAnswer();
    if (g.shown && !leftIn(g.part).length && foundCount() < total) mount(stage.parts.findIndex((_, n) => leftIn(n).length));
    board.zoomTo(1);
    draw(kind === 'win' ? g.found[g.part].at(-1) : undefined);
    const log = g.shown ? Core.finish(stage.id, {win: kind === 'win', help: g.help, ms: g.ms, fresh: g.fresh}) : null;
    say({win: '모두 찾았어요!', time: '시간이 끝났어요. 남은 정답을 흰 점선으로 보여 드릴게요.', answer: '남은 정답을 흰 점선으로 펼쳤어요.', lives: '목숨을 다 썼어요.'}[kind]);
    showResult(kind, log);
    if (log && log.promoted === 'wow') later(unlock, 1100);
    else moveDown(kind === 'time' || kind === 'answer' ? 3500 : 1200); // 정답을 볼 시간을 준 뒤 이야기로 넘어간다
  }

  function moveDown(wait) {
    let stay = false;
    const stop = () => { stay = true; };
    // 판을 끝낸 그 키 입력은 세지 않도록 한 박자 늦게 듣기 시작한다
    later(() => ['pointerdown', 'wheel', 'keydown'].forEach(t => addEventListener(t, stop, {once: true, passive: true})), 0);
    later(() => {
      if (stay || $('result').hidden) return; // 그사이 직접 움직였으면 그대로 둔다
      $('result').querySelector('h2').focus({preventScroll: true});
      $('result').scrollIntoView({behavior: calm ? 'auto' : 'smooth', block: 'start'});
    }, wait);
  }

  function progress(kind, log) {
    if (kind !== 'win') return '';
    const {count, passed} = Core.store, c = count[stage.level], next = L.next && LEVELS[L.next].name;
    if (log.promoted === 'wow') return `<p class="up won">${log.fast ? '10초 안에 깼어요.' : `도움 없이 ${c}번 깼어요.`} 숨은 방이 열렸습니다.</p>`;
    if (log.promoted) return `<p class="up won">${log.fast ? '10초 안에 깨서' : `도움 없이 ${c}번 깨서`} ${next} 단계로 승급했어요.</p>`;
    if (stage.level === 'wow') return '<p class="up won">가장 깊은 방까지 깼어요.</p>';
    if (passed[stage.level]) return `<p class="up">이 난이도는 이미 승급했어요.</p>`;
    const why = log.repeat ? '이미 깬 그림이라 승급 횟수에는 들어가지 않아요. ' : !log.counted ? '힌트를 써서 승급 횟수에는 들어가지 않아요. ' : '';
    const round = log.newRound ? ' 이 난이도의 그림을 다 돌아서 새 회차를 열었어요. 깬 그림도 다시 횟수에 들어갑니다.' : '';
    return `<p class="up">${why}승급까지 도움 없이 ${c}/${L.need}번.${round}</p>`;
  }

  function showResult(kind, log) {
    const to = kind === 'win' && log.promoted ? log.promoted : stage.level;
    const next = Core.next(to, stage.id);
    const sec = Math.max(1, Math.round(g.ms / 1000));
    const head = {win: '모두 찾았어요', time: '시간이 다 됐어요', answer: '정답을 펼쳤어요', lives: '목숨을 다 썼어요'}[kind];
    const sum = kind === 'win' ? `${sec}초 걸렸어요. ${g.help ? '힌트를 한 번 쓰고' : '힌트 없이'} 목숨 ${g.lives}개를 남겼어요.` : `${total}곳 가운데 ${foundCount()}곳을 찾았어요.`;
    const nextBtn = main => `<a class="btn ${main ? 'main' : ''}" href="${link(next)}">${to !== stage.level ? `${LEVELS[to].name} 들어가기` : '다음 그림'}</a>`;
    const retry = main => `<button class="btn ${main ? 'main' : ''}" type="button" data-do="again">다시 하기</button>`;
    const acts = kind === 'win' ? nextBtn(true) + retry(false)
      : kind === 'lives' ? retry(true) + '<button class="btn" type="button" data-do="reveal">정답 보기</button>' + nextBtn(false)
      : nextBtn(true) + retry(false);
    $('result').innerHTML = `<div class="end"><div><h2 tabindex="-1">${head}</h2><p class="sum">${sum}</p>${progress(kind, log)}</div><div class="acts">${acts}</div></div>
      <h2 class="sr">이 그림 이야기</h2>${stage.parts.map(p => UI.story(p.pic)).join('')}
      <aside class="ad" aria-label="광고" hidden></aside>`;
    $('result').hidden = false;
  }
  $('result').onclick = e => {
    const b = e.target.closest('[data-do]');
    if (!b) return;
    if (b.dataset.do === 'again') return $('again').onclick();
    Core.reveal(stage.id);
    g.shown = true;
    b.remove();
    if (!leftIn(g.part).length) mount(stage.parts.findIndex((_, n) => leftIn(n).length));
    else draw();
    say('남은 정답을 흰 점선으로 펼쳤어요.');
    scrollTo({top: 0, behavior: calm ? 'auto' : 'smooth'});
  };

  /* ---------- 숨은 난이도가 열리는 순간 ---------- */
  function unlock() {
    const box = $('unlock'), W = LEVELS.wow;
    $('room').classList.add('quake'); // 화면 전체가 살짝 흔들린 다음 카드가 뒤집힌다
    if (navigator.vibrate) navigator.vibrate([60, 60, 60]);
    later(() => {
      $('room').classList.remove('quake');
      const d = new Date();
      box.innerHTML = `<div class="flip" aria-hidden="true"><div><div class="face front">???</div><div class="face back"><img src="${UI.srcOf(7, 'a')}" alt=""></div></div></div>
        <div class="after"><h2 id="unlockTitle">와 모르겠다</h2><p>숨은 방이 열렸습니다. 차이 ${W.spots}곳, ${W.time}초.<br><span class="num">${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.</span> Spotdiffer</p>
        <div class="acts"><a class="btn main" href="${link(Core.next('wow'))}">들어가기</a><button class="btn" type="button">나중에</button></div></div>`;
      box.querySelector('button').onclick = () => box.close();
      box.showModal();
      box.classList.add('quake');
    }, calm ? 0 : 700);
  }

  /* ---------- 배치: 휴대폰은 위아래, 컴퓨터는 좌우가 기본 ---------- */
  const turned = matchMedia('(orientation: landscape) and (max-height: 520px)');
  const tall = matchMedia('(orientation: portrait) and (max-width: 820px)');
  const layoutNow = () => turned.matches ? 'row' : Core.store.layout || (tall.matches ? 'col' : 'row');
  function layout() {
    const v = layoutNow(), row = v === 'row';
    document.body.dataset.layout = v;
    $('layout').innerHTML = row
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3.500h16v7H4zM4 13.500h16v7H4z"/></svg>위아래로'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.500 4h7v16h-7zM13.500 4h7v16h-7z"/></svg>좌우로';
  }
  $('layout').onclick = () => { Core.setLayout(layoutNow() === 'row' ? 'col' : 'row'); layout(); };
  turned.addEventListener('change', layout);
  tall.addEventListener('change', layout);
  layout();

  /* 그림을 모두 읽은 뒤에 시간을 재기 시작한다 */
  Promise.all(stage.parts.map(p => Promise.all([UI.srcOf(p.pic, 'a'), UI.srcOf(p.pic, 'b')].map(UI.load))))
    .then(r => {
      urls = r;
      start();
      Core.WARNS.forEach(w => UI.load(warnSrc(w)).catch(() => {})); // 경고 그림은 게임이 뜬 뒤 미리 읽어 둔다. 못 읽어도 말풍선은 나온다
    })
    .catch(() => say('그림을 불러오지 못했어요. 새로고침해 주세요.'));
})();
