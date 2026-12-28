/* =========================================================
   바디체크 (v42) — 몸 불편 관리 · 내 몸 과제
   (패턴·병원 → 불편 관리 서브탭 / localStorage 저장 · JSON 백업 포함)
   v42 — 우선 관리 상단 고정(pinned) + 관리법 시작일·날짜별 실천 체크
   ========================================================= */
(function (HL) {
  'use strict';
  const $ = HL.$, esc = HL.esc;

  const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13"/></svg>';
  const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

  let careEdit = false;   /* 관리법 태그 편집 중인가 (화면 상태라 저장하지 않음) */
  let logEffect = '';     /* v44 기록 시트에서 고른 좋아짐/나빠짐/비슷함 */
  let histFilter = 'all'; /* v44 상세 타임라인 거르기 (전체/좋아짐/나빠짐/비슷함) */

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

  /* ---------- v42: 우선 관리 · 관리법 실천 체크 ---------- */
  function careList(it) {
    return (it && Array.isArray(it.care) ? it.care : []).filter(c => c && String(c).trim());
  }
  function ensureCareMaps(it) {
    if (!it.careChecks || typeof it.careChecks !== 'object' || Array.isArray(it.careChecks)) it.careChecks = {};
    if (!it.careStart || typeof it.careStart !== 'object' || Array.isArray(it.careStart)) it.careStart = {};
  }
  function careStartOf(it, text) {
    const cs = (it && it.careStart && typeof it.careStart === 'object') ? it.careStart : {};
    const s = cs[text];
    if (typeof s === 'string' && ISO_RE.test(s)) return s;
    return it.start || HL.today();
  }
  function careCheckedOn(it, text, date) {
    const cc = (it && it.careChecks && typeof it.careChecks === 'object') ? it.careChecks : {};
    const m = cc[text];
    return !!(m && m[date]);
  }
  /* 시작일(없으면 it.start, 그것도 없으면 오늘)부터 오늘까지(양끝 포함, 최소 1일) 중 체크된 일수 / 전체 일수 */
  function careCount(it, text) {
    const today = HL.today();
    let start = careStartOf(it, text);
    if (start > today) start = today;
    const total = Math.max(1, HL.diffDays(start, today) + 1);
    const cc = (it && it.careChecks && typeof it.careChecks === 'object') ? it.careChecks : {};
    const m = cc[text] || {};
    let done = 0;
    Object.keys(m).forEach(d => { if (m[d] && d >= start && d <= today) done++; });
    if (done > total) done = total;
    return { start: start, done: done, total: total };
  }
  HL.issueCareCount = careCount;

  function toggleCareCheck(it, text) {
    const today = HL.today();
    ensureCareMaps(it);
    const cur = it.careChecks[text];
    const m = (cur && typeof cur === 'object' && !Array.isArray(cur)) ? cur : (it.careChecks[text] = {});
    if (m[today]) delete m[today]; else m[today] = true;
    if (!Object.keys(m).length) delete it.careChecks[text];
    saveIssue(it);
  }

  /* 단순 ‘과제 등록’·상태 전이가 아닌 실제 점검 기록 */
  function isPlainLog(l) {
    if (!l) return true;
    if (l.effect === 'better' || l.effect === 'worse' || l.effect === 'same') return false;
    const t = String(l.text || '').trim();
    if (!t || t === '과제 등록') return true;
    if (/^.+ → .+$/.test(t)) return true;
    if (/^(주의|관리 중|호전 중|완화됨)(로|으로) 바꿈$/.test(t)) return true;
    return false;
  }
  function latestCheck(it) {
    const logs = (it.log || []).filter(l => l && l.date).slice()
      .sort((a, b) => (a.date + (a.id || '')) < (b.date + (b.id || '')) ? 1 : -1);
    if (!logs.length) return null;
    const real = logs.filter(l => !isPlainLog(l));
    return real[0] || logs[0];
  }

  /* ---------- v44: 좋아짐 / 나빠짐 한 줄 기록 ---------- */
  const EFFECTS = {
    better: { label: '좋아짐', ic: '↑' },
    worse: { label: '나빠짐', ic: '↓' },
    same: { label: '비슷함', ic: '–' }
  };
  function effOf(l) {
    const e = l && l.effect;
    return (e === 'better' || e === 'worse' || e === 'same') ? e : '';
  }
  function effBadge(e) {
    const m = EFFECTS[e];
    if (!m) return '';
    return '<span class="ef-badge ' + e + '"><i aria-hidden="true">' + m.ic + '</i>' + m.label + '</span>';
  }
  function lastRecordHtml(lg) {
    if (!lg) return '<span class="iv-lastk">최근 기록 · 아직 없음</span>';
    const ef = effOf(lg);
    const txt = String(lg.text || '').trim();
    if (!ef) return '<span class="iv-lastk">최근 기록 · ' + HL.md(lg.date) + ' “' + esc(txt) + '”</span>';
    return effBadge(ef) + (txt ? '<span class="iv-lasttxt">' + esc(txt) + '</span>' : '') +
      '<span class="iv-lastdate">· ' + HL.md(lg.date) + '</span>';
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

  function starBtnHtml(it, solid) {
    return '<button class="' + (solid ? 'iv-pinbtn' : 'iv-star') + '" type="button" data-pin="' + esc(it.id) + '" ' +
      'aria-label="' + (solid ? '우선 관리 해제' : '우선 관리로 올리기') + '"' + (solid ? ' aria-pressed="true"' : '') + '>' +
      (solid ? '★' : '☆') + '</button>';
  }

  /* 우선 관리 카드 — 흰 카드 + 민트 테두리 + 인라인 오늘 체크리스트 */
  function focusCardHtml(it) {
    const st = stageOf(it);
    const care = careList(it);
    const today = HL.today();
    const doneToday = care.filter(c => careCheckedOn(it, c, today)).length;
    const bits = [];
    bits.push((it.start ? HL.md(it.start) + ' 시작 · ' : '') + '<b class="iv-dn">D+' + dayCount(it) + '</b>');
    if (care.length) bits.push('오늘 ' + doneToday + '/' + care.length + ' 점검');

    let chk;
    if (care.length) {
      chk = '<div class="iv-chklist">' + care.map(c => {
        const on = careCheckedOn(it, c, today);
        const cc = careCount(it, c);
        return '<button class="iv-chk' + (on ? ' on' : '') + '" type="button" data-chk="' + esc(c) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
          '<span class="iv-box" aria-hidden="true">✓</span>' +
          '<span class="iv-ctxt">' + esc(c) + '</span>' +
          '<span class="iv-cnt">' + cc.done + '/' + cc.total + '일</span>' +
          '</button>';
      }).join('') + '</div>';
    } else {
      chk = '<div class="iv-chklist"><button class="iv-chkadd" type="button" data-care-cta="' + esc(it.id) + '">관리법 적기 <b>＋</b></button></div>';
    }

    const lg = latestCheck(it);
    const lastHtml = lastRecordHtml(lg);

    return '<div class="iv-focus" data-s="' + it.status + '" data-issue="' + esc(it.id) + '">' +
      '<div class="iv-ftop">' +
        '<div class="iv-fnames"><span class="iv-fname">' + esc(it.name) + '</span>' +
        '<span class="iv-badge" data-s="' + it.status + '">' + st.label + '</span></div>' +
        starBtnHtml(it, true) +
      '</div>' +
      '<div class="iv-fmeta">' + bits.join(' · ') + '</div>' +
      chk +
      '<div class="iv-ffoot">' +
        '<div class="iv-last" data-eff="' + (effOf(lg) || 'none') + '">' + lastHtml + '</div>' +
        '<button class="iv-logadd" type="button" data-log-add="' + esc(it.id) + '">＋ 기록</button>' +
      '</div>' +
      '</div>';
  }

  /* 다른 등록 과제 — 컴팩트한 한 줄 행 */
  function compactRowHtml(it) {
    const st = stageOf(it);
    const last = HL.issueLast(it);
    return '<div class="iv-crow" role="button" tabindex="0" data-s="' + it.status + '" data-issue="' + esc(it.id) + '">' +
      '<span class="iv-cdot" aria-hidden="true"></span>' +
      '<span class="iv-name">' + esc(it.name) + '</span>' +
      '<span class="iv-badge" data-s="' + it.status + '">' + st.label + '</span>' +
      '<span class="iv-date">' + (last ? HL.md(last) : '-') + '</span>' +
      starBtnHtml(it, false) +
      '</div>';
  }

  /* 0개 고정 상태 — 기존 부위별 그룹 목록 유지 + 각 행 오른쪽 ☆ */
  function groupHtml(g) {
    return '<section class="iv-group">' +
      '<div class="iv-gh"><span>' + esc(g.name) + '</span><b>' + g.items.length + '</b></div>' +
      '<div class="iv-gcard">' + g.items.map(it => {
        const st = stageOf(it);
        const last = HL.issueLast(it);
        const n = (it.log || []).length;
        const care = careList(it);
        const meta = (last ? HL.md(last) : '-') + (n ? ' · ' + n + '회' : '');
        return '<div class="iv-row" role="button" tabindex="0" data-s="' + it.status + '" data-issue="' + esc(it.id) + '">' +
          '<span class="iv-l1">' +
          '<span class="iv-name">' + esc(it.name) + '</span>' +
          '<span class="iv-badge" data-s="' + it.status + '">' + st.label + '</span>' +
          '<span class="iv-date">' + meta + '</span>' +
          starBtnHtml(it, false) +
          '</span>' +
          (care.length
            ? '<span class="iv-band"><span class="iv-lab">관리법</span><span class="iv-txt">' + esc(care.join(' · ')) + '</span></span>'
            : '<span class="iv-band is-empty" data-care-cta><span class="iv-txt">관리법 적기<b class="iv-plus">＋</b></span></span>') +
          '</div>';
      }).join('') + '</div></section>';
  }

  HL.renderIssues = function () {
    const box = $('#issueList');
    if (!box) return;
    const list = HL.issues();
    if (!list.length) { box.innerHTML = emptyHtml(); return; }

    const pinned = list.filter(it => it.pinned === true);
    const rest = list.filter(it => it.pinned !== true);
    let html = summaryHtml();

    if (pinned.length) {
      html += '<div class="iv-fhead"><span class="iv-ftitle"><i aria-hidden="true">★</i>우선 관리 중</span>' +
        '<span class="iv-pill">' + pinned.length + '개 고정됨</span></div>';
      html += pinned.map(focusCardHtml).join('');
      if (rest.length) {
        html += '<div class="iv-shead"><span>다른 등록 과제</span><em>☆ 눌러 위로 올리기</em></div>' +
          '<div class="iv-ccard">' + rest.map(compactRowHtml).join('') + '</div>';
      }
    } else {
      html += '<div class="iv-guide"><em>☆ 눌러 우선 관리로 올리기</em></div>';
      groupsOf(list).forEach(g => { html += groupHtml(g); });
    }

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

  function detailChkHtml(it, c) {
    const today = HL.today();
    const on = careCheckedOn(it, c, today);
    const cc = careCount(it, c);
    return '<button class="iv-chk' + (on ? ' on' : '') + '" type="button" data-chk="' + esc(c) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
      '<span class="iv-box" aria-hidden="true">✓</span>' +
      '<span class="iv-ctxt">' + esc(c) + '</span>' +
      '<span class="iv-cnt">' + HL.md(cc.start) + ' 시작 · ' + cc.done + '/' + cc.total + '일</span>' +
      '</button>';
  }

  function careHtml(it) {
    const care = careList(it);
    if (!careEdit) {
      return '<div class="iv-sh"><span>지금 관리법</span>' +
        (care.length
          ? '<button class="iv-shlink" type="button" data-care-edit>수정</button>'
          : '<em>추가</em>') + '</div>' +
        (care.length
          ? '<div class="iv-chklist">' + care.map(c => detailChkHtml(it, c)).join('') + '</div>'
          : '<div class="iv-chklist"><button class="iv-chkadd" type="button" data-care-edit>관리법 적기 <b>＋</b></button></div>');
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

  function histLogs(it) {
    return (it.log || []).slice().sort((a, b) => (a.date + (a.id || '')) < (b.date + (b.id || '')) ? 1 : -1);
  }
  function histCounts(logs) {
    const c = { better: 0, worse: 0, same: 0, all: logs.length };
    logs.forEach(l => { const e = effOf(l); if (e) c[e]++; });
    return c;
  }
  function histHtml(it) {
    const logs = histLogs(it);
    const c = histCounts(logs);
    const hasEff = (c.better + c.worse + c.same) > 0;
    if (histFilter !== 'all' && !c[histFilter]) histFilter = 'all';
    const shown = histFilter === 'all' ? logs : logs.filter(l => effOf(l) === histFilter);
    const sum = [];
    if (c.better) sum.push('좋아짐 ' + c.better);
    if (c.worse) sum.push('나빠짐 ' + c.worse);
    if (c.same) sum.push('비슷함 ' + c.same);
    const head = '<div class="iv-sh"><span>관리 · 변화 기록</span><em>' + (sum.length ? sum.join(' · ') : '전체 ' + logs.length + '건') + '</em></div>';
    const chip = (key, ic, label) => '<button class="ef-chip' + (key !== 'all' ? ' ' + key : '') + (histFilter === key ? ' on' : '') + '" type="button" data-ef-filter="' + key + '" aria-pressed="' + (histFilter === key ? 'true' : 'false') + '">' +
      (ic ? '<i aria-hidden="true">' + ic + '</i>' : '') + label + '</button>';
    const chips = hasEff
      ? '<div class="ef-chips" role="group" aria-label="기록 거르기">' + chip('all', '', '전체') + chip('better', '↑', '좋아짐') + chip('worse', '↓', '나빠짐') + (c.same ? chip('same', '–', '비슷함') : '') + '</div>'
      : '';
    const rows = shown.map(l => {
      const ef = effOf(l);
      const st = l.status ? HL.issueStage(l.status) : null;
      const txt = String(l.text || '').trim();
      const meta = st ? '상태 <b>' + st.label + '</b>' + (l.note ? ' · ' + esc(l.note) : '') : (l.note ? esc(l.note) : '');
      return '<div class="iv-hrow ef-row' + (ef ? ' e-' + ef : ' is-plain') + '" data-eff="' + (ef || 'none') + '">' +
        '<span class="hd">' + (l.date ? HL.md(l.date) : '') + '</span>' +
        '<div class="ef-hbody">' +
        (ef
          ? '<div class="ef-hline">' + effBadge(ef) + (txt ? '<span class="ht">' + esc(txt) + '</span>' : '') + '</div>'
          : '<p class="ht">' + esc(txt || '기록') + '</p>') +
        (meta ? '<p class="hc">' + meta + '</p>' : '') +
        '</div></div>';
    }).join('');
    const empty = logs.length ? '이 유형으로 남긴 기록이 없어요' : '아직 기록이 없어요 · 아래 ＋ 기록으로 남겨 보세요';
    return head + chips +
      '<div class="iv-hist ef-hist">' + (rows || '<p class="iv-hempty">' + empty + '</p>') + '</div>';
  }

  function pinBigHtml(it) {
    const on = it.pinned === true;
    return '<div class="iv-pinrow"><button class="iv-pinbig' + (on ? ' on' : '') + '" type="button" data-pin-toggle aria-pressed="' + (on ? 'true' : 'false') + '">' +
      '<span class="iv-pbstar" aria-hidden="true">' + (on ? '★' : '☆') + '</span>' + (on ? '우선 관리 중' : '우선 관리로 올리기') + '</button></div>';
  }

  function paintIssue(it) {
    const st = stageOf(it);
    $('#issueArea').innerHTML = esc(it.area || '') + ' · <b style="color:#57545F">' + st.label + '</b>';
    $('#issueTitle').textContent = it.name;
    const last = HL.issueLast(it);
    $('#issueMeta').textContent = (it.start ? HL.md(it.start) + ' 시작 · ' + dayCount(it) + '일째' : '') +
      (last ? ' · 최근 체크 ' + HL.md(last) : '');
    $('#issueBody').innerHTML =
      pinBigHtml(it) +
      '<div class="iv-sec" style="margin-top:12px">' + stageBarHtml(it) + capHtml(it) + '</div>' +
      '<div class="iv-sec">' + careHtml(it) + '</div>' +
      '<div class="iv-sec">' + histHtml(it) + '</div>';
    window.__issueOpen = it.id;
  }

  HL.openIssue = function (id, opts) {
    const it = HL.issueById(id);
    if (!it) return;
    careEdit = !!(opts && opts.care);
    histFilter = 'all';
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

  HL.toggleIssuePin = function (id) {
    const it = HL.issueById(id);
    if (!it) return null;
    it.pinned = it.pinned !== true;
    saveIssue(it);
    HL.renderIssues();
    const sheet = $('#issueSheet');
    if (window.__issueOpen === id && sheet && !sheet.hidden) paintIssue(it);
    HL.toast(it.pinned ? '‘' + it.name + '’ 우선 관리로 올렸어요' : '‘' + it.name + '’ 우선 관리에서 뺐어요');
    return it.pinned;
  };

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
      care: [], pinned: false, careChecks: {}, careStart: {},
      log: [{ id: HL.uid('il'), date: start, text: '과제 등록', status: status }]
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

  /* ---------- v44: 초단순 기록 시트 (좋아짐/나빠짐 + 한 줄 메모 + 날짜) ---------- */
  let logTarget = '';

  function paintLog() {
    const it = HL.issueById(logTarget);
    if (!it) return;
    $('#issueLogMeta').textContent = it.name + ' · 지금 ' + stageOf(it).label;
    const big = key => {
      const m = EFFECTS[key];
      const on = logEffect === key;
      return '<button class="ef-pick ' + key + (on ? ' on' : '') + '" type="button" data-effect="' + key + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span class="ef-ic" aria-hidden="true">' + m.ic + '</span>' + m.label + '</button>';
    };
    const sameOn = logEffect === 'same';
    $('#issueLogBody').innerHTML =
      '<div class="ef-picks" role="group" aria-label="어떻게 달라졌어요?">' + big('better') + big('worse') + '</div>' +
      '<div class="ef-samerow"><button class="ef-same' + (sameOn ? ' on' : '') + '" type="button" data-effect="same" aria-pressed="' + (sameOn ? 'true' : 'false') + '"><i aria-hidden="true">–</i>비슷함</button></div>' +
      '<div class="field ef-notefield"><label class="fcol"><span class="flabel">한 줄 메모</span>' +
      '<textarea id="ivLogText" rows="2" placeholder="예: 한약 먹었더니 좀 나아진 것 같아요"></textarea></label></div>' +
      '<div class="field"><label class="fcol"><span class="flabel">날짜</span><input id="ivLogDate" type="date" value="' + HL.today() + '" /></label></div>';
  }

  HL.openIssueLog = function (id) {
    logTarget = id;
    logEffect = '';
    paintLog();
    HL.openSheet('issueLogSheet');
  };

  function saveLog() {
    const it = HL.issueById(logTarget);
    if (!it) return;
    const date = $('#ivLogDate').value || HL.today();
    const text = ($('#ivLogText').value || '').trim();
    const eff = logEffect;
    if (!text && !eff) { HL.toast('좋아짐·나빠짐을 고르거나 메모를 적어 주세요'); return; }
    it.log = it.log || [];
    const rec = { id: HL.uid('il'), date: date, text: text, effect: eff || null };
    it.log.push(rec);
    saveIssue(it);
    HL.closeSheets();
    HL.renderIssues();
    HL.toast(HL.md(date) + (eff ? ' · ' + EFFECTS[eff].label + ' 기록을 남겼어요' : ' 기록을 남겼어요'));
  }

  /* ---------- 추가 동작 ---------- */
  HL.addIssuePreset = function (name) {
    const p = HL.ISSUE_PRESETS.filter(x => x.name === name)[0];
    if (!p) return;
    if (HL.issues().some(it => it.name === p.name)) { HL.toast('이미 등록한 과제예요'); return; }
    const it = {
      id: HL.uid('is'), name: p.name, area: p.area, status: 'manage', start: HL.today(),
      care: [], pinned: false, careChecks: {}, careStart: {},
      log: [{ id: HL.uid('il'), date: HL.today(), text: '과제 등록', status: 'manage' }]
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
      const pin = ev.target.closest('[data-pin]');
      if (pin) { ev.stopPropagation(); HL.toggleIssuePin(pin.getAttribute('data-pin')); return; }
      const chk = ev.target.closest('[data-chk]');
      if (chk) {
        const host = chk.closest('[data-issue]');
        const it = host ? HL.issueById(host.getAttribute('data-issue')) : null;
        if (!it) return;
        toggleCareCheck(it, chk.getAttribute('data-chk'));
        HL.renderIssues();
        return;
      }
      const logAdd = ev.target.closest('[data-log-add]');
      if (logAdd) { ev.stopPropagation(); HL.openIssueLog(logAdd.getAttribute('data-log-add')); return; }
      const row = ev.target.closest('[data-issue]');
      if (row) HL.openIssue(row.getAttribute('data-issue'), { care: !!ev.target.closest('[data-care-cta]') });
    });
    if (box) box.addEventListener('keydown', ev => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const t = ev.target;
      if (t && t.matches && t.matches('.iv-row, .iv-crow')) { ev.preventDefault(); t.click(); }
    });

    const body = $('#issueBody');
    if (body) body.addEventListener('click', ev => {
      if (ev.target.closest('[data-pin-toggle]')) {
        HL.toggleIssuePin(window.__issueOpen);
        return;
      }
      const chk = ev.target.closest('[data-chk]');
      if (chk) {
        const it = HL.issueById(window.__issueOpen);
        if (!it) return;
        toggleCareCheck(it, chk.getAttribute('data-chk'));
        paintIssue(it);
        HL.renderIssues();
        return;
      }
      const fchip = ev.target.closest('[data-ef-filter]');
      if (fchip) {
        histFilter = fchip.getAttribute('data-ef-filter');
        const it = HL.issueById(window.__issueOpen);
        if (it) paintIssue(it);
        return;
      }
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
      if (ev.target.closest('[data-care-edit]')) {
        careEdit = true;
        paintIssue(HL.issueById(window.__issueOpen));
        const input = $('#careNew');
        if (input) input.focus();
        return;
      }
      if (ev.target.closest('[data-care-done]')) { careEdit = false; paintIssue(HL.issueById(window.__issueOpen)); return; }
      const del = ev.target.closest('[data-care-del]');
      if (del) {
        const it = HL.issueById(window.__issueOpen);
        if (!it) return;
        const idx = +del.getAttribute('data-care-del');
        const txt = (it.care || [])[idx];
        it.care.splice(idx, 1);
        ensureCareMaps(it);
        if (txt != null) { delete it.careChecks[txt]; delete it.careStart[txt]; }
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
        ensureCareMaps(it);
        if (it.care.indexOf(v) === -1) {
          it.care.push(v);
          if (!it.careStart[v]) it.careStart[v] = HL.today();
        }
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
      const ep = ev.target.closest('[data-effect]');
      if (!ep) return;
      const k = ep.getAttribute('data-effect');
      logEffect = (logEffect === k) ? '' : k;   /* 한 번 더 누르면 선택 해제 */
      Array.prototype.forEach.call(logBody.querySelectorAll('[data-effect]'), b => {
        const on = b.getAttribute('data-effect') === logEffect;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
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
    paintForm: () => paintForm(),
    careCount: (it, text) => careCount(it, text),
    togglePin: id => HL.toggleIssuePin(id)
  };
})(window.HL);
