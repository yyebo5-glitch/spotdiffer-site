/* 저장과 승급 규칙. 화면(DOM)을 쓰지 않으므로 scripts/test-spotdiffer.mjs가 그대로 불러 시험한다. */
window.Core = (() => {
  'use strict';
  const {LEVELS, STAGES} = window.SPOT_DATA;
  const KEY = 'spotdiffer.v3';
  const FAST = 10000; // 이 시간(ms) 안에 깨면 바로 승급

  /* count   : 도움 없이 깬 횟수(누적)
     passed  : 승급 조건을 채운 난이도
     cleared : 깬 스테이지 id
     seen    : 정답을 하나라도 알게 된 스테이지 id. 외워서 10초 안에 깨는 것을 막는 데 쓴다
     layout  : 고른 그림 배치. 'row' 좌우, 'col' 위아래, null은 화면에 맞춤 */
  const blank = () => ({count: {easy: 0, hard: 0, vhard: 0}, passed: {easy: false, hard: false, vhard: false}, cleared: [], seen: [], layout: null});

  let store = blank();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && typeof raw === 'object') {
      const ids = a => Array.isArray(a) ? STAGES.map(s => s.id).filter(id => a.includes(id)) : [];
      for (const k of Object.keys(store.count)) {
        const n = raw.count && raw.count[k];
        store.count[k] = Number.isInteger(n) && n > 0 ? n : 0;
        store.passed[k] = !!(raw.passed && raw.passed[k] === true);
      }
      store.cleared = ids(raw.cleared);
      store.seen = ids(raw.seen);
      if (raw.layout === 'row' || raw.layout === 'col') store.layout = raw.layout;
    }
  } catch (e) { store = blank(); /* 저장소를 못 쓰면 이번 방문 동안만 기억한다 */ }

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* 위와 같음 */ } };
  const inLevel = level => STAGES.filter(s => s.level === level);
  const byId = id => STAGES.find(s => s.id === id) || null;
  const wowOpen = () => store.passed.vhard;
  const markSeen = id => { if (!store.seen.includes(id)) store.seen.push(id); };

  /* 다음에 할 판: 지금 판 다음부터 안 깬 것을 찾고, 다 깼으면 순서대로 돈다 */
  function next(level, afterId) {
    const list = inLevel(level), at = list.findIndex(s => s.id === afterId);
    const turn = list.slice(at + 1).concat(list.slice(0, at + 1));
    return turn.find(s => s.id !== afterId && !store.cleared.includes(s.id)) || turn[0];
  }

  /* 정답이 다 드러난 판의 결과를 기록한다.
     help: 힌트를 썼는가. 오답으로 목숨이 준 것은 도움이 아니다.
     fresh: 정답을 하나도 모른 채 시작한 판인가. 아니면 10초 승급은 인정하지 않는다. */
  function finish(id, {win, help, ms, fresh}) {
    const s = byId(id), L = LEVELS[s.level];
    const out = {counted: false, fast: false, promoted: null, repeat: store.cleared.includes(id), newRound: false};
    if (win && !out.repeat) {
      out.fast = ms <= FAST && fresh;
      if (L.next) {
        if (!help) { store.count[s.level]++; out.counted = true; }
        if (!store.passed[s.level] && (out.fast || store.count[s.level] >= L.need)) {
          store.passed[s.level] = true;
          out.promoted = L.next;
        }
      }
      store.cleared.push(id);
      // 한 난이도를 다 깼는데 승급 횟수가 모자라면 막다른 길이 되므로, 횟수는 두고 깬 목록만 비워 새 회차를 연다
      if (L.next && !store.passed[s.level] && inLevel(s.level).every(x => store.cleared.includes(x.id))) {
        store.cleared = store.cleared.filter(x => byId(x).level !== s.level);
        out.newRound = true;
      }
    }
    markSeen(id);
    save();
    return out;
  }

  /* 시간 경고: 제한 시간의 30, 50, 70%가 지났을 때 한 번씩. done은 이미 보여 준 단계.
     한꺼번에 여러 단계를 지났으면 가장 높은 것만 돌려주고, 새 단계가 없으면 0이다. */
  const WARNS = [30, 50, 70];
  const warnFor = (ms, seconds, done) => WARNS.filter(w => w > done && ms >= seconds * 10 * w).pop() || 0;

  const isFresh = id => !store.seen.includes(id);
  function reveal(id) { if (isFresh(id)) { markSeen(id); save(); } }
  function setLayout(v) { store.layout = v; save(); }
  function reset() { const layout = store.layout; store = blank(); store.layout = layout; save(); }

  return {LEVELS, STAGES, KEY, FAST, WARNS, warnFor, inLevel, byId, next, finish, isFresh, reveal, setLayout, reset, wowOpen,
    get store() { return store; }};
})();
