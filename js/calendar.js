/* =========================================================
   바디체크 (v8) — 달력 · 하루 기록
   ========================================================= */
(function (HL) {
  'use strict';
  const $ = HL.$, esc = HL.esc;

  HL.state.month = HL.state.month || HL.today().slice(0, 7);
  HL.state.selected = HL.state.selected || HL.today();
  HL.state.newIds = [];

  /* ---------- 카테고리 필터 · 전체 보기 (v14) ---------- */
  HL.calFilter = function () { return Array.isArray(HL.state.calFilter) ? HL.state.calFilter : []; };
  HL.calFilterOn = function () { return HL.calFilter().length > 0; };
  function passFilter(e) {
    const f = HL.calFilter();
    return !f.length || f.indexOf(e.cat) !== -1;
  }
  function shownEntries(date) { return HL.byDate(date).filter(passFilter); }

  HL.toggleCalFilter = function (cat) {
    const f = HL.calFilter().slice();
    if (!cat || cat === 'all') { HL.state.calFilter = []; }
    else {
      const i = f.indexOf(cat);
      if (i === -1) f.push(cat); else f.splice(i, 1);
      HL.state.calFilter = f;
    }
    HL.save();
    HL.renderCalendar();
    HL.renderDay();
  };

  HL.clearCalFilter = function () {
    HL.state.calFilter = [];
    HL.save();
    HL.renderCalendar();
    HL.renderDay();
    HL.toast('필터를 껐어요 · 이번 달 기록을 모두 보여요');
  };

  HL.toggleCalExpand = function () {
    HL.state.calExpand = !HL.state.calExpand;
    HL.save();
    HL.renderCalendar();
    HL.toast(HL.state.calExpand ? '이번 달 기록을 모두 펼쳤어요' : '칸 높이를 원래대로 줄였어요');
  };

  /* ---------- 달력 띠 ---------- */
  /* v31 — 식사·야식 띠에는 음식 이름을 글이 몇 자든 항상 먼저 보여 주고,
     고른 종류(식사·외식·야식)를 뒤에 붙인다. 칸이 좁으면 CSS 말줄임(ellipsis)이 뒤쪽을 자른다. */
  function foodBandText(e) {
    const name = e.name || '식사';
    const extra = HL.foodTagsOf(e).filter(t => name.indexOf(t) === -1);
    if (!extra.length) return name;
    return name + '·' + extra.join('·');
  }
  function condBandText(e) {
    return '컨디션 ' + (HL.condOf(e) || '보통');
  }
  /* v32 — 달력 띠에는 병원 상호명 대신 진료과만(한의원·정형외과·이비인후과 …).
     긴 키워드를 먼저 매칭하고(한방병원→병원, 소아청소년과→소아과, 정형외과→외과 방지),
     진료과 키워드가 전혀 없는 특이한 이름은 원래 이름 그대로 둔다.
     하루 카드·병원 이력·상세 시트는 원래 입력한 병원명을 그대로 보여 준다. */
  const HOSP_DEPT_KEYS = [
    '한방병원', '한의원', '정형외과', '이비인후과', '산부인과', '피부과',
    '소아청소년과', '소아과', '신경외과', '신경과', '정신건강의학과', '정신과',
    '가정의학과', '재활의학과', '마취통증의학과', '통증의학과', '비뇨의학과', '비뇨기과',
    '성형외과', '흉부외과', '치과', '안과', '내과', '외과',
    '건강검진센터', '검진센터', '대학병원', '종합병원', '병원', '의원', '클리닉'
  ];
  function hospitalBandText(e) {
    const n = String(e.name || '');
    for (let i = 0; i < HOSP_DEPT_KEYS.length; i++) {
      if (n.indexOf(HOSP_DEPT_KEYS[i]) !== -1) return HOSP_DEPT_KEYS[i];
    }
    return e.name || HL.entryLabel(e);
  }
  /* v31 — 같은 날 같은 카테고리에서 표시 문구가 똑같은 기록이 여러 번이면
     달력 띠에서는 한 줄로 합쳐 `순환운동 ×2`처럼 반복 횟수를 붙인다(첫 등장 자리에).
     이름 기반 항목에서만 합치고 혈압·수면·체중·컨디션처럼 값이 다른 띠는 합치지 않는다. */
  const REPEAT_CATS = { exercise: 1, symptom: 1, food: 1, caffeine: 1, med: 1, memo: 1 };
  function bandNameOf(e) { return e.name || HL.entryLabel(e); }
  /* v33 — 증상 정도(약함·보통·심함)를 달력 띠에 한 글자로 붙인다: 두통(약)·코막힘(중)·어깨 담(심) */
  const SYM_DEG = { '약함': '약', '보통': '중', '심함': '심' };
  function symDegText(e) { return SYM_DEG[e && e.intensity] || ''; }
  function symBandKey(e) {
    const d = symDegText(e);
    return bandNameOf(e) + (d ? '(' + d + ')' : '');
  }
  function bandCompareText(e) {
    if (e.cat === 'food') return foodBandText(e);
    if (e.cat === 'symptom') return symBandKey(e);
    return bandNameOf(e);
  }
  function countBands(list, cat, text) {
    return list.filter(e => e.cat === cat && bandCompareText(e) === text).length;
  }
  function repBand(base, text, n) {
    const b = Object.assign({}, base, { text: text + (n > 1 ? ' ×' + n : '') });
    if (n > 1) b.rep = n;
    return b;
  }
  function mergeRepeatedBands(bands) {
    const count = {}, seen = {};
    const keyOf = b => b.cat + '\u0001' + (b.sx ? b.text + b.sub : b.text);
    bands.forEach(b => {
      if (!REPEAT_CATS[b.cat] || b.num) return;
      const k = keyOf(b);
      count[k] = (count[k] || 0) + 1;
    });
    const out = [];
    bands.forEach(b => {
      if (!REPEAT_CATS[b.cat] || b.num) { out.push(b); return; }
      const k = keyOf(b);
      if (seen[k]) return;
      seen[k] = true;
      if (count[k] > 1) {
        out.push(b.sx ? Object.assign({}, b, { sub: b.sub + ' ×' + count[k], rep: count[k] })
          : Object.assign({}, b, { text: b.text + ' ×' + count[k], rep: count[k] }));
      } else out.push(b);
    });
    return out;
  }
  /* v33 — 증상 띠는 이름과 정도를 나눠 담는다: <b>두통</b><i>(심)</i>.
     좁은 칸에서는 이름만 말줄임되고 정도()는 끝까지 보인다. 정도가 없으면 예전 띠 그대로. */
  function symBand(e, n) {
    const name = bandNameOf(e);
    const d = symDegText(e);
    if (!d) return repBand({ cat: 'symptom' }, name, n || 1);
    const b = { cat: 'symptom', text: name, sub: '(' + d + ')' + (n > 1 ? ' ×' + n : ''), sx: true };
    if (n > 1) b.rep = n;
    return b;
  }
  function bandOf(e) {
    if (e.cat === 'bp') return { cat: 'bp', text: (e.sys || '') + '/' + (e.dia || ''), num: true };
    if (e.cat === 'weight') return { cat: 'weight', text: HL.weightBand(e), num: true };
    if (e.cat === 'sleep') {
      const p = HL.sleepBandParts(e);
      return { cat: 'sleep', text: p.text, sub: p.sub, one: !!p.one, num: true };
    }
    if (e.cat === 'condition') return { cat: 'condition', text: condBandText(e), cond: true };
    if (e.cat === 'food') return { cat: 'food', text: foodBandText(e), food: true };
    if (e.cat === 'hospital') return { cat: 'hospital', text: hospitalBandText(e) };
    if (e.cat === 'symptom') return symBand(e, 1);
    return { cat: e.cat, text: e.name || HL.entryLabel(e) };
  }
  /* v19 — 잠든 날짜에만 보여 주는 취침 띠 (기록 자체는 기상일에 하나) */
  function sleepStartBand(e) {
    return { cat: 'sleep', text: '취침 ' + HL.fmtTime(e.sleepStart), num: true, night: true };
  }

  /* 펼친 보기: 그날 기록을 하나씩 전부 (필터가 켜져 있으면 그 카테고리만) */
  HL.dayBandsFull = function (date) {
    const list = shownEntries(date);
    const out = list.map(e => ({
      ord: HL.BAND_ORDER.indexOf(e.cat), t: e.time || '', b: bandOf(e)
    }));
    if (passFilter({ cat: 'sleep' })) {
      HL.sleepStartsOn(date).forEach(e => out.push({
        ord: HL.BAND_ORDER.indexOf('sleep') - 0.25, t: e.sleepStart || '', b: sleepStartBand(e)
      }));
    }
    const sc = HL.suppCount(date);
    if (sc.total && sc.done > 0 && passFilter({ cat: 'med' })) {
      out.push({ ord: HL.BAND_ORDER.indexOf('med') - 0.5, t: '', b: { cat: 'med', text: '영양제 ' + sc.done + '/' + sc.total, num: true } });
    }
    out.sort((a, b) => (a.ord !== b.ord ? a.ord - b.ord : (a.t < b.t ? -1 : a.t > b.t ? 1 : 0)));
    return mergeRepeatedBands(out.map(x => x.b));
  };

  HL.dayBands = function (date) {
    const list = shownEntries(date);
    const out = [];
    /* v19 — 수면을 맨 위에: 기상일에는 「기상 07:00」+「7h30m」, 잠든 날에는 「취침 23:30」
       같은 날 아침 기상 기록과 저녁 취침 기록이 함께 있으면 둘 다 보여 준다 */
    if (passFilter({ cat: 'sleep' })) {
      const sb = [];
      list.filter(e => e.cat === 'sleep')
        .sort((a, b) => (a.time || '') < (b.time || '') ? -1 : (a.time || '') > (b.time || '') ? 1 : 0)
        .forEach(e => sb.push(Object.assign({ cat: 'sleep' }, HL.sleepBandParts(e))));
      HL.sleepStartsOn(date).forEach(e => sb.push(sleepStartBand(e)));
      out.push.apply(out, sb.slice(0, 2));   /* 하루 수면 띠는 기상·취침 2줄까지 */
    }
    /* v28 — 수현님이 지정한 순서: 수면 → 병원 → 컨디션 → 증상 → 운동 → 식사 → 카페인 → (약·메모) → 체중 → 혈압 */
    const hosp = list.filter(e => e.cat === 'hospital')[0];
    if (hosp) out.push({ cat: 'hospital', text: hospitalBandText(hosp) });
    const cond = list.filter(e => e.cat === 'condition').slice(-1)[0];
    if (cond) out.push({ cat: 'condition', text: condBandText(cond), cond: true });
    const sym = list.filter(e => e.cat === 'symptom' && e.name !== '수면');
    if (sym.length) out.push(symBand(sym[0], countBands(sym, 'symptom', symBandKey(sym[0]))));
    const ex = list.filter(e => e.cat === 'exercise')[0];
    if (ex) { const t = bandNameOf(ex); out.push(repBand({ cat: 'exercise' }, t, countBands(list, 'exercise', t))); }
    const food = list.filter(e => e.cat === 'food')[0];
    if (food) { const t = foodBandText(food); out.push(repBand({ cat: 'food', food: true }, t, countBands(list, 'food', t))); }
    const caf = list.filter(e => e.cat === 'caffeine')[0];
    if (caf) { const t = bandNameOf(caf); out.push(repBand({ cat: 'caffeine' }, t, countBands(list, 'caffeine', t))); }
    const sc = HL.suppCount(date);
    if (sc.total && sc.done > 0 && passFilter({ cat: 'med' })) out.push({ cat: 'med', text: '영양제 ' + sc.done + '/' + sc.total, num: true });
    const meds = list.filter(e => e.cat === 'med');
    if (meds.length) { const t = bandNameOf(meds[0]); out.push(repBand({ cat: 'med' }, t, countBands(list, 'med', t))); }
    const memo = list.filter(e => e.cat === 'memo')[0];
    if (memo) { const t = bandNameOf(memo); out.push(repBand({ cat: 'memo' }, t, countBands(list, 'memo', t))); }
    const wt = list.filter(e => e.cat === 'weight').slice(-1)[0];
    if (wt) out.push({ cat: 'weight', text: HL.weightBand(wt), num: true });
    const bp = list.filter(e => e.cat === 'bp').slice(-1)[0];
    if (bp) out.push({ cat: 'bp', text: bp.sys + '/' + bp.dia, num: true });
    return out;
  };

  HL.renderCycleStrip = function () {
    const el = $('#cycleStrip');
    const today = HL.today();
    const p = HL.currentPeriod();
    const nx = HL.nextPeriod();
    let html = '';
    if (p) {
      const dayNo = HL.diffDays(p.start, today) + 1;
      html += '<span class="cy-pill"><i></i>생리 ' + dayNo + '일째</span>';
    }
    if (nx) {
      html += '<span class="cy-note">' + (p ? '다음 생리 ' : '다음 생리 ') + '<b>' + HL.md(nx.date) + '</b>' +
        (nx.days >= 0 ? ' · ' + (nx.days === 0 ? '오늘' : nx.days + '일 후') : '') + '</span>';
    }
    if (!HL.periods().length) {
      html = '<span class="cy-note">생리 주기를 기록하면 다음 예정일을 계산해 드려요</span>' +
        '<button class="cy-btn" type="button" data-open-cycle>주기 설정</button>';
    }
    el.innerHTML = html;
  };

  /* ---------- 필터 칩 줄 + 전체 보기 토글 ---------- */
  const CHIP_LIST = ['all', 'sleep', 'hospital', 'condition', 'symptom', 'exercise', 'food', 'caffeine', 'weight', 'bp', 'med', 'memo'];
  const ICON_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
  const ICON_DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

  function renderFilterRow() {
    const box = $('#calChips');
    if (!box) return;
    const sel = HL.calFilter();
    box.innerHTML = CHIP_LIST.map(k => {
      if (k === 'all') return '<button class="cfchip' + (sel.length ? '' : ' all-on') + '" type="button" data-cf="all">전체</button>';
      const C = HL.CAT[k];
      return '<button class="cfchip' + (sel.indexOf(k) !== -1 ? ' on' : '') + '" type="button" data-cf="' + k + '" ' +
        'style="--c:' + C.color + ';--t:' + C.tint + ';--d:' + C.deep + '"><i></i>' + C.short + '</button>';
    }).join('');
    const btn = $('#calExpandBtn');
    const on = !!HL.state.calExpand;
    btn.className = 'xpill' + (on ? ' on' : '');
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? '기록 간략히 보기' : '기록 전체 보기');
    btn.innerHTML = on ? ICON_UP + '간략히' : ICON_DOWN + '전체 보기';
  }

  /* ---------- 달력 ---------- */
  HL.renderCalendar = function () {
    const mk = HL.state.month;
    const y = +mk.split('-')[0], m = +mk.split('-')[1];
    const lead = new Date(y, m - 1, 1).getDay();
    const last = new Date(y, m, 0).getDate();
    const total = Math.ceil((lead + last) / 7) * 7;
    const today = HL.today();
    const map = HL.indexByDate();
    const expanded = !!HL.state.calExpand;

    $('#calMonth').textContent = HL.monthLabel(mk);
    renderFilterRow();

    let html = '';
    for (let i = 0; i < total; i++) {
      const dayNum = i - lead + 1;
      const d = new Date(y, m - 1, dayNum);
      const key = HL.toKey(d);
      const inMonth = dayNum >= 1 && dayNum <= last;
      const wd = d.getDay();
      const cls = ['day'];
      if (!inMonth) cls.push('out');
      if (wd === 0) cls.push('sun');
      if (wd === 6) cls.push('sat');
      if (key === today) cls.push('today');
      if (key === HL.state.selected) cls.push('sel');

      const pi = HL.periodInfo(key);
      if (pi) {
        if (pi.kind === 'start') cls.push('period', 'period-start');
        else if (pi.kind === 'end') cls.push('period', 'period-end');
        else if (pi.kind === 'exp-start') cls.push('period-exp', 'period-start');
        else if (pi.kind === 'expected') cls.push('period-exp');
        else cls.push('period');
      }

      const bands = inMonth ? (expanded ? HL.dayBandsFull(key) : HL.dayBands(key)) : [];
      const shown = expanded ? bands : bands.slice(0, 3);
      const extra = expanded ? 0 : bands.length - shown.length;

      html += '<button type="button" class="' + cls.join(' ') + '" data-key="' + key + '" role="gridcell" aria-label="' +
        (m) + '월 ' + d.getDate() + '일 기록 ' + bands.length + '개">' +
        '<span class="dnum">' + d.getDate() + '</span>' +
        (shown.length ? '<span class="bands">' + shown.map(b => {
          const c = HL.CAT[b.cat];
          return '<span class="b' + (b.num ? ' num' : '') + (b.sub && !b.sx ? (b.one ? ' one3' : ' two') : '') + (b.night ? ' night' : '') + (b.cond ? ' cond' : '') + (b.food ? ' foodx' : '') + (b.sx ? ' sx' : '') + (b.rep ? ' rep' : '') +
            '" style="--t:' + c.tint + ';--d:' + c.deep + '">' +
            (b.sub ? '<b>' + esc(b.text) + '</b><i>' + esc(b.sub) + '</i>' : esc(b.text)) + '</span>';
        }).join('') + '</span>' : '') +
        (extra > 0 ? '<span class="more">+' + extra + '</span>' : '') +
        '</button>';
    }
    $('#grid').innerHTML = html;
    $('#grid').className = 'grid' + (expanded ? ' xall' : '');

    /* 이번 달 요약 (필터가 켜져 있으면 그 카테고리만) */
    const dates = HL.monthDates(mk);
    const flt = HL.calFilter();
    if (flt.length) {
      let days = 0, n = 0;
      dates.forEach(k => {
        const list = HL.byDate(k).filter(passFilter);
        if (list.length) { days++; n += list.length; }
      });
      const label = flt.map(c => HL.CAT[c].short).join(' · ');
      $('#msum').className = 'fstate';
      $('#msum').innerHTML =
        '<span class="l" style="--c:' + HL.CAT[flt[0]].color + '"><i></i>' +
        esc(label) + ' <b>' + days + '일</b> · <b>' + n + '개</b><em>· ' + (expanded ? '모두 펼침' : '보는 중') + '</em></span>' +
        '<button class="reset" type="button" data-clear-filter>' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>필터 끄기</button>';
    } else {
      let bpN = 0, symDays = 0, exDays = 0, hospN = 0;
      dates.forEach(k => {
        const list = HL.byDate(k);
        bpN += list.filter(e => e.cat === 'bp').length;
        if (list.some(e => e.cat === 'symptom')) symDays++;
        if (list.some(e => e.cat === 'exercise')) exDays++;
        hospN += list.filter(e => e.cat === 'hospital').length;
      });
      $('#msum').className = 'msum';
      $('#msum').innerHTML =
        '<span style="--c:' + HL.CAT.bp.color + '"><i></i>혈압 <b>' + bpN + '회</b></span>' +
        '<span style="--c:' + HL.CAT.symptom.color + '"><i></i>증상 <b>' + symDays + '일</b></span>' +
        '<span style="--c:' + HL.CAT.exercise.color + '"><i></i>운동 <b>' + exDays + '일</b></span>' +
        '<span style="--c:' + HL.CAT.hospital.color + '"><i></i>병원 <b>' + hospN + '회</b></span>';
    }

    const order = ['sleep', 'hospital', 'condition', 'symptom', 'exercise', 'food', 'caffeine', 'weight', 'bp', 'med', 'memo'];
    $('#legend').innerHTML = order.map(c =>
      '<span style="--c:' + HL.CAT[c].color + '"><i style="background:' + HL.CAT[c].color + '"></i>' + HL.CAT[c].label + '</span>'
    ).join('') + '<span class="lg-period"><i></i>생리</span>';
  };

  /* v20 — 한 줄 입력창이 지금 어느 날짜로 들어가는지 보여 준다 (오늘이면 숨김) */
  HL.renderComposerDay = function () {
    const el = $('#lineDay'), inp = $('#lineInput');
    if (!el) return;
    const k = HL.state.selected || HL.today();
    const today = HL.today();
    const other = k !== today;
    el.hidden = !other;
    el.textContent = other ? HL.md(k) + ' 기록' : '';
    el.setAttribute('aria-label', other
      ? HL.md(k) + ' 날짜로 기록 중 · 누르면 오늘로 돌아가요'
      : '오늘 날짜로 기록 중');
    el.title = el.getAttribute('aria-label');
    if (inp) inp.placeholder = other
      ? HL.md(k) + '로 기록: "콧물"'
      : '한 줄로: "아침 혈압 118에 76"';
  };

  /* ---------- 하루 카드 (v21 — 2안 에디토리얼 미니멀) ----------
     한 줄 = [카테고리 점 + 이름] + [버튼·기록 칩], 행 순서 생리 → 영양제 → 수면 → 혈압 → 증상 → 나머지 → 체중(v26 맨 아래).
     생리·수면은 기록이 있을 때만 줄이 생기고, 영양제는 체크 영역이라 늘 보인다. */
  const ARROW_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  const X_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function shortText(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n).trim() + '…' : s;
  }

  /* 생리 기록이 있는 날만 줄을 만든다 (예정일은 기록이 아니라서 줄 없음) */
  HL.periodRow = function (k) {
    const pi = HL.periodInfo(k);
    if (!pi) return null;
    if (pi.kind === 'exp-start' || pi.kind === 'expected') return null;
    return { kind: pi.kind, day: pi.day, period: pi.period || null };
  };

  function rowHtml(cat, label, inner, cls) {
    const C = HL.CAT[cat] || HL.CAT.symptom;
    return '<div class="orow' + (cls ? ' ' + cls : '') + '" style="--c:' + C.color + '">' +
      '<span class="olab"><i class="dt"></i>' + esc(label) + '</span>' +
      '<div class="obtns">' + inner + '</div></div>';
  }

  function periodRowHtml(pr) {
    const dayChip = '<span class="ochip ro"><b>생리 ' + pr.day + '일차</b></span>';
    let chips;
    if (pr.kind === 'start') {
      chips = '<span class="ochip on"><b>생리 시작</b>' +
        '<button class="ox" type="button" data-per="start" aria-label="생리 시작 기록 삭제">' + X_SVG + '</button></span>' + dayChip;
    } else if (pr.kind === 'end') {
      chips = dayChip + '<span class="ochip on"><b>생리 끝</b>' +
        '<button class="ox" type="button" data-per="end" aria-label="생리 끝 기록 삭제">' + X_SVG + '</button></span>';
    } else {
      chips = dayChip;
    }
    return rowHtml('period', '생리', chips);
  }

  function suppRowHtml(k) {
    const items = HL.suppItemsFor(k);
    const done = HL.suppDone(k);
    const all = items.length > 0 && done.length >= items.length;
    let inner = '';
    if (!items.length) {
      inner = '<button class="obtn" type="button" data-open-suppspec>영양제 등록</button>';
    } else {
      inner = '<button class="obtn' + (all ? ' on' : '') + '" type="button" data-supp-all aria-pressed="' + (all ? 'true' : 'false') + '">전체</button>' +
        items.map(n => '<button class="obtn' + (done.indexOf(n) !== -1 ? ' on' : '') + '" type="button" data-supp="' + esc(n) + '">' + esc(n) + '</button>').join('') +
        '<span class="onum">' + done.length + '/' + items.length + '</span>';
    }
    inner += '<button class="ospec" type="button" data-open-suppspec>스펙' + ARROW_SVG + '</button>';
    return rowHtml('med', '영양제', inner);
  }

  /* 칩 하나 = 기록 하나. 시간은 앞에 작게, 값은 굵게, 지우기는 오른쪽 동그라미 */
  function ochipHtml(e) {
    const p = chipParts(e);
    const nw = HL.state.newIds.indexOf(e.id) !== -1 ? ' new' : '';
    const rs = e.cat === 'hospital' ? HL.reasonsOf(e) : [];
    const bits = p.bits.map(b => shortText(b, 12)).filter(Boolean).slice(0, 2).join(' · ');
    const pin = e.photo ? '<span class="cpin" aria-label="사진 첨부됨"></span>' : '';
    /* v29 — 병원 방문 이유는 파란 태그 칩(2안) — 병원명 옆에 붙이고 좁은 폭에서는 줄바꿈 */
    const tags = rs.map(r => '<span class="rtag sm">' + esc(r) + '</span>').join('');
    const title = [e.name].concat(rs).filter(Boolean).join(' · ');
    return '<span class="ochip' + (rs.length ? ' hosp' : '') + nw + '" role="button" tabindex="0" data-id="' + e.id + '" title="' + esc(title) + '">' +
      (e.time ? '<i class="ot">' + esc(e.time) + '</i>' : '') +
      '<b>' + esc(p.main) + '</b>' + pin + tags +
      (bits ? '<i>' + esc(bits) + '</i>' : '') +
      '<button class="ox" type="button" data-del="' + e.id + '" aria-label="' + esc(p.main) + ' 삭제">' + X_SVG + '</button></span>';
  }

  /* 수면 — 기록이 있으면 `기상 07:00 (7시간 30분) ×` + `취침 23:30 12/15` 두 칩 */
  function sleepChips(e, k) {
    const h = HL.sleepHours(e);
    const id = e.id;
    const out = [];
    const delBtn = opt => '<button class="ox" type="button" data-del="' + id + '" aria-label="' + esc(opt) + ' 삭제">' + X_SVG + '</button>';
    const dur = h != null ? '<i>(' + esc(HL.fmtHours(h)) + ')</i>' : '';
    /* v33 — 수면 질이 보통이 아닐 때(좋음·설침)만 칩에 작게 덧붙인다 · 시각·시간 없이 질만 남긴 기록도 칩으로 */
    const q = e.quality && e.quality !== '보통' ? '<i>' + esc(e.quality) + '</i>' : '';
    if (e.__sleepStartOn) {
      /* 잠든 날 카드에서는 취침만 (기록은 기상일 하나, 지우기 없음) */
      return '<span class="ochip ro" role="button" tabindex="0" data-id="' + id + '" title="수면 기록">' +
        '<b>취침 ' + esc(HL.fmtTime(e.sleepStart)) + '</b></span>';
    }
    if (e.sleepEnd && e.sleepStart) {
      /* v22 — 취침이 먼저, 기상이 다음 (지우기는 기상 칩에만) */
      const sd = HL.sleepStartDateOf(e);
      out.push('<span class="ochip ro" role="button" tabindex="0" data-id="' + id + '" title="수면 기록">' +
        '<b>취침 ' + esc(HL.fmtTime(e.sleepStart)) + '</b>' +
        (sd && sd !== k ? '<i class="pd">' + esc(HL.md(sd)) + '</i>' : '') + '</span>');
    } else if (e.sleepStart) {
      out.push('<span class="ochip" role="button" tabindex="0" data-id="' + id + '" title="수면 기록">' +
        '<b>취침 ' + esc(HL.fmtTime(e.sleepStart)) + '</b>' + q + delBtn('취침 ' + HL.fmtTime(e.sleepStart)) + '</span>');
    }
    if (e.sleepEnd) {
      out.push('<span class="ochip" role="button" tabindex="0" data-id="' + id + '" title="수면 기록">' +
        '<b>기상 ' + esc(HL.fmtTime(e.sleepEnd)) + '</b>' + dur + q + delBtn('기상 ' + HL.fmtTime(e.sleepEnd)) + '</span>');
    } else if (!e.sleepStart && h != null) {
      out.push('<span class="ochip" role="button" tabindex="0" data-id="' + id + '" title="수면 기록">' +
        '<b>' + esc(HL.fmtHours(h)) + '</b>' + q + delBtn(HL.fmtHours(h)) + '</span>');
    } else if (!e.sleepStart && h == null) {
      out.push('<span class="ochip" role="button" tabindex="0" data-id="' + id + '" title="수면 기록">' +
        '<b>수면</b>' + q + delBtn('수면') + '</span>');
    }
    return out.join('');
  }

  function byTime(list) {
    return list.slice().sort((a, b) => (a.time || '') < (b.time || '') ? -1 : (a.time || '') > (b.time || '') ? 1 : 0);
  }

  /* v28 — 하루 카드 순서: 생리 → 영양제 → 수면 → 병원 → 컨디션 → 증상 → 운동 → 식사 → 카페인 → 약 → 메모 → 체중 → 혈압
     (수면 줄은 아래에서 따로 먼저 그리고, 컨디션 줄은 기록이 없어도 보이도록 따로 그린다) */
  const ROW_ORDER = ['hospital', 'condition', 'symptom', 'exercise', 'food', 'caffeine', 'med', 'memo', 'weight', 'bp'];

  /* v28 — 컨디션 2안: 5단계 상태 칩 한 줄 · 기록이 없어도 보이고 누르면 바로 남는다 */
  function condRowHtml(k) {
    const e = HL.condDayEntry(k);
    const lv = e ? HL.condOf(e) : '';
    const seg = '<div class="cseg5" role="group" aria-label="컨디션 단계">' +
      HL.COND_LEVELS.map(L => '<button type="button" class="cseg-b' + (lv === L.label ? ' on' : '') + '" data-cond="' + L.label + '" aria-pressed="' + (lv === L.label ? 'true' : 'false') + '">' + L.label + '</button>').join('') +
      '</div>';
    const tail = e ? '<i class="ctime">' + esc(e.time || '') + '</i>' +
      '<button class="cx" type="button" data-del="' + e.id + '" aria-label="컨디션 기록 삭제">' + X_SVG + '</button>' : '';
    return '<div class="orow cond-row" style="--c:' + HL.CAT.condition.color + '">' +
      '<span class="olab"><i class="dt"></i>' + esc(HL.CAT.condition.short) + '</span>' +
      '<div class="obtns">' + seg + tail + '</div></div>';
  }

  function withRo(word) {
    const s = String(word || '');
    if (!s) return s;
    const ch = s.charCodeAt(s.length - 1);
    const batchim = ch >= 0xAC00 && ch <= 0xD7A3 && ((ch - 0xAC00) % 28) !== 0;
    return s + (batchim ? '으로' : '로');
  }

  HL.setDayCondition = function (k, level) {
    if (HL.COND_SCORE[level] == null) return null;
    k = k || HL.state.selected || HL.today();
    let e = HL.condDayEntry(k);
    const isNew = !e;
    if (e) {
      e.cond = level; e.condScore = HL.COND_SCORE[level]; e.name = level;
      e.tags = ['컨디션', level];
    } else {
      e = {
        id: HL.uid('e'), date: k, time: HL.nowTime(), cat: 'condition', name: level,
        cond: level, condScore: HL.COND_SCORE[level], tags: ['컨디션', level],
        detail: '', intensity: '', src: 'day', memo: ''
      };
      HL.state.entries.push(e);
    }
    HL.state.newIds = [e.id];
    HL.save(true);
    HL.renderCalendar();
    HL.renderDay();
    if (HL.renderPatterns) HL.renderPatterns();
    HL.toast(isNew ? '컨디션 ' + withRo(level) + ' 기록했어요' : '컨디션을 ' + withRo(level) + ' 바꿨어요');
    setTimeout(() => { HL.state.newIds = []; }, 2600);
    return e;
  };

  HL.renderDay = function () {
    const k = HL.state.selected;
    HL.renderComposerDay();
    const all = HL.byDate(k);
    const flt = HL.calFilter();
    const list = flt.length ? all.filter(passFilter) : all;
    /* v19 — 전날 밤에 잠들고 이 날 아침에 깬 기록은, 잠든 날에도 `취침 23:30`으로 보여 준다 */
    const starts = passFilter({ cat: 'sleep' }) ? HL.sleepStartsOn(k) : [];
    const shown = list.concat(starts.map(e => Object.assign({}, e, { __sleepStartOn: k, time: e.sleepStart || '' })));
    const today = HL.today();
    $('#dayDate').innerHTML = HL.fmtLong(k) + (k === today ? '<span class="today-chip">오늘</span>' : '');
    $('#daySub').textContent = flt.length
      ? flt.map(c => HL.CAT[c].short).join(' · ') + '만 골라서 보는 중'
      : (shown.length
        ? (k === today ? '오늘 남긴 기록' : '이 날 남긴 기록')
        : (k === today ? '아직 기록이 없어요' : '이 날은 기록이 없어요'));
    $('#dayCount').textContent = shown.length + '건';
    $('#dayCats').innerHTML = '';

    const rows = [];
    /* 1) 생리 — 기록을 추가한 날에만 */
    const pr = passFilter({ cat: 'period' }) ? HL.periodRow(k) : null;
    if (pr) rows.push(periodRowHtml(pr));
    /* 2) 영양제 — 체크 영역이라 늘 표시 */
    rows.push(suppRowHtml(k));
    /* 3) 수면 — 기록이 있을 때만 (버튼 없음) */
    const sleeps = byTime(shown.filter(e => e.cat === 'sleep'));
    if (sleeps.length) rows.push(rowHtml('sleep', '수면', sleeps.map(e => sleepChips(e, k)).join('')));
    /* 4) 나머지 카테고리 — 순서대로. 컨디션 줄은 기록이 없어도 보인다 */
    ROW_ORDER.forEach(cat => {
      if (cat === 'condition') {
        const condOn = !flt.length || flt.indexOf('condition') !== -1;
        if (condOn) rows.push(condRowHtml(k));
        return;
      }
      const its = byTime(shown.filter(e => e.cat === cat));
      if (!its.length) return;
      rows.push(rowHtml(cat, HL.CAT[cat].short, its.map(ochipHtml).join('')));
    });
    if (!shown.length) {
      rows.push(flt.length && all.length
        ? '<div class="uempty">고른 카테고리 기록은 없어요 · 다른 기록 ' + all.length + '건은 <b>필터 끄기</b>로 볼 수 있어요</div>'
        : '<div class="uempty">이 날은 기록이 없어요 · 아래 한 줄 입력이나 <b>이 날 기록 직접 추가</b>로 남길 수 있어요</div>');
    }
    $('#dayRows').innerHTML = rows.join('');
  };

  /* ---------- 칩 내용 (카테고리별) ---------- */
  function chipParts(e) {
    let main = '', bits = [];
    if (e.cat === 'bp') {
      main = (e.sys || '') + '/' + (e.dia || '');
      if (e.pulse) bits.push('♥ ' + e.pulse);
      if (e.memo) bits.push(e.memo);
    } else if (e.cat === 'weight') {
      main = e.weight != null ? e.weight + 'kg' : '인바디';
      if (e.fatPct != null) bits.push('체지방 ' + e.fatPct + '%');
      else if (e.muscle != null) bits.push('골격근 ' + e.muscle + 'kg');
      if (e.memo) bits.push(e.memo);
    } else if (e.cat === 'sleep') {
      /* v21 — 수면은 sleepChips가 두 칩으로 그린다 */
      main = HL.sleepLabel(e);
      if (e.quality) bits.push(e.quality);
    } else if (e.cat === 'condition') {
      main = HL.condOf(e) || '보통';
      if (e.time) bits.push(e.time);
    } else if (e.cat === 'exercise') {
      main = shortText(e.part || e.name, 14);
      if (e.intensity) bits.push(e.intensity);
      if (e.memo) bits.push(e.memo);
    } else if (e.cat === 'hospital') {
      main = shortText(e.name, 14);
      /* v29 — 방문 이유가 있으면 이름 옆에 파란 태그 칩으로 보여 주고(ochipHtml), 없으면 예전처럼 처방·비용·메모를 작게 */
      if (!HL.reasonsOf(e).length) {
        if (e.rx) bits.push(e.rx);
        if (e.cost) bits.push(Number(e.cost).toLocaleString('ko-KR') + '원');
        if (e.memo) bits.push(e.memo);
      }
    } else {
      main = shortText(e.name, 14);
      if (e.intensity) bits.push(e.intensity);
      if (e.detail) bits.push(e.detail);
      if (e.memo) bits.push(e.memo);
    }
    return { main: main || HL.entryLabel(e), bits: bits };
  }

  /* ---------- 동작 ---------- */
  HL.selectDate = function (k) {
    HL.state.selected = k;
    HL.state.month = k.slice(0, 7);
    HL.renderCalendar();
    HL.renderDay();
  };

  HL.shiftMonth = function (n) {
    const y = +HL.state.month.split('-')[0], m = +HL.state.month.split('-')[1] + n;
    const d = new Date(y, m - 1, 1);
    HL.state.month = d.getFullYear() + '-' + HL.pad(d.getMonth() + 1);
    const dates = HL.monthDates(HL.state.month);
    if (dates.indexOf(HL.state.selected) === -1) {
      const withData = dates.filter(k => HL.byDate(k).length);
      HL.state.selected = withData.length ? withData[withData.length - 1] : dates[0];
    }
    HL.renderCalendar();
    HL.renderDay();
  };

  /* ---------- 생리 기록 (v21 — 기록을 추가할 때만 하루 카드에 생리 줄이 생긴다) ---------- */
  function afterPeriodChange() {
    HL.save();
    HL.renderCycleStrip();
    HL.renderCalendar();
    HL.renderDay();
    if (HL.renderPatterns) HL.renderPatterns();
  }

  /* kind: 'start' | 'end' — 시트·한 줄 입력에서 부른다. {ok, msg}를 돌려준다 */
  HL.periodAdd = function (k, kind) {
    const ps = HL.periods();
    if (kind === 'end') {
      /* 기간(기본 5일) 설정과 상관없이 시작일에서 14일 안쪽이면 끝을 잡을 수 있다 */
      const hit = ps.filter(p => p.start <= k && HL.diffDays(p.start, k) <= 14).slice(-1)[0];
      if (!hit) {
        const last = ps.filter(p => p.start <= k).slice(-1)[0];
        return { ok: false, msg: last
          ? HL.md(last.start) + ' 시작 기록은 14일이 지나 끝을 잡을 수 없어요 · 그날 생리 시작으로 다시 기록해 주세요'
          : '생리 시작을 먼저 기록해 주세요' };
      }
      if (hit.end === k) return { ok: false, msg: HL.md(k) + '은 이미 생리 끝난 날이에요' };
      hit.end = k;
      HL.state.cycle.periods = ps;
      afterPeriodChange();
      return { ok: true, msg: HL.md(k) + ' 생리 끝 · ' + (HL.diffDays(hit.start, k) + 1) + '일로 기록했어요' };
    }
    if (ps.some(p => p.start === k)) return { ok: false, msg: HL.md(k) + '은 이미 생리 시작일이에요' };
    HL.state.cycle.periods = ps.concat([{ start: k, end: null }]);
    afterPeriodChange();
    return { ok: true, msg: HL.md(k) + ' 생리 시작 · 다음 예정일을 계산했어요' };
  };

  /* 하루 카드 생리 칩의 × — 시작은 그 주기 기록 자체를, 끝은 종료일만 지운다 */
  HL.periodRemove = function (k, kind) {
    const ps = HL.periods();
    if (kind === 'end') {
      const hit = ps.filter(p => p.start <= k && p.end === k).slice(-1)[0];
      if (!hit) return;
      hit.end = null;
      HL.state.cycle.periods = ps;
      afterPeriodChange();
      HL.toast('생리 끝 기록을 지웠어요');
      return;
    }
    const hit = ps.find(p => p.start === k);
    if (!hit) return;
    HL.state.cycle.periods = ps.filter(p => p !== hit);
    afterPeriodChange();
    HL.toast(HL.md(k) + ' 생리 시작 기록을 지웠어요', {
      label: '되돌리기', fn: () => {
        HL.state.cycle.periods = HL.periods().concat([hit]);
        afterPeriodChange(); HL.toast('되돌렸어요');
      }
    });
  };

  HL.toggleSuppAll = function (k) {
    const items = HL.suppItemsFor(k);
    const done = HL.suppDone(k);
    if (done.length >= items.length) HL.setSuppDone(k, []);
    else HL.setSuppDone(k, items.slice());
    HL.renderDay();
    HL.renderCalendar();
    HL.toast(done.length >= items.length ? '영양제 체크를 해제했어요' : '영양제 ' + items.length + '종을 체크했어요');
  };

  HL.toggleSuppItem = function (k, name) {
    const done = HL.suppDone(k);
    const i = done.indexOf(name);
    if (i === -1) done.push(name); else done.splice(i, 1);
    HL.setSuppDone(k, done);
    HL.renderDay();
    HL.renderCalendar();
  };

  /* 칩 하나 지우기 (되돌리기 가능) */
  HL.removeEntry = function (id) {
    const i = (HL.state.entries || []).findIndex(e => e.id === id);
    if (i === -1) return;
    const gone = HL.state.entries[i];
    HL.state.entries.splice(i, 1);
    if (gone.ref) {
      HL.state.whHidden = (HL.state.whHidden || []).concat([gone.ref]);
      if (HL.state.whHidden.length > 400) HL.state.whHidden = HL.state.whHidden.slice(-400);
    }
    HL.save(true);
    HL.renderCalendar();
    HL.renderDay();
    if (HL.renderPatterns) HL.renderPatterns();
    HL.toast((gone.src === 'workout-hub' ? '이 기기에서만 뺐어요 · 운동 허브 기록은 그대로' : '기록을 지웠어요'), {
      label: '되돌리기', fn: () => {
        HL.state.entries.push(gone);
        if (gone.ref) HL.state.whHidden = (HL.state.whHidden || []).filter(r => r !== gone.ref);
        HL.save(true); HL.renderCalendar(); HL.renderDay();
        if (HL.renderPatterns) HL.renderPatterns();
        HL.toast('되돌렸어요');
      }
    });
  };

  HL.renderAll = function () {
    HL.renderCycleStrip();
    HL.renderCalendar();
    HL.renderDay();
    if (HL.renderPatterns) HL.renderPatterns();
    /* v26 — 기록이 늘면 빠른 입력 칩도 많이 쓴 순서로 다시 그린다 */
    if (HL.paintPresets) HL.paintPresets();
    $('#appName').textContent = HL.state.name || HL.NAME;
    document.title = (HL.state.name || HL.NAME) + ' — ' + HL.TAGLINE;
  };
})(window.HL);
