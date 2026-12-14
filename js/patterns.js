/* =========================================================
   오늘몸 v1 — 패턴 · 병원 · 항목별 몰아보기
   ========================================================= */
(function (HL) {
  'use strict';
  const $ = HL.$, esc = HL.esc;
  HL.state.detail = null;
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

  const PRIO_SYM = ['유독 피로', '졸림', '콧물', '눈 가려움', '불면', '어깨 담'];

  /* ---------------- 생리 창 ---------------- */
  function periodWindow() {
    const set = new Set();
    HL.periods().forEach(p => {
      for (let i = -5; i <= 2; i++) set.add(HL.addDays(p.start, i));
    });
    return set;
  }

  /* ---------------- 패턴 계산 ---------------- */
  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }

  function triggerPatterns() {
    const out = [];
    const syms = symptomList().filter(s => s.days >= 3 && s.name !== '수면').slice(0, 6);
    syms.forEach(s => {
      const days = symptomDays(s.name);
      let best = null;
      ['prev', 'same'].forEach(scope => {
        const tokenDays = new Map();
        days.forEach(d => {
          const target = scope === 'prev' ? HL.addDays(d, -1) : d;
          entries().forEach(e => {
            if (e.date !== target) return;
            if (e.cat === 'symptom') return;
            (e.tags || []).forEach(t => {
              if (!tokenDays.has(t)) tokenDays.set(t, new Set());
              tokenDays.get(t).add(d);
            });
          });
        });
        tokenDays.forEach((set, t) => {
          if (/^1잔$/.test(t)) return;
          const cov = set.size;
          if (cov < Math.max(2, Math.ceil(days.length * 0.66))) return;
          if (!best || cov > best.cov) best = { token: t, cov, scope };
        });
      });
      if (best && best.cov >= 2) {
        out.push({
          kind: 'trigger', cls: '', title: best.token + ' → ' + (best.scope === 'prev' ? '다음 날 ' : '같은 날 ') + s.name,
          pct: pct(best.cov, days.length), frac: best.cov + '/' + days.length,
          desc: '‘' + s.name + '’ 기록이 있던 ' + days.length + '일 중 ' + best.cov + '일에 ' + (best.scope === 'prev' ? '전날 ' : '') + '‘' + best.token + '’ 기록이 겹쳤어요.',
          strength: best.cov
        });
      }
    });
    return out;
  }

  function periodPatterns() {
    const out = [];
    const win = periodWindow();
    if (!win.size) return out;
    const targets = ['유독 피로', '졸림', '눈 가려움', '어깨 담', '두통', '불면'].filter(n => symptomDays(n).length >= 2);
    targets.forEach(n => {
      const days = symptomDays(n);
      const inside = days.filter(d => win.has(d)).length;
      if (inside >= 2 && inside / days.length >= 0.5) {
        out.push({
          kind: 'period', cls: 'p-pink', title: n + ' · 생리 전후에 몰려요',
          pct: pct(inside, days.length), frac: inside + '/' + days.length,
          desc: '‘' + n + '’ 기록이 있던 ' + days.length + '일 중 ' + inside + '일이 생리 시작 5일 전 ~ 2일 뒤였어요.',
          strength: inside
        });
      }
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
          kind: 'bp-period', cls: 'p-blue', title: '생리 중 혈압이 ' + (d > 0 ? '+' : '') + d + ' mmHg',
          pct: Math.abs(d), frac: onP.length + '회 / ' + offP.length + '회',
          desc: '생리 기간 측정 ' + onP.length + '회 평균 ' + Math.round(avg(onP.map(b => b.sys))) + 'mmHg, 그 외 ' + offP.length + '회 평균 ' + Math.round(avg(offP.map(b => b.sys))) + 'mmHg 였어요.',
          strength: Math.abs(d)
        });
      }
    }
    const onC = bps.filter(b => b.caff), offC = bps.filter(b => !b.caff);
    if (onC.length >= 2 && offC.length >= 3) {
      const d = Math.round(avg(onC.map(b => b.sys)) - avg(offC.map(b => b.sys)));
      if (Math.abs(d) >= 4) {
        out.push({
          kind: 'bp-caff', cls: 'p-blue', title: '카페인 있는 날 혈압이 ' + (d > 0 ? '+' : '') + d + ' mmHg',
          pct: Math.abs(d), frac: onC.length + '회 / ' + offC.length + '회',
          desc: '카페인을 기록한 날 측정 ' + onC.length + '회 평균 ' + Math.round(avg(onC.map(b => b.sys))) + 'mmHg, 없는 날 ' + offC.length + '회 평균 ' + Math.round(avg(offC.map(b => b.sys))) + 'mmHg 였어요.',
          strength: Math.abs(d)
        });
      }
    }
    return out;
  }

  function sleepPatterns() {
    const out = [];
    const nights = entries().filter(e => e.cat === 'symptom' && e.name === '수면' && e.detail);
    if (nights.length < 3) return out;
    const hours = {};
    nights.forEach(e => {
      const m = String(e.detail).match(/(\d+)\s*시간(?:\s*(\d+)\s*분)?/);
      if (m) hours[e.date] = +m[1] + (+(m[2] || 0)) / 60;
    });
    ['유독 피로', '졸림'].forEach(name => {
      const days = symptomDays(name);
      if (days.length < 2) return;
      let short = 0, measured = 0;
      days.forEach(d => {
        const prev = hours[HL.addDays(d, -1)] != null ? hours[HL.addDays(d, -1)] : hours[d];
        if (prev == null) return;
        measured++;
        if (prev < 6.5) short++;
      });
      if (measured >= 2 && short / measured >= 0.6) {
        out.push({
          kind: 'sleep', cls: 'p-pink', title: '잠이 짧은 다음 날 ' + name,
          pct: pct(short, measured), frac: short + '/' + measured,
          desc: '‘' + name + '’ 기록이 있던 날 중 수면을 함께 적은 ' + measured + '일 가운데 ' + short + '일은 잠이 6시간 30분보다 짧았어요.',
          strength: short
        });
      }
    });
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

  HL.computePatterns = function () {
    let list = []
      .concat(periodPatterns())
      .concat(sleepPatterns())
      .concat(triggerPatterns())
      .concat(bpPatterns());
    list.sort((a, b) => (b.pct - a.pct) || (b.strength - a.strength));
    const seen = new Set();
    list = list.filter(p => {
      if (seen.has(p.title)) return false;
      seen.add(p.title); return true;
    }).slice(0, 5);
    return list;
  };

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
        cat: 'symptom', label: '증상 · 컨디션',
        items: ordered.map(s => ({ type: 'symptom', key: s.name, cat: 'symptom', label: s.name, count: s.days, unit: '일' }))
      });
    }
    const catGroups = [
      ['caffeine', '카페인'], ['exercise', '운동'], ['food', '식사 · 야식'], ['med', '약'], ['hospital', '병원']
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
    let span = 11;
    if (days.length) {
      const first = days.slice().sort()[0];
      const d0 = HL.toDate(first.slice(0, 7) + '-01');
      const diff = (base.getFullYear() - d0.getFullYear()) * 12 + (base.getMonth() - d0.getMonth());
      if (diff >= 0 && diff < 11) span = diff;
    }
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
      '<defs><linearGradient id="bpg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E2675F" stop-opacity=".16"/><stop offset="1" stop-color="#E2675F" stop-opacity="0"/></linearGradient></defs>' +
      g +
      '<path d="' + area + '" fill="url(#bpg)"/>' +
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
    return '<div class="back-row"><button class="back-btn" type="button" data-detail-back>' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>' +
      '항목별 몰아보기</button></div>';
  }

  function bpDetail() {
    const list = entries().filter(e => e.cat === 'bp' && e.sys)
      .sort((a, b) => (a.date + a.time) < (b.date + b.time) ? -1 : 1);
    if (!list.length) return backRow() + '<section class="card dtop"><h2>혈압 <span class="unit">기록 없음</span></h2></section>';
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
      if (entries().some(x => x.date === e.date && x.cat === 'caffeine')) tags.push('카페인');
      return '<div class="dlrow">' +
        '<div class="dl-when"><b>' + HL.md(e.date) + '</b> ' + esc(e.time || '') + '</div>' +
        '<div class="dl-what"><div class="nm">' + e.sys + ' / ' + e.dia + '</div>' +
        '<div class="mt">' + (tags.length ? tags.join(' · ') : (e.memo || '측정')) + '</div></div>' +
        '<div class="dl-val">' + (e.pulse ? '♥ ' + e.pulse : '') + '</div></div>';
    }).join('');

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
      '<section class="card dlist"><div class="dsec-title">전체 기록 ' + list.length + '회</div>' + rows + '</section>';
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
    const nightPrev = days.filter(d => entries().some(x => x.date === HL.addDays(d, -1) && x.cat === 'food' && /야식/.test(x.tags.join(' ') + x.detail))).length;
    const bpSame = entries().filter(e => e.cat === 'bp' && days.indexOf(e.date) !== -1);
    const bpAvg = bpSame.length ? Math.round(bpSame.reduce((a, e) => a + e.sys, 0) / bpSame.length) + ' / ' + Math.round(bpSame.reduce((a, e) => a + e.dia, 0) / bpSame.length) : null;
    const sleepPrev = days.map(d => {
      const s = entries().filter(e => e.date === HL.addDays(d, -1) && e.name === '수면').slice(-1)[0];
      if (!s) return null;
      const m = String(s.detail).match(/(\d+)\s*시간(?:\s*(\d+)\s*분)?/);
      return m ? +m[1] + (+(m[2] || 0)) / 60 : null;
    }).filter(v => v != null);
    const shortNights = sleepPrev.filter(v => v < 6.5).length;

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
      '<span class="dtop-eyebrow"><i></i>증상 · 컨디션 몰아보기</span>' +
      '<h2>' + esc(name) + ' <span class="unit">' + days.length + '일 기록</span></h2>' +
      '<div class="dsub">총 ' + list.length + '회 · 최근 ' + (days.length ? HL.md(days[days.length - 1]) : '-') + ' · 최근 30일 ' + last30 + '일</div>' +
      '<div class="stats">' +
      '<div class="stat"><b>' + days.length + '<small>일</small></b><span>기록한 날</span></div>' +
      '<div class="stat"><b>' + (inPeriod || 0) + '<small>일</small></b><span>생리 전후</span></div>' +
      '<div class="stat"><b>' + (bpAvg || '-') + '</b><span>그날 혈압 평균</span></div>' +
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
      const bits = [e.detail, e.rx, e.cost ? Number(e.cost).toLocaleString('ko-KR') + '원' : '', e.memo].filter(Boolean);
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

  /* ---------------- 병원 ---------------- */
  function hospitalHtml() {
    const hs = entries().filter(e => e.cat === 'hospital').sort((a, b) => (a.date + a.time) < (b.date + b.time) ? 1 : -1);
    const q = (HL.state.hq || '').trim();
    const filtered = !q ? hs : hs.filter(e => {
      const symThatDay = entries().filter(x => x.date === e.date && x.cat === 'symptom').map(x => x.name + ' ' + (x.tags || []).join(' ')).join(' ');
      const hay = [e.name, e.rx, e.memo, symThatDay].join(' ');
      return hay.toLowerCase().indexOf(q.toLowerCase()) !== -1;
    });
    const nexts = hs.filter(e => e.next && e.next >= HL.today()).sort((a, b) => a.next < b.next ? -1 : 1);
    const nextHtml = nexts.length
      ? '<div class="next-visit"><b>' + esc(nexts[0].name) + '</b><span>다음 진료 ' + HL.md(nexts[0].next) + ' (' + HL.dowShort(nexts[0].next) + ')</span>' +
        '<span class="dday">' + (HL.diffDays(HL.today(), nexts[0].next) === 0 ? 'D-day' : 'D-' + HL.diffDays(HL.today(), nexts[0].next)) + '</span></div>'
      : '';

    const items = filtered.map(e => {
      const syms = entries().filter(x => x.date === e.date && x.cat === 'symptom' && x.name !== '수면');
      const pills = [];
      if (e.rx) pills.push('처방');
      if (e.next) pills.push('다음 ' + HL.md(e.next));
      if (syms.length) syms.slice(0, 2).forEach(s => pills.push(s.name));
      return '<div class="hitem">' +
        '<div class="hd">' + e.date.replace(/-/g, '.') + ' ' + HL.dowShort(e.date) + (e.time ? ' · ' + esc(e.time) : '') + '</div>' +
        '<div class="hn">' + esc(e.name) + '</div>' +
        (e.rx ? '<div class="hx">' + esc(e.rx) + '</div>' : '') +
        '<div class="hf">' + (e.cost ? '<span class="hc">' + Number(e.cost).toLocaleString('ko-KR') + '원</span>' : '') +
        pills.filter(p => p !== '처방').map(p => '<span class="hp">' + esc(p) + '</span>').join('') + '</div>' +
        '</div>';
    }).join('');

    return '<div class="pat-head"><h3>병원 이력</h3><span class="n">' + hs.length + '회</span></div>' +
      nextHtml +
      '<label class="hosp-search">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.6" cy="10.6" r="6.1"/><path d="M15.2 15.2 20.5 20.5"/></svg>' +
      '<input id="hospQ" type="search" placeholder="병원명 · 증상 · 처방으로 찾기" value="' + esc(q) + '" autocomplete="off" />' +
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

  /* ---------------- 패턴 화면 ---------------- */
  HL.renderPatterns = function () {
    const ov = $('#patternsOverview');
    const det = $('#itemDetail');
    if (HL.state.detail) {
      ov.hidden = true; det.hidden = false;
      const d = HL.state.detail;
      det.innerHTML = d.type === 'bp' ? bpDetail() : d.type === 'symptom' ? symptomDetail(d.key) : catDetail(d.cat, d.key);
      return;
    }
    ov.hidden = false; det.hidden = true;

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
    const pats = HL.computePatterns();
    const supp = suppAdherence();
    $('#patternCard').innerHTML =
      '<div class="pat-head"><h3>발견한 패턴</h3><span class="n">기록에서 자동 계산</span></div>' +
      (pats.length ? pats.map(p =>
        '<div class="pattern ' + p.cls + '"><div class="pt"><b>' + esc(p.title) + '</b><em>' + p.frac + ' · ' + p.pct + '%</em></div>' +
        '<p>' + esc(p.desc) + '</p></div>'
      ).join('') : '<p class="pat-empty">기록이 더 쌓이면 패턴을 찾아 드려요. 증상과 그날의 생활(카페인·야식·수면·생리)을 함께 남겨 주세요.</p>') +
      (supp ? '<div class="pattern"><div class="pt"><b>영양제 루틴 지난 30일</b><em>' + supp.full + '/' + supp.tracked + ' · ' + supp.pct + '%</em></div>' +
        '<p>영양제를 체크한 ' + supp.tracked + '일 중 ' + supp.full + '일은 세트를 모두 챙겼어요.</p></div>' : '') +
      '<p class="lnk-note">패턴은 진단이 아니에요. 겹치는 기록을 보여주는 참고용이에요.</p>';

    /* 병원 */
    $('#hospitalCard').innerHTML = hospitalHtml();
  };

  HL.openItem = function (type, cat, key) {
    HL.state.detail = { type, cat, key };
    HL.renderPatterns();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  HL.closeItem = function () {
    HL.state.detail = null;
    HL.renderPatterns();
  };
  HL.hospListOnly = hospListOnly;
})(window.HL);
