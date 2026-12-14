/* =========================================================
   오늘몸 v1 — core: 상수 · 유틸 · 사전 · 저장소 · 샘플
   ========================================================= */
window.HL = window.HL || {};
(function (HL) {
  'use strict';

  /* ---------------- 상수 ---------------- */
  HL.CAT = {
    exercise: { key: 'exercise', label: '운동',     short: '운동',     color: '#F4879F', tint: '#FDECF0', deep: '#B4436A' },
    symptom:  { key: 'symptom',  label: '증상·컨디션', short: '증상',  color: '#F09A5C', tint: '#FEF1E7', deep: '#A9531F' },
    food:     { key: 'food',     label: '식사·야식', short: '식사',     color: '#E8BE4E', tint: '#FDF6E2', deep: '#8A680C' },
    caffeine: { key: 'caffeine', label: '카페인',   short: '카페인',   color: '#9E8EE0', tint: '#F1EEFC', deep: '#5A4796' },
    med:      { key: 'med',      label: '약·영양제', short: '약',      color: '#4FC3A8', tint: '#E6F7F1', deep: '#147A65' },
    hospital: { key: 'hospital', label: '병원',     short: '병원',     color: '#6BA3E4', tint: '#EAF2FD', deep: '#2A63A6' },
    bp:       { key: 'bp',       label: '혈압',     short: '혈압',     color: '#E2675F', tint: '#FCE3E1', deep: '#A5372F' }
  };
  HL.ORDER = ['bp', 'symptom', 'med', 'hospital', 'food', 'caffeine', 'exercise'];
  // 달력 띠 우선순위 (혈압·증상·약(영양제)을 먼저)
  HL.BAND_ORDER = ['bp', 'symptom', 'med', 'hospital', 'food', 'caffeine', 'exercise'];
  HL.DOW = ['일', '월', '화', '수', '목', '금', '토'];
  HL.INTENSITY = ['약함', '보통', '심함'];
  HL.CAT_ICON = {
    exercise: 'M6 14l3-4 3 3 4-6', symptom: 'M12 5v9M8.5 8.5h7',
    food: 'M7 4v6a2 2 0 004 0V4M9 10v10', caffeine: 'M5 8h11v4a4 4 0 01-4 4H9a4 4 0 01-4-4V8zm11 1h2a2.5 2.5 0 010 5h-2',
    med: 'M7 12h10M12 7v10', hospital: 'M12 6v8M8 10h8'
  };

  /* ---------------- 유틸 ---------------- */
  const pad = n => String(n).padStart(2, '0');
  HL.pad = pad;
  HL.$ = (sel, root) => (root || document).querySelector(sel);
  HL.$$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  HL.toKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  HL.toDate = k => { const p = String(k).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  HL.addDays = (k, n) => { const d = HL.toDate(k); d.setDate(d.getDate() + n); return HL.toKey(d); };
  HL.md = k => { const d = HL.toDate(k); return (d.getMonth() + 1) + '/' + d.getDate(); };
  HL.mdTime = (k, t) => HL.md(k) + ' ' + (t || '');
  HL.diffDays = (a, b) => Math.round((HL.toDate(b) - HL.toDate(a)) / 86400000);
  HL.today = () => HL.toKey(new Date());
  HL.nowTime = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  HL.fmtLong = k => { const d = HL.toDate(k); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + HL.DOW[d.getDay()] + '요일'; };
  HL.dowShort = k => HL.DOW[HL.toDate(k).getDay()];
  HL.esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  HL.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  HL.uid = (() => { let n = 0; return p => (p || 'e') + Date.now().toString(36) + (++n).toString(36); })();

  HL.allDatesBetween = (a, b) => {
    const out = []; let k = a, g = 0;
    while (k <= b && g++ < 800) { out.push(k); k = HL.addDays(k, 1); }
    return out;
  };
  HL.monthDates = mk => {
    const y = +mk.split('-')[0], m = +mk.split('-')[1];
    const last = new Date(y, m, 0).getDate(), out = [];
    for (let i = 1; i <= last; i++) out.push(y + '-' + pad(m) + '-' + pad(i));
    return out;
  };
  HL.monthLabel = mk => { const p = mk.split('-'); return +p[0] + '년 ' + (+p[1]) + '월'; };

  /* ---------------- 사전 ---------------- */
  /* 한 줄 입력에서 알아듣는 말들. name은 저장될 정식 이름. */
  HL.DICT = [
    /* 운동 */
    { cat: 'exercise', words: ['산전필테', '산전 필테', '필테'], name: '산전필테', tags: ['운동', '근력'] },
    { cat: 'exercise', words: ['순환운동', '순환 운동', '순환'], name: '순환운동', tags: ['운동', '유산소'] },
    { cat: 'exercise', words: ['산책', '걷기', '걸었'], name: '산책', tags: ['운동', '야외'] },
    { cat: 'exercise', words: ['필라테스'], name: '필라테스', tags: ['운동', '근력'] },
    { cat: 'exercise', words: ['요가'], name: '요가', tags: ['운동'] },
    { cat: 'exercise', words: ['스트레칭', '스트레치'], name: '스트레칭', tags: ['운동'] },
    { cat: 'exercise', words: ['수영'], name: '수영', tags: ['운동', '유산소'] },

    /* 증상 · 컨디션 */
    { cat: 'symptom', words: ['눈 가려움', '눈가려움', '눈 간지', '눈이 간지', '눈 간지러', '눈시림', '눈 시림', '눈이 시', '눈 붓'], name: '눈 가려움', tags: ['눈가려움', '알레르기'] },
    { cat: 'symptom', words: ['콧물', '코막힘', '코 막힘', '코가 막', '재채기', '코 훌쩍'], name: '콧물', tags: ['콧물', '비염'] },
    { cat: 'symptom', words: ['불면', '잠이 안', '잠 안', '잠을 못', '잠못', '뒤척', '자다 깨'], name: '불면', tags: ['불면', '수면'] },
    { cat: 'symptom', words: ['어깨 담', '어깨담', '담 결', '담결', '어깨 뻐근', '어깨뻐근', '목 담', '목이 뻐근'], name: '어깨 담', tags: ['어깨담', '근육'] },
    { cat: 'symptom', words: ['두통', '머리 아', '머리아', '편두통'], name: '두통', tags: ['두통'] },
    { cat: 'symptom', words: ['유독 피로', '유독 피곤', '유독피로', '피로', '피곤', '기력', '무기력', '힘이 없', '기운이 없', '지침', '지친', '녹초'], name: '유독 피로', tags: ['피로', '기력'] },
    { cat: 'symptom', words: ['종일 졸', '종일졸', '하루 종일 졸', '너무 졸', '계속 졸', '자꾸 졸', '졸림', '졸려', '졸음', '낮잠', '잠이 쏟아'], name: '졸림', tags: ['졸림', '과다수면'] },
    { cat: 'symptom', words: ['어지럼', '어지러', '현기증'], name: '어지럼', tags: ['어지럼'] },
    { cat: 'symptom', words: ['소화', '더부룩', '속쓰림', '속 쓰림', '설사', '변비'], name: '소화불편', tags: ['소화'] },
    { cat: 'symptom', words: ['수면'], name: '수면', tags: ['수면'] },

    /* 식사 · 야식 */
    { cat: 'food', words: ['떡볶이', '떡볶'], name: '떡볶이', tags: ['야식', '밀가루', '매운맛'] },
    { cat: 'food', words: ['곱창'], name: '곱창', tags: ['야식', '기름진'] },
    { cat: 'food', words: ['차이나', '짜장', '짬뽕', '중국집'], name: '차이나', tags: ['야식', '밀가루'] },
    { cat: 'food', words: ['치킨'], name: '치킨', tags: ['야식', '튀김'] },
    { cat: 'food', words: ['라면'], name: '라면', tags: ['야식', '밀가루'] },
    { cat: 'food', words: ['빵', '케이크', '과자'], name: '빵', tags: ['야식', '밀가루', '당'] },
    { cat: 'food', words: ['피자', '햄버거'], name: '패스트푸드', tags: ['야식', '밀가루'] },
    { cat: 'food', words: ['야식'], name: '야식', tags: ['야식'] },
    { cat: 'food', words: ['외식'], name: '외식', tags: ['외식'] },

    /* 카페인 */
    { cat: 'caffeine', words: ['디카페인'], name: '디카페인 라떼', tags: ['카페인', '디카페인', '1잔'] },
    { cat: 'caffeine', words: ['아메리카노', '아아', '커피', '라떼', '카페인', '카페 '], name: '아메리카노', tags: ['카페인', '1잔'] },
    { cat: 'caffeine', words: ['녹차'], name: '녹차', tags: ['카페인', '1잔'] },

    /* 약 */
    { cat: 'med', words: ['소청룡탕'], name: '소청룡탕', tags: ['한약'] },
    { cat: 'med', words: ['쌍화탕'], name: '쌍화탕', tags: ['한약'] },
    { cat: 'med', words: ['비타민'], name: '비타민', tags: ['영양제'] },
    { cat: 'med', words: ['약 먹', '약먹', '복용', '약을 먹'], name: '약', tags: ['약'] },

    /* 병원 */
    { cat: 'hospital', words: ['한의원'], name: '한의원', tags: ['병원', '한약'] },
    { cat: 'hospital', words: ['이비인후과'], name: '이비인후과', tags: ['병원', '비염'] },
    { cat: 'hospital', words: ['산부인과'], name: '산부인과', tags: ['병원'] },
    { cat: 'hospital', words: ['내과'], name: '내과', tags: ['병원'] },
    { cat: 'hospital', words: ['소아과'], name: '소아과', tags: ['병원'] },
    { cat: 'hospital', words: ['병원', '진료', '검진'], name: '병원', tags: ['병원'] }
  ];

  HL.SYMPTOM_PRESET = ['콧물', '눈 가려움', '유독 피로', '졸림', '불면', '어깨 담', '두통', '소화불편', '어지럼'];
  HL.EXERCISE_PRESET = ['산전필테', '순환운동', '산책', '필라테스', '스트레칭'];
  HL.FOOD_PRESET = ['떡볶이', '곱창', '차이나', '치킨', '라면', '빵', '야식'];
  HL.CAFFEINE_PRESET = ['아메리카노', '디카페인 라떼', '녹차'];
  HL.MED_PRESET = ['소청룡탕', '쌍화탕', '약'];
  HL.HOSPITAL_PRESET = ['한의원', '이비인후과', '산부인과', '내과', '병원'];

  /* ---------------- 저장소 ---------------- */
  HL.KEY = 'healthlog:v1';
  HL.suppItemsFor = function (date) {
    const sets = (HL.state.supp.sets || []).slice().sort((a, b) => a.from < b.from ? -1 : 1);
    let items = sets.length ? sets[0].items.slice() : [];
    sets.forEach(s => { if (s.from <= date) items = s.items.slice(); });
    return items;
  };
  HL.suppDone = function (date) {
    const log = HL.state.suppLog[date] || [];
    return HL.suppItemsFor(date).filter(n => log.indexOf(n) !== -1);
  };
  HL.suppCount = function (date) {
    return { done: HL.suppDone(date).length, total: HL.suppItemsFor(date).length };
  };
  HL.setSuppDone = function (date, names) {
    HL.state.suppLog[date] = names.slice();
    HL.save();
  };

  /* 생리 주기 */
  HL.periods = function () {
    return (HL.state.cycle.periods || []).slice().sort((a, b) => a.start < b.start ? -1 : 1);
  };
  HL.periodInfo = function (date) {
    const len = HL.state.cycle.len || 28;
    const plen = HL.state.cycle.periodLen || 5;
    const ps = HL.periods();
    for (const p of ps) {
      const end = p.end || HL.addDays(p.start, plen - 1);
      if (date >= p.start && date <= end) {
        if (date === p.start) return { kind: 'start', day: 1, period: p };
        if (p.end && date === p.end) return { kind: 'end', day: HL.diffDays(p.start, date) + 1, period: p };
        return { kind: 'in', day: HL.diffDays(p.start, date) + 1, period: p };
      }
    }
    // 예정일
    const next = HL.nextPeriod();
    if (next && next.date && date >= next.date && date <= HL.addDays(next.date, plen - 1)) {
      return { kind: date === next.date ? 'exp-start' : 'expected', day: HL.diffDays(next.date, date) + 1 };
    }
    return null;
  };
  HL.nextPeriod = function () {
    const len = HL.state.cycle.len || 28;
    const today = HL.today();
    const ps = HL.periods();
    if (!ps.length) return null;
    let last = ps[ps.length - 1];
    if (last.end && last.end >= today) return { date: HL.addDays(last.start, len), days: HL.diffDays(today, HL.addDays(last.start, len)) };
    let next = HL.addDays(last.start, len);
    let guard = 0;
    while (next <= today && guard++ < 24) next = HL.addDays(next, len);
    return { date: next, days: HL.diffDays(today, next) };
  };
  HL.currentPeriod = function () {
    const today = HL.today();
    const ps = HL.periods();
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      const end = p.end || HL.addDays(p.start, (HL.state.cycle.periodLen || 5) - 1);
      if (today >= p.start && today <= HL.addDays(end, 0)) return p;
    }
    return null;
  };

  /* 상태 */
  HL.defaultState = () => ({
    v: 1,
    name: '오늘몸',
    entries: [],
    supp: { sets: [{ from: HL.addDays(HL.today(), -40), items: ['유산균', '비타민D', '오메가3', '철분'] }] },
    suppLog: {},
    cycle: { len: 28, periodLen: 5, periods: [] },
    seeded: false
  });

  HL.load = function () {
    try {
      const raw = localStorage.getItem(HL.KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return null;
      const base = HL.defaultState();
      return Object.assign(base, s, {
        supp: Object.assign(base.supp, s.supp || {}),
        cycle: Object.assign(base.cycle, s.cycle || {}),
        entries: Array.isArray(s.entries) ? s.entries : [],
        suppLog: s.suppLog && typeof s.suppLog === 'object' ? s.suppLog : {}
      });
    } catch (e) { return null; }
  };

  let saveTimer = null;
  HL.save = function (now) {
    const write = () => {
      try { localStorage.setItem(HL.KEY, JSON.stringify(HL.state)); }
      catch (e) { HL.toast && HL.toast('저장 공간이 부족해 저장하지 못했어요'); }
    };
    if (now) { clearTimeout(saveTimer); write(); return; }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(write, 120);
  };

  HL.state = HL.load() || HL.defaultState();
  HL.byDate = function (date) {
    return (HL.state.entries || []).filter(e => e.date === date)
      .sort((a, b) => (a.time || '') < (b.time || '') ? -1 : (a.time || '') > (b.time || '') ? 1 : 0);
  };
  HL.indexByDate = function () {
    const map = new Map();
    (HL.state.entries || []).forEach(e => {
      if (!map.has(e.date)) map.set(e.date, []);
      map.get(e.date).push(e);
    });
    map.forEach(list => list.sort((a, b) => (a.time || '') < (b.time || '') ? -1 : 1));
    return map;
  };
  HL.entryLabel = function (e) {
    if (!e) return '';
    if (e.cat === 'bp') return (e.sys || '') + '/' + (e.dia || '');
    return e.name || (HL.CAT[e.cat] || {}).label || '';
  };

  /* ---------------- 샘플 데이터 ---------------- */
  HL.SAMPLE = function () {
    const T = HL.today();
    const D = n => HL.addDays(T, n);
    const RAW = [
      /* [offset, time, cat, name, detail, extra] */
      [-42, '09:10', 'symptom', '콧물', '맑은 콧물', { tags: ['콧물', '비염'], intensity: '보통' }],
      [-41, '09:00', 'bp', '', '', { sys: 121, dia: 79, pulse: 74 }],
      [-39, '19:00', 'exercise', '순환운동', '20분', { tags: ['운동', '유산소'], intensity: '보통' }],
      [-37, '08:40', 'symptom', '눈 가려움', '아침부터', { tags: ['눈가려움', '알레르기'], intensity: '약함' }],
      [-36, '22:40', 'food', '떡볶이', '야식', { tags: ['야식', '밀가루', '매운맛'] }],
      [-34, '15:00', 'symptom', '유독 피로', '오후부터 기운 없음', { tags: ['피로', '기력'], intensity: '보통' }],
      [-32, '10:20', 'symptom', '콧물', '맑은 콧물', { tags: ['콧물', '비염'], intensity: '보통' }],
      [-32, '11:30', 'hospital', '이비인후과', '비염약 3일분', { tags: ['병원', '비염'], rx: '코 점막 부종 · 비염약 3일분', cost: 12000 }],
      [-30, '15:30', 'symptom', '졸림', '낮잠 2시간', { tags: ['졸림', '과다수면'], intensity: '보통' }],
      [-27, '22:40', 'food', '떡볶이', '야식', { tags: ['야식', '밀가루', '매운맛'] }],
      [-26, '09:20', 'symptom', '눈 가려움', '눈을 자꾸 비빔', { tags: ['눈가려움', '알레르기'], intensity: '보통' }],
      [-24, '08:50', 'bp', '', '', { sys: 124, dia: 80, pulse: 78 }],
      [-23, '15:10', 'caffeine', '아메리카노', '1잔', { tags: ['카페인', '1잔'] }],
      [-22, '02:40', 'symptom', '불면', '새벽까지 뒤척', { tags: ['불면', '수면'], intensity: '심함' }],
      [-22, '07:20', 'symptom', '수면', '5시간 10분', { tags: ['수면'] }],
      [-19, '09:30', 'exercise', '산전필테', '40분', { tags: ['운동', '근력'], intensity: '보통' }],
      [-18, '14:00', 'symptom', '졸림', '종일 졸림', { tags: ['졸림', '과다수면'], intensity: '심함' }],
      [-17, '09:05', 'bp', '', '', { sys: 120, dia: 78, pulse: 72 }],
      [-16, '16:00', 'symptom', '유독 피로', '몸이 무거움', { tags: ['피로', '기력'], intensity: '심함' }],
      [-15, '22:10', 'food', '곱창', '야식', { tags: ['야식', '기름진'] }],
      [-14, '14:20', 'caffeine', '디카페인 라떼', '1잔', { tags: ['카페인', '디카페인', '1잔'] }],

      [-13, '08:10', 'bp', '', '', { sys: 118, dia: 76, pulse: 72 }],
      [-13, '19:00', 'exercise', '순환운동', '20분', { tags: ['운동', '유산소'], intensity: '보통' }],
      [-13, '22:30', 'food', '떡볶이', '야식', { tags: ['야식', '밀가루', '매운맛'] }],
      [-12, '09:10', 'symptom', '눈 가려움', '아침부터', { tags: ['눈가려움', '알레르기'], intensity: '보통' }],
      [-12, '09:30', 'symptom', '콧물', '맑은 콧물', { tags: ['콧물', '비염'], intensity: '보통' }],
      [-11, '08:20', 'bp', '', '', { sys: 122, dia: 78, pulse: 70 }],
      [-11, '19:00', 'exercise', '순환운동', '20분', { tags: ['운동', '유산소'], intensity: '보통' }],
      [-10, '14:20', 'caffeine', '아메리카노', '1잔', { tags: ['카페인', '1잔'] }],
      [-10, '21:00', 'symptom', '어깨 담', '오른쪽', { tags: ['어깨담', '근육'], intensity: '보통' }],
      [-9, '09:20', 'bp', '', '', { sys: 124, dia: 80, pulse: 76 }],
      [-9, '09:40', 'symptom', '콧물', '맑은 콧물', { tags: ['콧물', '비염'], intensity: '보통' }],
      [-9, '11:00', 'hospital', '이비인후과', '코 점막 부종 · 비염 소견', { tags: ['병원', '비염'], rx: '비염약 3일분 · 코 세척', cost: 14500 }],
      [-8, '02:30', 'symptom', '불면', '새벽 2시 넘어 잠', { tags: ['불면', '수면'], intensity: '보통' }],
      [-8, '07:30', 'symptom', '수면', '6시간', { tags: ['수면'] }],
      [-8, '15:00', 'exercise', '산책', '30분', { tags: ['운동', '야외'], intensity: '약함' }],
      [-7, '10:00', 'bp', '', '', { sys: 120, dia: 78, pulse: 74 }],
      [-7, '10:30', 'hospital', '한의원', '소청룡탕 7일분 처방', { tags: ['병원', '한약'], rx: '소청룡탕 7일분', cost: 38000, next: HL.addDays(T, 7) }],
      [-6, '08:10', 'med', '소청룡탕', '1일째', { tags: ['한약'] }],
      [-6, '19:30', 'exercise', '순환운동', '25분', { tags: ['운동', '유산소'], intensity: '보통' }],
      [-5, '07:10', 'symptom', '수면', '5시간 40분', { tags: ['수면'] }],
      [-5, '08:10', 'med', '소청룡탕', '2일째', { tags: ['한약'] }],
      [-5, '15:40', 'caffeine', '아메리카노', '1잔', { tags: ['카페인', '1잔'] }],
      [-5, '18:30', 'symptom', '콧물', '저녁에 심해짐', { tags: ['콧물', '비염'], intensity: '심함' }],
      [-5, '22:40', 'food', '곱창', '야식', { tags: ['야식', '기름진'] }],
      [-4, '01:20', 'symptom', '불면', '한 시간 넘게 뒤척', { tags: ['불면', '수면'], intensity: '보통' }],
      [-4, '08:10', 'med', '소청룡탕', '3일째', { tags: ['한약'] }],
      [-4, '15:20', 'symptom', '유독 피로', '오후부터 기운 없음', { tags: ['피로', '기력'], intensity: '보통' }],
      [-3, '07:00', 'symptom', '수면', '5시간 20분', { tags: ['수면'] }],
      [-3, '08:20', 'bp', '', '', { sys: 128, dia: 84, pulse: 80 }],
      [-3, '08:10', 'med', '소청룡탕', '4일째', { tags: ['한약'] }],
      [-3, '09:30', 'exercise', '산전필테', '40분', { tags: ['운동', '근력'], intensity: '보통' }],
      [-3, '20:40', 'symptom', '어깨 담', '왼쪽', { tags: ['어깨담', '근육'], intensity: '약함' }],
      [-2, '08:10', 'med', '소청룡탕', '5일째', { tags: ['한약'] }],
      [-2, '14:00', 'symptom', '유독 피로', '누워만 있었음', { tags: ['피로', '기력'], intensity: '심함' }],
      [-2, '15:00', 'caffeine', '디카페인 라떼', '1잔', { tags: ['카페인', '디카페인', '1잔'] }],
      [-2, '21:40', 'food', '차이나', '야식', { tags: ['야식', '밀가루'] }],
      [-2, '07:10', 'symptom', '수면', '5시간', { tags: ['수면'] }],
      [-1, '02:10', 'symptom', '불면', '새벽까지 뒤척', { tags: ['불면', '수면'], intensity: '보통' }],
      [-1, '07:10', 'symptom', '수면', '4시간 40분', { tags: ['수면'] }],
      [-1, '08:10', 'med', '소청룡탕', '6일째', { tags: ['한약'] }],
      [-1, '08:40', 'symptom', '눈 가려움', '눈을 자꾸 비빔', { tags: ['눈가려움', '알레르기'], intensity: '보통' }],
      [-1, '13:30', 'symptom', '졸림', '낮잠 3시간', { tags: ['졸림', '과다수면'], intensity: '심함' }],
      [-1, '22:20', 'food', '떡볶이', '야식', { tags: ['야식', '밀가루', '매운맛'] }],
      [0, '08:10', 'med', '소청룡탕', '7일째 · 마지막 날', { tags: ['한약'] }],
      [0, '08:15', 'bp', '', '', { sys: 118, dia: 76, pulse: 71 }],
      [0, '09:30', 'symptom', '눈 가려움', '아침부터', { tags: ['눈가려움', '알레르기'], intensity: '보통' }],
      [0, '10:05', 'symptom', '콧물', '맑은 콧물', { tags: ['콧물', '비염'], intensity: '약함' }],
      [0, '14:50', 'caffeine', '디카페인 라떼', '1잔', { tags: ['카페인', '디카페인', '1잔'] }],
      [0, '19:20', 'exercise', '순환운동', '25분', { tags: ['운동', '유산소'], intensity: '보통' }],
      [0, '07:05', 'symptom', '수면', '6시간 20분', { tags: ['수면'] }]
    ];
    const entries = RAW.map(r => {
      const e = {
        id: HL.uid('s'), date: D(r[0]), time: r[1], cat: r[2], name: r[3],
        detail: r[4] || '', tags: (r[5] && r[5].tags) || [HL.CAT[r[2]].label],
        intensity: (r[5] && r[5].intensity) || '', src: 'sample'
      };
      if (r[2] === 'bp') { e.sys = r[5].sys; e.dia = r[5].dia; e.pulse = r[5].pulse; }
      if (r[5] && r[5].rx) e.rx = r[5].rx;
      if (r[5] && r[5].cost) e.cost = r[5].cost;
      if (r[5] && r[5].next) e.next = r[5].next;
      return e;
    });

    const items = ['유산균', '비타민D', '오메가3', '철분'];
    const suppLog = {};
    for (let i = -13; i <= 0; i++) {
      const k = D(i);
      let done = items.slice();
      if (i % 5 === 0) done = ['유산균', '비타민D', '오메가3'];       // 3/4
      if (i % 7 === 0) done = ['유산균', '비타민D'];
      suppLog[k] = done;
    }
    suppLog[D(0)] = ['유산균', '비타민D', '오메가3'];  // 오늘은 철분 남음 → 원터치 체크 시연

    const cycle = {
      len: 28, periodLen: 5,
      periods: [
        { start: D(-31), end: D(-27) },
        { start: D(-3), end: null }
      ]
    };
    return {
      v: 1, name: HL.state.name || '오늘몸', entries,
      supp: { sets: [{ from: D(-40), items }] },
      suppLog, cycle, seeded: true
    };
  };

  HL.loadSample = function (silent) {
    const s = HL.SAMPLE();
    s.month = HL.state.month || HL.today().slice(0, 7);
    s.selected = HL.state.selected || HL.today();
    s.newIds = [];
    s.detail = null;
    s.hq = '';
    HL.state = s;
    HL.save(true);
    if (!silent && HL.renderAll) HL.renderAll();
  };

  HL.clearSample = function () {
    HL.state.entries = [];
    HL.state.suppLog = {};
    HL.state.cycle.periods = [];
    HL.state.seeded = false;
    HL.save(true);
    if (HL.renderAll) HL.renderAll();
  };
})(window.HL);
