/* =========================================================
   바디체크 (v8) — 달력 · 하루 기록
   ========================================================= */
(function (HL) {
  'use strict';
  const $ = HL.$, esc = HL.esc;

  HL.state.month = HL.state.month || HL.today().slice(0, 7);
  HL.state.selected = HL.state.selected || HL.today();
  HL.state.newIds = [];

  /* ---------- 달력 띠 ---------- */
  HL.dayBands = function (date) {
    const list = HL.byDate(date);
    const out = [];
    const bp = list.filter(e => e.cat === 'bp').slice(-1)[0];
    if (bp) out.push({ cat: 'bp', text: bp.sys + '/' + bp.dia, num: true });
    const wt = list.filter(e => e.cat === 'weight').slice(-1)[0];
    if (wt) out.push({ cat: 'weight', text: HL.weightBand(wt), num: true });
    const slp = list.filter(e => e.cat === 'sleep').slice(-1)[0];
    if (slp) out.push({ cat: 'sleep', text: HL.fmtHoursShort(HL.sleepHours(slp)), num: true });
    const sym = list.filter(e => e.cat === 'symptom' && e.name !== '수면');
    if (sym.length) out.push({ cat: 'symptom', text: sym[0].name });
    const sc = HL.suppCount(date);
    if (sc.total && sc.done > 0) out.push({ cat: 'med', text: '영양제 ' + sc.done + '/' + sc.total, num: true });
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

  /* ---------- 달력 ---------- */
  HL.renderCalendar = function () {
    const mk = HL.state.month;
    const y = +mk.split('-')[0], m = +mk.split('-')[1];
    const lead = new Date(y, m - 1, 1).getDay();
    const last = new Date(y, m, 0).getDate();
    const total = Math.ceil((lead + last) / 7) * 7;
    const today = HL.today();
    const map = HL.indexByDate();

    $('#calMonth').textContent = HL.monthLabel(mk);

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

      const bands = inMonth ? HL.dayBands(key) : [];
      const shown = bands.slice(0, 3);
      const extra = bands.length - shown.length;

      html += '<button type="button" class="' + cls.join(' ') + '" data-key="' + key + '" role="gridcell" aria-label="' +
        (m) + '월 ' + d.getDate() + '일 기록 ' + bands.length + '개">' +
        '<span class="dnum">' + d.getDate() + '</span>' +
        (shown.length ? '<span class="bands">' + shown.map(b => {
          const c = HL.CAT[b.cat];
          return '<span class="b' + (b.num ? ' num' : '') + '" style="--t:' + c.tint + ';--d:' + c.deep + '">' + esc(b.text) + '</span>';
        }).join('') + '</span>' : '') +
        (extra > 0 ? '<span class="more">+' + extra + '</span>' : '') +
        '</button>';
    }
    $('#grid').innerHTML = html;

    /* 이번 달 요약 */
    const dates = HL.monthDates(mk);
    let bpN = 0, symDays = 0, exDays = 0, hospN = 0;
    dates.forEach(k => {
      const list = HL.byDate(k);
      bpN += list.filter(e => e.cat === 'bp').length;
      if (list.some(e => e.cat === 'symptom')) symDays++;
      if (list.some(e => e.cat === 'exercise')) exDays++;
      hospN += list.filter(e => e.cat === 'hospital').length;
    });
    $('#msum').innerHTML =
      '<span style="--c:' + HL.CAT.bp.color + '"><i></i>혈압 <b>' + bpN + '회</b></span>' +
      '<span style="--c:' + HL.CAT.symptom.color + '"><i></i>증상 <b>' + symDays + '일</b></span>' +
      '<span style="--c:' + HL.CAT.exercise.color + '"><i></i>운동 <b>' + exDays + '일</b></span>' +
      '<span style="--c:' + HL.CAT.hospital.color + '"><i></i>병원 <b>' + hospN + '회</b></span>';

    const order = ['bp', 'weight', 'sleep', 'symptom', 'exercise', 'food', 'caffeine', 'med', 'hospital'];
    $('#legend').innerHTML = order.map(c =>
      '<span style="--c:' + HL.CAT[c].color + '"><i style="background:' + HL.CAT[c].color + '"></i>' + HL.CAT[c].label + '</span>'
    ).join('') + '<span class="lg-period"><i></i>생리</span>';
  };

  /* ---------- 하루 카드 ---------- */
  HL.renderDay = function () {
    const k = HL.state.selected;
    const list = HL.byDate(k);
    const today = HL.today();
    $('#dayDate').innerHTML = HL.fmtLong(k) + (k === today ? '<span class="today-chip">오늘</span>' : '');
    $('#daySub').textContent = list.length
      ? (k === today ? '오늘 남긴 기록' : '이 날 남긴 기록')
      : (k === today ? '아직 기록이 없어요' : '이 날은 기록이 없어요');
    $('#dayCount').textContent = list.length + '건';

    const cats = [];
    list.forEach(e => { if (cats.indexOf(e.cat) === -1) cats.push(e.cat); });
    cats.sort((a, b) => HL.ORDER.indexOf(a) - HL.ORDER.indexOf(b));
    $('#dayCats').innerHTML = cats.map(c => {
      const C = HL.CAT[c];
      return '<span class="tl-cat" style="--t:' + C.tint + ';--d:' + C.deep + '">' + C.label + '</span>';
    }).join('');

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
    if (!items.length) {
      supp.className = 'supp-card off';
      supp.innerHTML = '<div class="supp-head"><span class="supp-title"><i class="dot"></i>영양제 루틴</span>' +
        '<button class="supp-edit" type="button" data-open-supp>세트 만들기</button></div>' +
        '<div class="supp-hint">내 영양제 세트를 등록하면 한 번에 체크할 수 있어요</div>';
    } else {
      const all = sc.done >= sc.total;
      supp.className = 'supp-card' + (all ? '' : '');
      supp.innerHTML =
        '<div class="supp-head"><span class="supp-title"><i class="dot"></i>' + (k === today ? '오늘' : HL.md(k)) + ' 영양제</span>' +
        '<span class="supp-n">' + sc.done + '/' + sc.total + '</span>' +
        '<button class="supp-edit" type="button" data-open-supp>세트 편집</button></div>' +
        '<button class="supp-all' + (all ? ' done' : '') + '" type="button" data-supp-all>' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg>' +
        (all ? sc.total + '종 모두 체크됨 · 다시 누르면 해제' : '영양제 ' + sc.total + '종 한 번에 체크') + '</button>' +
        '<div class="supp-items">' + items.map(n =>
          '<button class="supp-item' + (done.indexOf(n) !== -1 ? ' on' : '') + '" type="button" data-supp="' + esc(n) + '">' +
          '<i></i>' + esc(n) + '</button>'
        ).join('') + '</div>';
    }

    /* 타임라인 */
    if (!list.length) {
      $('#timeline').innerHTML = '<div class="empty"><p>이 날은 기록이 없어요</p><small>아래 한 줄 입력으로 바로 남길 수 있어요</small></div>';
      return;
    }
    $('#timeline').innerHTML = list.map(e => {
      const C = HL.CAT[e.cat];
      const nw = HL.state.newIds.indexOf(e.id) !== -1 ? ' new' : '';
      let name, meta;
      if (e.cat === 'bp') {
        name = '<span class="bp-val">' + e.sys + '/' + e.dia + '</span>' + (e.pulse ? '<span class="pulse">♥ ' + e.pulse + '</span>' : '');
        meta = '혈압' + (e.memo ? ' · ' + esc(e.memo) : '');
      } else if (e.cat === 'weight') {
        name = '<span class="bp-val">' + (e.weight != null ? e.weight + '<small>kg</small>' : '인바디') + '</span>' +
          (e.fatPct != null ? '<span class="pulse">체지방 ' + e.fatPct + '%</span>' : '');
        meta = HL.weightMeta(e) || '체중 기록';
      } else if (e.cat === 'sleep') {
        name = '<span class="bp-val">' + esc(HL.fmtHours(HL.sleepHours(e))) + '</span>' +
          (e.quality ? '<span class="pulse">' + esc(e.quality) + '</span>' : '');
        meta = [e.wakes != null ? '깬 ' + e.wakes + '번' : '', e.memo].filter(Boolean).join(' · ') || '수면 기록';
      } else {
        name = esc(e.name);
        meta = [e.intensity, e.detail, e.rx, e.cat === 'hospital' && e.cost ? Number(e.cost).toLocaleString('ko-KR') + '원' : '', e.memo]
          .filter(Boolean).join(' · ');
        if (e.cat === 'hospital' && e.next) meta += (meta ? ' · ' : '') + '다음 ' + HL.md(e.next);
      }
      return '<button class="tl-row' + nw + '" type="button" data-id="' + e.id + '" style="--c:' + C.color + ';--t:' + C.tint + ';--d:' + C.deep + '">' +
        '<span class="tl-time">' + esc(e.time || '') + '</span>' +
        '<span class="tl-bar"></span>' +
        '<div class="tl-body"><div class="tl-name">' + name +
        (e.photo ? '<span class="tl-pin" aria-label="사진 첨부됨"></span>' : '') + '</div>' +
        (meta ? '<div class="tl-meta">' + meta + '</div>' : '') + '</div>' +
        '<span class="tl-cat" style="--t:' + C.tint + ';--d:' + C.deep + '">' + C.short + '</span></button>';
    }).join('');
  };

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

  HL.renderAll = function () {
    HL.renderCycleStrip();
    HL.renderCalendar();
    HL.renderDay();
    if (HL.renderPatterns) HL.renderPatterns();
    $('#appName').textContent = HL.state.name || HL.NAME;
    document.title = (HL.state.name || HL.NAME) + ' — ' + HL.TAGLINE;
  };
})(window.HL);
