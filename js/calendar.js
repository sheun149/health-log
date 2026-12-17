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
  function bandOf(e) {
    if (e.cat === 'bp') return { cat: 'bp', text: (e.sys || '') + '/' + (e.dia || ''), num: true };
    if (e.cat === 'weight') return { cat: 'weight', text: HL.weightBand(e), num: true };
    if (e.cat === 'sleep') {
      const p = HL.sleepBandParts(e);
      return { cat: 'sleep', text: p.text, sub: p.sub, num: true };
    }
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
    return out.map(x => x.b);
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
    const bp = list.filter(e => e.cat === 'bp').slice(-1)[0];
    if (bp) out.push({ cat: 'bp', text: bp.sys + '/' + bp.dia, num: true });
    const wt = list.filter(e => e.cat === 'weight').slice(-1)[0];
    if (wt) out.push({ cat: 'weight', text: HL.weightBand(wt), num: true });
    const sym = list.filter(e => e.cat === 'symptom' && e.name !== '수면');
    if (sym.length) out.push({ cat: 'symptom', text: sym[0].name });
    const sc = HL.suppCount(date);
    if (sc.total && sc.done > 0 && passFilter({ cat: 'med' })) out.push({ cat: 'med', text: '영양제 ' + sc.done + '/' + sc.total, num: true });
    const hosp = list.filter(e => e.cat === 'hospital')[0];
    if (hosp) out.push({ cat: 'hospital', text: hosp.name });
    const meds = list.filter(e => e.cat === 'med');
    if (meds.length) out.push({ cat: 'med', text: meds[0].name });
    const food = list.filter(e => e.cat === 'food')[0];
    if (food) out.push({ cat: 'food', text: food.name });
    const caf = list.filter(e => e.cat === 'caffeine')[0];
    if (caf) out.push({ cat: 'caffeine', text: caf.name });
    const ex = list.filter(e => e.cat === 'exercise')[0];
    if (ex) out.push({ cat: 'exercise', text: ex.name });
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
  const CHIP_LIST = ['all', 'symptom', 'bp', 'sleep', 'exercise', 'weight', 'med', 'hospital', 'food', 'caffeine'];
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
          return '<span class="b' + (b.num ? ' num' : '') + (b.sub ? ' two' : '') + (b.night ? ' night' : '') +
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

    const order = ['bp', 'weight', 'sleep', 'symptom', 'exercise', 'food', 'caffeine', 'med', 'hospital'];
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

  /* ---------- 하루 카드 ---------- */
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

    /* 카테고리는 아래 묶음 머리줄에서 보여 주므로 위 칩 줄은 비워 둔다 */
    $('#dayCats').innerHTML = '';

    /* 생리 시작 / 끝 */
    const pi = HL.periodInfo(k);
    const isStart = !!(pi && pi.kind === 'start');
    /* 시작일에서 14일 안쪽이면 기간(5일) 설정과 상관없이 `생리 끝`을 누를 수 있다 */
    const recentP = HL.periods().filter(p => p.start <= k && HL.diffDays(p.start, k) <= 14);
    const canEnd = recentP.length > 0;
    const isEnd = !!(pi && pi.kind === 'end');
    $('#cycleActions').innerHTML =
      '<button class="cy-btn' + (isStart ? ' on' : '') + '" type="button" data-cycle="start">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg>' +
      (isStart ? '생리 시작일' : '생리 시작') + '</button>' +
      '<button class="cy-btn end' + (isEnd ? ' on' : '') + '" type="button" data-cycle="end"' + (canEnd ? '' : ' disabled style="opacity:.45"') + '>' +
      (isEnd ? '생리 끝난 날' : '생리 끝') + '</button>';

    /* 영양제 */
    const items = HL.suppItemsFor(k);
    const done = HL.suppDone(k);
    const sc = { done: done.length, total: items.length };
    const supp = $('#suppCard');
    supp.hidden = flt.length > 0 && flt.indexOf('med') === -1;
    if (!items.length) {
      supp.className = 'supp-card off';
      supp.innerHTML = '<div class="supp-head"><span class="supp-title"><i class="dot"></i>영양제 루틴</span>' +
        '<button class="supp-link" type="button" data-open-suppspec>영양제 · 스펙' + ARROW_SVG + '</button></div>' +
        '<div class="supp-hint">성분을 등록하면 한 번에 체크하고, 먹는 제품 스펙까지 남길 수 있어요</div>';
    } else {
      const all = sc.done >= sc.total;
      supp.className = 'supp-card' + (all ? '' : '');
      supp.innerHTML =
        '<div class="supp-head"><span class="supp-title"><i class="dot"></i>' + (k === today ? '오늘' : HL.md(k)) + ' 영양제</span>' +
        '<span class="supp-n">' + sc.done + '/' + sc.total + '</span>' +
        '<button class="supp-link" type="button" data-open-suppspec>제품 스펙 · 비교' + ARROW_SVG + '</button></div>' +
        '<button class="supp-all' + (all ? ' done' : '') + '" type="button" data-supp-all>' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg>' +
        (all ? sc.total + '종 모두 체크됨 · 다시 누르면 해제' : '영양제 ' + sc.total + '종 한 번에 체크') + '</button>' +
        '<div class="supp-items">' + items.map(n =>
          '<button class="supp-item' + (done.indexOf(n) !== -1 ? ' on' : '') + '" type="button" data-supp="' + esc(n) + '">' +
          '<i></i>' + esc(n) + '</button>'
        ).join('') + '</div>';
    }

    /* 타임라인 */
    if (!shown.length) {
      $('#timeline').innerHTML = flt.length && all.length
        ? '<div class="empty"><p>고른 카테고리 기록은 없어요</p><small>이 날은 다른 기록 ' + all.length + '건이 있어요 · 달력 아래 <b>필터 끄기</b>로 모두 볼 수 있어요</small></div>'
        : '<div class="empty"><p>이 날은 기록이 없어요</p><small>아래 한 줄 입력으로 바로 남길 수 있어요</small></div>';
      return;
    }
    $('#timeline').innerHTML = groupsHtml(shown);
  };

  /* ---------- 타임라인: 카테고리 묶음 + 컬러 칩 (전 카테고리 같은 형식) ---------- */
  const ARROW_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
  const X_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function groupsOf(list) {
    const map = new Map();
    list.forEach(e => { if (!map.has(e.cat)) map.set(e.cat, []); map.get(e.cat).push(e); });
    const groups = Array.from(map.entries()).map(([cat, items]) => ({ cat: cat, items: items }));
    groups.forEach(g => g.items.sort((a, b) => (a.time || '') < (b.time || '') ? -1 : (a.time || '') > (b.time || '') ? 1 : 0));
    groups.sort((a, b) => {
      const ta = a.items[0].time || '', tb = b.items[0].time || '';
      if (ta !== tb) return ta < tb ? -1 : 1;
      return HL.ORDER.indexOf(a.cat) - HL.ORDER.indexOf(b.cat);
    });
    return groups;
  }

  function shortText(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n).trim() + '…' : s;
  }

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
      /* v19 — 기상일에는 `기상 07:00` 옆에 수면 시간, 잠든 날에는 `취침 23:30` */
      const h = HL.sleepHours(e);
      if (e.__sleepStartOn) {
        main = '취침 ' + HL.fmtTime(e.sleepStart);
        const ed = HL.sleepEndDateOf(e), et = HL.fmtTime(e.sleepEnd);
        if (et) bits.push('기상 ' + (ed && ed !== e.__sleepStartOn ? HL.md(ed) + ' ' : '') + et);
        if (h != null) bits.push(HL.fmtHours(h));
      } else if (e.sleepEnd) {
        main = '기상 ' + HL.fmtTime(e.sleepEnd);
        if (h != null) bits.push(HL.fmtHours(h));
        const sd = HL.sleepStartDateOf(e), ed = HL.sleepEndDateOf(e);
        if (e.sleepStart && sd && ed && sd !== ed) bits.push('취침 ' + HL.md(sd) + ' ' + HL.fmtTime(e.sleepStart));
      } else if (e.sleepStart) {
        main = '취침 ' + HL.fmtTime(e.sleepStart);
      } else if (h != null) {
        main = HL.fmtHours(h);
      } else {
        main = '수면';
      }
      const q = [e.quality, e.wakes != null ? '깬 ' + e.wakes + '번' : ''].filter(Boolean).join(' ');
      if (q) bits.push(q);
      if (e.memo) bits.push(e.memo);
    } else if (e.cat === 'exercise') {      main = shortText(e.part || e.name, 14);
      if (e.intensity) bits.push(e.intensity);
      if (e.memo) bits.push(e.memo);
    } else if (e.cat === 'hospital') {
      main = shortText(e.name, 14);
      if (e.rx) bits.push(e.rx);
      if (e.cost) bits.push(Number(e.cost).toLocaleString('ko-KR') + '원');
      if (e.memo) bits.push(e.memo);
    } else {
      main = shortText(e.name, 14);
      if (e.intensity) bits.push(e.intensity);
      if (e.detail) bits.push(e.detail);
      if (e.memo) bits.push(e.memo);
    }
    return { main: main || HL.entryLabel(e), bits: bits, wide: e.cat === 'sleep' && bits.length > 1 };
  }

  function chipHtml(e) {
    const C = HL.CAT[e.cat] || HL.CAT.symptom;
    const p = chipParts(e);
    const nw = HL.state.newIds.indexOf(e.id) !== -1 ? ' new' : '';
    const src = e.src === 'workout-hub' ? '<em class="src">운동허브</em>' : '';
    const pin = e.photo ? '<span class="cpin" aria-label="사진 첨부됨"></span>' : '';
    let md = '';
    const lim = e.cat === 'sleep' ? 18 : 12;
    p.bits.slice(0, 2).forEach((b, i) => {
      md += (i ? '<span class="dot">·</span>' : '') + '<span class="cd">' + esc(shortText(b, lim)) + '</span>';
    });
    /* v19 — 잠든 날짜에 대신 보여 주는 취침 줄은 지우기 버튼 없이 (기록은 기상일 하나) */
    const del = e.__sleepStartOn ? '' : '<button class="cx" type="button" data-del="' + e.id + '" aria-label="' + esc(p.main) + ' 삭제">' + X_SVG + '</button>';
    return '<span class="chip' + (p.wide ? ' wide' : '') + nw + '" role="button" tabindex="0" data-id="' + e.id + '" title="' + esc(e.name || '') + '" style="--t:' + C.tint + ';--d:' + C.deep + '">' +
      '<span class="ct">' + esc(e.time || '') + '</span><b>' + esc(p.main) + '</b>' + pin +
      (md ? '<span class="md">' + md + '</span>' : '') + src + del + '</span>';
  }

  function groupsHtml(list) {
    return groupsOf(list).map(g => {
      const C = HL.CAT[g.cat] || HL.CAT.symptom;
      const times = g.items.map(e => e.time || '').filter(Boolean);
      let gtime = times[0] || '';
      if (times.length > 1) {
        const a = times[0], b = times[times.length - 1];
        gtime = a === b ? a : a + ' – ' + b;
      }
      const nw = g.items.some(e => HL.state.newIds.indexOf(e.id) !== -1) ? ' new' : '';
      return '<div class="grp' + nw + '" style="--t:' + C.tint + ';--d:' + C.deep + '">' +
        '<div class="gh"><span class="gb">' + C.short + '</span>' +
        (gtime ? '<span class="gtime">' + esc(gtime) + '</span>' : '') +
        '<span class="gn">' + g.items.length + '개</span></div>' +
        '<div class="chips">' + g.items.map(chipHtml).join('') + '</div></div>';
    }).join('');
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

  HL.togglePeriodStart = function (k) {
    const ps = HL.periods();
    const hit = ps.find(p => p.start === k);
    if (hit) {
      HL.state.cycle.periods = ps.filter(p => p !== hit);
      HL.toast(HL.md(k) + ' 생리 시작 기록을 지웠어요');
    } else {
      HL.state.cycle.periods = ps.concat([{ start: k, end: null }]);
      HL.toast(HL.md(k) + ' 생리 시작 · 다음 예정일을 계산했어요');
    }
    HL.save();
    HL.renderCycleStrip();
    HL.renderCalendar();
    HL.renderDay();
    if (HL.renderPatterns) HL.renderPatterns();
  };

  HL.togglePeriodEnd = function (k) {
    const ps = HL.periods();
    /* 기간 설정(기본 5일)과 상관없이, 시작일에서 14일 안쪽인 가장 최근 기록에 종료일을 잡는다 */
    const hit = ps.filter(p => p.start <= k && HL.diffDays(p.start, k) <= 14).slice(-1)[0];
    if (!hit) {
      const last = ps.filter(p => p.start <= k).slice(-1)[0];
      if (last) HL.toast(HL.md(last.start) + ' 시작 기록은 14일이 지나 종료일을 잡을 수 없어요 · 그날 생리 시작을 다시 눌러 주세요');
      else HL.toast('생리 시작일을 먼저 기록해 주세요');
      return;
    }
    if (k < hit.start) { HL.toast('시작일보다 앞선 날짜예요'); return; }
    if (hit.end === k) {
      hit.end = null;
      HL.toast('생리 종료일을 지웠어요');
    } else {
      hit.end = k;
      HL.toast(HL.md(k) + ' 생리 종료 · ' + (HL.diffDays(hit.start, k) + 1) + '일로 기록했어요');
    }
    HL.save();
    HL.renderCycleStrip();
    HL.renderCalendar();
    HL.renderDay();
    if (HL.renderPatterns) HL.renderPatterns();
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
    $('#appName').textContent = HL.state.name || HL.NAME;
    document.title = (HL.state.name || HL.NAME) + ' — ' + HL.TAGLINE;
  };
})(window.HL);
