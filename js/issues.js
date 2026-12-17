/* =========================================================
   바디체크 (v14) — 몸 불편 관리 · 내 몸 과제
   (패턴·병원 → 불편 관리 서브탭 / localStorage 저장 · JSON 백업 포함)
   ========================================================= */
(function (HL) {
  'use strict';
  const $ = HL.$, esc = HL.esc;

  const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13"/></svg>';

  let careEdit = false;   /* 관리법 태그 편집 중인가 (화면 상태라 저장하지 않음) */
  let logStatus = '';     /* 변화 기록 시트에서 고른 상태 */

  HL.issues = function () { return Array.isArray(HL.state.issues) ? HL.state.issues : []; };
  HL.issueById = function (id) { return HL.issues().filter(it => it.id === id)[0] || null; };

  function areaIndex(name) {
    const i = HL.ISSUE_AREAS.map(a => a.name).indexOf(name);
    return i === -1 ? 90 : i;
  }
  function stageOf(it) { return HL.issueStage(it && it.status); }
  /* '주의로' / '관리 중으로' — 받침에 맞춰 조사 붙이기 */
  function toRo(key) {
    const l = HL.issueStage(key).label;
    return l + (l === '주의' ? '로' : '으로');
  }
  function lastLogDate(it) {
    let d = '';
    (it.log || []).forEach(l => { if (l && l.date && l.date > d) d = l.date; });
    return d;
  }
  HL.issueLast = function (it) { return lastLogDate(it) || it.start || ''; };
  function dayCount(it) {
    const s = it.start || lastLogDate(it);
    if (!s) return 0;
    return HL.diffDays(s, HL.today()) + 1;
  }

  HL.issueSummary = function () {
    const list = HL.issues();
    const out = { total: list.length, manage: 0, good: 0, warn: 0, done: 0 };
    list.forEach(it => {
      if (it.status === 'warn') out.warn++;
      else if (it.status === 'good') out.good++;
      else if (it.status === 'done') out.done++;
      else out.manage++;
    });
    out.goodAll = out.good + out.done;
    return out;
  };

  function groupsOf(list) {
    const groups = [];
    list.forEach(it => {
      const name = it.area || HL.ISSUE_AREAS[0].name;
      let g = groups.filter(x => x.name === name)[0];
      if (!g) { g = { name: name, items: [] }; groups.push(g); }
      g.items.push(it);
    });
    groups.sort((a, b) => areaIndex(a.name) - areaIndex(b.name));
    return groups;
  }

  /* ---------- 목록 화면 ---------- */
  function summaryHtml() {
    const s = HL.issueSummary();
    const bar = [];
    HL.issues().slice().sort((a, b) => {
      const order = HL.ISSUE_STAGES.map(x => x.key);
      return order.indexOf(a.status) - order.indexOf(b.status);
    }).forEach(it => {
      bar.push('<i style="background:' + stageOf(it).color + '"></i>');
    });
    return '<section class="iv-sum">' +
      '<div class="iv-sumtop">' +
      '<span class="iv-sumi"><i style="background:#D8D3CB"></i>관리 중 <b>' + s.manage + '</b></span>' +
      '<span class="iv-sumi"><i style="background:#4FC3A8"></i>호전됨 <b>' + s.goodAll + '</b></span>' +
      '<span class="iv-sumi"><i style="background:#E2675F"></i>주의 <b>' + s.warn + '</b></span>' +
      '<span class="iv-sumall">' + s.total + '개 과제</span>' +
      '</div>' +
      (bar.length ? '<div class="iv-bar">' + bar.join('') + '</div>' : '') +
      '</section>';
  }

  function emptyHtml() {
    return '<section class="card iv-empty">' +
      '<h3>자주 불편한 곳을 과제로 등록해 두세요</h3>' +
      '<p>이름만 눌러 추가할 수 있어요. 날짜별로 어떻게 달라지는지 남기면 관리 중인지·호전됐는지 한눈에 보여요.</p>' +
      '<div class="iv-presets">' + HL.ISSUE_PRESETS.map(p =>
        '<button class="iv-preset" type="button" data-issue-preset="' + esc(p.name) + '">' + esc(p.name) + '<b>＋</b></button>'
      ).join('') + '</div>' +
      '<button class="btn dark" type="button" data-issue-add>직접 등록하기</button>' +
      '</section>';
  }

  HL.renderIssues = function () {
    const box = $('#issueList');
    if (!box) return;
    const list = HL.issues();
    if (!list.length) { box.innerHTML = emptyHtml(); return; }

    let html = summaryHtml();
    groupsOf(list).forEach(g => {
      html += '<section class="iv-group">' +
        '<div class="iv-gh"><span>' + esc(g.name) + '</span><b>' + g.items.length + '</b></div>' +
        '<div class="iv-gcard">' + g.items.map(it => {
          const st = stageOf(it);
          const last = HL.issueLast(it);
          const n = (it.log || []).length;
          const care = (it.care || []).filter(c => c && String(c).trim());
          const meta = (last ? HL.md(last) : '-') + (n ? ' · ' + n + '회' : '');
          return '<button class="iv-row" type="button" data-s="' + it.status + '" data-issue="' + esc(it.id) + '">' +
            '<span class="iv-l1">' +
            '<span class="iv-name">' + esc(it.name) + '</span>' +
            '<span class="iv-badge" data-s="' + it.status + '">' + st.label + '</span>' +
            '<span class="iv-date">' + meta + '</span>' +
            '</span>' +
            (care.length
              ? '<span class="iv-band"><span class="iv-lab">관리법</span><span class="iv-txt">' + esc(care.join(' · ')) + '</span></span>'
              : '<span class="iv-band is-empty" data-care-cta><span class="iv-txt">관리법 적기<b class="iv-plus">＋</b></span></span>') +
            '</button>';
        }).join('') + '</div></section>';
    });
    html += '<button class="iv-foot" type="button" data-issue-add>' + PLUS + '불편 하나 더 등록하기</button>';
    box.innerHTML = html;
  };

  /* ---------- 상세 시트 ---------- */
  function stageBarHtml(it) {
    const idx = HL.ISSUE_STAGES.map(s => s.key).indexOf(it.status);
    return '<div class="iv-stage">' + HL.ISSUE_STAGES.map((s, i) =>
      '<button class="iv-st' + (i === idx ? ' now' : i < idx ? ' past' : '') + '" type="button" data-s="' + s.key + '" ' +
      'data-stage="' + s.key + '">' + s.label + '</button>'
    ).join('') + '</div>';
  }

  function capHtml(it) {
    const idx = HL.ISSUE_STAGES.map(s => s.key).indexOf(it.status);
    const st = HL.issueStage(it.status);
    const near = HL.ISSUE_STAGES[Math.min(idx + 1, HL.ISSUE_STAGES.length - 1)];
    return '<div class="iv-cap">' + (it.start ? esc(HL.md(it.start)) + ' 시작 · ' : '') +
      '<b>' + st.label + '</b>' +
      (idx < HL.ISSUE_STAGES.length - 1 ? ' · 다음은 ' + near.label : ' · 마지막 단계') +
      ' · ' + dayCount(it) + '일째</div>';
  }

  function careHtml(it) {
    const care = it.care || [];
    if (!careEdit) {
      return '<div class="iv-sh"><span>지금 관리법</span><em>' + (care.length ? '수정' : '추가') + '</em></div>' +
        '<div class="iv-care" data-care-edit>' +
        (care.length ? care.map(c => '<span class="iv-tag">' + esc(c) + '</span>').join('')
          : '<span class="iv-tag" style="background:#F1EFEA;color:#918D9A">아직 없어요 · 눌러서 추가</span>') +
        '</div>';
    }
    return '<div class="iv-sh"><span>지금 관리법</span><em data-care-done>완료</em></div>' +
      '<div class="iv-care">' + care.map((c, i) =>
        '<span class="iv-tag">' + esc(c) + '<button type="button" data-care-del="' + i + '" aria-label="' + esc(c) + ' 지우기">✕</button></span>'
      ).join('') + '</div>' +
      '<div class="iv-careinput">' +
      '<input id="careNew" type="text" placeholder="예: 눈높이 거치대" autocomplete="off" />' +
      '<button class="iv-addtag" type="button" data-care-add>추가</button>' +
      '</div>';
  }

  function histHtml(it) {
    const logs = (it.log || []).slice().sort((a, b) => (a.date + (a.id || '')) < (b.date + (b.id || '')) ? 1 : -1);
    return '<div class="iv-sh"><span>관리 · 변화 기록</span><em>전체 ' + logs.length + '건</em></div>' +
      '<div class="iv-hist">' + (logs.length ? logs.map(l => {
        const st = l.status ? HL.issueStage(l.status) : null;
        return '<div class="iv-hrow">' +
          '<span class="hd">' + (l.date ? HL.md(l.date) : '') + '</span>' +
          '<div><p class="ht">' + esc(l.text || '기록') + '</p>' +
          (st ? '<p class="hc">상태 <b>' + st.label + '</b>' + (l.note ? ' · ' + esc(l.note) : '') + '</p>'
            : (l.note ? '<p class="hc">' + esc(l.note) + '</p>' : '')) + '</div></div>';
      }).join('') : '<p class="iv-hempty">아직 기록이 없어요 · 아래 ＋ 오늘 변화 기록으로 남겨 보세요</p>') +
      '</div>';
  }

  function paintIssue(it) {
    const st = stageOf(it);
    $('#issueArea').innerHTML = esc(it.area || '') + ' · <b style="color:#57545F">' + st.label + '</b>';
    $('#issueTitle').textContent = it.name;
    const last = HL.issueLast(it);
    $('#issueMeta').textContent = (it.start ? HL.md(it.start) + ' 시작 · ' + dayCount(it) + '일째' : '') +
      (last ? ' · 최근 체크 ' + HL.md(last) : '');
    $('#issueBody').innerHTML =
      '<div class="iv-sec" style="margin-top:6px">' + stageBarHtml(it) + capHtml(it) + '</div>' +
      '<div class="iv-sec">' + careHtml(it) + '</div>' +
      '<div class="iv-sec">' + histHtml(it) + '</div>';
    window.__issueOpen = it.id;
  }

  HL.openIssue = function (id, opts) {
    const it = HL.issueById(id);
    if (!it) return;
    careEdit = !!(opts && opts.care);
    paintIssue(it);
    HL.openSheet('issueSheet');
    /* 관리법이 없어 ‘관리법 적기’를 누른 경우 바로 입력칸에 포커스 */
    if (careEdit) { const input = $('#careNew'); if (input) input.focus(); }
  };

  function saveIssue(it) {
    const list = HL.issues();
    const i = list.map(x => x.id).indexOf(it.id);
    if (i === -1) list.push(it); else list[i] = it;
    HL.state.issues = list;
    HL.save(true);
  }

  function setStatus(it, key, silent) {
    if (it.status === key) { if (!silent) HL.toast('이미 ' + HL.issueStage(key).label + ' 상태예요'); return false; }
    const from = HL.issueStage(it.status).label;
    it.status = key;
    it.log = it.log || [];
    it.log.push({ id: HL.uid('il'), date: HL.today(), text: from + ' → ' + HL.issueStage(key).label, status: key });
    saveIssue(it);
    return true;
  }

  HL.cycleIssueStatus = function (id) {
    const it = HL.issueById(id);
    if (!it) return;
    const keys = HL.ISSUE_STAGES.map(s => s.key);
    const next = keys[(keys.indexOf(it.status) + 1) % keys.length];
    setStatus(it, next);
    paintIssue(it);
    HL.renderIssues();
    HL.toast('상태를 ' + toRo(next) + ' 바꿨어요');
  };

  /* ---------- 등록 · 수정 시트 ---------- */
  let formDraft = null;
  let formAreaCustom = false;

  function paintForm() {
    const d = formDraft;
    const title = d.id ? '불편 고치기' : '불편 등록';
    $('#issueFormTitle').textContent = title;
    $('#issueFormDel').hidden = !d.id;
    const areas = HL.ISSUE_AREAS.map(a => a.name);
    const isCustomArea = areas.indexOf(d.area) === -1;
    const idx = HL.ISSUE_STAGES.map(s => s.key).indexOf(d.status);
    $('#issueFormBody').innerHTML =
      '<div class="field"><label class="fcol"><span class="flabel">이름</span>' +
      '<input id="ivName" type="text" placeholder="예: 후비루 · 뒷목 뻐근함" autocomplete="off" value="' + esc(d.name || '') + '" /></label></div>' +
      '<div class="field"><label class="flabel">부위</label>' +
      '<div class="iv-areapick" id="ivAreaPick">' +
      areas.map(a => '<button type="button" data-area="' + esc(a) + '" class="' + (!isCustomArea && d.area === a ? 'is-on' : '') + '">' + esc(a) + '</button>').join('') +
      '<button type="button" data-area="__custom" class="' + (isCustomArea ? 'is-on' : '') + '">직접 입력</button>' +
      '</div>' +
      '<div id="ivAreaCustomWrap"' + (isCustomArea ? '' : ' hidden') + ' style="margin-top:7px">' +
      '<input id="ivAreaCustom" type="text" placeholder="예: 소화 · 배" autocomplete="off" value="' + (isCustomArea ? esc(d.area) : '') + '" style="width:100%;border:1px solid var(--line);background:var(--paper);border-radius:11px;padding:10px 11px;font-size:13px;color:var(--ink);outline:none" />' +
      '</div></div>' +
      '<div class="field"><label class="fcol"><span class="flabel">시작일</span><input id="ivStart" type="date" value="' + esc(d.start || HL.today()) + '" /></label></div>' +
      '<div class="field"><label class="flabel">상태</label>' +
      '<div class="iv-step" id="ivStatusPick">' +
      HL.ISSUE_STAGES.map((s, i) => '<button type="button" data-s="' + s.key + '" class="' + (i === idx ? ' is-on' : '') + '">' + s.label + '</button>').join('') +
      '</div></div>' +
      '<p class="set-note">상태는 주의 → 관리 중 → 호전 중 → 완화됨 순서로 바뀌어요. 지금 관리법과 날짜별 변화는 등록한 뒤 상세 화면에서 남길 수 있어요.</p>';
  }

  HL.openIssueForm = function (id) {
    formAreaCustom = false;
    if (id) {
      const it = HL.issueById(id);
      if (!it) return;
      formDraft = { id: it.id, name: it.name, area: it.area || HL.ISSUE_AREAS[0].name, start: it.start || HL.today(), status: it.status };
    } else {
      formDraft = { id: '', name: '', area: HL.ISSUE_AREAS[0].name, start: HL.today(), status: 'manage' };
    }
    paintForm();
    HL.openSheet('issueFormSheet');
  };

  function formSave() {
    const d = formDraft;
    if (!d) return;
    const name = ($('#ivName').value || '').trim();
    const custom = $('#ivAreaCustom');
    const customOn = !$('#ivAreaCustomWrap').hidden;
    const area = customOn ? (custom.value || '').trim() : d.area;
    if (!name) { HL.toast('이름을 적어 주세요'); $('#ivName').focus(); return; }
    if (!area) { HL.toast('부위를 골라 주세요'); return; }
    const start = $('#ivStart').value || HL.today();
    const status = d.status;
    if (d.id) {
      const it = HL.issueById(d.id);
      if (!it) return;
      const changedStatus = it.status !== status;
      it.name = name;
      it.area = area;
      it.start = start;
      it.log = it.log || [];
      if (changedStatus) {
        it.log.push({ id: HL.uid('il'), date: HL.today(), text: HL.issueStage(it.status).label + ' → ' + HL.issueStage(status).label, status: status });
        it.status = status;
      }
      saveIssue(it);
      HL.closeSheets();
      HL.renderIssues();
      HL.toast('과제를 고쳤어요');
      return;
    }
    const it = {
      id: HL.uid('is'), name: name, area: area, status: status, start: start,
      care: [], log: [{ id: HL.uid('il'), date: start, text: '과제 등록', status: status }]
    };
    saveIssue(it);
    HL.closeSheets();
    HL.renderIssues();
    HL.toast('‘' + name + '’ 과제를 등록했어요');
  }

  function formDelete() {
    const d = formDraft;
    if (!d || !d.id) return;
    const list = HL.issues();
    const i = list.map(x => x.id).indexOf(d.id);
    if (i === -1) return;
    const gone = list[i];
    const at = i;
    list.splice(i, 1);
    HL.save(true);
    HL.closeSheets();
    HL.renderIssues();
    HL.toast('‘' + gone.name + '’ 과제를 지웠어요', {
      label: '되돌리기', fn: () => {
        const cur = HL.issues().slice();
        cur.splice(at, 0, gone);
        HL.state.issues = cur;
        HL.save(true);
        HL.renderIssues();
        HL.toast('되돌렸어요');
      }
    });
  }

  /* ---------- 오늘 변화 기록 시트 ---------- */
  let logTarget = '';

  function paintLog() {
    const it = HL.issueById(logTarget);
    if (!it) return;
    logStatus = logStatus || it.status;
    const idx = HL.ISSUE_STAGES.map(s => s.key).indexOf(logStatus);
    $('#issueLogMeta').textContent = it.name + ' · 지금 ' + stageOf(it).label;
    $('#issueLogBody').innerHTML =
      '<div class="field"><label class="fcol"><span class="flabel">날짜</span><input id="ivLogDate" type="date" value="' + HL.today() + '" /></label></div>' +
      '<div class="field"><label class="flabel">상태</label>' +
      '<div class="iv-step" id="ivLogStatusPick">' +
      HL.ISSUE_STAGES.map((s, i) => '<button type="button" data-s="' + s.key + '" class="' + (i === idx ? ' is-on' : '') + '">' + s.label + '</button>').join('') +
      '</div></div>' +
      '<div class="field" style="margin-top:14px"><label class="fcol"><span class="flabel">오늘 어떻게 달라졌나요</span>' +
      '<textarea id="ivLogText" rows="3" placeholder="예: 거치대 쓰고 아침 뻐근함이 줄었어요"></textarea></label></div>' +
      '<p class="set-note">상태를 바꾸면 그 변화도 함께 남아요.</p>';
  }

  HL.openIssueLog = function (id) {
    logTarget = id;
    logStatus = '';
    paintLog();
    HL.openSheet('issueLogSheet');
  };

  function saveLog() {
    const it = HL.issueById(logTarget);
    if (!it) return;
    const date = $('#ivLogDate').value || HL.today();
    const text = ($('#ivLogText').value || '').trim();
    const from = it.status;
    const to = logStatus || it.status;
    if (!text && from === to) { HL.toast('변화 내용을 적거나 상태를 바꿔 주세요'); return; }
    it.log = it.log || [];
    const note = from !== to ? HL.issueStage(from).label + ' → ' + HL.issueStage(to).label : '';
    it.log.push({
      id: HL.uid('il'), date: date,
      text: text || toRo(to) + ' 바꿈',
      status: to, note: note
    });
    it.status = to;
    if (it.care && !it.care.length) it.care = [];
    saveIssue(it);
    HL.closeSheets();
    HL.renderIssues();
    HL.toast(HL.md(date) + ' 변화를 남겼어요');
  }

  /* ---------- 추가 동작 ---------- */
  HL.addIssuePreset = function (name) {
    const p = HL.ISSUE_PRESETS.filter(x => x.name === name)[0];
    if (!p) return;
    if (HL.issues().some(it => it.name === p.name)) { HL.toast('이미 등록한 과제예요'); return; }
    const it = {
      id: HL.uid('is'), name: p.name, area: p.area, status: 'manage', start: HL.today(),
      care: [], log: [{ id: HL.uid('il'), date: HL.today(), text: '과제 등록', status: 'manage' }]
    };
    saveIssue(it);
    HL.renderIssues();
    HL.toast('‘' + p.name + '’ 과제를 등록했어요');
  };

  /* ---------- 이벤트 ---------- */
  function bind() {
    const box = $('#issueList');
    if (box) box.addEventListener('click', ev => {
      const preset = ev.target.closest('[data-issue-preset]');
      if (preset) { HL.addIssuePreset(preset.getAttribute('data-issue-preset')); return; }
      if (ev.target.closest('[data-issue-add]')) { HL.openIssueForm(); return; }
      const row = ev.target.closest('[data-issue]');
      if (row) HL.openIssue(row.getAttribute('data-issue'), { care: !!ev.target.closest('[data-care-cta]') });
    });

    const body = $('#issueBody');
    if (body) body.addEventListener('click', ev => {
      const st = ev.target.closest('[data-stage]');
      if (st) {
        const it = HL.issueById(window.__issueOpen);
        if (!it) return;
        if (setStatus(it, st.getAttribute('data-stage'))) {
          paintIssue(it);
          HL.renderIssues();
          HL.toast('상태를 ' + toRo(it.status) + ' 기록했어요');
        }
        return;
      }
      if (ev.target.closest('[data-care-edit]')) { careEdit = true; paintIssue(HL.issueById(window.__issueOpen)); return; }
      if (ev.target.closest('[data-care-done]')) { careEdit = false; paintIssue(HL.issueById(window.__issueOpen)); return; }
      const del = ev.target.closest('[data-care-del]');
      if (del) {
        const it = HL.issueById(window.__issueOpen);
        if (!it) return;
        it.care.splice(+del.getAttribute('data-care-del'), 1);
        saveIssue(it);
        paintIssue(it);
        HL.renderIssues();
        return;
      }
      if (ev.target.closest('[data-care-add]')) {
        const it = HL.issueById(window.__issueOpen);
        const input = $('#careNew');
        const v = input ? (input.value || '').trim() : '';
        if (!it || !v) { if (input) input.focus(); return; }
        it.care = it.care || [];
        if (it.care.indexOf(v) === -1) it.care.push(v);
        saveIssue(it);
        paintIssue(it);
        HL.renderIssues();
        const again = $('#careNew');
        if (again) again.focus();
        return;
      }
    });
    if (body) body.addEventListener('keydown', ev => {
      if (ev.key !== 'Enter') return;
      if (ev.target && ev.target.id === 'careNew') {
        ev.preventDefault();
        const b = $('#issueBody [data-care-add]');
        if (b) b.click();
      }
    });

    const logBtn = $('#issueLogBtn');
    if (logBtn) logBtn.addEventListener('click', () => HL.openIssueLog(window.__issueOpen));
    const stBtn = $('#issueStatusBtn');
    if (stBtn) stBtn.addEventListener('click', () => HL.cycleIssueStatus(window.__issueOpen));
    const editBtn = $('#issueEditBtn');
    if (editBtn) editBtn.addEventListener('click', () => { if (window.__issueOpen) HL.openIssueForm(window.__issueOpen); });

    const formBody = $('#issueFormBody');
    if (formBody) formBody.addEventListener('click', ev => {
      const a = ev.target.closest('[data-area]');
      if (a) {
        const v = a.getAttribute('data-area');
        if (v === '__custom') {
          formAreaCustom = true;
          $('#ivAreaCustomWrap').hidden = false;
          const inp = $('#ivAreaCustom');
          if (inp) inp.focus();
        } else {
          formAreaCustom = false;
          formDraft.area = v;
          $('#ivAreaCustomWrap').hidden = true;
        }
        Array.prototype.forEach.call(formBody.querySelectorAll('[data-area]'), b => {
          b.classList.toggle('is-on', b.getAttribute('data-area') === (formAreaCustom ? '__custom' : v));
        });
        return;
      }
      const s = ev.target.closest('[data-s]');
      if (s) {
        formDraft.status = s.getAttribute('data-s');
        Array.prototype.forEach.call(formBody.querySelectorAll('#ivStatusPick [data-s]'), b => {
          b.classList.toggle('is-on', b.getAttribute('data-s') === formDraft.status);
        });
      }
    });

    const logBody = $('#issueLogBody');
    if (logBody) logBody.addEventListener('click', ev => {
      const s = ev.target.closest('[data-s]');
      if (!s) return;
      logStatus = s.getAttribute('data-s');
      Array.prototype.forEach.call(logBody.querySelectorAll('#ivLogStatusPick [data-s]'), b => {
        b.classList.toggle('is-on', b.getAttribute('data-s') === logStatus);
      });
    });

    [['#issueClose'], ['#issueFormClose'], ['#issueLogClose']].forEach(pair => {
      const el = $(pair[0]);
      if (el) el.addEventListener('click', () => HL.closeSheets());
    });
    const sv = $('#issueFormSave');
    if (sv) sv.addEventListener('click', formSave);
    const dl = $('#issueFormDel');
    if (dl) dl.addEventListener('click', formDelete);
    const ls = $('#issueLogSave');
    if (ls) ls.addEventListener('click', saveLog);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();

  /* 검증용 */
  HL.__issues = {
    render: () => HL.renderIssues(),
    add: name => HL.addIssuePreset(name),
    open: id => HL.openIssue(id),
    formSave: () => formSave(),
    saveLog: () => saveLog(),
    paintForm: () => paintForm()
  };
})(window.HL);
