/* =========================================================
   바디체크 (v12) — 입력 시트 · 진료실 요약 · 설정 · 한 줄 입력
   ========================================================= */
(function (HL) {
  'use strict';
  const $ = HL.$, esc = HL.esc;

  /* ---------------- toast ---------------- */
  let toastTimer = null;
  HL.toast = function (msg, action) {
    const t = $('#toast');
    t.innerHTML = '<span class="tk"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg><span>' + esc(msg) + '</span></span>' +
      (action ? '<button type="button" id="toastAct">' + esc(action.label) + '</button>' : '');
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, action ? 6000 : 3400);
    if (action) $('#toastAct').addEventListener('click', () => { t.hidden = true; action.fn(); });
  };

  const snapshot = () => JSON.stringify({
    entries: HL.state.entries, suppLog: HL.state.suppLog, cycle: HL.state.cycle,
    checkups: HL.state.checkups || [], files: HL.state.files || []
  });
  const restore = snap => {
    const s = JSON.parse(snap);
    HL.state.entries = s.entries; HL.state.suppLog = s.suppLog; HL.state.cycle = s.cycle;
    if (s.checkups) HL.state.checkups = s.checkups;
    if (s.files) HL.state.files = s.files;
    HL.save(true); HL.renderAll();
  };

  /* ---------------- 시트 열고 닫기 ---------------- */
  HL.openSheet = function (id) {
    $('#backdrop').hidden = false;
    $('#' + id).hidden = false;
    document.body.style.overflow = 'hidden';
  };
  HL.closeSheets = function () {
    ['entrySheet', 'doctorSheet', 'settingsSheet', 'ckSheet', 'ckJsonSheet', 'suppSheet', 'issueSheet', 'issueFormSheet', 'issueLogSheet', 'hospSheet'].forEach(id => { const el = $('#' + id); if (el) el.hidden = true; });
    $('#backdrop').hidden = true;
    const pageOpen = $('#pageSupp') && !$('#pageSupp').hidden;
    document.body.style.overflow = pageOpen ? 'hidden' : '';
  };

  /* ---------------- 직접 입력 ---------------- */
  /* v28 — 수면 → 병원 → 컨디션 → 증상 → 운동 → 간식 → 카페인 → 체중 → 혈압 순서 (생리·약·메모는 특수/보조) */
  const CAT_ORDER = ['period', 'sleep', 'hospital', 'condition', 'symptom', 'exercise', 'food', 'caffeine', 'weight', 'bp', 'med', 'memo'];
  let draft = null;
  let draftPhotoUrl = null;

  function presetsFor(cat) {
    const base = cat === 'symptom' ? HL.SYMPTOM_PRESET
      : cat === 'exercise' ? HL.EXERCISE_PRESET
      : cat === 'food' ? HL.FOOD_PRESET
      : cat === 'caffeine' ? HL.CAFFEINE_PRESET
      : cat === 'med' ? HL.MED_PRESET
      : cat === 'weight' ? HL.WEIGHT_PRESET
      : cat === 'sleep' ? HL.SLEEP_PRESET
      : cat === 'hospital' ? HL.HOSPITAL_PRESET : [];
    /* v26 — 내가 많이 기록한 이름이 앞, 아직 안 쓴 기본 항목은 뒤에 기본 순서대로 */
    if (HL.presetOrder && HL.LEARN_CATS.indexOf(cat) !== -1) return HL.presetOrder(cat, base).slice(0, 16);
    return base;
  }

  /* v29 — 병원 '방문 이유' 칩(2안 태그 칩): 내가 기록한 이유를 횟수순으로 앞에 + 기본 이유,
     여러 개 고를 수 있는 토글. '+ 직접 입력'으로 새 이유를 바로 더한다. */
  function paintReasonChips() {
    const box = $('#fReasonChips');
    if (!box) return;
    const sel = (draft && Array.isArray(draft.reasons)) ? draft.reasons : [];
    const selKeys = sel.map(r => HL.learnKey(r));
    const list = HL.reasonPresetOrder();
    const seen = list.map(r => HL.learnKey(r));
    sel.forEach(r => { const k = HL.learnKey(r); if (seen.indexOf(k) === -1) { list.push(r); seen.push(k); } });
    box.innerHTML = list.map(r => {
      const on = selKeys.indexOf(HL.learnKey(r)) !== -1;
      return '<button type="button" class="rchip' + (on ? ' on' : '') + '" data-rchip="' + esc(r) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(r) + '</button>';
    }).join('');
  }
  function toggleReason(name) {
    if (!draft) return;
    if (!Array.isArray(draft.reasons)) draft.reasons = [];
    const k = HL.learnKey(name);
    const i = draft.reasons.findIndex(r => HL.learnKey(r) === k);
    if (i === -1) {
      if (draft.reasons.length >= HL.REASON_MAX) { HL.toast('방문 이유는 ' + HL.REASON_MAX + '개까지 고를 수 있어요'); return; }
      draft.reasons.push(String(name).trim());
    } else {
      draft.reasons.splice(i, 1);
    }
    paintReasonChips();
  }
  function addReasonFromInput() {
    const inp = $('#fReasonAdd');
    if (!inp || !draft) return false;
    const v = HL.normReasons([inp.value])[0];
    if (!v) { inp.focus(); return false; }
    if (!Array.isArray(draft.reasons)) draft.reasons = [];
    const k = HL.learnKey(v);
    if (!draft.reasons.some(r => HL.learnKey(r) === k)) {
      if (draft.reasons.length >= HL.REASON_MAX) { HL.toast('방문 이유는 ' + HL.REASON_MAX + '개까지 고를 수 있어요'); return false; }
      draft.reasons.push(v);
    }
    inp.value = '';
    paintReasonChips();
    return true;
  }

  function photoPreview() {
    const box = $('#wPhotoPrev');
    if (!box) return;
    if (draftPhotoUrl) { URL.revokeObjectURL(draftPhotoUrl); draftPhotoUrl = null; }
    if (draft && draft.photo && draft.photo.id) {
      box.hidden = false;
      box.innerHTML = '<span class="wp-load">사진 불러오는 중…</span>';
      HL.idb.urlOf(draft.photo.id).then(res => {
        draftPhotoUrl = res.url;
        box.innerHTML = '<img src="' + res.url + '" alt="인바디 결과지 미리보기" />' +
          '<button class="wp-del" type="button" data-photo-del aria-label="사진 빼기">✕</button>';
      }).catch(() => {
        box.innerHTML = '<span class="wp-load">사진을 열지 못했어요 (다시 첨부해 주세요)</span>';
      });
    } else {
      box.hidden = true;
      box.innerHTML = '';
    }
  }

  function paintEntryForm() {
    $('#catPick').innerHTML = CAT_ORDER.map(c => {
      const C = HL.CAT[c];
      return '<button type="button" class="cpick' + (draft.cat === c ? ' on' : '') + '" data-cat="' + c + '" style="--c:' + C.color + ';--t:' + C.tint + ';--d:' + C.deep + '">' +
        '<span class="dot"></span>' + C.label + '</button>';
    }).join('');

    const cat = draft.cat;
    const fixedName = cat === 'weight' || cat === 'sleep' || cat === 'bp' || cat === 'period' || cat === 'condition';
    if ($('#dateRow')) $('#dateRow').hidden = cat === 'sleep';   /* v17 — 수면은 잠든·일어난 날짜로 대신 */
    /* v21 — 생리는 날짜만 있으면 되므로 시간·메모 칸을 가린다 */
    if ($('#dateRow')) $('#dateRow').classList.toggle('solo', cat === 'period');
    if ($('#fTime')) $('#fTime').closest('.fcol').hidden = cat === 'period';
    if ($('#memoField')) $('#memoField').hidden = cat === 'period';
    $('#nameField').hidden = fixedName;
    $('#conditionField').hidden = cat !== 'condition';
    $('#bpFields').hidden = cat !== 'bp';
    $('#weightFields').hidden = cat !== 'weight';
    $('#sleepFields').hidden = cat !== 'sleep';
    $('#periodFields').hidden = cat !== 'period';
    $('#intensityField').hidden = !(cat === 'symptom' || cat === 'exercise');
    $('#foodField').hidden = cat !== 'food';
    $('#hospFields').hidden = cat !== 'hospital';
    if ($('#hospReasonField')) $('#hospReasonField').hidden = cat !== 'hospital';
    $('#fNameLabel').textContent = cat === 'hospital' ? '병원명' : cat === 'med' ? '약 이름' : cat === 'memo' ? '내용' : '항목';
    $('#fName').placeholder = cat === 'hospital' ? '예: 한의원' : cat === 'memo' ? '예: 물 1L 마심' : '예: 콧물';

    if (cat === 'hospital') paintReasonChips();

    const presets = presetsFor(cat);
    $('#fChips').innerHTML = presets.map(p => '<button class="fchip" type="button" data-fchip="' + esc(p) + '">' + esc(p) + '</button>').join('');
    $('#nameList').innerHTML = presets.map(p => '<option value="' + esc(p) + '"></option>').join('');

    document.querySelectorAll('#fIntensity button').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-v') === (draft.intensity || '보통')));
    document.querySelectorAll('#fPeriod button').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-v') === (draft.periodKind || 'start')));
    document.querySelectorAll('#fCond button').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-v') === (draft.cond || '보통')));
    document.querySelectorAll('#fFood button').forEach(b => b.classList.toggle('is-on', (draft.foodTags || []).indexOf(b.getAttribute('data-v')) !== -1));
    document.querySelectorAll('#fQuality button').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-v') === (draft.quality || '보통')));
    /* v17 — 수면 날짜 기본값은 시트를 연 날짜 */
    if (cat === 'sleep') {
      const base = $('#fDate').value || draft.date || HL.today();
      if (!$('#fSleepEndDate').value) $('#fSleepEndDate').value = draft.sleepEndDate || base;
      if (!$('#fSleepStartDate').value) $('#fSleepStartDate').value = draft.sleepStartDate || base;
      paintSleepKind();
    }
    sleepCalc();
    photoPreview();
  }

  /* v38 — 수면 종류(밤잠 · 낮잠) 토글에 맞춰 안내와 칸을 바꾼다 */
  function paintSleepKind() {
    if (!draft) return;
    const nap = draft.cat === 'sleep' && draft.sleepKind === 'nap';
    document.querySelectorAll('#fSleepKind button').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-v') === (nap ? 'nap' : 'night')));
    const q = $('#napQuick'); if (q) q.hidden = !nap;
    const sl = $('#fSleepStartLab'); if (sl) sl.textContent = nap ? '낮잠 시작' : '취침';
    const se = $('#fSleepStartEm'); if (se) se.textContent = nap ? '' : '잠든 때';
    const el2 = $('#fSleepEndLab'); if (el2) el2.textContent = nap ? '낮잠 끝' : '기상';
    const ee = $('#fSleepEndEm'); if (ee) ee.textContent = nap ? '' : '일어난 때';
    const dl = $('#fSleepDurLab'); if (dl) dl.textContent = nap ? '낮잠 시간' : '수면 시간';
    const de = $('#fSleepDurEm'); if (de) de.textContent = nap ? '빠른 버튼·시각으로 계산' : '시각을 넣으면 자동으로 계산돼요';
    const wc = $('#fWakesCol'); if (wc) wc.hidden = nap;
    const sq = $('#fSleepQuality'); if (sq) sq.hidden = nap;
    const fh = $('#fHours'); if (fh) fh.placeholder = nap ? '0' : '6';
    const fm = $('#fMins'); if (fm) fm.placeholder = nap ? '30' : '30';
    paintNapQuick();
  }
  /* 고른 낮잠 시간(20분 · 30분 · 1시간 …) 버튼에 불을 켜고, 시작 시각을 넣었으면 끝 시각까지 채운다 */
  function paintNapQuick() {
    const box = $('#napQuick'); if (!box) return;
    let total = null;
    const h = parseFloat($('#fHours').value), mm = parseFloat($('#fMins').value) || 0;
    const st = $('#fSleepStart').value, et = $('#fSleepEnd').value;
    if (st && et) {
      const sd = $('#fSleepStartDate').value || $('#fDate').value || HL.today();
      const ed = $('#fSleepEndDate').value || $('#fDate').value || HL.today();
      const sp = HL.sleepSpan(sd, st, ed, et);
      if (sp) total = sp.mins;
    } else if (!isNaN(h) || mm) total = Math.round((h || 0) * 60 + mm);
    box.querySelectorAll('button').forEach(b => b.classList.toggle('on', total != null && +b.getAttribute('data-napmin') === total));
  }
  function applyNapQuick(mins) {
    const st = $('#fSleepStart').value;
    if (st) {
      const start = HL.timeToMin(st);
      if (start != null) {
        const end = (start + mins) % 1440;
        $('#fSleepEnd').value = HL.pad(Math.floor(end / 60)) + ':' + HL.pad(end % 60);
        const sd = $('#fSleepStartDate').value || $('#fDate').value || HL.today();
        if (!$('#fSleepEndDate').value) $('#fSleepEndDate').value = sd;
      }
    } else {
      $('#fHours').value = Math.floor(mins / 60);
      $('#fMins').value = mins % 60;
    }
    paintNapQuick();
    sleepCalc();
  }

  /* v15 — 잠든·일어난 때를 넣으면 수면 시간(시간·분)을 자동으로 채운다
     v17 — 날짜까지 반영(12/15 23:30 → 12/16 07:00 = 7시간 30분).
            같은 날 23:30 → 07:00이면 잠든 날짜를 전날로 자동으로 맞춘다. */
  function sleepCalc() {
    const box = $('#sleepCalc');
    if (!box) return;
    if (!draft || draft.cat !== 'sleep') { box.hidden = true; box.innerHTML = ''; return; }
    const nap = draft.sleepKind === 'nap';
    const nm = nap ? '낮잠' : '수면';
    const st = $('#fSleepStart').value, et = $('#fSleepEnd').value;
    const sdEl = $('#fSleepStartDate'), edEl = $('#fSleepEndDate');
    const fallback = $('#fDate').value || draft.date || HL.today();
    /* v19 — 취침만 / 기상만 넣어도 저장된다는 것을 보여 준다 */
    if (!st && !et) {
      box.hidden = false; box.className = 'sleep-calc sc-hint';
      if (nap) {
        const hh = parseFloat($('#fHours').value) || 0, mm = parseFloat($('#fMins').value) || 0;
        const mins = Math.round(hh * 60 + mm);
        box.innerHTML = mins > 0
          ? '<b>낮잠 ' + esc(HL.fmtHours(Math.round((mins / 60) * 100) / 100)) + '</b><span>이 시간으로 저장해요 · 시각을 넣으면 자동으로 계산돼요</span>'
          : '<b>낮잠은 시간만 골라도 저장돼요</b><span>20분 · 30분 · 1시간 버튼을 누르거나 시각을 넣어 주세요</span>';
      } else {
        box.innerHTML = '<b>취침 · 기상 중 하나만 넣어도 저장돼요</b>' +
          '<span>밤에 취침 시간만 적고, 아침에 기상 시간을 넣으면 수면 시간이 자동으로 계산돼요</span>';
      }
      paintNapQuick();
      return;
    }
    const dateOf = (v, d) => HL.md(v || d);
    if (st && !et) {
      box.hidden = false; box.className = 'sleep-calc sc-hint';
      box.innerHTML = '<b>' + (nap ? '낮잠 ' : '취침 ') + esc(dateOf(sdEl.value, fallback)) + ' ' + esc(HL.fmtTime(st)) + '</b>' +
        '<span>' + (nap ? '낮잠 시작 시각으로 저장해요 · 끝 시각을 넣으면 길이가 계산돼요' : '취침 기록으로 저장해요 · 일어난 뒤 기상 시간을 넣으면 수면 시간이 계산돼요') + '</span>';
      paintNapQuick();
      return;
    }
    if (!st && et) {
      box.hidden = false; box.className = 'sleep-calc sc-hint';
      box.innerHTML = '<b>' + (nap ? '낮잠 끝 ' : '기상 ') + esc(dateOf(edEl.value, fallback)) + ' ' + esc(HL.fmtTime(et)) + '</b>' +
        '<span>' + (nap ? '낮잠 끝 시각으로 저장해요 · 시작 시각을 넣으면 길이가 계산돼요' : '기상 기록으로 저장해요 · 취침 시간을 넣으면 수면 시간이 계산돼요') + '</span>';
      paintNapQuick();
      return;
    }
    let ed = edEl.value || fallback;
    let sd = sdEl.value || ed;
    if (sd === ed && HL.timeToMin(st) >= HL.timeToMin(et)) {
      if (draft.startManual || nap) {
        box.hidden = false; box.className = 'sleep-calc sc-warn';
        box.innerHTML = '<b>' + (nap ? '낮잠 시작이 끝보다 늦어요' : '잠든 때가 일어난 때보다 늦어요') + '</b><span>날짜와 시각을 확인해 주세요</span>';
        paintNapQuick();
        return;
      }
      sd = HL.addDays(ed, -1); sdEl.value = sd; draft.autoFlipped = true;
    }
    const span = HL.sleepSpan(sd, st, ed, et);
    if (!span) {
      box.hidden = false; box.className = 'sleep-calc sc-warn';
      box.innerHTML = '<b>' + (nap ? '낮잠 시작과 끝을 확인해 주세요' : '자는 때와 깬 때를 확인해 주세요') + '</b><span>20시간을 넘으면 저장되지 않아요</span>';
      paintNapQuick();
      return;
    }
    $('#fHours').value = Math.floor(span.mins / 60);
    $('#fMins').value = span.mins % 60;
    box.hidden = false; box.className = 'sleep-calc sc-full';
    box.innerHTML =
      '<div class="sc-row">' +
      '<span class="sc-k">' + (nap ? '시작' : '취침') + '</span><b>' + esc(HL.md(sd) + ' ' + HL.fmtTime(st)) + '</b>' +
      '<span class="sc-ar">→</span>' +
      '<span class="sc-k">' + (nap ? '끝' : '기상') + '</span><b>' + esc(HL.md(ed) + ' ' + HL.fmtTime(et)) + '</b>' +
      '</div>' +
      '<div class="sc-sum"><b>' + nm + ' ' + esc(HL.fmtHours(span.hours)) + '</b>' +
      '<span>' + esc(span.cross ? '자정을 넘겨 잔 시간' : '잔 시간') + (draft.autoFlipped ? ' · 잠든 날짜를 전날로 맞췄어요' : '') + '</span></div>';
    paintNapQuick();
  }

  HL.openEntry = function (opt) {
    opt = opt || {};
    if (opt.id) {
      const e = HL.state.entries.find(x => x.id === opt.id);
      if (!e) return;
      const h = HL.sleepHours(e);
      draft = {
        id: e.id, cat: e.cat, date: e.date, time: e.time || HL.nowTime(),
        name: e.name || '', intensity: e.intensity || '보통',
        cond: e.cat === 'condition' ? (HL.condOf(e) || '보통') : '보통',
        foodTags: e.cat === 'food' ? HL.foodTagsOf(e) : [], origDetail: e.detail || '',
        sys: e.sys || '', dia: e.dia || '', pulse: e.pulse || '',
        rx: e.rx || '', cost: e.cost || '', next: e.next || '', memo: e.memo || '',
        detail: e.detail || '', tags: (e.tags || []).slice(), origName: e.name || '', origCat: e.cat,
        weight: e.weight != null ? e.weight : '', muscle: e.muscle != null ? e.muscle : '',
        fatPct: e.fatPct != null ? e.fatPct : '', fatMass: e.fatMass != null ? e.fatMass : '',
        visceral: e.visceral != null ? e.visceral : '',
        hours: e.cat === 'sleep' && h != null ? Math.floor(h) : '',
        mins: e.cat === 'sleep' && h != null ? Math.round((h - Math.floor(h)) * 60) : '',
        sleepKind: e.cat === 'sleep' ? HL.sleepKindOf(e) : 'night',
        sleepStart: e.cat === 'sleep' ? (e.sleepStart || '') : '',
        sleepEnd: e.cat === 'sleep' ? (e.sleepEnd || '') : '',
        sleepStartDate: (e.cat === 'sleep' && e.sleepStart) ? (HL.sleepStartDateOf(e) || '') : '',
        sleepEndDate: (e.cat === 'sleep' && e.sleepEnd) ? (HL.sleepEndDateOf(e) || '')
          : (e.cat === 'sleep' && e.sleepStart ? HL.addDays(HL.sleepStartDateOf(e) || e.date, 1) : ''),
        startManual: true,
        wakes: e.wakes != null ? e.wakes : '', quality: e.quality || '보통',
        photo: e.photo ? Object.assign({}, e.photo) : null, photoDirty: false,
        reasons: e.cat === 'hospital' ? HL.reasonsOf(e) : [],
        ref: e.ref || null, src: e.src || '', part: e.part || ''
      };
      $('#entryTitle').textContent = '기록 수정';
      $('#entryDel').hidden = false;
    } else {
      const initDate = opt.date || HL.state.selected || HL.today();
      const exCond = HL.condDayEntry(initDate);
      draft = {
        id: null, cat: opt.cat || 'symptom', date: initDate, time: opt.time || HL.nowTime(),
        name: '', intensity: '보통', cond: exCond ? HL.condOf(exCond) : '보통', foodTags: ['야식'], origDetail: '',
        sys: '', dia: '', pulse: '', rx: '', cost: '', next: '', memo: '', detail: '', tags: [],
        reasons: [],
        weight: '', muscle: '', fatPct: '', fatMass: '', visceral: '',
        hours: '', mins: '', sleepKind: 'night', sleepStart: '', sleepEnd: '', wakes: '', quality: '보통', photo: null, photoDirty: false,
        sleepStartDate: '', sleepEndDate: '', startManual: false
      };
      $('#entryTitle').textContent = '기록 추가';
      $('#entryDel').hidden = true;
    }
    $('#fDate').value = draft.date;
    $('#fTime').value = draft.time;
    $('#fName').value = draft.name;
    $('#fSys').value = draft.sys; $('#fDia').value = draft.dia; $('#fPulse').value = draft.pulse;
    $('#fRx').value = draft.rx; $('#fCost').value = draft.cost; $('#fNext').value = draft.next;
    $('#fMemo').value = draft.memo;
    $('#fWeight').value = draft.weight; $('#fMuscle').value = draft.muscle;
    $('#fFatPct').value = draft.fatPct; $('#fFatMass').value = draft.fatMass;
    $('#fVisceral').value = draft.visceral;
    $('#fHours').value = draft.hours; $('#fMins').value = draft.mins; $('#fWakes').value = draft.wakes;
    $('#fSleepStart').value = draft.sleepStart || ''; $('#fSleepEnd').value = draft.sleepEnd || '';
    $('#fSleepStartDate').value = draft.sleepStartDate || draft.date;
    $('#fSleepEndDate').value = draft.sleepEndDate || draft.date;
    if ($('#fReasonAdd')) $('#fReasonAdd').value = '';
    paintEntryForm();
    HL.openSheet('entrySheet');
    $('#entrySheet').scrollTop = 0;
  };

  function saveEntry() {
    let date = $('#fDate').value || HL.today();
    let time = $('#fTime').value || HL.nowTime();
    const cat = draft.cat;
    /* v21 — 생리는 기록(entries)이 아니라 주기(cycle)에 들어가고, 그 날 하루 카드에 생리 줄이 생긴다 */
    if (cat === 'period') {
      const kind = (document.querySelector('#fPeriod .is-on') || {}).getAttribute
        ? document.querySelector('#fPeriod .is-on').getAttribute('data-v') : 'start';
      const r = HL.periodAdd(date, kind);
      HL.toast(r.msg);
      if (!r.ok) return;
      HL.state.month = date.slice(0, 7);
      HL.state.selected = date;
      HL.save(true);
      HL.closeSheets();
      HL.renderAll();
      return;
    }
    let name = $('#fName').value.trim();
    /* v28 — 컨디션은 항목 입력칸 없이 5단계 칩으로 이름을 정한다 (아래 빈 이름 검사보다 먼저) */
    let condLv = '';
    if (cat === 'condition') {
      const on = document.querySelector('#fCond .is-on');
      condLv = (on && on.getAttribute('data-v')) || draft.cond || '보통';
      name = condLv;
    }
    let sys = +$('#fSys').value, dia = +$('#fDia').value, pulse = +$('#fPulse').value;
    if (cat === 'bp') {
      if (!(sys >= 60 && sys <= 260 && dia >= 30 && dia <= 170)) {
        HL.toast('혈압 수치를 확인해 주세요 (예: 118 / 76)');
        return;
      }
      name = '';
    } else if (cat === 'weight') {
      name = '체중';
    } else if (cat === 'sleep') {
      name = '수면';
    } else if (!name) {
      HL.toast((cat === 'hospital' ? '병원명' : cat === 'memo' ? '내용' : '항목') + '을 적어 주세요');
      $('#fName').focus();
      return;
    }
    if (cat === 'weight') {
      const w = parseFloat($('#fWeight').value);
      if (!(w >= 25 && w <= 220)) { HL.toast('체중을 확인해 주세요 (예: 52.4kg)'); $('#fWeight').focus(); return; }
    }
    /* v17 — 잠든 날짜·시각 ~ 일어난 날짜·시각. 기록의 날짜(e.date)는 일어난(기상) 날짜
       v38 — 낮잠(sleepKind 'nap')도 같은 시각·시간 칸을 쓴다 */
    const sleepKind = cat === 'sleep' && draft.sleepKind === 'nap' ? 'nap' : 'night';
    let sleep = null;
    if (cat === 'sleep') {
      const st = $('#fSleepStart').value || '', et = $('#fSleepEnd').value || '';
      let sd = $('#fSleepStartDate').value || '', ed = $('#fSleepEndDate').value || '';
      if (!ed && !sd) { ed = date; sd = date; }
      if (!ed) ed = sd;
      if (!sd) sd = ed;
      if (st && et && sd === ed && HL.timeToMin(st) >= HL.timeToMin(et)) sd = HL.addDays(ed, -1);
      const span = (st && et) ? HL.sleepSpan(sd, st, ed, et) : null;
      if (st && et && !span) {
        HL.toast('자는 때와 깬 때를 확인해 주세요 (20시간을 넘으면 저장되지 않아요)');
        $('#fSleepStart').focus(); return;
      }
      const hh = parseFloat($('#fHours').value), mm = parseFloat($('#fMins').value) || 0;
      if (!st && !et && !((hh >= 0 && hh <= 20) || mm > 0)) {
        HL.toast(sleepKind === 'nap' ? '낮잠 시간을 골라 주세요 (20분 · 30분 · 1시간…)' : '수면 시간을 적어 주세요 (잠든·일어난 때를 넣으면 자동으로 계산돼요)'); $('#fHours').focus(); return;
      }
      sleep = { st: st, et: et, sd: sd, ed: ed, span: span };
      date = et ? ed : (st ? sd : ed);
      time = et || st || time;
    }
    const C = HL.CAT[cat];
    /* v28 — 간식·야식 종류(간식·외식·야식)를 읽는다 */
    let foodPicked = [];
    if (cat === 'food') {
      foodPicked = HL.$$('#fFood button.is-on').map(b => b.getAttribute('data-v')).filter(v => HL.FOOD_KINDS.indexOf(v) !== -1);
    }
    const e = {
      id: draft.id || HL.uid('e'), date, time, cat, name,
      tags: (draft.id && draft.origCat === cat && draft.tags && draft.tags.length && name === draft.origName) ? draft.tags.slice() : [C.label],
      detail: '', intensity: '', src: 'sheet', memo: $('#fMemo').value.trim()
    };
    if (cat === 'bp') { e.sys = sys; e.dia = dia; if (pulse) e.pulse = pulse; e.tags = ['혈압']; }
    if (cat === 'condition') {
      e.name = condLv; e.cond = condLv; e.condScore = HL.COND_SCORE[condLv];
      e.tags = ['컨디션', condLv]; e.intensity = '';
    }
    if (cat === 'symptom' || cat === 'exercise') e.intensity = (document.querySelector('#fIntensity .is-on') || {}).getAttribute ? document.querySelector('#fIntensity .is-on').getAttribute('data-v') : '보통';
    if (cat === 'food') {
      e.foodTags = foodPicked.slice();
      e.tags = ['간식·야식'].concat(foodPicked);
      if (foodPicked.length) e.detail = foodPicked.join(' · ');
      else if (draft.id && draft.origCat === 'food' && draft.origDetail && !HL.FOOD_KINDS.some(k => String(draft.origDetail).indexOf(k) !== -1)) e.detail = draft.origDetail;
    }
    if (cat === 'caffeine') e.detail = '1잔';
    if (cat === 'hospital') {
      e.rx = $('#fRx').value.trim();
      e.cost = $('#fCost').value ? +$('#fCost').value : 0;
      e.next = $('#fNext').value || '';
      /* v29 — 방문 이유(여러 개). 직접 입력칸에 적어 두고 저장을 눌러도 빠지지 않게 함께 넣는다 */
      const pendR = $('#fReasonAdd') ? $('#fReasonAdd').value : '';
      e.reasons = HL.normReasons((Array.isArray(draft.reasons) ? draft.reasons : []).concat(pendR ? [pendR] : []));
    }
    if (cat === 'weight') {
      const num = v => { const n = parseFloat(v); return isNaN(n) ? null : n; };
      e.tags = ['체중', '인바디'];
      e.weight = num($('#fWeight').value);
      e.muscle = num($('#fMuscle').value);
      e.fatPct = num($('#fFatPct').value);
      e.fatMass = num($('#fFatMass').value);
      e.visceral = num($('#fVisceral').value);
      if (draft.photo && draft.photo.id) e.photo = { id: draft.photo.id, name: draft.photo.name || '', type: draft.photo.type || '', size: draft.photo.size || 0 };
    }
    if (cat === 'sleep') {
      const sp = sleep.span;
      e.sleepKind = sleepKind;
      e.tags = HL.sleepKindTags(sleepKind);
      if (sleep.st && sleep.et) {
        e.date = sleep.ed; e.sleepStartDate = sleep.sd; e.sleepEndDate = sleep.ed;
        e.sleepStart = sleep.st; e.sleepEnd = sleep.et;
        e.hours = sp.hours; e.detail = HL.fmtHours(sp.hours);
      } else if (sleep.st) {
        e.date = sleep.sd; e.sleepStartDate = sleep.sd;
        e.sleepStart = sleep.st; e.hours = null; e.detail = (sleepKind === 'nap' ? '낮잠 ' : '취침 ') + sleep.st;
      } else if (sleep.et) {
        e.date = sleep.ed; e.sleepEndDate = sleep.ed;
        e.sleepEnd = sleep.et; e.hours = null; e.detail = (sleepKind === 'nap' ? '낮잠 ' : '기상 ') + sleep.et;
      } else {
        const hh = parseFloat($('#fHours').value) || 0, mm = parseFloat($('#fMins').value) || 0;
        e.date = sleep.ed;
        e.hours = Math.round((hh + mm / 60) * 100) / 100;
        e.detail = HL.fmtHours(e.hours);
      }
      if (sleepKind === 'nap') {
        e.wakes = null; e.quality = '보통';
      } else {
        e.wakes = $('#fWakes').value === '' ? null : +$('#fWakes').value;
        e.quality = (document.querySelector('#fQuality .is-on') || {}).getAttribute ? document.querySelector('#fQuality .is-on').getAttribute('data-v') : '보통';
      }
    }
    let oldPhotoId = null;
    if (draft.ref) e.ref = draft.ref;
    if (draft.src) e.src = draft.src;
    if (draft.part) e.part = draft.part;
    if (draft.id) {
      const i = HL.state.entries.findIndex(x => x.id === draft.id);
      if (i !== -1) {
        oldPhotoId = HL.state.entries[i].photo ? HL.state.entries[i].photo.id : null;
        HL.state.entries[i] = e;
      } else HL.state.entries.push(e);
    } else {
      /* v28 — 컨디션은 하루 한 번: 같은 날 이미 컨디션 기록이 있으면 새로 쌓지 않고 그 기록을 바꾼다 */
      const prevCond = cat === 'condition' ? HL.condDayEntry(date) : null;
      if (prevCond) {
        e.id = prevCond.id;
        const i = HL.state.entries.findIndex(x => x.id === prevCond.id);
        if (i !== -1) HL.state.entries[i] = e; else HL.state.entries.push(e);
      } else {
        HL.state.entries.push(e);
      }
    }
    if (draft.photoDirty && oldPhotoId && (!e.photo || e.photo.id !== oldPhotoId)) {
      HL.idb.del(oldPhotoId).catch(() => {});
      HL.state.files = (HL.state.files || []).filter(f => f.id !== oldPhotoId);
    }
    if (e.photo) {
      HL.state.files = (HL.state.files || []).filter(f => f.id !== e.photo.id)
        .concat([Object.assign({ year: null, src: 'photo', addedAt: Date.now() }, e.photo)]);
    }
    HL.state.month = date.slice(0, 7);
    HL.state.selected = date;
    HL.state.newIds = [e.id];
    /* v26 — 이 말을 이 카테고리로 기억해 둔다 → 다음 한 줄 기록부터 자동으로 그 카테고리로 */
    if (name && HL.LEARN_CATS.indexOf(cat) !== -1 && HL.dictCatOf(name) !== cat) HL.learnWord(name, cat);
    HL.save(true);
    HL.closeSheets();
    HL.renderAll();
    setTimeout(() => { HL.state.newIds = []; }, 2600);
    HL.toast((draft.id ? '수정했어요 · ' : '기록했어요 · ') + HL.CAT[cat].short + ' ' +
      (cat === 'bp' ? sys + '/' + dia : cat === 'weight' ? e.weight + 'kg'
        : cat === 'sleep' ? sleepBrief(e)
        : name));
  }

  /* v38 — 수면 토스트용 짧은 글: 낮잠은 '낮잠 40분 (14:00 → 14:40)', 밤잠은 예전처럼 */
  function sleepBrief(e) {
    if (HL.isNapSleep(e)) return HL.sleepLabel(e);
    return e.hours != null
      ? HL.fmtHours(e.hours) + (HL.sleepRange(e) ? ' (' + HL.sleepRange(e) + ')' : '')
      : HL.sleepLabel(e);
  }

  function deleteEntry() {
    if (!draft.id) return;
    const id = draft.id;
    const i = HL.state.entries.findIndex(x => x.id === id);
    if (i === -1) return;
    const backup = HL.state.entries[i];
    HL.state.entries.splice(i, 1);
    HL.save(true);
    HL.closeSheets();
    HL.renderAll();
    HL.toast('기록을 지웠어요', {
      label: '되돌리기', fn: () => {
        HL.state.entries.push(backup); HL.save(true); HL.renderAll(); HL.toast('되돌렸어요');
      }
    });
  }

  /* ---------------- 한 줄 입력 ---------------- */
  /* v17 — 취침만/기상만 있던 기록에 반대쪽을 채워 기간을 완성한다.
     날짜 후보(문장에서 잡은 날짜 → 기록에 저장된 날짜)를 차례로 맞춰 보고 20시간 안에 드는 짝을 쓴다
     (예: 12/15 23:30 취침 + 12/16 07:00 기상 = 7시간 30분). */
  function fillPartial(cand, st, en, sd, ed) {
    const st2 = st || cand.sleepStart, en2 = en || cand.sleepEnd;
    const S = [sd, cand.sleepStartDate, cand.date, HL.addDays(cand.date, -1)].filter(Boolean);
    const E = [ed, cand.sleepEndDate, cand.date, HL.addDays(cand.date, 1)].filter(Boolean);
    for (let i = 0; i < S.length; i++) {
      for (let j = 0; j < E.length; j++) {
        const span = HL.sleepSpan(S[i], st2, E[j], en2);
        if (span) return { span: span, sd: S[i], ed: E[j] };
      }
    }
    return null;
  }

  HL.submitLine = function (text) {
    /* v23 — 보내기(↑)·프리셋·음성 자동 기록 어느 길로 들어와도, 아직 열려 있는 음성 세션을 먼저 끊는다.
       세션이 살아 있으면 뒤늦게 온 onresult / micStop의 micPaint()가 이미 비운 #lineInput에
       이전 텍스트를 다시 채워 넣어, 다음 기록 때 일부러 지워야 했다. */
    micKill();
    /* v20 — 달력에서 골라 둔 날짜(HL.state.selected)로 들어간다. 고른 날짜가 없으면 오늘.
       문장에 '오늘'·'어제'·'12/16' 같은 날짜말을 쓰면 파서가 그 날짜로 바꿔 준다(parsed.day). */
    const targetDate = HL.state.selected || HL.today();
    const parsed = HL.parseLine(text, targetDate);
    if (!parsed.matched) {
      HL.toast('어떤 기록인지 못 알아들었어요 · "아침 혈압 118/76" "유독 피곤함" "오후 3시 디카페인"처럼 써 보세요');
      return false;
    }
    const before = snapshot();
    const day = parsed.day || targetDate;
    const added = [];
    parsed.items.forEach(it => {
      const e = {
        id: HL.uid('e'), date: it.date || day, time: it.time || HL.nowTime(), cat: it.cat,
        name: it.name || '', tags: (it.tags || []).slice(), detail: it.detail || '',
        intensity: it.intensity || '', src: 'line', memo: ''
      };
      let skip = false;   /* 이미 있는 기록에 합쳤으면 새로 만들지 않는다 */
      if (it.cat === 'condition') {
        const lv = it.cond || HL.condLevelFromName(it.name);
        e.name = lv; e.cond = lv; e.condScore = HL.COND_SCORE[lv];
        e.tags = ['컨디션', lv]; e.intensity = ''; e.detail = '';
        /* v28 — 컨디션은 하루 한 번: 같은 날 기록이 있으면 바꾼다 */
        const prev = HL.condDayEntry(e.date || day);
        if (prev) {
          prev.name = e.name; prev.cond = e.cond; prev.condScore = e.condScore;
          prev.tags = e.tags; prev.time = e.time || prev.time; prev.date = e.date || prev.date;
          prev.src = prev.src || e.src;
          skip = true; added.push(prev);
        }
      }
      if (it.cat === 'food' && Array.isArray(it.foodTags)) e.foodTags = it.foodTags.slice();
      if (it.cat === 'hospital' && Array.isArray(it.reasons) && it.reasons.length) e.reasons = HL.normReasons(it.reasons);
      if (it.cat === 'bp') { e.sys = it.sys; e.dia = it.dia; if (it.pulse) e.pulse = it.pulse; e.tags = ['혈압']; }
      if (it.cat === 'weight') {
        e.tags = ['체중', '인바디'];
        e.weight = it.weight != null ? it.weight : null;
        e.muscle = it.muscle != null ? it.muscle : null;
        e.fatPct = it.fatPct != null ? it.fatPct : null;
        e.fatMass = it.fatMass != null ? it.fatMass : null;
        e.visceral = it.visceral != null ? it.visceral : null;
      }
      if (it.cat === 'sleep') {
        const kind = it.sleepKind === 'nap' ? 'nap' : 'night';
        e.sleepKind = kind;
        e.tags = HL.sleepKindTags(kind);
        e.wakes = it.wakes != null ? it.wakes : null;
        e.quality = it.quality || '';
        const st = it.sleepStart || null, en = it.sleepEnd || null;
        const sd0 = it.sleepStartDate || null, ed0 = it.sleepEndDate || null;
        /* v17 — 반대쪽만 있는 기록과 짜 맞춘다.
           기상만 말했는데 오늘 잠든 기록이 없으면 전날(12/15) 취침 기록을 찾아 오늘 기록으로 완성한다.
           v38 — 반쪽 기록 짜맞추기는 밤잠끼리만 한다(낮잠은 밤잠 기록과 합치지 않는다). */
        const oneSide = kind === 'night' ? HL.state.entries.filter(x => x.cat === 'sleep' && !HL.isNapSleep(x) && x.hours == null &&
          ((x.sleepStart && !x.sleepEnd) || (!x.sleepStart && x.sleepEnd))) : [];
        const near = arr => arr.slice(-1)[0] || null;
        let cand = null;
        if (kind === 'night' && st && en) {
          cand = near(oneSide.filter(x => (x.sleepStart === st || x.sleepEnd === en) &&
            (x.date === ed0 || x.date === day || x.date === sd0)));
        } else if (kind === 'night' && st) {           /* 취침만 — 기상만 있는 기록과 */
          cand = near(oneSide.filter(x => !x.sleepStart && x.sleepEnd &&
            (x.date === sd0 || x.date === day || x.date === ed0)));
        } else if (kind === 'night' && en) {           /* 기상만 — 그 날 잠든 기록 → 전날 잠든 기록 순 */
          const wk = ed0 || day;
          cand = near(oneSide.filter(x => x.sleepStart && !x.sleepEnd && x.date === wk)) ||
                 near(oneSide.filter(x => x.sleepStart && !x.sleepEnd && x.date === HL.addDays(wk, -1)));
        }
        const filled = cand ? fillPartial(cand, st, en, sd0, ed0) : null;
        if (filled) {
          cand.date = filled.ed;
          cand.sleepStartDate = filled.sd; cand.sleepEndDate = filled.ed;
          cand.sleepStart = filled.span.start; cand.sleepEnd = filled.span.end;
          cand.hours = filled.span.hours; cand.detail = HL.fmtHours(filled.span.hours);
          cand.time = filled.span.end;
          if (it.quality) cand.quality = it.quality;
          if (it.wakes != null) cand.wakes = it.wakes;
          skip = true;
          added.push(cand);
        } else if (st && en) {
          const sd = sd0 || ed0 || day, ed = ed0 || sd;
          const span = HL.sleepSpan(sd, st, ed, en);
          e.date = ed;
          e.sleepStartDate = sd; e.sleepEndDate = ed;
          e.sleepStart = st; e.sleepEnd = en;
          e.hours = span ? span.hours : (it.hours != null ? it.hours : null);
          e.detail = e.hours != null ? HL.fmtHours(e.hours) : (it.detail || '');
          e.time = en;
        } else if (st) {
          e.date = sd0 || day; e.sleepStartDate = e.date;
          e.sleepStart = st; e.hours = it.hours != null ? it.hours : null;
          e.detail = (kind === 'nap' ? '낮잠 ' : '취침 ') + st; e.time = st;
        } else if (en) {
          e.date = ed0 || day; e.sleepEndDate = e.date;
          e.sleepEnd = en; e.hours = it.hours != null ? it.hours : null;
          e.detail = (kind === 'nap' ? '낮잠 ' : '기상 ') + en; e.time = en;
        } else {
          e.hours = it.hours != null ? it.hours : null;
          e.detail = it.detail || '';
        }
      }
      if (!skip) { HL.state.entries.push(e); added.push(e); }
    });

    let suppMsg = '';
    if (parsed.suppAll || parsed.supp.length) {
      const items = HL.suppItemsFor(day);
      const done = HL.suppDone(day);
      const targets = parsed.suppAll ? items : parsed.supp;
      targets.forEach(n => { if (done.indexOf(n) === -1) done.push(n); });
      HL.state.suppLog[day] = done;
      suppMsg = parsed.suppAll ? '영양제 ' + items.length + '종 체크' : '영양제 ' + targets.join('·') + ' 체크';
    }

    let perMsg = '';
    if (parsed.period === 'start') {
      const has = HL.periods().some(p => p.start === day);
      if (!has) { HL.state.cycle.periods = HL.periods().concat([{ start: day, end: null }]); perMsg = '생리 시작일 기록'; }
    } else if (parsed.period === 'end') {
      const ps = HL.periods();
      const last = ps.filter(p => p.start <= day).slice(-1)[0];
      if (last) { last.end = day; perMsg = '생리 종료 기록'; }
    }

    /* 기록이 다른 날짜(예: 고른 날짜의 전날 취침)로 들어갔으면 그 날짜를 보여 준다 */
    const focus = added.length ? added[added.length - 1].date || day : day;
    HL.state.month = focus.slice(0, 7);
    HL.state.selected = focus;
    HL.state.newIds = added.map(e => e.id);
    HL.save(true);
    HL.renderAll();

    const parts = [];
    /* 오늘 밖의 날짜로 들어갔으면 그 날짜를 맨 앞에 같이 보여 준다 */
    if (focus !== HL.today()) parts.push(HL.md(focus) + ' 기록');
    added.forEach(e => parts.push(HL.CAT[e.cat].short + ' ' + (e.cat === 'bp' ? e.sys + '/' + e.dia
      : e.cat === 'weight' ? (e.weight != null ? e.weight + 'kg' : '인바디')
      : e.cat === 'sleep' ? sleepBrief(e)
      : e.cat === 'condition' ? (e.cond || HL.condOf(e))
      : e.name) + (e.cat === 'symptom' && e.intensity ? ' ' + e.intensity : '')));
    if (suppMsg) parts.push(suppMsg);
    if (perMsg) parts.push(perMsg);
    HL.toast(parts.join(' · '), { label: '되돌리기', fn: () => { restore(before); HL.toast('되돌렸어요'); } });
    setTimeout(() => { HL.state.newIds = []; }, 2600);
    return true;   /* 기록됐는지 — 음성 자동 기록이 못 알아들었을 때 입력칸에 되돌려 놓는 데 쓴다 */
  };

  /* ---------------- 음성 ---------------- */
  /* iOS Safari는 SpeechRecognition 인스턴스를 다시 쓰면 두 번째부터 결과를 못 준다.
     → 누를 때마다 이전 인스턴스·타이머를 확실히 끊고 새로 만든다.
     v35 — continuous = false · 중복 조각 정리(dedupeFragments)는 그대로 유지.
     v37 — 자동 올리기 복원: 말이 끝나고 최종 문장이 있으면 ↑ 없이 자동으로 기록한다.
     무음·에러·사용자가 마이크를 다시 눌러 멈춘 경우에는 기록하지 않고 입력칸에 남긴다. */
  const MIC_WAIT_FIRST = 6500, MIC_WAIT_IDLE = 7000, MIC_FINALIZE = 1800;
  const MIC_AGAIN = '잘 못 들었어요 · 다시 누르거나 키보드 🎙️ 받아쓰기를 써보세요';
  let recog = null, listening = false;
  let micBase = '', micFin = '', micInt = '', micHeard = false, micStopping = false, micNote = '';
  let micAutoSent = false, micStopBy = '';
  let micWatch = null, micHide = null;

  /* v35 — 인식 결과 조각 중복 정리. 같은 말이 두 번 오거나('콧물', '콧물'),
     앞 조각의 꼬리와 뒤 조각의 머리가 겹치면('디카페인', '카페인 라떼') 한 번만 남긴다. */
  function dedupeFragments(list) {
    const out = [];
    (Array.isArray(list) ? list : []).forEach(raw => {
      const s = String(raw || '').replace(/\s+/g, ' ').trim();
      if (!s) return;
      while (out.length) {
        const last = out[out.length - 1];
        if (s === last) return;
        if (last.indexOf(s) !== -1) return;                      /* 앞 조각에 이미 들어 있는 말 */
        if (s.indexOf(last) !== -1) { out[out.length - 1] = s; return; }   /* 뒤 조각이 앞 조각을 품은 확장 */
        let overlap = 0;
        const max = Math.min(last.length, s.length);
        for (let k = max; k >= 2; k--) {
          if (last.slice(-k) === s.slice(0, k)) { overlap = k; break; }
        }
        if (overlap) { out[out.length - 1] = last + s.slice(overlap); return; }
        break;
      }
      out.push(s);
    });
    return out.join(' ').replace(/\s+/g, ' ').trim();
  }
  function micText() {
    const seg = dedupeFragments([micFin, micInt]);
    const base = String(micBase || '').replace(/\s+/g, ' ').trim();
    if (!seg) return base;
    if (!base) return seg;
    if (base.indexOf(seg) !== -1) return base;   /* v37 — 입력칸에 이미 있는 말은 두 번 붙이지 않는다 */
    let overlap = 0;
    const max = Math.min(base.length, seg.length);
    for (let k = max; k >= 2; k--) {
      if (base.slice(-k) === seg.slice(0, k)) { overlap = k; break; }
    }
    return (base + (overlap ? seg.slice(overlap) : ' ' + seg)).replace(/\s+/g, ' ').trim();
  }
  function micPaint() {
    const inp = $('#lineInput');
    if (!inp) return;
    const v = micText();
    if (inp.value !== v) inp.value = v;
  }
  function micBanner(text) {
    const l = $('#listen');
    if (!l) return;
    if (text != null) { const t = $('#listenText'); if (t) t.textContent = text; }
    l.hidden = false;
  }
  function micHideIn(ms) {
    if (micHide) { clearTimeout(micHide); micHide = null; }
    const l = $('#listen');
    if (ms == null) { if (l && !listening) l.hidden = true; return; }
    micHide = setTimeout(() => { micHide = null; if (l && !listening) l.hidden = true; }, ms);
  }
  function micUI(on) {
    const b = $('#micBtn');
    if (!b) return;
    b.classList.toggle('rec', !!on);
    b.setAttribute('aria-label', on ? '음성 인식 멈추기' : '음성으로 한 줄 기록');
  }
  /* 무음·멈춤 워치독 — onresult가 한 번도 안 오거나 마지막 결과 뒤 멈추면 스스로 세션을 끝낸다.
     v37 — 확정 문장 뒤(MIC_FINALIZE)에는 자동으로 기록하고, 결과가 아예 없으면 다시 눌러 달라고 안내한다. */
  function micWatchArm(r, ms, kind) {
    if (micWatch) { clearTimeout(micWatch); micWatch = null; }
    micWatch = setTimeout(() => {
      micWatch = null;
      if (recog !== r || micStopping) return;
      if (kind === 'final') { micFinish('end'); return; }  /* 확정 문장 뒤 onend가 안 와도 세션만 마무리 */
      micNote = MIC_AGAIN;
      micStop(false);
    }, ms);
  }
  /* 인스턴스·타이머·상태를 모두 끊는다 (새 인식 전 · 화면 숨김 · 종료) */
  function micClear() {
    if (micWatch) { clearTimeout(micWatch); micWatch = null; }
    if (micHide) { clearTimeout(micHide); micHide = null; }
    const r = recog; recog = null;
    if (r) {
      try { r.onstart = null; r.onresult = null; r.onerror = null; r.onend = null; } catch (e) {}
      try { r.abort(); } catch (e) {}
    }
    listening = false; micStopping = false;
    micBase = ''; micFin = ''; micInt = ''; micHeard = false; micNote = ''; micStopBy = '';
    micUI(false);
  }
  /* 화면을 떠나거나 보내기로 세션을 끊을 때 — 인식·타이머·배지를 함께 정리 */
  function micKill() {
    if (!recog && !listening && !micStopping) return;
    micClear();
    micHideIn(null);
  }
  /* v37 — 자동 올리기: 말이 끝나면 ↑ 없이 그대로 기록하고 입력칸을 비운다.
     한 번 발화에 딱 1번만 등록되도록 micAutoSent 가드. submitLine 의 토스트(되돌리기 포함)가 결과를 알려 준다. */
  function micAutoSubmit(text) {
    if (micAutoSent) return false;
    micAutoSent = true;
    const ok = HL.submitLine(text) !== false;
    const inp = $('#lineInput');
    /* 못 알아들은 문장은 지우지 않고 입력칸에 되돌려 고쳐 쓸 수 있게 */
    if (inp) inp.value = ok ? '' : text;
    return ok;
  }
  /* v37 — 인식이 끝났을 때:
     · 말이 끝나 최종 문장이 있으면(kind 'end'·'timeout') 자동으로 기록한다.
     · 에러(no-speech·network …)·중단(aborted)·사용자가 마이크를 다시 눌러 멈춘 경우('user')에는 기록하지 않고
       인식된 문장을 입력칸에 두고 확인·수정 뒤 ↑ 로 저장하게 한다. */
  function micFinish(kind) {
    const text = micHeard ? micText().trim() : '';
    const had = !!text;
    const note = micNote;
    const auto = had && !micAutoSent && (kind === 'end' || kind === 'timeout');
    micClear();   /* 여기서 인스턴스·타이머를 모두 끊어 onend·2차 정리의 중복 처리를 막는다 */
    if (auto) {
      micHideIn(null);            /* '이렇게 들렸어요' 대신 기록 토스트(✓ … 되돌리기)만 보이게 */
      if (micAutoSubmit(text)) return;
      micBanner('이렇게 들렸어요 · ↑ 를 누르면 기록돼요');
      micHideIn(2600);
      return;
    }
    if (had) {
      const inp = $('#lineInput');
      if (inp) inp.value = text;
      micBanner('이렇게 들렸어요 · ↑ 를 누르면 기록돼요');
      micHideIn(2600);
    } else {
      micHideIn(null);
    }
    if (note) HL.toast(note);
    else if (!had && kind === 'end') HL.toast('잘 못 들었어요 · 다시 눌러 말해 주세요');
    else if (kind === 'error') HL.toast('음성 인식이 멈췄어요 · 키보드로 입력해 주세요');
    else if (kind === 'user' && !had) HL.toast('음성 인식을 멈췄어요');
  }
  function micStop(byUser) {
    if (!recog || micStopping) return;
    const r = recog;
    micStopping = true;
    micStopBy = byUser ? 'user' : 'timeout';
    micPaint();
    try { r.stop(); } catch (e) { micFinish(byUser ? 'user' : 'timeout'); return; }
    /* stop() 뒤 onend가 오지 않는 경우(iOS)를 대비한 2차 정리 */
    setTimeout(() => { if (recog === r) micFinish(byUser ? 'user' : 'timeout'); }, 900);
  }

  HL.initMic = function () {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const btn = $('#micBtn');
    if (!SR) { btn.classList.add('unsupported'); }
    btn.addEventListener('click', () => {
      if (!SR) {
        HL.toast('이 브라우저는 음성 인식을 지원하지 않아요 · 키보드로 입력해 주세요');
        $('#lineInput').focus();
        return;
      }
      if (listening || micStopping) { micStop(true); return; }

      micClear();  /* ① 이전 인스턴스 강제 정리 + 이전 배너 숨김 타이머 취소 */
      let r;
      try {
        r = new SR();
        r.lang = 'ko-KR';
        r.interimResults = true;
        r.continuous = false;   /* v35 — 한 번에 한 문장만 받는다(중복 조각 방지) */
        r.maxAlternatives = 1;
      } catch (e) {
        HL.toast('마이크를 열 수 없어요 · 키보드로 입력해 주세요');
        return;
      }
      const inp = $('#lineInput');
      micBase = inp ? inp.value.trim() : '';
      micFin = ''; micInt = ''; micHeard = false; micStopping = false; micNote = '';
      micAutoSent = false; micStopBy = '';
      recog = r; listening = true;
      micUI(true);
      micBanner('듣고 있어요… 말씀해 주세요');
      micWatchArm(r, MIC_WAIT_FIRST);

      r.onstart = () => {
        if (recog !== r) return;
        micWatchArm(r, MIC_WAIT_FIRST);
      };
      r.onresult = ev => {
        if (recog !== r) return;
        micHeard = true;
        /* 연속 인식이면 결과가 여러 개 쌓인다 — 문장마다 띄어 붙여 "…40분 아메리카노…"처럼 이어지게 */
        const rs = (ev && ev.results) || [];
        const fin = [], int = [];
        for (let i = 0; i < rs.length; i++) {
          const res = rs[i];
          if (!res) continue;
          const t = ((res[0] && res[0].transcript) || '').trim();
          if (!t) continue;
          (res.isFinal ? fin : int).push(t);
        }
        micFin = dedupeFragments(fin); micInt = dedupeFragments(int);
        micPaint();   /* 확정 전 interim도 입력칸에 바로 반영 */
        micBanner(dedupeFragments([micFin, micInt]) || '듣고 있어요… 말씀해 주세요');
        /* 확정 문장만 남았으면(iOS가 onend를 안 보낼 때 대비) 곧 마무리→자동 기록하는 타이머 */
        if (micFin && !micInt.replace(/\s+/g, '')) micWatchArm(r, MIC_FINALIZE, 'final');
        else micWatchArm(r, MIC_WAIT_IDLE);
      };
      r.onerror = ev => {
        if (recog !== r) return;
        const err = (ev && ev.error) || '';
        const map = {
          'not-allowed': '마이크 권한이 필요해요 · 설정에서 허용해 주세요',
          'service-not-allowed': '이 환경에서는 음성 인식을 쓸 수 없어요 · 키보드로 입력해 주세요',
          'audio-capture': '마이크를 찾지 못했어요 · 통화·녹음 중인 앱이 있는지 확인해 주세요',
          'network': '음성 인식 서버에 연결하지 못했어요 · 잠시 뒤 다시 눌러 주세요',
          'no-speech': MIC_AGAIN,
          'aborted': ''
        };
        micNote = map[err] != null ? map[err] : '음성 인식이 멈췄어요 · 키보드로 입력해 주세요';
        micStopping = true;
        setTimeout(() => { if (recog === r) micFinish(err === 'aborted' ? 'user' : 'error'); }, 400);
      };
      r.onend = () => {
        if (recog !== r) return;
        micFinish(micStopping ? (micStopBy || 'user') : 'end');
      };
      try { r.start(); } catch (e) {
        micClear();
        micHideIn(null);
        HL.toast('음성 인식을 시작할 수 없어요 · 잠시 뒤 다시 눌러 주세요');
        return;
      }
    });

    /* 화면을 떠나거나 앱이 가려지면 마이크 세션을 확실히 끊는다 */
    const killMic = () => { micKill(); };
    window.addEventListener('pagehide', killMic);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') killMic();
    });
  };

  /* ---------------- 진료실 요약 ---------------- */
  function avg(arr) { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0; }

  function buildDoctor() {
    const today = HL.today();
    const start = HL.addDays(today, -29);
    const win = HL.state.entries.filter(e => e.date >= start && e.date <= today);
    const symMap = new Map();
    win.forEach(e => {
      if (e.cat !== 'symptom' || e.name === '수면') return;
      if (!symMap.has(e.name)) symMap.set(e.name, new Set());
      symMap.get(e.name).add(e.date);
    });
    const syms = Array.from(symMap.entries()).map(p => ({ name: p[0], n: p[1].size }))
      .sort((a, b) => b.n - a.n).slice(0, 5);

    const bps = win.filter(e => e.cat === 'bp' && e.sys).sort((a, b) => (a.date + a.time) < (b.date + b.time) ? -1 : 1);
    const sys = bps.map(e => e.sys), dia = bps.map(e => e.dia);
    const bp = bps.length ? {
      n: bps.length, avgS: Math.round(avg(sys)), avgD: Math.round(avg(dia)),
      maxS: Math.max.apply(null, sys), maxD: bps[sys.indexOf(Math.max.apply(null, sys))].dia,
      minS: Math.min.apply(null, sys), minD: bps[sys.indexOf(Math.min.apply(null, sys))].dia,
      last: bps[bps.length - 1]
    } : null;

    const medMap = new Map();
    win.forEach(e => {
      if (e.cat !== 'med') return;
      if (!medMap.has(e.name)) medMap.set(e.name, { first: e.date, last: e.date, days: new Set(), detail: e.detail });
      const m = medMap.get(e.name);
      m.days.add(e.date);
      if (e.date < m.first) m.first = e.date;
      if (e.date >= m.last) { m.last = e.date; m.detail = e.detail; }
    });
    const meds = Array.from(medMap.entries()).map(p => ({ name: p[0], m: p[1] }))
      .sort((a, b) => a.m.last < b.m.last ? 1 : -1);

    const hospAll = HL.state.entries.filter(e => e.cat === 'hospital').sort((a, b) => (a.date + a.time) < (b.date + b.time) ? 1 : -1);
    const lastHosp = hospAll[0] || null;
    const nextHosp = hospAll.filter(e => e.next && e.next >= today).sort((a, b) => a.next < b.next ? -1 : 1)[0] || null;

    const suppItems = HL.suppItemsFor(today);
    const suppDone = HL.suppDone(today);
    const pats = HL.computePatterns().slice(0, 2);
    const curP = HL.currentPeriod();
    const nextP = HL.nextPeriod();

    return { start, today, syms, bp, meds, lastHosp, nextHosp, suppItems, suppDone, pats, curP, nextP, win };
  }

  function doctorHtml(d) {
    let html = '';

    html += '<div class="doc-sec"><h3>주요 증상 <span class="n">최근 30일</span></h3>' +
      (d.syms.length ? '<div>' + d.syms.map(s => {
        const maxN = d.syms[0].n;
        const color = s.name === '불면' ? '#9E8EE0' : s.name === '졸림' ? '#C8A24E' : HL.CAT.symptom.color;
        return '<div class="sx"><span class="sx-name">' + esc(s.name) + '</span>' +
          '<span class="sx-bar"><i style="width:' + Math.max(8, Math.round(s.n / maxN * 100)) + '%;background:' + color + '"></i></span>' +
          '<span class="sx-n">' + s.n + '<small>일</small></span></div>';
      }).join('') + '</div>' : '<div class="pat-empty">최근 30일 증상 기록이 없어요.</div>') +
      '<p class="doc-warn" style="padding-top:8px">' + (d.syms.length ? '증상은 ' + d.syms.map(s => s.name + ' ' + s.n + '일').join(', ') + ' 순으로 나타났어요.' : '') + '</p>' +
      '</div>';

    html += '<div class="doc-sec"><h3>최근 혈압 <span class="n">' + (d.bp ? d.bp.n + '회 측정' : '기록 없음') + '</span></h3>';
    if (d.bp) {
      html += '<div class="doc-bp">' +
        '<div class="bx"><b>' + d.bp.avgS + '/' + d.bp.avgD + '</b><span>평균</span></div>' +
        '<div class="bx"><b>' + d.bp.maxS + '/' + d.bp.maxD + '</b><span>최고</span></div>' +
        '<div class="bx"><b>' + d.bp.minS + '/' + d.bp.minD + '</b><span>최저</span></div></div>' +
        '<div class="doc-item"><span class="k" style="background:' + HL.CAT.bp.tint + ';color:' + HL.CAT.bp.deep + '">최근</span>' +
        '<div class="v"><b>' + HL.md(d.bp.last.date) + ' ' + esc(d.bp.last.time) + ' · ' + d.bp.last.sys + '/' + d.bp.last.dia + '</b>' +
        '<span>' + (d.bp.last.pulse ? '맥박 ' + d.bp.last.pulse + ' · ' : '') + '최근 30일 ' + d.bp.n + '회 측정</span></div></div>';
    } else {
      html += '<div class="pat-empty">최근 30일 혈압 기록이 없어요.</div>';
    }
    html += '</div>';

    html += '<div class="doc-sec"><h3>복용 중인 약 · 영양제</h3>';
    let anyMed = false;
    d.meds.forEach(p => {
      anyMed = true;
      const m = p.m;
      html += '<div class="doc-item"><span class="k" style="background:' + HL.CAT.med.tint + ';color:' + HL.CAT.med.deep + '">' + HL.md(m.last) + '</span>' +
        '<div class="v"><b>' + esc(p.name) + '</b><span>' + HL.md(m.first) + ' 시작 · ' + m.days.size + '일 복용' + (m.detail ? ' · ' + esc(String(m.detail).replace(/^\d+일째\s*·?\s*/, '')) : '') + '</span></div></div>';
    });
    if (d.suppItems.length) {
      anyMed = true;
      html += '<div class="doc-item"><span class="k" style="background:#E6F7F1;color:#147A65">영양제</span>' +
        '<div class="v"><b>' + d.suppItems.map(esc).join(' · ') + '</b><span>오늘 ' + d.suppDone.length + '/' + d.suppItems.length + ' 체크</span></div></div>';
    }
    if (!anyMed) html += '<div class="pat-empty">최근 30일 약 기록이 없어요.</div>';
    html += '</div>';

    html += '<div class="doc-sec"><h3>직전 진료 · 처방</h3>';
    if (d.lastHosp) {
      const h = d.lastHosp;
      const hreas = HL.reasonsOf(h);
      html += '<div class="doc-item"><span class="k" style="background:' + HL.CAT.hospital.tint + ';color:' + HL.CAT.hospital.deep + '">' + HL.md(h.date) + '</span>' +
        '<div class="v"><b>' + esc(h.name) + '</b><span>' + esc((hreas.length ? hreas.join(' · ') + ' · ' : '') + (h.rx || h.detail || '진료 기록')) + (h.cost ? ' · ' + Number(h.cost).toLocaleString('ko-KR') + '원' : '') + '</span></div></div>';
      if (d.nextHosp) {
        html += '<div class="doc-item"><span class="k" style="background:#EEF5FE;color:#2A63A6">예정</span>' +
          '<div class="v"><b>다음 진료 ' + HL.md(d.nextHosp.next) + ' · ' + esc(d.nextHosp.name) + '</b><span>' + HL.diffDays(d.today, d.nextHosp.next) + '일 후</span></div></div>';
      }
    } else {
      html += '<div class="pat-empty">병원 기록이 없어요.</div>';
    }
    html += '</div>';

    if (d.curP || d.nextP) {
      html += '<div class="doc-sec"><h3>생리 주기</h3><div class="doc-item"><span class="k" style="background:#FDF0F4;color:#A94A68">' +
        (d.curP ? '생리 ' + (HL.diffDays(d.curP.start, d.today) + 1) + '일째' : '주기') + '</span>' +
        '<div class="v"><b>' + (d.curP ? '시작 ' + HL.md(d.curP.start) : '최근 시작 기록 없음') + '</b>' +
        '<span>주기 ' + HL.state.cycle.len + '일 · 생리 ' + HL.state.cycle.periodLen + '일' + (d.nextP ? ' · 다음 예정 ' + HL.md(d.nextP.date) + ' (' + d.nextP.days + '일 후)' : '') + '</span></div></div></div>';
    }

    html += '<div class="doc-sec"><h3>의심 생활 패턴 <span class="n">앱이 찾은 겹침</span></h3>';
    if (d.pats.length) {
      html += d.pats.map(p => '<div class="pattern ' + p.cls + '"><div class="pt">' + (p.badge ? '<span class="pbadge ' + esc(p.bcls || '') + '">' + esc(p.badge) + '</span>' : '') + '<b>' + esc(p.title) + '</b><em>' + esc(p.chip || (p.frac + ' · ' + p.pct + '%')) + '</em></div><p>' + esc(p.desc) + '</p></div>').join('');
    } else {
      html += '<div class="pat-empty">아직 뚜렷한 패턴이 없어요.</div>';
    }
    html += '</div>';

    html += '<p class="doc-warn">이 화면은 앱에 기록된 내용을 정리한 것이고, 진단이 아닙니다. ' +
      (d.bp ? '최근 30일 혈압 평균 ' + d.bp.avgS + '/' + d.bp.avgD + 'mmHg.' : '') + '</p>';
    return html;
  }

  function doctorText(d) {
    const L = [];
    L.push('진료실 요약 (' + (HL.state.name || HL.NAME) + ')');
    L.push('최근 30일 · ' + d.start.replace(/-/g, '.') + ' – ' + d.today.replace(/-/g, '.'));
    L.push('');
    L.push('[주요 증상]');
    if (d.syms.length) d.syms.forEach(s => L.push('· ' + s.name + ' ' + s.n + '일'));
    else L.push('· 기록 없음');
    L.push('');
    L.push('[혈압]');
    if (d.bp) {
      L.push('· 평균 ' + d.bp.avgS + '/' + d.bp.avgD + 'mmHg · 최고 ' + d.bp.maxS + '/' + d.bp.maxD + ' · 최저 ' + d.bp.minS + '/' + d.bp.minD);
      L.push('· 최근 ' + d.bp.last.date.replace(/-/g, '.') + ' ' + d.bp.last.time + ' ' + d.bp.last.sys + '/' + d.bp.last.dia + (d.bp.last.pulse ? ' (맥박 ' + d.bp.last.pulse + ')' : ''));
    } else L.push('· 기록 없음');
    L.push('');
    L.push('[복용 중인 약 · 영양제]');
    d.meds.forEach(p => L.push('· ' + p.name + ' — ' + p.m.first.replace(/-/g, '.') + ' ~ ' + p.m.last.replace(/-/g, '.') + ', ' + p.m.days.size + '일'));
    if (d.suppItems.length) L.push('· 영양제: ' + d.suppItems.join(', '));
    if (!d.meds.length && !d.suppItems.length) L.push('· 기록 없음');
    L.push('');
    L.push('[직전 진료 · 처방]');
    if (d.lastHosp) L.push('· ' + d.lastHosp.date.replace(/-/g, '.') + ' ' + d.lastHosp.name + ' — ' + (d.lastHosp.rx || d.lastHosp.detail || '진료') + (d.lastHosp.cost ? ' / ' + d.lastHosp.cost + '원' : ''));
    if (d.nextHosp) L.push('· 다음 진료: ' + d.nextHosp.next.replace(/-/g, '.') + ' ' + d.nextHosp.name);
    if (!d.lastHosp) L.push('· 기록 없음');
    if (d.curP || d.nextP) {
      L.push('');
      L.push('[생리 주기]');
      if (d.curP) L.push('· 생리 중 (시작 ' + d.curP.start.replace(/-/g, '.') + ')');
      if (d.nextP) L.push('· 다음 예정 ' + d.nextP.date.replace(/-/g, '.'));
    }
    L.push('');
    L.push('[의심 생활 패턴]');
    if (d.pats.length) d.pats.forEach(p => L.push('· ' + p.title + ' (' + (p.chip || (p.frac + ', ' + p.pct + '%')) + ')'));
    else L.push('· 아직 없음');
    return L.join('\n');
  }

  HL.openDoctor = function () {
    const d = buildDoctor();
    $('#docBody').innerHTML = doctorHtml(d);
    $('#docRange').textContent = '최근 30일 · ' + d.start.replace(/-/g, '.') + ' – ' + d.today.slice(5).replace('-', '.');
    HL.openSheet('doctorSheet');
    $('#docBody').scrollTop = 0;
  };

  /* ---------------- 설정 ---------------- */
  let suppDraft = null;

  HL.openSettings = function (focus) {
    suppDraft = HL.suppItemsFor(HL.today()).slice();
    renderSettings();
    HL.openSheet('settingsSheet');
    $('#setBody').scrollTop = 0;
    if (focus === 'supp') {
      const el = $('#suppEditor');
      if (el) el.scrollIntoView({ block: 'center' });
    } else if (focus === 'cycle') {
      const el = $('#cycleEditor');
      if (el) el.scrollIntoView({ block: 'center' });
    }
  };

  function renderSettings() {
    const s = HL.state;
    const ps = HL.periods().slice().reverse();
    const learned = HL.learnedList();
    $('#setBody').innerHTML =
      '<div class="set-sec"><h3>앱 이름</h3>' +
      '<div class="set-row"><label class="fcol"><input id="setName" type="text" value="' + esc(s.name) + '" placeholder="예: ' + HL.NAME + '" maxlength="12" /></label>' +
      '<button class="btn dark" id="setNameSave" type="button">저장</button></div>' +
      '<p class="set-note">홈 화면과 이 화면 상단에 보이는 이름이에요.</p></div>' +

      '<div class="set-sec" id="suppEditor"><h3>내 영양제 세트 <span class="n">' + suppDraft.length + '종</span>' +
      '<button class="btn sm" type="button" data-open-suppspec style="margin-left:auto">제품 스펙 · 비교 ›</button></h3>' +
      '<div class="chip-edit">' + (suppDraft.length ? suppDraft.map(n =>
        '<span class="ce">' + esc(n) + '<button type="button" data-supp-del="' + esc(n) + '" aria-label="빼기">✕</button></span>').join('')
        : '<span class="set-note" style="margin:0">아직 등록된 영양제가 없어요.</span>') + '</div>' +
      '<div class="set-row"><label class="fcol"><input id="suppNew" type="text" placeholder="예: 유산균" autocomplete="off" /></label>' +
      '<button class="btn" id="suppAdd" type="button">추가</button></div>' +
      '<div class="btn-row" style="margin-top:8px"><button class="btn soft sm" id="suppSave" type="button">이 세트로 저장</button></div>' +
      '<p class="set-note">오늘 기록 위의 <b>영양제 한 번에 체크</b>에 쓰여요. 세트를 바꾸면 지난 기록은 그대로 남고, 바꾼 날부터 새 세트가 적용돼요.</p></div>' +

      '<div class="set-sec" id="cycleEditor"><h3>생리 주기 <span class="n">최근 ' + (ps.length ? HL.md(ps[0].start) : '기록 없음') + '</span></h3>' +
      '<div class="row2"><label class="fcol"><span>주기 (일)</span><input id="cyLen" type="number" inputmode="numeric" value="' + s.cycle.len + '" /></label>' +
      '<label class="fcol"><span>생리 기간 (일)</span><input id="cyPlen" type="number" inputmode="numeric" value="' + s.cycle.periodLen + '" /></label></div>' +
      '<div class="btn-row" style="margin-top:8px"><button class="btn sm" id="cySave" type="button">주기 저장</button></div>' +
      '<div class="set-row" style="margin-top:10px"><label class="fcol"><span>생리 시작일 추가</span><input id="cyStart" type="date" value="' + HL.today() + '" /></label>' +
      '<button class="btn sm" id="cyAdd" type="button">추가</button></div>' +
      (ps.length ? '<div class="cycle-list">' + ps.slice(0, 6).map(p =>
        '<div class="cycle-item"><span>' + HL.md(p.start) + ' ~ ' + (p.end ? HL.md(p.end) + ' (' + (HL.diffDays(p.start, p.end) + 1) + '일)' : '진행 중') + '</span>' +
        '<button type="button" data-del-period="' + p.start + '">지우기</button></div>').join('') + '</div>' : '') +
      '<p class="set-note">달력에서 날짜를 눌러 <b>생리 시작 / 생리 끝</b>으로도 기록할 수 있어요. 다음 예정일은 마지막 시작일 + 주기로 계산해요.</p></div>' +

      '<div class="set-sec" id="whEditor"><h3>운동 허브 연동 <span class="n">' + (HL.whReady() ? '연결됨' : '연결 안 됨') + '</span></h3>' +
      '<p class="set-note" style="margin:0 0 8px">운동 허브와 <b>같은 Supabase 방</b>을 쓰면 그날 운동한 기록이 이 앱에 자동으로 들어와요. (홈 화면에 두 앱을 따로 추가해도 연결돼요)</p>' +
      '<label class="fcol" style="margin-top:8px"><span>Project URL</span><input id="whUrl" type="url" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="https://xxxx.supabase.co" value="' + esc(HL.whCfg().url) + '" /></label>' +
      '<label class="fcol" style="margin-top:8px"><span>anon key</span><input id="whKey" type="text" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="eyJhbGciOi…" value="' + esc(HL.whCfg().key) + '" /></label>' +
      '<label class="fcol" style="margin-top:8px"><span>방 코드 · 운동 허브와 같은 값</span><input id="whRoom" type="text" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="예: suhyeon-workout" value="' + esc(HL.whCfg().room) + '" /></label>' +
      '<div class="btn-row" style="margin-top:9px">' +
      '<button class="btn dark sm" id="whSave" type="button">연결</button>' +
      '<button class="btn sm" id="whNow" type="button">지금 불러오기</button>' +
      '<button class="btn sm warn" id="whOffBtn" type="button">해제</button>' +
      '</div>' +
      '<div class="btn-row" style="margin-top:6px">' +
      '<button class="btn sm soft" id="whDetectBtn" type="button" style="flex:1">이 기기의 운동 허브 설정 그대로 가져오기</button>' +
      '<button class="btn sm" id="whShareBtn" type="button">공유 링크</button>' +
      '</div>' +
      '<p class="set-note" id="whMsg">' + esc(HL.whStatusText ? HL.whStatusText() : '') + '</p>' +
      '<p class="set-note">운동 허브 앱 → <b>⚙ 설정</b>의 <b>동기화(Supabase)</b>에 있는 Project URL · anon key · 방 코드를 그대로 넣으면 돼요. 운동 허브 쪽에 방을 먼저 만들어 둬야 해요.</p>' +
      '<p class="set-note">운동 허브 기록은 <b>이 앱에서만</b> 지울 수 있고 되돌릴 수도 있어요. 운동 허브 쪽 기록은 그대로 남습니다. anon key는 가족만 쓰는 방 코드와 함께 두세요.</p></div>' +

      '<div class="set-sec" id="learnEditor"><h3>한 줄 기록 자동 분류 <span class="n">' + learned.length + '개</span></h3>' +
      (learned.length
        ? '<div class="chip-edit">' + learned.slice(0, 12).map(it =>
          '<span class="ce">' + esc(it.name) + ' <em>' + esc((HL.CAT[it.cat] || {}).short || '') + '</em>' +
          '<button type="button" data-learn-del="' + esc(it.key) + '" aria-label="' + esc(it.name) + ' 잊기">✕</button></span>').join('') + '</div>' +
          '<p class="set-note">' + (learned.length > 12 ? '앞의 12개만 보여요 · ' : '') + '배운 말 <b>' + learned.length + '개</b>를 기억하고 있어요.</p>'
        : '<p class="set-note" style="margin:0">아직 배운 말이 없어요. <b>직접 추가</b>에서 새 항목을 등록하면 그 말을 기억해 두고, 다음 한 줄 기록부터 같은 카테고리로 넣어요.</p>') +
      '<p class="set-note">예: <b>엉덩이 운동</b>을 운동으로 저장하면, 다음부터 “엉덩이 운동”만 써도 운동으로 기록돼요.</p></div>' +

      '<div class="set-sec"><h3>데이터 백업</h3>' +
      '<div class="data-grid">' +
      '<button class="btn" id="btnExport" type="button">JSON 내보내기</button>' +
      '<button class="btn" id="btnImport" type="button">JSON 가져오기</button>' +
      '</div>' +
      '<p class="backup-note">기록은 이 기기 브라우저에만 저장돼요. 폰을 바꾸거나 앱을 지우기 전에 내보내 두세요.</p>' +
      '<input id="importFile" type="file" accept="application/json,.json" hidden />' +
      '<div class="btn-row" style="margin-top:10px">' +
      '<button class="btn sm" id="btnSample" type="button">샘플 데이터 채우기</button>' +
      '<button class="btn sm warn" id="btnClear" type="button">샘플 비우기</button>' +
      '</div>' +
      '<p class="backup-note">샘플은 둘러보기용 기록이에요. <b>샘플 비우기</b>를 누르면 기록이 모두 지워지고 내 기록을 시작할 수 있어요. (영양제 세트·주기 설정은 남아요)</p>' +
      '</div>' +

      '<div class="set-sec"><h3>앱 정보</h3>' +
      '<p class="set-note" style="margin:0">' + esc(HL.state.name) + ' v2 · 기록 ' + HL.state.entries.length + '건 · 검진 ' + (HL.state.checkups || []).length + '건 · 원본 ' + (HL.state.files || []).length + '개 · 이 기기에 저장됨<br />' +
      '혈압·체중·인바디·수면·생활 기록·생리 주기·건강검진을 한 곳에 모아 진료 때 보여줄 수 있는 개인 기록 노트예요.</p></div>';

    bindSettings();
  }

  function bindSettings() {
    const s = HL.state;
    $('#setNameSave').addEventListener('click', () => {
      const v = $('#setName').value.trim();
      if (!v) { HL.toast('이름을 적어 주세요'); return; }
      s.name = v; HL.save(true); HL.renderAll(); HL.toast('앱 이름을 "' + v + '"(으)로 바꿨어요');
    });

    $('#suppAdd').addEventListener('click', () => {
      const v = $('#suppNew').value.trim();
      if (!v) return;
      if (suppDraft.indexOf(v) !== -1) { HL.toast('이미 들어 있어요'); return; }
      suppDraft.push(v); renderSettings();
      const el = $('#suppNew'); if (el) el.value = '';
    });
    $('#suppNew').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); $('#suppAdd').click(); } });
    HL.$$('#setBody [data-supp-del]').forEach(b => b.addEventListener('click', () => {
      const n = b.getAttribute('data-supp-del');
      suppDraft = suppDraft.filter(x => x !== n);
      renderSettings();
    }));
    /* v26 — 배운 말 하나를 잊는다 */
    HL.$$('#setBody [data-learn-del]').forEach(b => b.addEventListener('click', () => {
      const k = b.getAttribute('data-learn-del');
      const it = HL.learnedMap()[k];
      HL.learnForget(k);
      HL.save(true); renderSettings();
      HL.toast((it ? it.name : '그 말') + ' 다시 배우지 않아요');
    }));
    $('#suppSave').addEventListener('click', () => {
      const today = HL.today();
      const cur = HL.suppItemsFor(today);
      if (cur.join('|') === suppDraft.join('|')) { HL.toast('이미 이 세트를 쓰고 있어요'); return; }
      s.supp.sets = (s.supp.sets || []).filter(x => x.from !== today).concat([{ from: today, items: suppDraft.slice() }])
        .sort((a, b) => a.from < b.from ? -1 : 1);
      HL.save(true); renderSettings(); HL.renderAll();
      HL.toast('영양제 ' + suppDraft.length + '종 세트를 저장했어요');
    });

    $('#cySave').addEventListener('click', () => {
      const len = +$('#cyLen').value, plen = +$('#cyPlen').value;
      if (!(len >= 18 && len <= 45)) { HL.toast('주기는 18~45일 사이로 적어 주세요'); return; }
      if (!(plen >= 1 && plen <= 10)) { HL.toast('생리 기간은 1~10일 사이로 적어 주세요'); return; }
      s.cycle.len = len; s.cycle.periodLen = plen;
      HL.save(true); renderSettings(); HL.renderAll(); HL.toast('주기 ' + len + '일 · 생리 ' + plen + '일로 저장했어요');
    });
    $('#cyAdd').addEventListener('click', () => {
      const d = $('#cyStart').value;
      if (!d) return;
      if (HL.periods().some(p => p.start === d)) { HL.toast('이미 기록된 날짜예요'); return; }
      s.cycle.periods = HL.periods().concat([{ start: d, end: null }]);
      HL.save(true); renderSettings(); HL.renderAll(); HL.toast(HL.md(d) + ' 생리 시작일을 추가했어요');
    });
    HL.$$('#setBody [data-del-period]').forEach(b => b.addEventListener('click', () => {
      const d = b.getAttribute('data-del-period');
      s.cycle.periods = HL.periods().filter(p => p.start !== d);
      HL.save(true); renderSettings(); HL.renderAll(); HL.toast(HL.md(d) + ' 기록을 지웠어요');
    }));

    $('#btnExport').addEventListener('click', exportJson);
    $('#btnImport').addEventListener('click', () => $('#importFile').click());
    $('#importFile').addEventListener('change', ev => {
      const f = ev.target.files && ev.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result));
          if (!data || !Array.isArray(data.entries)) throw new Error('bad');
          HL.state.entries = data.entries;
          if (data.supp && Array.isArray(data.supp.sets)) HL.state.supp.sets = data.supp.sets;
          if (data.suppLog && typeof data.suppLog === 'object') HL.state.suppLog = data.suppLog;
          if (data.cycle) HL.state.cycle = Object.assign(HL.state.cycle, data.cycle);
          if (Array.isArray(data.checkups)) HL.state.checkups = data.checkups;
          if (Array.isArray(data.files)) HL.state.files = data.files;
          if (Array.isArray(data.issues)) {
            HL.state.issues = data.issues.filter(it => it && typeof it === 'object');
            HL.state.issues.forEach(it => {
              if (HL.normIssue) { HL.normIssue(it); return; }
              it.care = Array.isArray(it.care) ? it.care : [];
              it.log = Array.isArray(it.log) ? it.log : [];
              if (!HL.ISSUE_STAGES.some(st => st.key === it.status)) it.status = 'manage';
            });
          }
          if (Array.isArray(data.calFilter)) HL.state.calFilter = data.calFilter.filter(c => HL.CAT[c]);
          if (typeof data.calExpand === 'boolean') HL.state.calExpand = data.calExpand;
          /* v26 — 학습한 말도 같이 되살린다 */
          if (data.learned && typeof data.learned === 'object' && !Array.isArray(data.learned)) {
            const keep = {};
            Object.keys(data.learned).forEach(k => {
              const it = data.learned[k];
              if (!it || typeof it !== 'object' || !HL.CAT[it.cat] || !it.name) return;
              keep[k] = { name: String(it.name).slice(0, 40), cat: it.cat, at: it.at || 0, n: it.n || 1 };
            });
            HL.state.learned = keep;
          }
          if (data.name) HL.state.name = String(data.name).slice(0, 12);
          if (HL.migrate) HL.migrate(HL.state);
          HL.save(true); HL.renderAll(); renderSettings();
          HL.toast(data.entries.length + '건을 불러왔어요' + (Array.isArray(data.issues) && data.issues.length ? ' · 불편 과제 ' + data.issues.length + '개' : ''));
        } catch (e) {
          HL.toast('백업 파일을 읽지 못했어요 · 이 앱에서 내보낸 JSON인지 확인해 주세요');
        }
      };
      reader.readAsText(f);
      ev.target.value = '';
    });
    $('#btnSample').addEventListener('click', () => {
      HL.loadSample(true);
      HL.state.month = HL.today().slice(0, 7);
      HL.state.selected = HL.today();
      HL.renderAll(); renderSettings();
      HL.toast('샘플 기록을 채웠어요 · 둘러보고 비우면 내 기록을 시작할 수 있어요');
    });
    $('#btnClear').addEventListener('click', () => {
      const before = snapshot();
      HL.clearSample();
      HL.renderAll(); renderSettings();
      HL.toast('기록을 비웠어요 · 이제 내 기록을 남겨 보세요', {
        label: '되돌리기', fn: () => { restore(before); renderSettings(); HL.toast('되돌렸어요'); }
      });
    });

    /* 운동 허브 연동 */
    const whMsg = t => { const el = $('#whMsg'); if (el) el.textContent = t; };
    const whRead = () => ({
      url: $('#whUrl').value, key: $('#whKey').value, room: $('#whRoom').value
    });
    HL.$$('#setBody [data-open-suppspec]').forEach(b => b.addEventListener('click', () => {
      HL.closeSheets(); HL.openSuppPage();
    }));
    $('#whSave').addEventListener('click', () => {
      const o = whRead();
      if (!o.url.trim() || !o.key.trim() || !o.room.trim()) { whMsg('Project URL · anon key · 방 코드를 모두 넣어 주세요'); return; }
      HL.whSet(o);
      whMsg('연결하는 중…');
      HL.whPull().then(r => {
        whMsg(HL.whStatusText() + (r.added ? ' · ' + r.added + '개 가져옴' : '') + (r.error ? ' (불러오기 실패: ' + r.error + ')' : ''));
        HL.renderAll();
        HL.toast(r.added ? '운동 허브에서 운동 ' + r.added + '개를 가져왔어요' : (r.error ? '연결했지만 불러오지 못했어요 · 방 코드·키를 확인해 주세요' : '연결됐어요 · 새 운동이 들어오면 자동으로 보여요'));
      });
    });
    $('#whNow').addEventListener('click', () => {
      if (!HL.whReady()) { whMsg('먼저 Project URL · anon key · 방 코드를 넣고 연결해 주세요'); return; }
      whMsg('불러오는 중…');
      HL.whPull().then(r => {
        whMsg(HL.whStatusText() + (r.added ? ' · ' + r.added + '개 가져옴' : '') + (r.error ? ' (불러오기 실패: ' + r.error + ')' : ''));
        HL.renderAll();
        HL.toast(r.added ? '운동 ' + r.added + '개를 가져왔어요' : (r.error ? '불러오지 못했어요: ' + r.error : '새로 들어온 운동이 없어요'));
      });
    });
    $('#whDetectBtn').addEventListener('click', () => {
      const d = HL.whDetect();
      if (!d) {
        whMsg('이 기기(같은 주소로 열었을 때)에서는 운동 허브 설정을 찾지 못했어요. 운동 허브 → ⚙ 설정에서 방을 연결한 뒤 그 값을 그대로 넣어 주세요');
        return;
      }
      if (!d.url || !d.key || !d.room) {
        whMsg('운동 허브에는 아직 Supabase 방이 연결돼 있지 않아요. 운동 허브 설정에서 방을 먼저 만들어 주세요');
        return;
      }
      $('#whUrl').value = d.url; $('#whKey').value = d.key; $('#whRoom').value = d.room;
      HL.whSet({ url: d.url, key: d.key, room: d.room });
      whMsg('운동 허브 설정을 그대로 가져왔어요 · 연결 중…');
      HL.whPull().then(r => { whMsg(HL.whStatusText() + (r.added ? ' · ' + r.added + '개 가져옴' : '')); HL.renderAll(); });
    });
    $('#whShareBtn').addEventListener('click', () => {
      const link = HL.whShareLink();
      if (!link) { whMsg('먼저 연결해 주세요'); return; }
      const done = () => whMsg('공유 링크를 복사했어요 · 다른 기기 브라우저 주소칸에 붙여 넣으면 같은 방으로 연결돼요');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, done);
      else done();
    });
    $('#whOffBtn').addEventListener('click', () => {
      HL.whOff();
      $('#whUrl').value = ''; $('#whKey').value = ''; $('#whRoom').value = '';
      whMsg('연결을 해제했어요 · 이미 들어온 운동 기록은 그대로 남아요');
      renderSettings();
      HL.toast('운동 허브 연동을 해제했어요');
    });
  }

  function exportJson() {
    const data = {
      app: '오늘몸',  /* 백업 파일 호환용 키 — 값은 그대로 두기 */
      appName: HL.NAME, version: 2, exportedAt: new Date().toISOString(),
      name: HL.state.name, entries: HL.state.entries,
      supp: HL.state.supp, suppLog: HL.state.suppLog, cycle: HL.state.cycle,
      checkups: HL.state.checkups || [], files: HL.state.files || [],
      issues: HL.state.issues || [], calFilter: HL.state.calFilter || [], calExpand: !!HL.state.calExpand,
      /* v26 — 한 줄 기록 자동 분류 학습(내가 등록한 말 → 카테고리)도 함께 백업 */
      learned: HL.state.learned || {}
    };
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    const d = new Date();
    a.href = URL.createObjectURL(blob);
    a.download = HL.NAME + '-백업-' + d.getFullYear() + HL.pad(d.getMonth() + 1) + HL.pad(d.getDate()) + '.json';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    HL.toast('백업 파일을 내보냈어요 (' + HL.state.entries.length + '건)');
  }

  /* ---------------- 시트 버튼 ---------------- */
  HL.bindSheets = function () {
    /* 직접 입력 */
    $('#catPick').addEventListener('click', ev => {
      const b = ev.target.closest('[data-cat]');
      if (!b) return;
      const next = b.getAttribute('data-cat');
      if (next === draft.cat) return;
      /* v26 — 카테고리를 바꿔도 이미 적어 둔 이름은 남긴다.
         (예: 메모로 들어간 '엉덩이 들기'를 운동으로 고칠 때 다시 적지 않게) */
      draft.cat = next;
      draft.name = $('#fName').value.trim();
      if (next === 'condition' && !draft.id) {
        const ex = HL.condDayEntry(draft.date);
        draft.cond = ex ? HL.condOf(ex) : (draft.cond || '보통');
      }
      paintEntryForm();
    });
    $('#fChips').addEventListener('click', ev => {
      const b = ev.target.closest('[data-fchip]');
      if (!b) return;
      $('#fName').value = b.getAttribute('data-fchip');
      draft.name = b.getAttribute('data-fchip');
    });
    /* v29 — 방문 이유 태그 칩(다중 선택) · 직접 입력 */
    if ($('#fReasonChips')) {
      $('#fReasonChips').addEventListener('click', ev => {
        const b = ev.target.closest('[data-rchip]');
        if (b) toggleReason(b.getAttribute('data-rchip'));
      });
    }
    if ($('#fReasonAddBtn')) $('#fReasonAddBtn').addEventListener('click', addReasonFromInput);
    if ($('#fReasonAdd')) $('#fReasonAdd').addEventListener('keydown', ev => {
      if (ev.key === 'Enter') { ev.preventDefault(); addReasonFromInput(); }
    });
    document.querySelectorAll('#fIntensity button').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#fIntensity button').forEach(x => x.classList.remove('is-on'));
      b.classList.add('is-on');
    }));
    /* v28 — 간식·야식 종류는 여러 개 고를 수 있다 */
    document.querySelectorAll('#fFood button').forEach(b => b.addEventListener('click', () => {
      b.classList.toggle('is-on');
      if (draft) draft.foodTags = HL.$$('#fFood button.is-on').map(x => x.getAttribute('data-v'));
    }));
    /* v28 — 컨디션 5단계는 하나만 고른다 */
    document.querySelectorAll('#fCond button').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#fCond button').forEach(x => x.classList.remove('is-on'));
      b.classList.add('is-on');
      if (draft) draft.cond = b.getAttribute('data-v');
    }));
    document.querySelectorAll('#fQuality button').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#fQuality button').forEach(x => x.classList.remove('is-on'));
      b.classList.add('is-on');
    }));
    /* v38 — 수면 종류(밤잠 · 낮잠) 토글 · 낮잠 시간 빠른 선택 */
    document.querySelectorAll('#fSleepKind button').forEach(b => b.addEventListener('click', () => {
      if (!draft) return;
      const next = b.getAttribute('data-v') === 'nap' ? 'nap' : 'night';
      if (next === 'nap') {
        /* 밤잠 시각(자정을 넘긴 시각)이 남아 있으면 낮잠에는 맞지 않으니 비워 준다 */
        const st = $('#fSleepStart').value, et = $('#fSleepEnd').value;
        if (st && et && HL.timeToMin(st) >= HL.timeToMin(et)) { $('#fSleepStart').value = ''; $('#fSleepEnd').value = ''; }
      }
      draft.sleepKind = next;
      paintSleepKind();
      sleepCalc();
    }));
    if ($('#napQuick')) $('#napQuick').addEventListener('click', ev => {
      const b = ev.target.closest('[data-napmin]');
      if (!b) return;
      applyNapQuick(+b.getAttribute('data-napmin'));
    });
    ['#fHours', '#fMins'].forEach(sel => {
      const el = $(sel);
      if (el) el.addEventListener('input', () => {
        if (!draft || draft.cat !== 'sleep') return;
        paintNapQuick();
        if (draft.sleepKind === 'nap' && !$('#fSleepStart').value && !$('#fSleepEnd').value) sleepCalc();
      });
    });
    /* v21 — 생리 시작 / 생리 끝 */
    document.querySelectorAll('#fPeriod button').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#fPeriod button').forEach(x => x.classList.remove('is-on'));
      b.classList.add('is-on');
      if (draft) draft.periodKind = b.getAttribute('data-v');
    }));
    /* v15 — 잠든·일어난 때를 넣으면 수면 시간 자동 계산
       v17 — 날짜 입력·보정 */
    ['#fSleepStart', '#fSleepEnd'].forEach(sel => {
      const el = $(sel);
      if (!el) return;
      el.addEventListener('input', sleepCalc);
      el.addEventListener('change', sleepCalc);
    });
    ['#fSleepStartDate', '#fSleepEndDate'].forEach(sel => {
      const el = $(sel);
      if (!el) return;
      el.addEventListener('change', () => {
        if (!draft) return;
        if (sel === '#fSleepStartDate') { draft.startManual = true; draft.autoFlipped = false; }
        else if (!draft.startManual) $('#fSleepStartDate').value = el.value;
        sleepCalc();
      });
    });
    if ($('#fDate')) $('#fDate').addEventListener('change', () => {
      if (!draft || draft.cat !== 'sleep' || draft.startManual) return;
      const v = $('#fDate').value;
      if (!v) return;
      $('#fSleepEndDate').value = v;
      $('#fSleepStartDate').value = v;
      sleepCalc();
    });

    /* 인바디 결과지 사진 (IndexedDB) */
    const photoInput = $('#fPhoto');
    if (photoInput) {
      $('#wPhotoAdd').addEventListener('click', () => photoInput.click());
      photoInput.addEventListener('change', ev => {
        const f = ev.target.files && ev.target.files[0];
        ev.target.value = '';
        if (!f) return;
        if (!/^image\//.test(f.type || '')) { HL.toast('사진 파일만 붙일 수 있어요'); return; }
        HL.idb.addFile(f).then(rec => {
          if (draft.photo && draft.photo.id && draft.photo.id !== rec.id) HL.idb.del(draft.photo.id).catch(() => {});
          draft.photo = { id: rec.id, name: rec.name, type: rec.type, size: rec.size };
          draft.photoDirty = true;
          photoPreview();
          HL.toast('사진을 붙였어요 · 저장하면 이 기기에만 보관돼요');
        }).catch(() => HL.toast('사진을 저장하지 못했어요 · 이 브라우저에서 다시 시도해 주세요'));
      });
      $('#wPhotoPrev').addEventListener('click', ev => {
        if (!ev.target.closest('[data-photo-del]')) return;
        draft.photo = null; draft.photoDirty = true; photoPreview();
      });
    }
    $('#entrySave').addEventListener('click', saveEntry);
    $('#entryDel').addEventListener('click', deleteEntry);
    $('#entryClose').addEventListener('click', HL.closeSheets);

    /* 진료실 */
    $('#docClose').addEventListener('click', HL.closeSheets);
    $('#docDone').addEventListener('click', HL.closeSheets);
    $('#docCopy').addEventListener('click', () => {
      const text = doctorText(buildDoctor());
      const done = () => HL.toast('요약을 복사했어요 · 문자에 붙여넣기 하세요');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, () => {
          const ta = document.createElement('textarea');
          ta.value = text; document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy'); done(); } catch (e) { HL.toast('복사가 막혔어요 · 화면을 그대로 보여주세요'); }
          ta.remove();
        });
      } else {
        const ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { HL.toast('복사가 막혔어요 · 화면을 그대로 보여주세요'); }
        ta.remove();
      }
    });

    /* 설정 */
    $('#setClose').addEventListener('click', HL.closeSheets);
    $('#setDone').addEventListener('click', HL.closeSheets);
    $('#backdrop').addEventListener('click', HL.closeSheets);
    document.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') {
        const open = ['entrySheet', 'doctorSheet', 'settingsSheet', 'ckSheet', 'ckJsonSheet', 'suppSheet']
          .some(id => { const el = $('#' + id); return el && !el.hidden; });
        if (open) { HL.closeSheets(); return; }
        if (HL.closeSuppPage) HL.closeSuppPage();
      }
    });
  };
})(window.HL);
