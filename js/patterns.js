/* =========================================================
   바디체크 (v8) — 패턴 · 병원 · 항목별 몰아보기
   ========================================================= */
(function (HL) {
  'use strict';
  const $ = HL.$, esc = HL.esc;
  HL.state.detail = null;
  HL.state.detailBack = null;   /* v39 — 하루 카드 라벨에서 들어왔으면 'calendar' (뒤로 가기 → 기록 탭) */
  HL.state.hq = '';

  /* ---------------- 모음 ---------------- */
  const entries = () => HL.state.entries || [];
  const symptomDays = name => {
    const set = new Set();
    entries().forEach(e => { if (e.cat === 'symptom' && e.name === name) set.add(e.date); });
    return Array.from(set).sort();
  };
  HL.symptomDays = symptomDays;

  function symptomList() {
    const map = new Map();
    entries().forEach(e => {
      if (e.cat !== 'symptom') return;
      if (!map.has(e.name)) map.set(e.name, { name: e.name, days: new Set(), n: 0, last: '' });
      const m = map.get(e.name);
      m.days.add(e.date); m.n++;
      if (e.date > m.last) m.last = e.date;
    });
    return Array.from(map.values()).map(m => ({ name: m.name, days: m.days.size, n: m.n, last: m.last }))
      .sort((a, b) => b.days - a.days || (a.last < b.last ? 1 : -1));
  }
  HL.symptomList = symptomList;

  const PRIO_SYM = ['유독 피로', '졸림', '콧물', '코막힘', '눈 가려움', '불면', '어깨 담'];

  /* ---------------- 생리 창 ---------------- */
  function periodWindow() {
    const set = new Set();
    HL.periods().forEach(p => {
      for (let i = -5; i <= 2; i++) set.add(HL.addDays(p.start, i));
    });
    return set;
  }

  /* ---------------- 패턴 계산 (v36 — 비교군 기저율 교정) ----------------
     증상이 있던 날에 원인이 겹쳤다는 이유만으로 패턴이라 하지 않는다.
     전체 기록일을 ‘원인 있는 날’과 ‘원인 없는 날’로 나눠 증상률을 비교하고(diff = p1 - p0),
     매일 하는 습관(원인 기저율 75%↑)과 늘 있는 만성 증상(증상 기저율 75%↑)은 제외한다. */
  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }
  function frac(a, b) { return a + '/' + b; }

  /* 단순 카테고리·행위 라벨은 원인 토큰으로 쓰지 않는다 (예: ‘운동’, ‘수면’, ‘간식’, ‘1잔’)
     v43 — '식사' 계열 라벨도 혹시 모를 오탐 방지로 그대로 불용어에 둔다 */
  const TRIGGER_BLOCK = {
    '수면': 1, '숙면': 1, '취침': 1, '기상': 1, '설침': 1, '잠': 1,
    '1잔': 1, '2잔': 1, '3잔': 1, '식사': 1, '식사·야식': 1, '간식': 1, '간식·야식': 1, '운동': 1, '체중': 1, '체중·인바디': 1,
    '혈압': 1, '컨디션': 1, '병원': 1, '증상': 1, '약': 1, '영양제': 1, '약·영양제': 1,
    '카페인': 1, '생리': 1, '메모': 1, '수축기': 1, '이완기': 1, '최상': 1, '좋음': 1, '보통': 1,
    '저조': 1, '나쁨': 1, '약함': 1, '심함': 1
  };
  const TRIGGER_SKIP_CATS = { sleep: 1, symptom: 1, condition: 1, bp: 1, weight: 1, period: 1, hospital: 1, memo: 1 };
  const TRIGGER_PREF = { '야식': 1, '외식': 1 };   /* 조건이 같으면 음식 종류 태그를 먼저 */

  function cleanToken(t) {
    const s = String(t == null ? '' : t).trim();
    if (!s || s.length > 20) return '';
    if (TRIGGER_BLOCK[s]) return '';
    if (/^[\d.,\s]+(kg|g|분|시간|잔|회|ml|mmHg|bpm)?$/i.test(s)) return '';   /* 숫자·단위만 */
    return s;
  }

  /* v41 — 기록 있는 날: 항목 기록(entries)에 더해 영양제 체크(suppLog, 체크한 항목이 있는 날)만 있는 날도 포함한다.
     앱을 안 열어 아무것도 남기지 않은 빈 날은 빠지므로, 빈 날을 건너뛴 연속성을 제대로 보게 된다. */
  function recordDays() {
    const set = new Set();
    entries().forEach(e => { if (e && e.date) set.add(e.date); });
    const sl = HL.state.suppLog || {};
    Object.keys(sl).forEach(d => {
      const v = sl[d];
      if (d && Array.isArray(v) && v.length > 0) set.add(d);
    });
    return Array.from(set).sort();
  }

  function symptomDateSet(name) {
    const set = new Set();
    entries().forEach(e => { if (e.cat === 'symptom' && e.name === name && e.date) set.add(e.date); });
    return set;
  }

  /* 비교군 검정: 원인 O 날 / X 날의 증상률 */
  function compareGroups(universe, causePresent, symSet) {
    let o = 0, x = 0, both = 0, symAll = 0;
    universe.forEach(d => {
      const c = causePresent(d), s = symSet.has(d);
      if (s) symAll++;
      if (c) { o++; if (s) both++; } else x++;
    });
    return { o: o, x: x, both: both, symAll: symAll, symX: symAll - both,
      p1: o ? both / o : 0, p0: x ? (symAll - both) / x : 0 };
  }

  /* v41 — 원인 후보 토큰 → 기록된 날짜 집합. triggerPatterns(늘어남)와 reducedPatterns(줄어듦)가 같은 기준을 쓴다.
     med·exercise·food·caffeine만(TRIGGER_SKIP_CATS 제외) · cleanToken 통과 · 약 이름(소청룡탕 등)도 그대로 토큰. */
  function buildTokenDays() {
    const tokenDays = new Map();
    entries().forEach(e => {
      if (!e || !e.date || TRIGGER_SKIP_CATS[e.cat]) return;
      const toks = new Set();
      const addTok = t => { const c = cleanToken(t); if (c) toks.add(c); };
      addTok(e.name);
      (e.tags || []).forEach(addTok);
      (e.foodTags || []).forEach(addTok);
      toks.forEach(t => {
        if (!tokenDays.has(t)) tokenDays.set(t, new Set());
        tokenDays.get(t).add(e.date);
      });
    });
    return tokenDays;
  }

  function triggerPatterns(universe, excluded) {
    const out = [];
    const total = universe.length;
    if (total < 6) return out;   /* 비교군을 나누기엔 기록이 아직 적다 */

    /* 원인 후보 토큰 → 기록된 날짜 집합 (‘전날’ 비교를 위해 날짜 그대로 보관) */
    const tokenDays = buildTokenDays();

    /* 원인 기저율 75%↑ = 매일 하는 습관 → 상관 패턴 제외 */
    const excludedTokens = new Set();
    tokenDays.forEach((set, t) => {
      let n = 0; universe.forEach(d => { if (set.has(d)) n++; });
      if (n / total >= 0.75) excludedTokens.add(t);
    });
    /* 카테고리 자체가 매일이면(운동 등) 그 라벨을 제외 안내에 조용히 표시 */
    const catDays = {};
    entries().forEach(e => {
      if (!e || !e.date || !e.cat) return;
      if (!catDays[e.cat]) catDays[e.cat] = new Set();
      catDays[e.cat].add(e.date);
    });
    Object.keys(catDays).forEach(cat => {
      if (cat === 'sleep' || cat === 'symptom' || cat === 'condition' || cat === 'memo') return;
      let n = 0; universe.forEach(d => { if (catDays[cat].has(d)) n++; });
      if (n / total >= 0.75 && HL.CAT[cat]) excluded.add(HL.CAT[cat].short);
    });

    /* 증상 기저율 75%↑ = 늘 있는 만성 증상 → 제외 */
    const activeSyms = [];
    symptomList().filter(s => s.name !== '수면' && s.days >= 3).forEach(s => {
      const set = symptomDateSet(s.name);
      let n = 0; universe.forEach(d => { if (set.has(d)) n++; });
      if (n / total >= 0.75) { excluded.add(s.name); return; }
      activeSyms.push({ name: s.name, set: set });
    });

    const tokens = Array.from(tokenDays.keys()).filter(t => !excludedTokens.has(t));

    activeSyms.forEach(sym => {
      let best = null;
      ['prev', 'same'].forEach(scope => {
        tokens.forEach(t => {
          const set = tokenDays.get(t);
          const causePresent = scope === 'prev'
            ? d => set.has(HL.addDays(d, -1))
            : d => set.has(d);
          const g = compareGroups(universe, causePresent, sym.set);
          /* 최소 표본: 원인 O 날 ≥3 · 원인 X 날 ≥3 · 증상 O 날 ≥3 · 겹친 날 ≥2 */
          if (g.o < 3 || g.x < 3 || g.symAll < 3 || g.both < 2) return;
          if (g.o / total >= 0.75) return;
          const diff = g.p1 - g.p0;
          const lift = g.p0 > 0 ? g.p1 / g.p0 : Infinity;
          /* 채택: +25%p 이상 상승 AND (원인 없던 날 0% 이거나 lift ≥1.4) */
          if (diff < 0.25 - 1e-9) return;
          if (g.p0 > 0 && lift < 1.4) return;
          const score = diff + (TRIGGER_PREF[t] ? 0.0005 : 0) + (lift === Infinity ? 0.001 : 0);
          if (!best || score > best.score) best = { token: t, scope: scope, g: g, diff: diff, lift: lift, score: score };
        });
      });
      if (!best) return;
      const g = best.g;
      const when = best.scope === 'prev' ? '전날' : '같은 날';
      out.push({
        kind: 'trigger', cls: '', badge: '늘어남', bcls: 'b-orange',
        title: when + ' ‘' + best.token + '’ → ' + (best.scope === 'prev' ? '다음 날 ' : '같은 날 ') + sym.name,
        pct: pct(g.both, g.o),
        chip: pct(g.both, g.o) + '% vs ' + pct(g.symX, g.x) + '%',
        frac: frac(g.both, g.o) + ' vs ' + frac(g.symX, g.x),
        desc: (best.scope === 'prev'
          ? '전날 ‘' + best.token + '’ 기록이 있던 날의 다음 날은 ‘' + sym.name + '’ 기록이 '
          : '같은 날 ‘' + best.token + '’ 기록이 있던 날은 ‘' + sym.name + '’ 기록이 ') +
          pct(g.both, g.o) + '%(' + frac(g.both, g.o) + '), ' +
          (best.scope === 'prev' ? '전날 기록이 없던 날은 ' : '없던 날은 ') +
          pct(g.symX, g.x) + '%(' + frac(g.symX, g.x) + ') 기록됐어요.',
        strength: Math.round(best.diff * 1000) / 1000
      });
    });
    return out;
  }

  function periodPatterns(universe, excluded) {
    const out = [];
    const win = periodWindow();
    if (!win.size) return out;
    const total = universe.length;
    if (total < 6) return out;
    const insideDays = universe.filter(d => win.has(d));
    const outsideDays = universe.filter(d => !win.has(d));
    if (insideDays.length < 2 || outsideDays.length < 3) return out;
    if (insideDays.length / total >= 0.75) return out;
    const targets = ['유독 피로', '졸림', '눈 가려움', '어깨 담', '두통', '불면'];
    targets.forEach(n => {
      const set = symptomDateSet(n);
      let inSym = 0, outSym = 0;
      insideDays.forEach(d => { if (set.has(d)) inSym++; });
      outsideDays.forEach(d => { if (set.has(d)) outSym++; });
      const all = inSym + outSym;
      if (all / total >= 0.75) { if (all >= 3) excluded.add(n); return; }
      if (inSym < 2) return;
      const p1 = inSym / insideDays.length, p0 = outSym / outsideDays.length;
      if (p1 - p0 < 0.20 - 1e-9) return;
      out.push({
        kind: 'period', cls: 'p-pink', badge: '생리', bcls: 'b-pink', title: '‘' + n + '’ · 생리 전후에 몰려요',
        pct: pct(inSym, insideDays.length),
        chip: pct(inSym, insideDays.length) + '% vs ' + pct(outSym, outsideDays.length) + '%',
        frac: frac(inSym, insideDays.length) + ' vs ' + frac(outSym, outsideDays.length),
        desc: '생리 전후(시작 5일 전~2일 뒤) 날은 ‘' + n + '’ 기록이 ' + pct(inSym, insideDays.length) + '%(' + frac(inSym, insideDays.length) + '), 그 밖의 날은 ' + pct(outSym, outsideDays.length) + '%(' + frac(outSym, outsideDays.length) + ') 기록됐어요.',
        strength: Math.round((p1 - p0) * 1000) / 1000
      });
    });
    return out;
  }

  function bpPatterns() {
    const out = [];
    const bps = entries().filter(e => e.cat === 'bp' && e.sys).map(e => ({
      date: e.date, sys: e.sys, dia: e.dia,
      period: !!HL.periodInfo(e.date) && ['start', 'in', 'end'].indexOf(HL.periodInfo(e.date).kind) !== -1,
      caff: entries().some(x => x.date === e.date && x.cat === 'caffeine')
    }));
    const avg = arr => arr.reduce((s, v) => s + v, 0) / (arr.length || 1);

    const onP = bps.filter(b => b.period), offP = bps.filter(b => !b.period);
    if (onP.length >= 2 && offP.length >= 3) {
      const d = Math.round(avg(onP.map(b => b.sys)) - avg(offP.map(b => b.sys)));
      if (Math.abs(d) >= 4) {
        out.push({
          kind: 'bp-period', cls: 'p-blue', badge: '혈압', bcls: 'b-blue', title: '생리 중 혈압이 ' + (d > 0 ? '+' : '') + d + ' mmHg',
          pct: Math.abs(d), frac: onP.length + '회 / ' + offP.length + '회',
          chip: onP.length + '회 vs ' + offP.length + '회',
          desc: '생리 기간 측정 ' + onP.length + '회 평균 ' + Math.round(avg(onP.map(b => b.sys))) + 'mmHg, 그 외 ' + offP.length + '회 평균 ' + Math.round(avg(offP.map(b => b.sys))) + 'mmHg 였어요.',
          strength: Math.abs(d) / 100
        });
      }
    }
    const onC = bps.filter(b => b.caff), offC = bps.filter(b => !b.caff);
    if (onC.length >= 2 && offC.length >= 3) {
      const d = Math.round(avg(onC.map(b => b.sys)) - avg(offC.map(b => b.sys)));
      if (Math.abs(d) >= 4) {
        out.push({
          kind: 'bp-caff', cls: 'p-blue', badge: '혈압', bcls: 'b-blue', title: '카페인 있는 날 혈압이 ' + (d > 0 ? '+' : '') + d + ' mmHg',
          pct: Math.abs(d), frac: onC.length + '회 / ' + offC.length + '회',
          chip: onC.length + '회 vs ' + offC.length + '회',
          desc: '카페인을 기록한 날 측정 ' + onC.length + '회 평균 ' + Math.round(avg(onC.map(b => b.sys))) + 'mmHg, 없는 날 ' + offC.length + '회 평균 ' + Math.round(avg(offC.map(b => b.sys))) + 'mmHg 였어요.',
          strength: Math.abs(d) / 100
        });
      }
    }
    return out;
  }

  /* v36 — 수면 이상 신호 3종(늦은 취침 · 6시간 미만 · 설침)을 각각 비교군과 견준다.
     ‘수면을 했다 → 다음 날 졸림’ 같은 단순 수면 여부는 보지 않는다. */
  HL.SLEEP_LATE_START_H = 6;   /* 00:00 ~ 05:59 취침이면 늦은 취침 (23:59는 아님) */
  HL.isLateBedtime = function (t) {
    const m = HL.timeToMin(t);
    return m != null && m >= 0 && m < HL.SLEEP_LATE_START_H * 60;
  };

  function sleepPatterns(universe, excluded) {
    const out = [];
    /* v38 — 밤잠 통계에는 낮잠을 섞지 않는다. 낮잠은 1시간 이상 잔 날 vs 짧은 날로 따로 견준다 */
    const allSleep = entries().filter(e => e && e.cat === 'sleep' && e.date);
    const nights = allSleep.filter(e => !HL.isNapSleep(e));
    const naps = allSleep.filter(e => HL.isNapSleep(e) && HL.sleepHours(e) != null);
    if (nights.length < 4 && naps.length < 4) return out;

    const wake = e => HL.sleepEndDateOf(e) || e.date;
    const sulText = e => String(e.name || '') + ' ' + String(e.memo || '') + ' ' + String(e.note || '');
    const isSul = e => e.quality === '설침' || /설침/.test(sulText(e));
    const isLate = e => (e.sleepStart ? HL.isLateBedtime(e.sleepStart) : null);
    const isShort = e => { const h = HL.sleepHours(e); return h == null ? null : h < HL.SLEEP_SHORT_H; };

    const signals = [
      { key: 'late', label: '늦은 취침(12시 이후)', phrase: '늦은 취침(00:00 이후)이던 밤', test: isLate },
      { key: 'short', label: '6시간 미만 수면', phrase: '잠을 6시간 미만으로 잔 밤', test: isShort },
      { key: 'restless', label: '수면 설침', phrase: '수면을 설친 밤', test: isSul }
    ];

    const condLow = new Set();
    entries().forEach(e => {
      if (e.cat !== 'condition') return;
      const c = e.cond || e.name || '';
      if (c === '저조' || c === '나쁨' || (e.condScore && e.condScore <= 2)) condLow.add(e.date);
    });
    const symptomDateSetCache = {};
    const outcomes = [
      { label: '졸림', has: d => symptomDateSetCache['졸림'].has(d) },
      { label: '유독 피로', has: d => symptomDateSetCache['유독 피로'].has(d) },
      { label: '두통', has: d => symptomDateSetCache['두통'].has(d) },
      { label: '어깨 담', has: d => symptomDateSetCache['어깨 담'].has(d) },
      { label: '컨디션 저조/나쁨', has: d => condLow.has(d) }
    ];
    ['졸림', '유독 피로', '두통', '어깨 담'].forEach(n => { symptomDateSetCache[n] = symptomDateSet(n); });

    const sleepOutcomes = outcomes;
    if (nights.length >= 4) signals.forEach(sig => {
      const rated = [];
      nights.forEach(e => {
        const v = sig.test(e);
        if (v == null) return;
        rated.push({ d: wake(e), v: !!v });
      });
      const O = rated.filter(n => n.v), X = rated.filter(n => !n.v);
      if (O.length < 2 || X.length < 2) return;
      const base = O.length / (O.length + X.length);
      if (base >= 0.75) { excluded.add(sig.label); return; }

      sleepOutcomes.forEach(o => {
        const onO = O.filter(n => o.has(n.d)).length;
        const onX = X.filter(n => o.has(n.d)).length;
        const all = onO + onX;
        if (all / (O.length + X.length) >= 0.75) { if (all >= 3) excluded.add(o.label); return; }
        /* 최소 표본: 신호 O ≥2 · 신호 X ≥2 · 겹친 날 ≥2 */
        if (onO < 2) return;
        const p1 = onO / O.length, p0 = onX / X.length;
        const diff = p1 - p0;
        const lift = p0 > 0 ? p1 / p0 : Infinity;
        if (diff < 0.25 - 1e-9) return;
        if (p0 > 0 && lift < 1.3) return;
        out.push({
          kind: 'sleep', cls: 'p-blue', badge: '수면', bcls: 'b-blue', title: sig.label + ' → 다음 날 ' + o.label,
          pct: pct(onO, O.length),
          chip: pct(onO, O.length) + '% vs ' + pct(onX, X.length) + '%',
          frac: frac(onO, O.length) + ' vs ' + frac(onX, X.length),
          desc: sig.phrase + ' 다음 날은 ‘' + o.label + '’ 기록이 ' + pct(onO, O.length) + '%(' + frac(onO, O.length) + '), 그렇지 않은 밤 다음 날은 ' + pct(onX, X.length) + '%(' + frac(onX, X.length) + ') 기록됐어요.',
          strength: Math.round(diff * 1000) / 1000
        });
      });
    });

    /* v38 — 긴 낮잠(1시간 이상)을 잔 날과 짧은 낮잠을 잔 날을 그날 기록으로 견준다 */
    if (naps.length >= 4) {
      const ratedN = naps.map(e => ({ d: e.date, v: HL.sleepHours(e) >= 1 }));
      const O = ratedN.filter(n => n.v), X = ratedN.filter(n => !n.v);
      const base = O.length / ratedN.length;
      if (O.length >= 2 && X.length >= 2 && base < 0.75) {
        const label = '긴 낮잠(1시간 이상)';
        sleepOutcomes.forEach(o => {
          const onO = O.filter(n => o.has(n.d)).length;
          const onX = X.filter(n => o.has(n.d)).length;
          const all = onO + onX;
          if (all / ratedN.length >= 0.75) { if (all >= 3) excluded.add('긴 낮잠 · ' + o.label); return; }
          if (onO < 2) return;
          const p1 = onO / O.length, p0 = onX / X.length;
          const diff = p1 - p0;
          const lift = p0 > 0 ? p1 / p0 : Infinity;
          if (diff < 0.25 - 1e-9) return;
          if (p0 > 0 && lift < 1.3) return;
          out.push({
            kind: 'sleep', cls: 'p-blue', badge: '수면', bcls: 'b-blue', title: label + ' → 그날 ' + o.label,
            pct: pct(onO, O.length),
            chip: pct(onO, O.length) + '% vs ' + pct(onX, X.length) + '%',
            frac: frac(onO, O.length) + ' vs ' + frac(onX, X.length),
            desc: '1시간 이상 낮잠을 잔 날은 그날 ‘' + o.label + '’ 기록이 ' + pct(onO, O.length) + '%(' + frac(onO, O.length) + '), 1시간 미만 낮잠을 잔 날은 ' + pct(onX, X.length) + '%(' + frac(onX, X.length) + ') 기록됐어요.',
            strength: Math.round(diff * 1000) / 1000
          });
        });
      }
    }
    return out;
  }

  function suppAdherence() {
    const days = HL.allDatesBetween(HL.addDays(HL.today(), -29), HL.today());
    let full = 0, tracked = 0;
    days.forEach(d => {
      const c = HL.suppCount(d);
      if (!c.total) return;
      if (!HL.state.suppLog[d]) return;   // 체크한 날만 센다
      tracked++;
      if (c.done >= c.total) full++;
    });
    if (tracked < 5) return null;
    return { full, tracked, pct: pct(full, tracked) };
  }

  /* =====================================================================
     v41 — 3안: 없어짐(소실) · 약해짐(강도 완화) · 줄어듦(감소 요인)
     기준은 ‘기록 있는 날’(recordDays)만. 앱을 안 열어 아무 기록도 없는 빈 날은 건너뛴다.
     ===================================================================== */

  /* 강도 문자열 → 점수: 약함/약 1 · 보통/중 2 · 심함/심 3 */
  const INTENSITY_SCORE = { '약함': 1, '약': 1, '보통': 2, '중': 2, '심함': 3, '심': 3 };
  function intensityScore(v) {
    const s = String(v == null ? '' : v).trim();
    if (!s) return 0;
    if (INTENSITY_SCORE[s]) return INTENSITY_SCORE[s];
    if (/심/.test(s)) return 3;                       /* 심하게 · 극심 … */
    if (/보통|중간|중정도|중/.test(s)) return 2;
    if (/약|경미|조금|살짝/.test(s)) return 1;         /* 약하게 · 경미 … */
    return 0;
  }
  const SCORE_FULL = { 1: '약함', 2: '보통', 3: '심함' };
  const SCORE_SHORT = { 1: '약', 2: '중', 3: '심' };
  /* 강도 분포 라벨 — 한 가지면 ‘약함/보통/심함’, 섞이면 높은 순 ‘심/중’ 같은 짧은 라벨 */
  function scoreLabel(scores, forceShort) {
    const uniq = Array.from(new Set(scores)).sort((a, b) => b - a);
    if (!uniq.length) return '';
    if (uniq.length === 1 && !forceShort) return SCORE_FULL[uniq[0]];
    if (uniq.length === 1) return SCORE_SHORT[uniq[0]];
    return uniq.map(s => SCORE_SHORT[s]).join('/');
  }
  /* 이전 구간 분포 요약 — 낮은 순 ‘보통·심함’ */
  function scoreSummary(scores) {
    const uniq = Array.from(new Set(scores)).sort((a, b) => a - b);
    return uniq.map(s => SCORE_FULL[s]).join('·');
  }

  /* 같은 달이면 ‘12/14~21’, 다른 달이면 ‘11/29~12/2’ */
  function mdSpan(a, b) {
    const da = HL.toDate(a), db = HL.toDate(b);
    if (da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth()) {
      return (da.getMonth() + 1) + '/' + da.getDate() + '~' + db.getDate();
    }
    return HL.md(a) + '~' + HL.md(b);
  }

  /* 직전 시작 요인 추론: 전환일 직전 3일 창([turn-3, turn-1])에 새로 나타난
     med · hospital · exercise · food · caffeine 토큰 중 그 전 기준 기간(창 시작 전~기록 시작)에
     한 번도 없었던 것 최대 2개. 단정하지 않고 ‘직전 시작: ‘…’.’로만 조용히 덧붙인다. */
  const START_CATS = { med: 1, hospital: 1, exercise: 1, food: 1, caffeine: 1 };
  function startTokensOf(e) {
    const out = [];
    const add = (t, prio) => { const c = cleanToken(t); if (c) out.push({ t: c, prio: prio }); };
    const splitRx = s => String(s || '').split(/[·,/\n+]+/).map(x => x.trim()).filter(Boolean);
    if (e.cat === 'med') {
      /* 약 이름이 있으면 그 이름 하나(‘소청룡탕’)만. 이름이 없을 때만 태그 */
      if (cleanToken(e.name)) add(e.name, 0);
      else (e.tags || []).forEach(t => add(t, 5));
    } else if (e.cat === 'hospital') {
      /* 처방·시술(rx) 토큰이 있으면 그것을(‘코세척’ 등), 없으면 병원 이름 */
      const rx = splitRx(e.rx).map(t => cleanToken(t)).filter(Boolean);
      if (rx.length) rx.forEach(t => add(t, 1));
      else add(e.name, 2);
    } else if (e.cat === 'caffeine' || e.cat === 'exercise') {
      if (cleanToken(e.name)) add(e.name, e.cat === 'caffeine' ? 2 : 3);
      else (e.tags || []).forEach(t => add(t, 5));
    } else if (e.cat === 'food') {
      /* 음식 태그(‘야식’·‘외식’) 우선, 없으면 음식 이름 */
      const ft = (e.foodTags || []).map(t => cleanToken(t)).filter(Boolean);
      if (ft.length) ft.forEach(t => add(t, 4));
      else add(e.name, 4);
    }
    return out;
  }
  function guessStartFactors(turnDate) {
    if (!turnDate) return [];
    const winStart = HL.addDays(turnDate, -3);
    const winEnd = HL.addDays(turnDate, -1);
    const seenBefore = new Set();
    entries().forEach(e => {
      if (!e || !e.date || !START_CATS[e.cat] || e.date >= winStart) return;
      startTokensOf(e).forEach(x => seenBefore.add(x.t));
    });
    const cand = new Map();
    entries().forEach(e => {
      if (!e || !e.date || !START_CATS[e.cat] || e.date < winStart || e.date > winEnd) return;
      startTokensOf(e).forEach(x => {
        if (seenBefore.has(x.t)) return;
        const c = cand.get(x.t);
        if (!c) cand.set(x.t, { t: x.t, prio: x.prio, first: e.date });
        else { if (x.prio < c.prio) c.prio = x.prio; if (e.date < c.first) c.first = e.date; }
      });
    });
    return Array.from(cand.values())
      .sort((a, b) => (a.prio - b.prio) || (a.first < b.first ? -1 : a.first > b.first ? 1 : 0) || (a.t < b.t ? -1 : 1))
      .slice(0, 2).map(x => x.t);
  }
  function startNote(factors) {
    return factors.length ? ' 직전 시작: ' + factors.map(t => '‘' + t + '’').join(', ') + '.' : '';
  }

  /* 1) 없어짐 — 기록 있는 날 기준으로 streak >= 3 연속 기록된 구간 뒤,
     universe 끝까지 absent >= 3 연속으로 그 증상이 없는 경우만(다시 나타나면 현재 없어짐 아님).
     매일 기록되던 증상(기저율 75%↑)도 빠지지 않고 잡는다. */
  function resolvedPatterns(universe) {
    const out = [];
    const n = universe.length;
    if (n < 6) return out;
    const seen = new Set();
    entries().forEach(e => {
      if (e && e.cat === 'symptom' && e.name && e.name !== '수면') seen.add(e.name);
    });
    Array.from(seen).forEach(name => {
      const set = symptomDateSet(name);
      let lastIdx = -1;
      for (let i = n - 1; i >= 0; i--) { if (set.has(universe[i])) { lastIdx = i; break; } }
      if (lastIdx < 0) return;
      const absent = n - 1 - lastIdx;
      if (absent < 3) return;
      let startIdx = lastIdx;
      while (startIdx > 0 && set.has(universe[startIdx - 1])) startIdx--;
      const streak = lastIdx - startIdx + 1;
      if (streak < 3) return;
      const first = universe[startIdx], end = universe[lastIdx], turn = universe[lastIdx + 1];
      const factors = guessStartFactors(turn);
      const chip = streak + '일 → ' + absent + '일 없음';
      out.push({
        kind: 'resolved', cls: 'p-mint', badge: '없어짐', bcls: 'b-mint', sym: name,
        title: '‘' + name + '’ 지속 후 중단',
        chip: chip, frac: chip, pct: 0,
        desc: mdSpan(first, end) + ' 연속 ' + streak + '일 기록되다 ' + HL.md(turn) + '부터 ' + absent + '일 연속 없어요(다른 기록은 있음).' + startNote(factors),
        strength: Math.round(Math.min(1, (streak + absent) / 24) * 1000) / 1000
      });
    });
    return out;
  }

  /* 2) 약해짐 — 강도를 입력한 날만 날짜별 최고 점수로 정렬.
     최근 2~4일(마지막 강도 기록일부터) 평균이 그 직전 구간(최대 5일) 평균보다 0.75 이상 낮을 때. */
  function weakenedPatterns(universe, resolvedNames) {
    const out = [];
    if (universe.length < 6) return out;
    const byName = new Map();
    entries().forEach(e => {
      if (!e || e.cat !== 'symptom' || !e.name || e.name === '수면' || !e.date) return;
      const sc = intensityScore(e.intensity);
      if (!sc) return;
      if (!byName.has(e.name)) byName.set(e.name, new Map());
      const dm = byName.get(e.name);
      if (!dm.has(e.date) || sc > dm.get(e.date)) dm.set(e.date, sc);
    });
    byName.forEach((dm, name) => {
      if (resolvedNames && resolvedNames.has(name)) return;   /* 없어짐 우선 — 중복 표시 안 함 */
      const rated = Array.from(dm.keys()).sort().map(d => ({ d: d, s: dm.get(d) }));
      if (rated.length < 4) return;
      let hit = null;
      for (let rn = Math.min(4, rated.length - 2); rn >= 2; rn--) {
        const recent = rated.slice(rated.length - rn);
        const before = rated.slice(Math.max(0, rated.length - rn - 5), rated.length - rn);
        if (before.length < 2) continue;
        const ab = before.reduce((s, x) => s + x.s, 0) / before.length;
        const ar = recent.reduce((s, x) => s + x.s, 0) / recent.length;
        if (ab - ar >= 0.75 - 1e-9) { hit = { before: before, recent: recent, ab: ab, ar: ar, diff: ab - ar }; break; }
      }
      if (!hit) return;
      const turnDate = hit.recent[0].d;
      const factors = guessStartFactors(turnDate);
      const bs = hit.before.map(x => x.s), rs = hit.recent.map(x => x.s);
      const chip = scoreLabel(bs) + ' → ' + scoreLabel(rs);
      const recentUniq = Array.from(new Set(rs));
      const recentPhrase = recentUniq.length === 1
        ? SCORE_FULL[recentUniq[0]] + '만 기록됐어요.'
        : scoreSummary(rs) + ' 위주로 낮아졌어요.';
      out.push({
        kind: 'weakened', cls: 'p-teal', badge: '약해짐', bcls: 'b-teal', sym: name,
        title: '‘' + name + '’ 강도 완화',
        chip: chip, frac: chip, pct: Math.round(hit.diff * 100),
        desc: '앞선 ' + hit.before.length + '일은 ' + scoreSummary(bs) + ' 위주였는데 최근 ' + hit.recent.length + '일은 ' + recentPhrase + startNote(factors),
        strength: Math.round((hit.diff / 3) * 1000) / 1000
      });
    });
    return out;
  }

  /* 3) 줄어듦 — triggerPatterns의 역상관(완화·보호 요인).
     원인 있는 날의 증상률(p1)이 없는 날(p0)보다 25%p 이상 낮고 (p1===0 이거나 p0/p1 >= 1.4). */
  function reducedPatterns(universe) {
    const out = [];
    const total = universe.length;
    if (total < 6) return out;
    const tokenDays = buildTokenDays();
    const syms = [];
    symptomList().forEach(s => {
      if (s.name === '수면') return;
      const set = symptomDateSet(s.name);
      let symAll = 0;
      universe.forEach(d => { if (set.has(d)) symAll++; });
      if (symAll < 3) return;
      syms.push({ name: s.name, set: set, symAll: symAll });
    });
    const tokens = [];
    tokenDays.forEach((set, t) => {
      let o = 0;
      universe.forEach(d => { if (set.has(d)) o++; });
      if (o < 3 || o / total >= 0.75) return;
      tokens.push(t);
    });
    if (!tokens.length || !syms.length) return out;

    syms.forEach(sym => {
      let best = null;
      ['same', 'prev'].forEach(scope => {
        tokens.forEach(t => {
          const set = tokenDays.get(t);
          const causePresent = scope === 'prev'
            ? d => set.has(HL.addDays(d, -1))
            : d => set.has(d);
          const g = compareGroups(universe, causePresent, sym.set);
          if (g.o < 3 || g.x < 3 || g.symAll < 3) return;
          if (g.o / total >= 0.75) return;
          const diff = g.p0 - g.p1;
          if (diff < 0.25 - 1e-9) return;
          if (g.p1 > 0 && (g.p0 / g.p1) < 1.4) return;
          const score = diff + (TRIGGER_PREF[t] ? 0.0005 : 0) + (g.p1 === 0 ? 0.001 : 0);
          if (!best || score > best.score) best = { token: t, scope: scope, g: g, diff: diff, score: score };
        });
      });
      if (!best) return;
      const g = best.g;
      const p1 = pct(g.both, g.o), p0 = pct(g.symX, g.x);
      const chip = p1 + '% vs ' + p0 + '%';
      out.push({
        kind: 'reduced', cls: 'p-mint', badge: '줄어듦', bcls: 'b-mint',
        title: (best.scope === 'prev' ? '전날 ' : '') + '‘' + best.token + '’ → ' + sym.name,
        chip: chip, frac: chip, pct: p1,
        desc: (best.scope === 'prev'
          ? '전날 ‘' + best.token + '’ 기록이 있던 날의 다음 날은 ‘' + sym.name + '’이 ' + p1 + '%(' + frac(g.both, g.o) + '), 전날 기록이 없던 날은 ' + p0 + '%(' + frac(g.symX, g.x) + ') 기록됐어요.'
          : '‘' + best.token + '’ 기록이 있던 날은 ‘' + sym.name + '’이 ' + p1 + '%(' + frac(g.both, g.o) + '), 없던 날은 ' + p0 + '%(' + frac(g.symX, g.x) + ') 기록됐어요.'),
        strength: Math.round(best.diff * 1000) / 1000
      });
    });
    return out;
  }

  function analyzePatterns() {
    const universe = recordDays();
    const excluded = new Set();
    /* v36~v40 기존 패턴 — 계산 로직 그대로 */
    const legacy = []
      .concat(triggerPatterns(universe, excluded))
      .concat(sleepPatterns(universe, excluded))
      .concat(periodPatterns(universe, excluded))
      .concat(bpPatterns());
    /* v41 3안 — 없어짐 · 약해짐 · 줄어듦 */
    const resolved = resolvedPatterns(universe);
    const resolvedNames = new Set(resolved.map(p => p.sym));
    resolved.forEach(p => excluded.delete(p.sym));           /* 매일 기록 중 제외에서 빼기 */
    const weakened = weakenedPatterns(universe, resolvedNames);
    weakened.forEach(p => excluded.delete(p.sym));
    const reduced = reducedPatterns(universe);

    const byStrength = (a, b) => (b.strength - a.strength) || (b.pct - a.pct);
    const dedupe = arr => {
      const seen = new Set();
      return arr.filter(p => { if (seen.has(p.title)) return false; seen.add(p.title); return true; });
    };
    /* 최대 8개 — 완화 3종을 종류별로 고르게 먼저(최대 4개), 기존 패턴이 나머지를 채운다.
       남는 자리가 있으면 완화 3종의 나머지를 뒤에 붙인다. */
    const groups = [resolved.slice().sort(byStrength), weakened.slice().sort(byStrength), reduced.slice().sort(byStrength)];
    const fresh = [];
    let added = true;
    while (fresh.length < 4 && added) {
      added = false;
      for (let i = 0; i < groups.length && fresh.length < 4; i++) {
        if (groups[i].length) { fresh.push(groups[i].shift()); added = true; }
      }
    }
    const freshAll = dedupe(fresh);
    const oldAll = dedupe(legacy.slice().sort(byStrength));
    let list = freshAll.slice(0, 4).concat(oldAll.slice(0, Math.max(0, 8 - freshAll.slice(0, 4).length)));
    if (list.length < 8) {
      const rest = [];
      groups.forEach(g => g.forEach(p => rest.push(p)));
      list = list.concat(dedupe(rest).slice(0, 8 - list.length));
    }
    return { list: list.slice(0, 8), excluded: Array.from(excluded) };
  }
  HL.patternInfo = function () { return analyzePatterns(); };
  HL.computePatterns = function () { return analyzePatterns().list; };

  /* ---------------- 칩 목록 ---------------- */
  function chipsData() {
    const bps = entries().filter(e => e.cat === 'bp').sort((a, b) => (a.date + a.time) < (b.date + b.time) ? -1 : 1);
    const groups = [];
    if (bps.length) {
      const last = bps[bps.length - 1];
      groups.push({
        cat: 'bp', label: '혈압', items: [{
          type: 'bp', key: 'bp', cat: 'bp', label: '혈압', count: bps.length, unit: '회',
          sub: '최근 ' + last.sys + '/' + last.dia
        }]
      });
    }
    const wts = HL.weightEntries();
    if (wts.length) {
      const last = wts.filter(e => e.weight != null).slice(-1)[0];
      groups.push({
        cat: 'weight', label: '체중 · 인바디', items: [{
          type: 'weight', key: 'weight', cat: 'weight', label: '체중·인바디', count: wts.length, unit: '회',
          sub: last ? last.weight + 'kg' : '', mini: last ? last.weight + 'kg' : ''
        }]
      });
    }
    const nights = HL.sleepNights();
    const sleepAll = entries().filter(e => e.cat === 'sleep');
    if (sleepAll.length) {
      const naps = sleepAll.filter(e => HL.isNapSleep(e));
      const avg = nights.length ? nights.reduce((a, e) => a + HL.sleepHours(e), 0) / nights.length : null;
      const sleepDays = Array.from(new Set(sleepAll.map(e => e.date))).length;
      const subBits = [];
      if (avg != null) subBits.push('평균 ' + HL.fmtHoursShort(avg));
      if (naps.length) subBits.push('낮잠 ' + naps.length + '회');
      groups.push({
        cat: 'sleep', label: '수면', items: [{
          type: 'sleep', key: 'sleep', cat: 'sleep', label: '수면', count: sleepDays, unit: '일',
          sub: subBits.join(' · '), mini: avg != null ? HL.fmtHoursShort(avg) : (naps.length ? '낮잠' : '')
        }]
      });
    }
    const syms = symptomList();
    if (syms.length) {
      const ordered = syms.slice().sort((a, b) => {
        const ia = PRIO_SYM.indexOf(a.name), ib = PRIO_SYM.indexOf(b.name);
        if (ia === -1 && ib === -1) return b.days - a.days;
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      });
      groups.push({
        cat: 'symptom', label: '증상',
        items: ordered.map(s => ({ type: 'symptom', key: s.name, cat: 'symptom', label: s.name, count: s.days, unit: '일' }))
      });
    }
    /* v28 — 컨디션은 증상과 따로 모아 본다 (5단계) */
    const condEntries = entries().filter(e => e.cat === 'condition');
    if (condEntries.length) {
      const cnt = {};
      const days = {};
      condEntries.forEach(e => {
        const lv = HL.condOf(e) || '보통';
        cnt[lv] = (cnt[lv] || 0) + 1;
        if (!days[lv]) days[lv] = new Set();
        days[lv].add(e.date);
      });
      const items = HL.COND_LEVELS.filter(L => cnt[L.label]).map(L => ({
        type: 'cat', key: L.label, cat: 'condition', label: L.label, count: days[L.label].size, unit: '일'
      }));
      if (items.length) groups.push({ cat: 'condition', label: '컨디션', items });
    }
    const catGroups = [
      ['caffeine', '카페인'], ['exercise', '운동'], ['food', '간식 · 야식'], ['med', '약'], ['hospital', '병원']
    ];
    catGroups.forEach(([cat, label]) => {
      const list = entries().filter(e => e.cat === cat);
      if (!list.length) return;
      const map = new Map();
      list.forEach(e => map.set(e.name, (map.get(e.name) || 0) + 1));
      groups.push({
        cat, label,
        items: Array.from(map.entries()).sort((a, b) => b[1] - a[1]).map(p => ({
          type: 'cat', key: p[0], cat, label: p[0], count: p[1], unit: '회'
        }))
      });
    });
    return groups;
  }

  /* ---------------- 월별 · 계절 ---------------- */
  function monthSeries(days) {
    const out = [];
    const base = HL.toDate(HL.today());
    const span = 5;   // 최근 6개월
    for (let i = span; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      const mk = d.getFullYear() + '-' + HL.pad(d.getMonth() + 1);
      out.push({ mk, label: (d.getMonth() + 1), n: 0, cur: i === 0 });
    }
    days.forEach(k => {
      const hit = out.find(m => m.mk === k.slice(0, 7));
      if (hit) hit.n++;
    });
    return out;
  }
  const seasonOf = m => (m === 12 || m <= 2) ? '겨울' : m <= 5 ? '봄' : m <= 8 ? '여름' : '가을';

  function seasonSeries(days) {
    const s = { '봄': 0, '여름': 0, '가을': 0, '겨울': 0 };
    days.forEach(k => { s[seasonOf(+k.slice(5, 7))]++; });
    return s;
  }

  /* ---------------- 차트 ---------------- */
  function bpChart(list) {
    const pts = list.slice(-20);
    if (pts.length < 2) {
      return '<div class="chart-empty" style="font-size:10px;color:#B5B1BC;font-weight:600;padding:10px 0">측정이 2번 이상 쌓이면 추이가 그려져요</div>';
    }
    const W = 330, H = 116, pl = 26, pr = 8, pt = 10, pb = 18;
    const sys = pts.map(p => p.sys), dia = pts.map(p => p.dia);
    let lo = Math.min.apply(null, dia) - 6, hi = Math.max.apply(null, sys) + 6;
    const X = i => pl + (W - pl - pr) * (pts.length === 1 ? .5 : i / (pts.length - 1));
    const Y = v => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
    let g = '';
    [0, .5, 1].forEach(f => {
      const v = Math.round(lo + (hi - lo) * f);
      g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="#EFEDE9" stroke-width="1"/>' +
        '<text class="axis" x="' + (pl - 4) + '" y="' + (Y(v) + 2.5).toFixed(1) + '" text-anchor="end">' + v + '</text>';
    });
    const path = arr => arr.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ');
    const area = path(sys) + ' L' + X(pts.length - 1).toFixed(1) + ' ' + Y(dia[dia.length - 1]).toFixed(1) +
      ' ' + dia.map((v, i) => 'L' + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).reverse().join(' ') + ' Z';
    const dots = pts.map((p, i) => '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p.sys).toFixed(1) + '" r="' + (i === pts.length - 1 ? 3.2 : 2.1) + '" fill="#E2675F"/>').join('');
    return '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="혈압 추이">' +
      g +
      '<path d="' + area + '" fill="#E2675F" fill-opacity=".075"/>' +
      '<path d="' + path(sys) + '" fill="none" stroke="#E2675F" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="' + path(dia) + '" fill="none" stroke="#E2675F" stroke-opacity=".48" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="3 3"/>' +
      dots +
      '<text class="lbl" x="' + pl + '" y="' + (H - 4) + '">' + HL.md(pts[0].date) + '</text>' +
      '<text class="lbl" x="' + (W - pr) + '" y="' + (H - 4) + '" text-anchor="end">' + HL.md(pts[pts.length - 1].date) + '</text>' +
      '</svg></div>';
  }

  function monthBars(series, color) {
    const max = Math.max(1, ...series.map(m => m.n));
    return '<div class="mbars" style="--c:' + color + '">' + series.map(m =>
      '<div class="mbar"><span class="mv">' + (m.n || '') + '</span>' +
      '<span class="col' + (m.n ? ' on' : '') + (m.cur ? ' cur' : '') + '" style="height:' + Math.max(2, Math.round((m.n / max) * 100)) + '%"></span>' +
      '<span class="ml">' + m.label + '</span></div>'
    ).join('') + '</div>';
  }

  function seasonBars(s, total, color) {
    return '<div class="season" style="--c:' + color + '">' + Object.keys(s).map(k => {
      const v = s[k];
      return '<div class="season-row"><span class="sn">' + k + '</span>' +
        '<span class="sbar"><i style="width:' + Math.max(v ? 6 : 0, Math.round((v / Math.max(1, total)) * 100)) + '%"></i></span>' +
        '<span class="sv">' + v + '일 ' + (total ? Math.round(v / total * 100) : 0) + '%</span></div>';
    }).join('') + '</div>';
  }

  /* ---------------- 항목 상세 ---------------- */
  function backRow() {
    /* v39 — 하루 카드 카테고리 이름을 눌러 들어온 상세는 뒤로 가기를 누르면 기록(달력) 탭으로 돌아간다 */
    const toCal = HL.state.detailBack === 'calendar';
    return '<div class="back-row"><button class="back-btn" type="button" data-detail-back>' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>' +
      (toCal ? '기록으로' : '항목별 몰아보기') + '</button></div>';
  }

  function bpDetail() {
    const list = entries().filter(e => e.cat === 'bp' && e.sys)
      .sort((a, b) => (a.date + a.time) < (b.date + b.time) ? -1 : 1);
    if (!list.length) return backRow() + '<section class="card dtop" style="--c:' + HL.CAT.bp.color + ';--t:' + HL.CAT.bp.tint + ';--d:' + HL.CAT.bp.deep + '">' +
      '<span class="dtop-eyebrow"><i></i>혈압 몰아보기</span>' +
      '<h2>혈압 <span class="unit">기록 없음</span></h2>' +
      '<div class="dsub">아직 혈압 기록이 없어요. 하루 카드의 혈압 칸에서 남겨 보세요.</div></section>';
    const sys = list.map(e => e.sys), dia = list.map(e => e.dia);
    const avgS = Math.round(sys.reduce((a, b) => a + b, 0) / sys.length);
    const avgD = Math.round(dia.reduce((a, b) => a + b, 0) / dia.length);
    const maxS = Math.max.apply(null, sys), minS = Math.min.apply(null, sys);
    const maxE = list.filter(e => e.sys === maxS).slice(-1)[0];
    const minE = list.filter(e => e.sys === minS).slice(-1)[0];
    const last30 = list.filter(e => e.date >= HL.addDays(HL.today(), -29));
    const avg30 = last30.length ? Math.round(last30.reduce((a, e) => a + e.sys, 0) / last30.length) + '/' + Math.round(last30.reduce((a, e) => a + e.dia, 0) / last30.length) : '-';

    const rows = list.slice().reverse().map(e => {
      const pi = HL.periodInfo(e.date);
      const tags = [];
      if (pi && ['start', 'in', 'end'].indexOf(pi.kind) !== -1) tags.push('생리 ' + pi.day + '일째');
      if (entries().some(x => x.date === e.date && x.cat === 'caffeine' && (x.time || '') <= (e.time || '99:99'))) tags.push('카페인');
      return '<div class="dlrow">' +
        '<div class="dl-when"><b>' + HL.md(e.date) + '</b> ' + esc(e.time || '') + '</div>' +
        '<div class="dl-what"><div class="nm">' + e.sys + ' / ' + e.dia + '</div>' +
        '<div class="mt">' + (tags.length ? tags.join(' · ') : (e.memo || '측정')) + '</div></div>' +
        '<div class="dl-val">' + (e.pulse ? '♥ ' + e.pulse : '') + '</div></div>';
    }).join('');

    /* 수면과의 겹침 (전날 잠이 6시간 미만인 날 vs 그 외) */
    const withSleep = list.map(e => ({ e, h: (function () {
      const s = HL.sleepBefore(e.date);
      return s ? HL.sleepHours(s) : null;
    })() })).filter(x => x.h != null);
    const shortSet = withSleep.filter(x => x.h < HL.SLEEP_SHORT_H);
    const restSet = withSleep.filter(x => x.h >= HL.SLEEP_SHORT_H);
    const avgOf = arr => arr.length ? Math.round(arr.reduce((a, x) => a + x.e.sys, 0) / arr.length) + ' / ' + Math.round(arr.reduce((a, x) => a + x.e.dia, 0) / arr.length) : '-';
    const sleepLink = (shortSet.length >= 2 && restSet.length >= 2)
      ? '<section class="card lnk" style="--c:' + HL.CAT.sleep.color + '"><h3>전날 수면과 겹쳐 보기 <span class="n">' + withSleep.length + '회</span></h3>' +
        '<div class="lnk-row"><span class="lnk-k">전날 수면 6시간 미만</span>' +
        '<span class="lnk-bar"><i style="width:' + Math.round(shortSet.length / withSleep.length * 100) + '%"></i></span>' +
        '<span class="lnk-v">' + shortSet.length + '회 · ' + avgOf(shortSet) + '</span></div>' +
        '<div class="lnk-row"><span class="lnk-k">전날 수면 6시간 이상</span>' +
        '<span class="lnk-bar"><i style="width:' + Math.round(restSet.length / withSleep.length * 100) + '%"></i></span>' +
        '<span class="lnk-v">' + restSet.length + '회 · ' + avgOf(restSet) + '</span></div>' +
        '<p class="lnk-note">잠이 짧았던 다음 날 혈압 평균과 그 외 날의 평균을 실제 기록으로 비교한 값이에요.</p></section>'
      : '';

    return backRow() +
      '<section class="card dtop" style="--c:' + HL.CAT.bp.color + ';--t:' + HL.CAT.bp.tint + ';--d:' + HL.CAT.bp.deep + '">' +
      '<span class="dtop-eyebrow"><i></i>혈압 몰아보기</span>' +
      '<h2>혈압 <span class="unit">' + list.length + '회 측정</span></h2>' +
      '<div class="dsub">최근 측정 ' + HL.md(list[list.length - 1].date) + ' ' + esc(list[list.length - 1].time) + ' · ' + list[list.length - 1].sys + '/' + list[list.length - 1].dia + '</div>' +
      '<div class="stats">' +
      '<div class="stat"><b>' + avgS + '<small>/' + avgD + '</small></b><span>평균</span></div>' +
      '<div class="stat"><b>' + maxS + '<small>/' + maxE.dia + '</small></b><span>최고 ' + HL.md(maxE.date) + '</span></div>' +
      '<div class="stat"><b>' + minS + '<small>/' + minE.dia + '</small></b><span>최저 ' + HL.md(minE.date) + '</span></div>' +
      '</div>' +
      '<div class="chart-wrap"><div class="chart-head"><span>수축기 · 이완기 추이</span><span class="k"><i>수축기</i><i style="opacity:.55">이완기</i></span></div>' +
      bpChart(list) + '</div>' +
      '<div class="dsub" style="margin-top:9px">최근 30일 평균 <b style="color:#A5372F">' + avg30 + '</b> · 맥박 ' + (list[list.length - 1].pulse || '-') + '</div>' +
      '</section>' +
      sleepLink +
      '<section class="card dlist"><div class="dsec-title">전체 기록 ' + list.length + '회</div>' + rows + '</section>';
  }

  /* ---------------- 체중 · 인바디 몰아보기 ---------------- */
  function numList(list, key) {
    return list.filter(e => e[key] != null && isFinite(e[key])).map(e => ({ e, v: +e[key] }));
  }
  function seriesStats(pts) {
    if (!pts.length) return null;
    const vs = pts.map(p => p.v);
    const max = Math.max.apply(null, vs), min = Math.min.apply(null, vs);
    return {
      n: pts.length, avg: vs.reduce((a, b) => a + b, 0) / vs.length,
      max, min, maxAt: pts[vs.indexOf(max)].e, minAt: pts[vs.indexOf(min)].e,
      first: pts[0], last: pts[pts.length - 1],
      delta: Math.round((pts[pts.length - 1].v - pts[0].v) * 10) / 10
    };
  }
  const signed = (v, digits) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(Math.round(v * Math.pow(10, digits || 1)) / Math.pow(10, digits || 1));

  /* 세 계열을 각자의 범위로 정규화해 한 화면에 */
  function weightLine(pts) {
    if (pts.length < 2) {
      return '<div class="chart-empty" style="font-size:10px;color:#B5B1BC;font-weight:600;padding:10px 0">기록이 2번 이상 쌓이면 추이가 그려져요</div>';
    }
    const W = 330, H = 116, pl = 26, pr = 8, pt = 10, pb = 18;
    const vs = pts.map(p => p.v);
    let lo = Math.min.apply(null, vs) - 0.6, hi = Math.max.apply(null, vs) + 0.6;
    const X = i => pl + (W - pl - pr) * (i / (pts.length - 1));
    const Y = v => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
    let g = '';
    [0, .5, 1].forEach(f => {
      const v = Math.round((lo + (hi - lo) * f) * 10) / 10;
      g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="#EFEDE9" stroke-width="1"/>' +
        '<text class="axis" x="' + (pl - 4) + '" y="' + (Y(v) + 2.5).toFixed(1) + '" text-anchor="end">' + v + '</text>';
    });
    const path = pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(' ');
    const area = path + ' L' + X(pts.length - 1).toFixed(1) + ' ' + (H - pb) + ' L' + X(0).toFixed(1) + ' ' + (H - pb) + ' Z';
    const dots = pts.map((p, i) => '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p.v).toFixed(1) + '" r="' + (i === pts.length - 1 ? 3.2 : 2.1) + '" fill="#5B5FD6"/>').join('');
    return '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="체중 추이">' + g +
      '<path d="' + area + '" fill="#5B5FD6" fill-opacity=".07"/>' +
      '<path d="' + path + '" fill="none" stroke="#5B5FD6" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>' + dots +
      '<text class="lbl" x="' + pl + '" y="' + (H - 4) + '">' + HL.md(pts[0].e.date) + '</text>' +
      '<text class="lbl" x="' + (W - pr) + '" y="' + (H - 4) + '" text-anchor="end">' + HL.md(pts[pts.length - 1].e.date) + '</text>' +
      '</svg></div>';
  }

  /* 보조 지표: 작은 스파크라인 + 처음·최근 값 */
  function miniTrend(pts, color, unit) {
    if (!pts.length) return '';
    const W = 92, H = 24, pad = 3;
    const vs = pts.map(p => p.v);
    let lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs);
    if (hi === lo) { hi = lo + 1; lo -= 1; }
    const X = i => pad + (W - pad * 2) * (pts.length === 1 ? .5 : i / (pts.length - 1));
    const Y = v => pad + (H - pad * 2) * (1 - (v - lo) / (hi - lo));
    const d = pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(' ');
    const first = pts[0].v, last = pts[pts.length - 1].v;
    return '<div class="mini-trend" style="--c:' + color + '">' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="' + X(pts.length - 1).toFixed(1) + '" cy="' + Y(last).toFixed(1) + '" r="2.4" fill="' + color + '"/></svg>' +
      '<span class="mt-v"><b>' + last + unit + '</b><small>' + signed(last - first) + ' (처음 ' + first + unit + ')</small></span></div>';
  }

  function weightDetail() {
    const C = HL.CAT.weight;
    const list = HL.weightEntries();
    const head = backRow() +
      '<section class="card dtop" style="--c:' + C.color + ';--t:' + C.tint + ';--d:' + C.deep + '">' +
      '<span class="dtop-eyebrow"><i></i>체중 · 인바디 몰아보기</span>';
    if (!list.length) {
      return head + '<h2>체중 · 인바디</h2><div class="dsub">아직 기록이 없어요. `체중 52.4`처럼 한 줄로 남겨 보세요.</div></section>';
    }
    const w = seriesStats(numList(list, 'weight'));
    const f = seriesStats(numList(list, 'fatPct'));
    const m = seriesStats(numList(list, 'muscle'));
    const lastE = list[list.length - 1];
    const lastW = w ? w.last.v : null;
    const rows = list.slice().reverse().map(e => {
      const bits = [];
      if (e.muscle != null) bits.push('골격근 ' + e.muscle + 'kg');
      if (e.fatPct != null) bits.push('체지방 ' + e.fatPct + '%');
      if (e.fatMass != null) bits.push('체지방량 ' + e.fatMass + 'kg');
      if (e.visceral != null) bits.push('내장지방 ' + e.visceral);
      if (e.memo) bits.push(e.memo);
      return '<div class="dlrow wrow" data-entry-id="' + e.id + '">' +
        (e.photo
          ? '<button class="wthumb" type="button" data-file="' + esc(e.photo.id) + '" data-thumb="' + esc(e.photo.id) + '" aria-label="인바디 결과지 열기"></button>'
          : '<span class="wthumb blank" aria-hidden="true"></span>') +
        '<div class="dl-when"><b>' + HL.md(e.date) + '</b> ' + esc(e.time || '') + '</div>' +
        '<div class="dl-what"><div class="nm">' + (e.weight != null ? e.weight + '<small>kg</small>' : '인바디') + '</div>' +
        '<div class="mt">' + bits.map(esc).join(' · ') + '</div></div>' +
        '<div class="dl-val">' + (e.fatPct != null ? e.fatPct + '<small>%</small>' : '·') + '</div></div>';
    }).join('');

    return head +
      '<h2>체중 <span class="unit">' + list.length + '회 측정</span></h2>' +
      '<div class="dsub">최근 ' + HL.md(lastE.date) + ' ' + esc(lastE.time || '') + (lastW != null ? ' · ' + lastW + 'kg' : '') + '</div>' +
      '<div class="stats four">' +
      '<div class="stat"><b>' + (lastW != null ? lastW : '-') + '<small>kg</small></b><span>최근 체중</span></div>' +
      '<div class="stat"><b>' + (w ? w.avg.toFixed(1) : '-') + '<small>kg</small></b><span>평균</span></div>' +
      '<div class="stat"><b>' + (w ? w.max : '-') + '<small>kg</small></b><span>최고 ' + (w ? HL.md(w.maxAt.date) : '') + '</span></div>' +
      '<div class="stat"><b>' + (w ? w.min : '-') + '<small>kg</small></b><span>최저 ' + (w ? HL.md(w.minAt.date) : '') + '</span></div>' +
      '</div>' +
      '<div class="wdelta">' +
      (w ? '<span class="wd"><b>체중 ' + signed(w.delta) + 'kg</b> ' + HL.md(w.first.e.date) + ' → ' + HL.md(w.last.e.date) + '</span>' : '') +
      (f ? '<span class="wd"><b>체지방률 ' + signed(f.delta) + '%</b> 평균 ' + f.avg.toFixed(1) + '%</span>' : '') +
      (m ? '<span class="wd"><b>골격근 ' + signed(m.delta) + 'kg</b> 평균 ' + m.avg.toFixed(1) + 'kg</span>' : '') +
      '</div>' +
      '<div class="chart-wrap"><div class="chart-head"><span>체중 추이</span><span class="k"><i>kg · 최근 ' + Math.min(20, list.length) + '회</i></span></div>' +
      weightLine(numList(list, 'weight').slice(-20)) +
      '</div>' +
      ((f || m) ? '<div class="mini-trends">' +
        (((f ? numList(list, 'fatPct') : null)) ? '<div class="mt-row"><span class="mt-k">체지방률</span>' + miniTrend(numList(list, 'fatPct'), '#D98A4A', '%') + '</div>' : '') +
        (((m ? numList(list, 'muscle') : null)) ? '<div class="mt-row"><span class="mt-k">골격근량</span>' + miniTrend(numList(list, 'muscle'), '#2E9C87', 'kg') + '</div>' : '') +
        '</div>' : '') +
      '</section>' +
      '<section class="card dlist wlist"><div class="dsec-title">전체 기록 ' + list.length + '회 · 최근 순</div>' + rows + '</section>';
  }

  /* ---------------- 수면 몰아보기 ---------------- */
  function sleepChart(nights) {
    const pts = nights.slice(-16);
    if (pts.length < 2) {
      return '<div class="chart-empty" style="font-size:10px;color:#B5B1BC;font-weight:600;padding:10px 0">기록이 2번 이상 쌓이면 추이가 그려져요</div>';
    }
    const W = 330, H = 112, pl = 22, pr = 6, pt = 10, pb = 18;
    const vs = pts.map(e => HL.sleepHours(e));
    const hi = Math.max(9, Math.ceil(Math.max.apply(null, vs)) + .5);
    const Y = v => pt + (H - pt - pb) * (1 - v / hi);
    const bw = (W - pl - pr) / pts.length;
    let g = '';
    [0, 3, 6, 9].forEach(v => {
      if (v > hi) return;
      const y = Y(v).toFixed(1);
      g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '" stroke="' + (v === 6 ? '#C9CBDD' : '#EFEDE9') + '" stroke-width="1"' + (v === 6 ? ' stroke-dasharray="3 3"' : '') + '/>' +
        '<text class="axis" x="' + (pl - 4) + '" y="' + (Y(v) + 2.5).toFixed(1) + '" text-anchor="end">' + v + '</text>';
    });
    let bars = '';
    pts.forEach((e, i) => {
      const v = HL.sleepHours(e);
      const x = pl + bw * i + bw * .18;
      const w = bw * .64;
      const y = Y(v);
      const short = v < HL.SLEEP_SHORT_H;
      bars += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(1, (H - pb) - y).toFixed(1) + '" rx="2" fill="' + (short ? '#B9A27A' : '#4F5D85') + '" fill-opacity=".9"/>';
    });
    return '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="수면 시간 추이">' + g + bars +
      '<text class="lbl" x="' + pl + '" y="' + (H - 4) + '">' + HL.md(pts[0].date) + '</text>' +
      '<text class="lbl" x="' + (W - pr) + '" y="' + (H - 4) + '" text-anchor="end">' + HL.md(pts[pts.length - 1].date) + '</text>' +
      '</svg></div>';
  }

  /* 시각 기록이 있는 날들의 평균 시각 (잠든 시각은 자정을 넘긴 것으로 보고 더한다) */
  function avgClock(list, key, isBed) {
    const mins = list.map(e => HL.timeToMin(e[key])).filter(m => m != null)
      .map(m => (isBed && m < 12 * 60) ? m + 1440 : m);
    if (!mins.length) return null;
    const avg = Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) % 1440;
    const hh = Math.floor(avg / 60), mm = avg % 60;
    return HL.fmtTime((hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm);
  }

  function sleepDetail() {
    const C = HL.CAT.sleep;
    const all = entries().filter(e => e.cat === 'sleep').sort((a, b) => (a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1);
    const head = backRow() +
      '<section class="card dtop" style="--c:' + C.color + ';--t:' + C.tint + ';--d:' + C.deep + '">' +
      '<span class="dtop-eyebrow"><i></i>수면 몰아보기</span>';
    if (!all.length) {
      return head + '<h2>수면</h2><div class="dsub">아직 기록이 없어요. `어젯밤 6시간 30분 잤어`처럼 남겨 보세요.</div></section>';
    }
    const nights = HL.sleepNights();
    const naps = all.filter(e => HL.isNapSleep(e));
    const napH = naps.map(e => HL.sleepHours(e)).filter(v => v != null);
    const napAvg = napH.length ? napH.reduce((a, b) => a + b, 0) / napH.length : null;
    const vs = nights.map(e => HL.sleepHours(e));
    const avg = vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
    const last7 = nights.filter(e => e.date >= HL.addDays(HL.today(), -6));
    const avg7 = last7.length ? last7.reduce((a, e) => a + HL.sleepHours(e), 0) / last7.length : null;
    const minE = nights.length ? nights.reduce((a, e) => HL.sleepHours(e) < HL.sleepHours(a) ? e : a) : null;
    const maxE = nights.length ? nights.reduce((a, e) => HL.sleepHours(e) > HL.sleepHours(a) ? e : a) : null;
    const shortN = vs.filter(v => v < HL.SLEEP_SHORT_H).length;
    const quality = { '좋음': 0, '보통': 0, '설침': 0 };
    let woke = 0, wokeN = 0;
    /* v38 — 수면 질·깬 횟수 평균은 밤잠만 센다(낮잠의 '보통'까지 섞지 않게) */
    nights.forEach(e => {
      if (e.quality && quality[e.quality] != null) quality[e.quality]++;
      if (e.wakes != null) { woke += e.wakes; wokeN++; }
    });
    const rows = all.slice().reverse().map(e => {
      const h = HL.sleepHours(e);
      const np = HL.isNapSleep(e);
      const bits = [];
      if (e.wakes != null) bits.push('깬 ' + e.wakes + '번');
      /* 낮잠에는 수면 질(설침 등)을 붙이지 않는다 */
      if (!np && e.quality) bits.push(e.quality);
      if (e.memo) bits.push(e.memo);
      const short = !np && h != null && h < HL.SLEEP_SHORT_H;
      const range = HL.sleepRange(e) ||
        (e.sleepStart && !e.sleepEnd ? (np ? '' : '취침 ') + HL.fmtTime(e.sleepStart) : e.sleepEnd && !e.sleepStart ? (np ? '' : '기상 ') + HL.fmtTime(e.sleepEnd) : '');
      /* v19 — 기상 시간 옆에 수면 시간을 함께 · v38 — 낮잠은 '낮잠 14:00 → 15:30 · 1시간 30분' */
      const nm = np ? ('낮잠' + (range ? ' ' + range : '') + (h != null ? (range ? ' · ' : ' ') + HL.fmtHours(h) : ''))
        : h == null ? (e.sleepStart && !e.sleepEnd ? '취침 ' + HL.fmtTime(e.sleepStart) : '수면')
        : (e.sleepEnd ? '기상 ' + HL.fmtTime(e.sleepEnd) + ' · ' + HL.fmtHours(h) : HL.fmtHours(h));
      return '<div class="dlrow srow" data-entry-id="' + e.id + '">' +
        '<div class="dl-when"><b>' + HL.md(e.date) + '</b><span>' + esc(range || e.time || '') + '</span></div>' +
        '<div class="dl-what"><div class="nm">' + esc(nm) + '</div>' +
        '<div class="mt">' + (bits.length ? bits.map(esc).join(' · ') : (np ? '낮잠 기록' : '수면 기록')) + '</div></div>' +
        '<div class="dl-val"' + (short ? ' style="color:#B08A3E"' : '') + '>' + (h != null ? HL.fmtHoursShort(h) : '·') + '</div></div>';
    }).join('');

    const timed = nights.filter(e => e.sleepStart && e.sleepEnd);
    const avgStart = avgClock(timed, 'sleepStart', true);
    const avgEnd = avgClock(timed, 'sleepEnd', false);

    return head +
      '<h2>수면 <span class="unit">' + Array.from(new Set(all.map(e => e.date))).length + '일 기록' + (naps.length ? ' · 낮잠 ' + naps.length + '회' : '') + '</span></h2>' +
      '<div class="dsub">최근 ' + (nights.length ? HL.md(nights[nights.length - 1].date) : '-') + ' · 6시간 미만 ' + shortN + '일' +
        (naps.length ? ' · 낮잠 평균 ' + (napAvg != null ? HL.fmtHoursShort(napAvg) : '-') : '') + '</div>' +
      '<div class="stats four">' +
      '<div class="stat"><b>' + (avg7 != null ? HL.fmtHoursShort(avg7) : '-') + '</b><span>최근 7일 평균</span></div>' +
      '<div class="stat"><b>' + (avg != null ? HL.fmtHoursShort(avg) : '-') + '</b><span>전체 평균</span></div>' +
      '<div class="stat"><b>' + (minE ? HL.fmtHoursShort(HL.sleepHours(minE)) : '-') + '</b><span>최단 ' + (minE ? HL.md(minE.date) : '') + '</span></div>' +
      '<div class="stat"><b>' + (maxE ? HL.fmtHoursShort(HL.sleepHours(maxE)) : '-') + '</b><span>최장 ' + (maxE ? HL.md(maxE.date) : '') + '</span></div>' +
      '</div>' +
      (timed.length ? '<div class="wdelta times" id="sleepTimes"><span class="wd"><b>잠든 시각 평균</b> ' + esc(avgStart || '-') + '</span>' +
        '<span class="wd"><b>일어난 시각 평균</b> ' + esc(avgEnd || '-') + '</span>' +
        '<span class="wd"><b>시각 기록</b> ' + timed.length + '일</span></div>' : '') +
      '<div class="chart-wrap"><div class="chart-head"><span>수면 시간 추이</span><span class="k"><i>점선 6시간</i></span></div>' +
      sleepChart(nights) + '</div>' +
      '<div class="wdelta">' +
      '<span class="wd"><b>6시간 미만 ' + shortN + '일</b> 전체 ' + (vs.length || 0) + '일 중</span>' +
      (wokeN ? '<span class="wd"><b>깬 횟수</b> 하루 평균 ' + (Math.round((woke / wokeN) * 10) / 10) + '번</span>' : '') +
      ((quality['좋음'] + quality['보통'] + quality['설침']) ? '<span class="wd"><b>수면 질</b> 좋음 ' + quality['좋음'] + ' · 보통 ' + quality['보통'] + ' · 설침 ' + quality['설침'] + '</span>' : '') +
      (naps.length ? '<span class="wd"><b>낮잠</b> ' + naps.length + '회' + (napAvg != null ? ' · 평균 ' + HL.fmtHoursShort(napAvg) : '') + '</span>' : '') +
      '</div>' +
      '</section>' +
      '<section class="card dlist"><div class="dsec-title">전체 기록 ' + all.length + '건 · 최근 순</div>' + rows + '</section>';
  }

  function symptomDetail(name) {
    const list = entries().filter(e => e.cat === 'symptom' && e.name === name)
      .sort((a, b) => (a.date + a.time) < (b.date + b.time) ? -1 : 1);
    const days = symptomDays(name);
    const C = HL.CAT.symptom;
    const color = name === '불면' ? '#9E8EE0' : name === '졸림' ? '#C8A24E' : C.color;
    const mSeries = monthSeries(days);
    const sSeries = seasonSeries(days);
    const last30 = days.filter(d => d >= HL.addDays(HL.today(), -29)).length;

    /* 연결 */
    const win = periodWindow();
    const inPeriod = days.filter(d => win.has(d)).length;
    const caffPrev = days.filter(d => entries().some(x => x.date === HL.addDays(d, -1) && x.cat === 'caffeine')).length;
    const nightPrev = days.filter(d => entries().some(x => x.date === HL.addDays(d, -1) && x.cat === 'food' && HL.foodTagsOf(x).indexOf('야식') !== -1)).length;
    const bpSame = entries().filter(e => e.cat === 'bp' && days.indexOf(e.date) !== -1);
    const bpAvg = bpSame.length ? Math.round(bpSame.reduce((a, e) => a + e.sys, 0) / bpSame.length) + ' / ' + Math.round(bpSame.reduce((a, e) => a + e.dia, 0) / bpSame.length) : null;
    const sleepPrev = days.map(d => {
      const s = HL.sleepBefore(d);
      return s ? HL.sleepHours(s) : null;
    }).filter(v => v != null);
    const shortNights = sleepPrev.filter(v => v < HL.SLEEP_SHORT_H).length;
    const sleepAvg = sleepPrev.length ? sleepPrev.reduce((a, b) => a + b, 0) / sleepPrev.length : null;

    const lnkRows = [];
    if (HL.periods().length) lnkRows.push(['생리 전후', inPeriod + ' / ' + days.length + '일', days.length ? Math.round(inPeriod / days.length * 100) : 0]);
    if (caffPrev) lnkRows.push(['전날 카페인', caffPrev + ' / ' + days.length + '일', Math.round(caffPrev / days.length * 100)]);
    if (nightPrev) lnkRows.push(['전날 야식', nightPrev + ' / ' + days.length + '일', Math.round(nightPrev / days.length * 100)]);
    if (sleepPrev.length) lnkRows.push(['전날 수면 6시간↓', shortNights + ' / ' + sleepPrev.length + '일', Math.round(shortNights / sleepPrev.length * 100)]);
    const rows = list.slice().reverse().map(e => {
      const pi = HL.periodInfo(e.date);
      const bits = [e.intensity, e.detail];
      if (pi && ['start', 'in', 'end'].indexOf(pi.kind) !== -1) bits.push('생리 ' + pi.day + '일째');
      return '<div class="dlrow">' +
        '<div class="dl-when"><b>' + HL.md(e.date) + '</b> ' + esc(e.time || '') + '</div>' +
        '<div class="dl-what"><div class="nm">' + esc(e.name) + '</div>' +
        '<div class="mt">' + bits.filter(Boolean).map(esc).join(' · ') + '</div></div>' +
        '<div class="dl-val">' + (e.intensity || '·') + '</div></div>';
    }).join('');

    return backRow() +
      '<section class="card dtop" style="--c:' + color + ';--t:' + C.tint + ';--d:' + C.deep + '">' +
      '<span class="dtop-eyebrow"><i></i>증상 몰아보기</span>' +
      '<h2>' + esc(name) + ' <span class="unit">' + days.length + '일 기록</span></h2>' +
      '<div class="dsub">총 ' + list.length + '회 · 최근 ' + (days.length ? HL.md(days[days.length - 1]) : '-') + ' · 최근 30일 ' + last30 + '일</div>' +
      '<div class="stats four">' +
      '<div class="stat"><b>' + days.length + '<small>일</small></b><span>기록한 날</span></div>' +
      '<div class="stat"><b>' + (inPeriod || 0) + '<small>일</small></b><span>생리 전후</span></div>' +
      '<div class="stat"><b>' + (bpAvg || '-') + '</b><span>그날 혈압 평균</span></div>' +
      '<div class="stat"><b>' + (sleepAvg != null ? HL.fmtHoursShort(sleepAvg) : '-') + '</b><span>전날 수면 평균</span></div>' +
      '</div>' +
      '<div class="chart-wrap"><div class="chart-head"><span>월별 발생</span><span class="k"><i>발생일</i></span></div>' +
      monthBars(mSeries, color) + '</div>' +
      '<div class="chart-wrap" style="margin-top:4px"><div class="chart-head"><span>계절별 분포</span><span class="k"><i>' + days.length + '일 기준</i></span></div>' +
      seasonBars(sSeries, days.length, color) + '</div>' +
      '</section>' +
      (lnkRows.length ? '<section class="card lnk" style="--c:' + color + '"><h3>함께 볼 기록 <span class="n">겹침</span></h3>' +
        lnkRows.map(r => '<div class="lnk-row"><span class="lnk-k">' + r[0] + '</span>' +
          '<span class="lnk-bar"><i style="width:' + r[2] + '%"></i></span>' +
          '<span class="lnk-v">' + r[1] + '</span></div>').join('') +
        (days.length < 3 ? '<p class="lnk-note">기록이 3일 이상 쌓이면 겹침이 더 또렷해져요.</p>' : '') +
        '</section>' : '') +
      '<section class="card dlist"><div class="dsec-title">전체 기록 ' + list.length + '회 · 최근 순</div>' + rows + '</section>';
  }

  function catDetail(cat, name) {
    const C = HL.CAT[cat];
    const list = entries().filter(e => e.cat === cat && e.name === name)
      .sort((a, b) => (a.date + a.time) < (b.date + b.time) ? -1 : 1);
    const days = Array.from(new Set(list.map(e => e.date))).sort();
    const mSeries = monthSeries(days);
    const sSeries = seasonSeries(days);
    const rows = list.slice().reverse().map(e => {
      const rs = HL.reasonsOf(e);
      const bits = (rs.length ? [rs.join(' · ')] : []).concat([e.detail, e.rx, e.cost ? Number(e.cost).toLocaleString('ko-KR') + '원' : '', e.memo]).filter(Boolean);
      return '<div class="dlrow">' +
        '<div class="dl-when"><b>' + HL.md(e.date) + '</b> ' + esc(e.time || '') + '</div>' +
        '<div class="dl-what"><div class="nm">' + esc(e.name) + '</div>' +
        '<div class="mt">' + bits.map(esc).join(' · ') + '</div></div>' +
        '<div class="dl-val">' + C.short + '</div></div>';
    }).join('');
    return backRow() +
      '<section class="card dtop" style="--c:' + C.color + ';--t:' + C.tint + ';--d:' + C.deep + '">' +
      '<span class="dtop-eyebrow"><i></i>' + C.label + ' 몰아보기</span>' +
      '<h2>' + esc(name) + ' <span class="unit">' + list.length + '회</span></h2>' +
      '<div class="dsub">' + days.length + '일 기록 · 최근 ' + (days.length ? HL.md(days[days.length - 1]) : '-') + '</div>' +
      '<div class="stats">' +
      '<div class="stat"><b>' + list.length + '<small>회</small></b><span>전체 기록</span></div>' +
      '<div class="stat"><b>' + days.length + '<small>일</small></b><span>기록한 날</span></div>' +
      '<div class="stat"><b>' + (list.filter(e => e.date >= HL.addDays(HL.today(), -29)).length) + '<small>회</small></b><span>최근 30일</span></div>' +
      '</div>' +
      '<div class="chart-wrap"><div class="chart-head"><span>월별 기록</span><span class="k"><i>기록</i></span></div>' +
      monthBars(mSeries, C.color) + '</div>' +
      '<div class="chart-wrap" style="margin-top:4px"><div class="chart-head"><span>계절별 분포</span></div>' +
      seasonBars(sSeries, days.length, C.color) + '</div>' +
      '</section>' +
      '<section class="card dlist"><div class="dsec-title">전체 기록 ' + list.length + '회 · 최근 순</div>' + rows + '</section>';
  }

  /* ---------------- v39 — 카테고리 전체 몰아보기 ----------------
     하루 카드 줄 앞쪽 카테고리 이름(라벨)을 누르면 들어오는 화면.
     수면·체중·혈압은 위의 전용 몰아보기(sleepDetail·weightDetail·bpDetail)를 쓰고,
     증상·컨디션·운동·간식·카페인·약·메모·생리는 여기서 카테고리 전체 기록을 최근 순으로 모아 보여 준다. */
  const CAT_EMPTY = {
    symptom: '아직 증상 기록이 없어요. 하루 카드의 증상 칸에서 남겨 보세요.',
    condition: '아직 컨디션 기록이 없어요. 하루 카드의 컨디션 5단계를 눌러 남겨 보세요.',
    exercise: '아직 운동 기록이 없어요. 하루 카드의 운동 칸에서 남겨 보세요.',
    food: '아직 간식 기록이 없어요. 하루 카드의 간식 칸에서 남겨 보세요.',
    caffeine: '아직 카페인 기록이 없어요. 하루 카드의 카페인 칸에서 남겨 보세요.',
    memo: '아직 메모 기록이 없어요. 하루 카드의 메모 칸에서 남겨 보세요.'
  };

  function catRowHtml(e, main, bits, val) {
    return '<div class="dlrow">' +
      '<div class="dl-when"><b>' + HL.md(e.date) + '</b> ' + esc(e.time || '') + '</div>' +
      '<div class="dl-what"><div class="nm">' + esc(main) + '</div>' +
      (bits ? '<div class="mt">' + esc(bits) + '</div>' : '') + '</div>' +
      '<div class="dl-val">' + esc(val || '·') + '</div></div>';
  }
  function topCounts(list, keyOf, limit) {
    const map = new Map();
    list.forEach(e => { const k = keyOf(e); if (!k) return; map.set(k, (map.get(k) || 0) + 1); });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, limit || 6);
  }

  function catAllDetail(cat) {
    if (cat === 'period') return periodAllDetail();
    if (cat === 'med') return medAllDetail();
    const C = HL.CAT[cat] || HL.CAT.symptom;
    const head = backRow() +
      '<section class="card dtop" style="--c:' + C.color + ';--t:' + C.tint + ';--d:' + C.deep + '">' +
      '<span class="dtop-eyebrow"><i></i>' + esc(C.label) + ' 몰아보기</span>';
    const all = entries().filter(e => e && e.cat === cat && !(cat === 'symptom' && e.name === '수면'))
      .sort((a, b) => ((a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1));
    if (!all.length) {
      return head + '<h2>' + esc(C.label) + '</h2><div class="dsub">' + (CAT_EMPTY[cat] || '아직 기록이 없어요.') + '</div></section>';
    }
    const days = Array.from(new Set(all.map(e => e.date))).sort();
    const mSeries = monthSeries(days);
    const sSeries = seasonSeries(days);
    const last = all[all.length - 1];
    const n30 = all.filter(e => e.date >= HL.addDays(HL.today(), -29)).length;

    let rows = '', extra = '';
    if (cat === 'symptom') {
      const top = topCounts(all, e => e.name, 6);
      extra = '<div class="wdelta">' + top.map(p => '<span class="wd"><b>' + esc(p[0]) + '</b>' + p[1] + '회</span>').join('') + '</div>';
      rows = all.slice().reverse().map(e => catRowHtml(e, e.name, [e.detail, e.memo].filter(Boolean).join(' · '), e.intensity || '증상')).join('');
    } else if (cat === 'condition') {
      const cnt = {};
      all.forEach(e => { const lv = HL.condOf(e) || '보통'; cnt[lv] = (cnt[lv] || 0) + 1; });
      extra = '<div class="wdelta">' + HL.COND_LEVELS.filter(L => cnt[L.label]).map(L => '<span class="wd"><b>' + L.label + '</b>' + cnt[L.label] + '일</span>').join('') + '</div>';
      rows = all.slice().reverse().map(e => catRowHtml(e, HL.condOf(e) || e.name || '컨디션', '', '컨디션')).join('');
    } else if (cat === 'exercise') {
      let mins = 0;
      all.forEach(e => {
        const d = String(e.detail || '');
        const h = d.match(/(\d{1,2})\s*시간/), m = d.match(/(\d{1,3})\s*분/);
        if (h) mins += (+h[1]) * 60;
        if (m) mins += +m[1];
      });
      const top = topCounts(all, e => e.name, 5);
      extra = '<div class="wdelta">' + (mins > 0 ? '<span class="wd"><b>총 운동 시간</b>' + esc(HL.fmtHours(mins / 60)) + '</span>' : '') +
        top.map(p => '<span class="wd"><b>' + esc(p[0]) + '</b>' + p[1] + '회</span>').join('') + '</div>';
      rows = all.slice().reverse().map(e => catRowHtml(e, e.name, [e.detail, e.intensity].filter(Boolean).join(' · '), C.short)).join('');
    } else if (cat === 'food') {
      const kinds = topCounts(all, e => HL.foodTagsOf(e).join(' · '), 4);
      const top = topCounts(all, e => e.name, 5);
      extra = '<div class="wdelta">' + kinds.map(p => '<span class="wd"><b>' + esc(p[0]) + '</b>' + p[1] + '회</span>').join('') +
        top.map(p => '<span class="wd"><b>' + esc(p[0]) + '</b>' + p[1] + '회</span>').join('') + '</div>';
      rows = all.slice().reverse().map(e => catRowHtml(e, HL.foodLabel(e), e.memo || '', C.short)).join('');
    } else if (cat === 'caffeine') {
      const top = topCounts(all, e => e.name, 5);
      extra = '<div class="wdelta">' + top.map(p => '<span class="wd"><b>' + esc(p[0]) + '</b>' + p[1] + '회</span>').join('') + '</div>';
      rows = all.slice().reverse().map(e => catRowHtml(e, e.name, e.detail, C.short)).join('');
    } else {
      rows = all.slice().reverse().map(e => catRowHtml(e, e.name || e.detail || '메모', (e.name ? e.detail : ''), C.short)).join('');
    }

    return head +
      '<h2>' + esc(C.label) + ' <span class="unit">' + days.length + '일 · ' + all.length + '회</span></h2>' +
      '<div class="dsub">최근 ' + HL.md(last.date) + ' · 최근 30일 ' + n30 + '회</div>' +
      '<div class="stats">' +
      '<div class="stat"><b>' + days.length + '<small>일</small></b><span>기록한 날</span></div>' +
      '<div class="stat"><b>' + all.length + '<small>회</small></b><span>전체 기록</span></div>' +
      '<div class="stat"><b>' + n30 + '<small>회</small></b><span>최근 30일</span></div>' +
      '</div>' + extra +
      '<div class="chart-wrap"><div class="chart-head"><span>월별 기록</span><span class="k"><i>기록</i></span></div>' +
      monthBars(mSeries, C.color) + '</div>' +
      '<div class="chart-wrap" style="margin-top:4px"><div class="chart-head"><span>계절별 분포</span></div>' +
      seasonBars(sSeries, days.length, C.color) + '</div>' +
      '</section>' +
      '<section class="card dlist"><div class="dsec-title">전체 기록 ' + all.length + '회 · 최근 순</div>' + rows + '</section>';
  }

  function medAllDetail() {
    const C = HL.CAT.med;
    const head = backRow() +
      '<section class="card dtop" style="--c:' + C.color + ';--t:' + C.tint + ';--d:' + C.deep + '">' +
      '<span class="dtop-eyebrow"><i></i>' + esc(C.label) + ' 몰아보기</span>';
    const meds = entries().filter(e => e && e.cat === 'med')
      .sort((a, b) => ((a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1));
    const supDays = Object.keys(HL.state.suppLog || {})
      .filter(d => HL.suppItemsFor(d).length > 0 && HL.suppDone(d).length > 0).sort();
    if (!meds.length && !supDays.length) {
      return head + '<h2>' + esc(C.label) + '</h2><div class="dsub">아직 약·영양제 기록이 없어요. 하루 카드에서 영양제를 체크하거나 약을 남겨 보세요.</div></section>';
    }
    const sup30 = supDays.filter(d => d >= HL.addDays(HL.today(), -29));
    const items = HL.suppItemsFor(HL.today());
    const lastSup = supDays[supDays.length - 1] || '';
    const lastMed = meds.length ? meds[meds.length - 1].date : '';
    const sub = [lastSup ? '영양제 최근 체크 ' + HL.md(lastSup) : '', lastMed ? '약 최근 기록 ' + HL.md(lastMed) : ''].filter(Boolean).join(' · ');
    const itemBits = items.map(n => {
      const n30 = sup30.filter(d => HL.suppDone(d).indexOf(n) !== -1).length;
      return '<span class="wd"><b>' + esc(n) + '</b>' + n30 + '일</span>';
    }).join('');
    let html = head +
      '<h2>' + esc(C.label) + ' <span class="unit">약 ' + meds.length + '건 · 영양제 ' + supDays.length + '일</span></h2>' +
      '<div class="dsub">' + esc(sub) + '</div>' +
      '<div class="stats">' +
      '<div class="stat"><b>' + meds.length + '<small>회</small></b><span>약 기록</span></div>' +
      '<div class="stat"><b>' + supDays.length + '<small>일</small></b><span>영양제 체크</span></div>' +
      '<div class="stat"><b>' + sup30.length + '<small>일</small></b><span>최근 30일 영양제</span></div>' +
      '</div>' +
      (itemBits ? '<div class="wdelta"><span class="wd"><b>최근 30일 항목별</b></span>' + itemBits + '</div>' : '') +
      '</section>';
    if (meds.length) {
      const rows = meds.slice().reverse().map(e => catRowHtml(e, e.name, [e.detail, e.intensity, e.memo].filter(Boolean).join(' · '), C.short)).join('');
      html += '<section class="card dlist"><div class="dsec-title">약 기록 ' + meds.length + '건 · 최근 순</div>' + rows + '</section>';
    }
    if (supDays.length) {
      const rows = supDays.slice().reverse().map(d => {
        const done = HL.suppDone(d), total = HL.suppItemsFor(d).length;
        return '<div class="dlrow">' +
          '<div class="dl-when"><b>' + HL.md(d) + '</b> ' + HL.dowShort(d) + '</div>' +
          '<div class="dl-what"><div class="nm">' + esc(done.join(' · ')) + '</div><div class="mt">영양제 체크</div></div>' +
          '<div class="dl-val">' + done.length + '<small>/' + total + '</small></div></div>';
      }).join('');
      html += '<section class="card dlist"><div class="dsec-title">영양제 체크 ' + supDays.length + '일 · 최근 순</div>' + rows + '</section>';
    }
    return html;
  }

  function periodAllDetail() {
    const C = HL.CAT.period;
    const head = backRow() +
      '<section class="card dtop" style="--c:' + C.color + ';--t:' + C.tint + ';--d:' + C.deep + '">' +
      '<span class="dtop-eyebrow"><i></i>생리 몰아보기</span>';
    const ps = HL.periods();
    if (!ps.length) {
      return head + '<h2>생리</h2><div class="dsub">아직 생리 기록이 없어요. 달력에서 날짜를 눌러 생리 시작·끝을 남겨 보세요.</div></section>';
    }
    const gaps = [];
    for (let i = 1; i < ps.length; i++) gaps.push(HL.diffDays(ps[i - 1].start, ps[i].start));
    const avgGap = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null;
    const lens = ps.filter(p => p.end).map(p => HL.diffDays(p.start, p.end) + 1);
    const avgLen = lens.length ? Math.round((lens.reduce((a, b) => a + b, 0) / lens.length) * 10) / 10 : null;
    const last = ps[ps.length - 1];
    const cur = HL.currentPeriod();
    const next = HL.nextPeriod();
    const subBits = ['최근 시작 ' + HL.md(last.start)];
    if (cur) subBits.push('생리 ' + (HL.diffDays(cur.start, HL.today()) + 1) + '일째');
    if (next) subBits.push('다음 예정 ' + HL.md(next.date) + ' (' + next.days + '일 후)');
    const rows = ps.slice().reverse().map(p => {
      const idx = ps.indexOf(p);
      const gap = idx > 0 ? HL.diffDays(ps[idx - 1].start, p.start) : null;
      const ongoing = !p.end && cur && cur.start === p.start;
      const len = p.end ? HL.diffDays(p.start, p.end) + 1 : null;
      const nm = p.end ? HL.md(p.start) + ' ~ ' + HL.md(p.end) : HL.md(p.start) + ' ~ ' + (ongoing ? '진행 중' : '기록 중');
      const mt = [len != null ? len + '일간' : (ongoing ? '생리 ' + (HL.diffDays(p.start, HL.today()) + 1) + '일째' : ''),
        gap != null ? '주기 ' + gap + '일' : ''].filter(Boolean).join(' · ');
      return '<div class="dlrow">' +
        '<div class="dl-when"><b>' + HL.md(p.start) + '</b> ' + HL.dowShort(p.start) + '</div>' +
        '<div class="dl-what"><div class="nm">' + esc(nm) + '</div><div class="mt">' + esc(mt || '생리 기록') + '</div></div>' +
        '<div class="dl-val">' + (gap != null ? gap + '<small>일</small>' : C.short) + '</div></div>';
    }).join('');
    return head +
      '<h2>생리 <span class="unit">' + ps.length + '회 기록</span></h2>' +
      '<div class="dsub">' + esc(subBits.join(' · ')) + '</div>' +
      '<div class="stats">' +
      '<div class="stat"><b>' + (avgGap != null ? avgGap + '<small>일</small>' : '-') + '</b><span>평균 주기</span></div>' +
      '<div class="stat"><b>' + (avgLen != null ? avgLen + '<small>일</small>' : '-') + '</b><span>평균 기간</span></div>' +
      '<div class="stat"><b>' + (next ? next.days + '<small>일</small>' : '-') + '</b><span>' + (next ? '다음 예정 ' + HL.md(next.date) : '다음 예정') + '</span></div>' +
      '</div>' +
      '<div class="wdelta"><span class="wd"><b>주기 설정</b> ' + (HL.state.cycle.len || 28) + '일</span><span class="wd"><b>생리 기간 설정</b> ' + (HL.state.cycle.periodLen || 5) + '일</span></div>' +
      '</section>' +
      '<section class="card dlist"><div class="dsec-title">전체 기록 ' + ps.length + '회 · 최근 순</div>' + rows + '</section>';
  }

  /* ---------------- 병원 ---------------- */
  function hospitalHtml() {
    const hs = entries().filter(e => e.cat === 'hospital').sort((a, b) => (a.date + a.time) < (b.date + b.time) ? 1 : -1);
    const q = (HL.state.hq || '').trim();
    const filtered = !q ? hs : hs.filter(e => {
      const symThatDay = entries().filter(x => x.date === e.date && x.cat === 'symptom').map(x => x.name + ' ' + (x.tags || []).join(' ')).join(' ');
      /* v29 — 방문 이유(reasons)로도 찾힌다 */
      const hay = [e.name, HL.reasonsOf(e).join(' '), e.rx, e.memo, symThatDay].join(' ');
      return hay.toLowerCase().indexOf(q.toLowerCase()) !== -1;
    });
    const nexts = hs.filter(e => e.next && e.next >= HL.today()).sort((a, b) => a.next < b.next ? -1 : 1);
    const nextHtml = nexts.length
      ? '<div class="next-visit"><b>' + esc(nexts[0].name) + '</b><span>다음 진료 ' + HL.md(nexts[0].next) + ' (' + HL.dowShort(nexts[0].next) + ')</span>' +
        '<span class="dday">' + (HL.diffDays(HL.today(), nexts[0].next) === 0 ? 'D-day' : 'D-' + HL.diffDays(HL.today(), nexts[0].next)) + '</span></div>'
      : '';

    const items = filtered.map(e => {
      /* v30 — 비용 오른쪽에 같은 날 증상 배지를 붙이지 않는다(다음 진료일 배지만 남김) */
      const pills = [];
      if (e.next) pills.push('다음 ' + HL.md(e.next));
      /* v18 — 행을 누르면 그 방문의 처방·메모·그날 컨디션을 보는 상세 시트가 열린다
         v29 — 병원명 옆에 방문 이유를 파란 태그 칩으로(2안) */
      const rs = HL.reasonsOf(e);
      return '<button class="hitem" type="button" data-hosp-id="' + esc(e.id) + '">' +
        '<div class="hd">' + e.date.replace(/-/g, '.') + ' ' + HL.dowShort(e.date) + (e.time ? ' · ' + esc(e.time) : '') + '</div>' +
        '<div class="hn' + (rs.length ? ' tags' : '') + '"><b>' + esc(e.name) + '</b>' +
        rs.map(r => '<span class="rtag">' + esc(r) + '</span>').join('') +
        '<svg class="hchev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></div>' +
        (e.rx ? '<div class="hx">' + esc(e.rx) + '</div>' : '') +
        (e.memo ? '<div class="hm">' + esc(e.memo) + '</div>' : '') +
        '<div class="hf">' + (e.cost ? '<span class="hc">' + Number(e.cost).toLocaleString('ko-KR') + '원</span>' : '') +
        pills.map(p => '<span class="hp">' + esc(p) + '</span>').join('') + '</div>' +
        '</button>';
    }).join('');

    return '<div class="pat-head"><h3>병원 이력</h3><span class="n">' + hs.length + '회</span></div>' +
      nextHtml +
      '<label class="hosp-search">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.6" cy="10.6" r="6.1"/><path d="M15.2 15.2 20.5 20.5"/></svg>' +
      '<input id="hospQ" type="search" placeholder="방문 이유 · 병원명으로 찾기" value="' + esc(q) + '" autocomplete="off" />' +
      '</label>' +
      '<div class="htl" id="hospList">' + (items || '<div class="pat-empty" style="padding:6px 0 12px">' + (q ? '찾는 기록이 없어요' : '병원 기록을 남기면 여기에 모여요') + '</div>') + '</div>';
  }

  function hospListOnly() {
    const el = $('#hospList');
    if (!el) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = hospitalHtml();
    const src = wrap.querySelector('#hospList');
    if (src) el.innerHTML = src.innerHTML;
  }

  /* ---------------- 병원 방문 상세 시트 (v18) ----------------
     병원 이력이 병원 이름만 보이고 눌러도 아무것도 열리지 않던 문제를 고쳐,
     방문 날짜·병원명·진료비·다음 진료·처방/소견·메모와 같은 날 함께 남긴 컨디션(증상·약·수면 등)을
     한 화면에서 보고, 수정·삭제·그날 기록 추가로 바로 이어지게 한다. */
  let hospOpenId = null;

  const hospById = id => entries().filter(e => e.id === id && e.cat === 'hospital')[0] || null;
  HL.hospById = hospById;
  HL.hospDetailEntry = () => (hospOpenId ? hospById(hospOpenId) : null);

  function hospVal(x) {
    if (x.cat === 'bp') return [(x.sys || '') + (x.dia ? '/' + x.dia : ''), x.pulse ? '맥박 ' + x.pulse : ''].filter(Boolean).join(' · ');
    if (x.cat === 'weight') return x.weight != null ? x.weight + 'kg' : '';
    if (x.cat === 'sleep') return HL.isNapSleep(x) ? HL.sleepLabel(x) : (x.detail || '');
    return [x.intensity, x.detail, x.memo].filter(Boolean).join(' · ');
  }

  /* 카테고리 이름과 같은 말이 겹치지 않게 ('간식·야식 · 야식' → '간식·야식') */
  function hospSub(x) {
    const label = (HL.CAT[x.cat] || {}).label || '';
    const v = hospVal(x);
    if (!v) return label;
    if (!label) return v;
    const parts = v.split(' · ').filter(t => t && label.indexOf(t) === -1);
    return [label].concat(parts).join(' · ');
  }

  function hospSame(e) {
    return entries().filter(x => x.date === e.date && x.id !== e.id)
      .sort((a, b) => ((a.time || '99:99') < (b.time || '99:99') ? -1 : 1));
  }

  function hospDDay(next) {
    if (!next) return '';
    const d = HL.diffDays(HL.today(), next);
    return d === 0 ? '오늘' : d > 0 ? 'D-' + d : Math.abs(d) + '일 지남';
  }

  function hospAgo(date) {
    const d = HL.diffDays(date, HL.today());
    return d === 0 ? '오늘' : d === 1 ? '어제' : d > 1 ? d + '일 전' : -d + '일 뒤';
  }

  function hospDetailHtml(e) {
    const same = hospSame(e);
    const syms = same.filter(x => x.cat === 'symptom');
    const reas = HL.reasonsOf(e);
    const fact = (label, val, sub) =>
      '<div class="hs-fact"><span>' + label + '</span><b>' + (val || '-') + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</b></div>';

    const rows = same.map(x => {
      const C = HL.CAT[x.cat] || {};
      return '<button class="hs-row" type="button" data-hosp-entry="' + esc(x.id) + '" style="--c:' + (C.color || '#B5B1BC') + '">' +
        '<i></i>' +
        '<div class="hr-w"><b>' + esc(x.name || C.label || '기록') + '</b>' +
        '<span>' + esc(hospSub(x)) + '</span></div>' +
        (x.time ? '<span class="hr-c">' + esc(x.time) + '</span>' : '') +
        '</button>';
    }).join('');

    return '<div class="iv-sec" style="margin-top:4px"><div class="iv-sh"><span>방문 이유</span>' +
        (reas.length ? '<em>' + reas.length + '개</em>' : '') + '</div>' +
        (reas.length ? '<div class="hs-reasons">' + reas.map(r => '<span class="rtag">' + esc(r) + '</span>').join('') + '</div>'
          : '<div class="hs-text empty">기록한 방문 이유가 없어요 · 수정에서 남길 수 있어요</div>') +
      '</div>' +
      '<div class="iv-sec" style="margin-top:4px"><div class="hs-facts">' +
        fact('진료비', e.cost ? Number(e.cost).toLocaleString('ko-KR') + '원' : '') +
        fact('다음 진료', e.next ? HL.md(e.next) + ' (' + HL.dowShort(e.next) + ')' : '', e.next ? hospDDay(e.next) : '') +
      '</div></div>' +
      '<div class="iv-sec"><div class="iv-sh"><span>처방 · 소견</span></div>' +
        (e.rx ? '<div class="hs-text">' + esc(e.rx) + '</div>'
          : '<div class="hs-text empty">적어 둔 처방·소견이 없어요 · 위 수정에서 남길 수 있어요</div>') +
      '</div>' +
      (e.memo ? '<div class="iv-sec"><div class="iv-sh"><span>메모</span></div><div class="hs-text">' + esc(e.memo) + '</div></div>' : '') +
      '<div class="iv-sec"><div class="iv-sh"><span>그날 함께 남긴 기록</span><em>' +
        (syms.length ? '증상 ' + syms.length + '개 · ' : '') + '전체 ' + same.length + '건</em></div>' +
        (same.length ? '<div class="hs-rows">' + rows + '</div>'
          : '<div class="hs-text empty">같은 날 남긴 다른 기록은 없어요</div>') +
        '<button class="hs-add" type="button" data-hosp-add>+ ' + HL.md(e.date) + ' 기록 추가</button>' +
      '</div>';
  }

  function paintHosp(id) {
    const e = hospById(id);
    if (!e) return false;
    hospOpenId = id;
    $('#hospEyebrow').textContent = '병원 · 방문 기록';
    $('#hospTitle').textContent = e.name || '병원';
    $('#hospMeta').textContent = HL.md(e.date) + ' (' + HL.dowShort(e.date) + ')' +
      (e.time ? ' · ' + e.time : '') + ' · ' + hospAgo(e.date);
    $('#hospBody').innerHTML = hospDetailHtml(e);
    return true;
  }

  HL.openHosp = function (id) {
    if (!paintHosp(id)) return;
    HL.openSheet('hospSheet');
    const sh = $('#hospSheet');
    if (sh) sh.scrollTop = 0;
  };
  HL.closeHosp = function () {
    hospOpenId = null;
    HL.closeSheets();
  };

  function deleteHosp() {
    const id = hospOpenId;
    if (!id) return;
    const i = entries().findIndex(x => x.id === id);
    if (i === -1) return;
    const backup = HL.state.entries[i];
    HL.state.entries.splice(i, 1);
    HL.save(true);
    HL.closeHosp();
    HL.renderAll();
    HL.toast('병원 기록을 지웠어요', {
      label: '되돌리기',
      fn: () => { HL.state.entries.push(backup); HL.save(true); HL.renderAll(); HL.toast('되돌렸어요'); }
    });
  }

  function bindHosp() {
    if (!$('#hospSheet')) return;
    $('#hospClose').addEventListener('click', () => HL.closeHosp());
    $('#hospDoneBtn').addEventListener('click', () => HL.closeHosp());
    $('#hospEditBtn').addEventListener('click', () => {
      const id = hospOpenId;
      if (!id) return;
      HL.closeSheets();
      HL.openEntry({ id: id });
    });
    $('#hospDelBtn').addEventListener('click', deleteHosp);
    $('#hospBody').addEventListener('click', ev => {
      const add = ev.target.closest('[data-hosp-add]');
      if (add) {
        const e = hospOpenId ? hospById(hospOpenId) : null;
        HL.closeSheets();
        HL.openEntry({ date: e ? e.date : HL.today(), cat: 'symptom' });
        return;
      }
      const row = ev.target.closest('[data-hosp-entry]');
      if (row) {
        const id = row.getAttribute('data-hosp-entry');
        HL.closeSheets();
        HL.openEntry({ id: id });
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindHosp);
  else bindHosp();

  /* ---------------- 패턴 화면 ---------------- */
  HL.PAT_TABS = ['browse', 'pattern', 'issues'];
  HL.renderHospital = function () {
    const el = $('#hospitalCard');
    if (el) el.innerHTML = hospitalHtml();
  };

  HL.setPatTab = function (tab) {
    if (HL.PAT_TABS.indexOf(tab) === -1) tab = 'browse';
    HL.state.patTab = tab;
    HL.state.detail = null;
    HL.state.detailBack = null;
    HL.save();
    HL.renderPatterns();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  HL.renderPatterns = function () {
    const ov = $('#patternsOverview');
    const det = $('#itemDetail');
    let tab = HL.state.patTab || 'browse';
    if (HL.PAT_TABS.indexOf(tab) === -1) tab = 'browse';
    if (HL.state.detail) tab = 'browse';

    const panes = { browse: ov, pattern: $('#patternPane'), issues: $('#issuePane') };
    HL.$$('#patTabs .subtab').forEach(b => {
      const on = b.getAttribute('data-ptab') === tab;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    if (HL.state.detail) {
      Object.keys(panes).forEach(k => { if (panes[k]) panes[k].hidden = true; });
      det.hidden = false;
      const d = HL.state.detail;
      det.innerHTML = d.type === 'bp' ? bpDetail() : d.type === 'symptom' ? symptomDetail(d.key)
        : d.type === 'weight' ? weightDetail() : d.type === 'sleep' ? sleepDetail()
        : d.type === 'catall' ? catAllDetail(d.cat) : catDetail(d.cat, d.key);
      if (HL.hydrateThumbs) HL.hydrateThumbs(det);
      return;
    }
    det.hidden = true;
    Object.keys(panes).forEach(k => { if (panes[k]) panes[k].hidden = k !== tab; });

    /* 몰아보기 칩 */
    const groups = chipsData();
    const totalItems = groups.reduce((n, g) => n + g.items.length, 0);
    $('#browseCard').innerHTML =
      (groups.length ? groups.map(g => {
        const C = HL.CAT[g.cat];
        return '<div class="browse-group" style="--c:' + C.color + '">' +
          '<div class="bg-head"><span class="dot"></span><h3>' + g.label + '</h3>' +
          '<span class="cnt">' + g.items.length + '개 항목</span></div>' +
          '<div class="bgrid">' + g.items.map(it =>
            '<button class="bchip' + (it.type === 'bp' ? ' bp' : '') + '" type="button" data-item="' + esc(it.type) + '" data-cat="' + esc(it.cat) + '" data-key="' + esc(it.key) + '" ' +
            'style="--t:' + C.tint + ';--d:' + C.deep + '">' + esc(it.label) +
            '<span class="n">' + it.count + '</span></button>'
          ).join('') + '</div></div>';
      }).join('') : '<div class="pat-empty" style="padding:10px 0 14px">아직 기록이 없어요. 달력에서 첫 기록을 남겨 보세요.</div>') +
      '<div class="bg-head" style="margin-top:2px"><h3 style="color:#B5B1BC">기록된 항목 ' + totalItems + '개 · 눌러서 몰아보기</h3></div>';

    /* 패턴 */
    const pinfo = analyzePatterns();
    const pats = pinfo.list;
    const supp = suppAdherence();
    $('#patternCard').innerHTML =
      '<div class="pat-head"><h3>발견한 패턴</h3><span class="n">악화 · 완화 모두</span></div>' +
      (pats.length ? pats.map(p =>
        '<div class="pattern ' + p.cls + '" data-kind="' + esc(p.kind || '') + '"><div class="pt">' +
          (p.badge ? '<span class="pbadge ' + esc(p.bcls || '') + '">' + esc(p.badge) + '</span>' : '') +
          '<b>' + esc(p.title) + '</b><em>' + esc(p.chip || (p.frac + ' · ' + p.pct + '%')) + '</em></div>' +
        '<p>' + esc(p.desc) + '</p></div>'
      ).join('') : '<p class="pat-empty">아직 비교군을 두고 확실하게 겹치는 패턴이 없어요. 평소와 다른 날(늦은 취침·야식·설침 등) 기록이 쌓이면 자동으로 올라와요.</p>') +
      '<p class="pat-note">· 기록 없는 날은 제외하고, 강도는 입력된 날만 비교해요.<br>· ‘없어짐·약해짐’은 매일 기록되다 바뀐 증상도 잡아내요.</p>' +
      (pinfo.excluded.length ? '<p class="pat-excl"><b>매일 기록 중(비교군 부족)</b> ' + esc(pinfo.excluded.join(', ')) + '</p>' : '') +
      (supp ? '<div class="pattern"><div class="pt"><b>영양제 루틴 지난 30일</b><em>' + supp.full + '/' + supp.tracked + ' · ' + supp.pct + '%</em></div>' +
        '<p>영양제를 체크한 ' + supp.tracked + '일 중 ' + supp.full + '일은 세트를 모두 챙겼어요.</p></div>' : '') +
      '<p class="lnk-note">기록을 추가·수정·삭제할 때와 이 탭을 열 때마다 실시간으로 다시 계산돼요.</p>' +
      '<p class="lnk-note">패턴은 진단이 아니에요. 비교군과 겹치는 기록을 보여주는 참고용이에요.</p>';

    /* 병원 (v36 — 병원·검진 탭의 진료 이력으로 이동) */
    HL.renderHospital();

    /* 몸 불편 관리 */
    if (HL.renderIssues) HL.renderIssues();
  };

  HL.openItem = function (type, cat, key) {
    HL.state.patTab = 'browse';
    HL.state.detailBack = null;
    HL.state.detail = { type, cat, key };
    HL.renderPatterns();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  HL.closeItem = function () {
    /* v39 — 하루 카드 카테고리 이름에서 들어왔으면 뒤로 가기는 기록(달력) 탭으로 돌아간다 */
    const back = HL.state.detailBack;
    HL.state.detail = null;
    HL.state.detailBack = null;
    if (back === 'calendar' && HL.setView) { HL.setView('calendar'); return; }
    HL.renderPatterns();
  };
  /* v39 — 하루 카드 줄 앞쪽 카테고리 이름(라벨) 탭 → 그 카테고리의 그동안의 기록 몰아보기.
     수면·체중·혈압은 전용 몰아보기, 나머지(증상·컨디션·운동·간식·카페인·약·메모·생리)는 카테고리 전체 몰아보기,
     병원은 진료·처방·다음 진료일·방문 이유가 모두 보이는 병원·검진 탭의 진료 이력으로 간다. */
  HL.openCat = function (cat) {
    if (!HL.CAT || !HL.CAT[cat]) return false;
    if (cat === 'hospital') {
      HL.state.ckTab = 'hosp';
      HL.state.detail = null;
      HL.state.detailBack = null;
      HL.save();
      if (HL.setView) HL.setView('checkup'); else if (HL.renderCheckupView) HL.renderCheckupView();
      HL.toast('🏥 병원 이력으로 이동했어요');
      return true;
    }
    HL.state.patTab = 'browse';
    HL.state.detailBack = 'calendar';
    HL.state.detail = (cat === 'sleep' || cat === 'weight' || cat === 'bp')
      ? { type: cat, cat: cat, key: cat }
      : { type: 'catall', cat: cat };
    if (HL.setView) HL.setView('patterns'); else HL.renderPatterns();
    HL.toast('📊 ' + HL.CAT[cat].label + ' 모아보기로 이동했어요');
    return true;
  };
  HL.hospListOnly = hospListOnly;
  HL.hospSameDay = id => { const e = hospById(id); return e ? hospSame(e) : []; };
})(window.HL);
