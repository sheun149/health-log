/* =========================================================
   바디체크 (v8) — 이벤트 · 시작
   ========================================================= */
(function (HL) {
  'use strict';
  const $ = HL.$, esc = HL.esc;

  window.__errors = window.__errors || [];
  window.addEventListener('error', e => window.__errors.push(String(e.message || e)));
  window.addEventListener('unhandledrejection', e => window.__errors.push('promise: ' + (e.reason && e.reason.message || e.reason)));

  /* v26 — 한 줄 기록 위 빠른 입력 칩은 HL.quickPresets()가 그때그때 만든다.
     앞에는 내가 자주 쓰는 여섯 가지(순환운동 · 뱃살운동 · 엉덩이운동 · 콧물 · 코막힘 · 허리 통증),
     그다음 많이 기록한 이름, 마지막에 대표 예시 하나. */
  function paintPresets() {
    const list = HL.quickPresets ? HL.quickPresets() : [];
    const row = $('#presets');
    if (!row) return;
    row.innerHTML = list.map(p => '<button class="preset" type="button" data-text="' + esc(p.t) + '">' + esc(p.l) + '</button>').join('');
  }
  HL.paintPresets = paintPresets;

  HL.setView = function (v) {
    const seg = $('#seg');
    seg.setAttribute('data-view', v);
    HL.$$('.seg-btn').forEach(b => {
      const on = b.getAttribute('data-view') === v;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('#view-calendar').hidden = v !== 'calendar';
    $('#view-patterns').hidden = v !== 'patterns';
    const ck = $('#view-checkup');
    if (ck) ck.hidden = v !== 'checkup';
    if (v === 'patterns') HL.renderPatterns();
    if (v === 'checkup') HL.renderCheckupView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* v36 — 병원·검진 탭 안 서브탭: 진료 이력(hosp) · 건강검진(checkup) */
  HL.CK_TABS = ['hosp', 'checkup'];
  HL.renderCheckupView = function () {
    const tab = HL.CK_TABS.indexOf(HL.state.ckTab) === -1 ? 'hosp' : HL.state.ckTab;
    HL.$$('#hospTabs .subtab').forEach(b => {
      const on = b.getAttribute('data-ctab') === tab;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const hp = $('#hospitalPane'), cp = $('#checkupPane');
    if (hp) hp.hidden = tab !== 'hosp';
    if (cp) cp.hidden = tab !== 'checkup';
    if (tab === 'hosp' && HL.renderHospital) HL.renderHospital();
    if (tab === 'checkup' && HL.renderCheckup) HL.renderCheckup();
  };
  HL.setCkTab = function (tab) {
    if (HL.CK_TABS.indexOf(tab) === -1) tab = 'hosp';
    HL.state.ckTab = tab;
    HL.save();
    HL.renderCheckupView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* ---------------- 첫 방문 ---------------- */
  /* 생리·영양제 체크·검진·사진처럼 entries 밖에 있는 기록까지 전부 확인한다.
     (예전에는 entries만 봐서, 생리 기록만 있으면 '처음 오셨네요' 카드가 계속 떴다) */
  function hasAnyRecord() {
    return HL.stateHasRecords ? HL.stateHasRecords(HL.state) : !!(HL.state.entries && HL.state.entries.length);
  }

  function maybeWelcome() {
    if (localStorage.getItem('healthlog:welcomed')) return;
    /* 어떤 기록이든 하나라도 있으면 첫 방문 카드를 띄우지 않고 '본 적 있음'으로만 표시 */
    if (hasAnyRecord()) { localStorage.setItem('healthlog:welcomed', '1'); return; }
    const view = $('#view-calendar');
    const div = document.createElement('section');
    div.className = 'card welcome';
    div.id = 'welcomeCard';
    div.innerHTML =
      '<div class="wc-emoji">🩺</div>' +
      '<h2>처음 오셨네요</h2>' +
      '<p>혈압 · 증상 · 영양제 · 생리 주기를 한 곳에 모아<br />언제 심해지는지 같이 봐요.</p>' +
      '<div class="wc-btns">' +
      '<button class="btn dark" type="button" data-welcome="sample">샘플로 둘러보기</button>' +
      '<button class="btn" type="button" data-welcome="empty">빈 상태로 시작</button>' +
      '</div>' +
      '<small>샘플은 언제든 설정에서 비울 수 있어요.</small>';
    view.insertBefore(div, view.firstChild);
    div.addEventListener('click', ev => {
      const b = ev.target.closest('[data-welcome]');
      if (!b) return;
      const kind = b.getAttribute('data-welcome');
      localStorage.setItem('healthlog:welcomed', '1');
      if (kind === 'sample') {
        /* 카드는 기록이 없을 때만 뜨지만, 혹시라도 기록이 있으면 절대 덮어쓰지 않는다 */
        if (hasAnyRecord()) {
          div.remove();
          HL.toast('이미 남긴 기록이 있어요 · 샘플은 채우지 않았어요');
          return;
        }
        HL.loadSample(true);
        HL.state.month = HL.today().slice(0, 7);
        HL.state.selected = HL.today();
        HL.renderAll();
        HL.toast('샘플 기록을 채웠어요 · 눌러 보면서 둘러보세요');
      } else {
        /* '빈 상태로 시작' — 카드만 닫는다. 기록은 절대 건드리지 않는다.
           (예전에는 loadSample→clearSample이 돌아 저장된 기록을 통째로 지웠다) */
        div.remove();
        HL.toast('준비됐어요 · 아래 한 줄 입력으로 첫 기록을 남겨 보세요');
        return;
      }
      div.remove();
    });
  }

  /* ---------------- 커다란 버튼들 ---------------- */
  function bind() {
    HL.$$('.seg-btn').forEach(b => b.addEventListener('click', () => HL.setView(b.getAttribute('data-view'))));

    $('#prevMonth').addEventListener('click', () => HL.shiftMonth(-1));
    $('#nextMonth').addEventListener('click', () => HL.shiftMonth(1));

    /* v14 — 카테고리 필터 · 전체 보기 */
    $('#calChips').addEventListener('click', ev => {
      const b = ev.target.closest('[data-cf]');
      if (b) HL.toggleCalFilter(b.getAttribute('data-cf'));
    });
    $('#calExpandBtn').addEventListener('click', () => HL.toggleCalExpand());
    $('#msum').addEventListener('click', ev => {
      if (ev.target.closest('[data-clear-filter]')) HL.clearCalFilter();
    });

    /* v36 — 분석 서브탭 (모아보기 · 패턴 찾기 · 불편 관리) */
    $('#patTabs').addEventListener('click', ev => {
      const b = ev.target.closest('[data-ptab]');
      if (b) HL.setPatTab(b.getAttribute('data-ptab'));
    });
    /* v36 — 병원·검진 서브탭 (진료 이력 · 건강검진) */
    const hospTabs = $('#hospTabs');
    if (hospTabs) hospTabs.addEventListener('click', ev => {
      const b = ev.target.closest('[data-ctab]');
      if (b) HL.setCkTab(b.getAttribute('data-ctab'));
    });

    $('#grid').addEventListener('click', ev => {
      const cell = ev.target.closest('.day');
      if (!cell) return;
      const k = cell.getAttribute('data-key');
      HL.selectDate(k);
    });

    /* v21 — 하루 카드 한 줄(영양제 버튼·스펙 · 생리 칩 · 기록 칩) 한 곳에서 받는다 */
    $('#dayRows').addEventListener('click', ev => {
      /* v39 — 줄 앞쪽 카테고리 이름(라벨)을 누르면 그 카테고리의 기록 몰아보기로 이동.
         오른쪽 값·+ 버튼과는 형제 요소라 영역이 겹치지 않는다(먼저 잡고 끊는다). */
      const jump = ev.target.closest('[data-jump]');
      if (jump) { ev.stopPropagation(); if (HL.openCat) HL.openCat(jump.getAttribute('data-jump')); return; }
      /* v39 — 기록 없는 줄의 `기록 없음`을 누르면 오른쪽 + 와 같이 그 줄 입력 패널을 연다 */
      const iadd2 = ev.target.closest('[data-iadd]');
      if (iadd2) { ev.stopPropagation(); HL.inlineToggle(iadd2.getAttribute('data-iadd')); return; }
      /* v35 — 인라인 패널 열기/닫기 · 정도·식사 태그 선택 · 방문 이유·설침 토글 · 빠른 칩 · 저장 */
      const inlineBtn = ev.target.closest('[data-inline]');
      if (inlineBtn) { ev.stopPropagation(); HL.inlineToggle(inlineBtn.getAttribute('data-inline')); return; }
      const sint = ev.target.closest('[data-sint]');
      if (sint) { ev.stopPropagation(); HL.inlineSetIntensity(sint.getAttribute('data-sint')); return; }
      /* v38 — 인라인 수면 패널: 밤잠/낮잠 전환 · 낮잠 시간 빠른 기록 */
      const skind = ev.target.closest('[data-sleepkind]');
      if (skind) { ev.stopPropagation(); HL.inlineSetSleepKind(skind.getAttribute('data-sleepkind')); return; }
      const napq = ev.target.closest('[data-napquick]');
      if (napq) { ev.stopPropagation(); HL.inlineNapQuick(napq.getAttribute('data-napquick')); return; }
      const ftag = ev.target.closest('[data-foodtag]');
      if (ftag) { ev.stopPropagation(); HL.inlineSetFoodTag(ftag.getAttribute('data-foodtag')); return; }
      const r2 = ev.target.closest('[data-r2]');
      if (r2) { ev.stopPropagation(); const on = r2.classList.toggle('on'); r2.setAttribute('aria-pressed', on ? 'true' : 'false'); return; }
      const sulT = ev.target.closest('[data-toggle="sleep-sul"]');
      if (sulT) { ev.stopPropagation(); const on = sulT.classList.toggle('on'); sulT.setAttribute('aria-pressed', on ? 'true' : 'false'); return; }
      const quick = ev.target.closest('[data-quick]');
      if (quick) { ev.stopPropagation(); HL.inlineQuick(quick.getAttribute('data-quick'), quick.getAttribute('data-name')); return; }
      /* v40 — 약 줄 빠른 칩(소청룡탕·쌍화탕 …): 탭하면 바로 cat 'med'로 기록 */
      const drugq = ev.target.closest('[data-drugquick]');
      if (drugq) { ev.stopPropagation(); HL.inlineQuick('drug', drugq.getAttribute('data-name')); return; }
      const act = ev.target.closest('[data-act]');
      if (act) { ev.stopPropagation(); HL.inlineAct(act.getAttribute('data-act')); return; }
      const per = ev.target.closest('[data-per]');
      if (per) { ev.stopPropagation(); HL.periodRemove(HL.state.selected, per.getAttribute('data-per')); return; }
      if (ev.target.closest('[data-open-suppspec]')) { HL.openSuppPage(); return; }
      if (ev.target.closest('[data-open-supp]')) { HL.openSettings('supp'); return; }
      if (ev.target.closest('[data-supp-all]')) { HL.toggleSuppAll(HL.state.selected); return; }
      const item = ev.target.closest('[data-supp]');
      if (item) { HL.toggleSuppItem(HL.state.selected, item.getAttribute('data-supp')); return; }
      const del = ev.target.closest('[data-del]');
      if (del) { ev.stopPropagation(); HL.removeEntry(del.getAttribute('data-del')); return; }
      /* v28 — 하루 카드 컨디션 5단계 칩: 원탭으로 선택·변경 */
      const cond = ev.target.closest('[data-cond]');
      if (cond) { ev.stopPropagation(); HL.setDayCondition(HL.state.selected, cond.getAttribute('data-cond')); return; }
      const row = ev.target.closest('[data-id]');
      if (row) HL.openEntry({ id: row.getAttribute('data-id') });
    });
    $('#dayRows').addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && ev.target && ev.target.matches && ev.target.matches('.ipanel input')) {
        const panel = ev.target.closest('.ipanel');
        const actBtn = panel && panel.querySelector('[data-act]');
        if (actBtn) { ev.preventDefault(); actBtn.click(); }
        return;
      }
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const chip = ev.target.closest('.ochip[data-id]');
      if (!chip) return;
      ev.preventDefault();
      HL.openEntry({ id: chip.getAttribute('data-id') });
    });

    $('#dayAdd').addEventListener('click', () => HL.openEntry({ date: HL.state.selected }));
    $('#plusBtn').addEventListener('click', () => HL.openEntry({ date: HL.state.selected }));

    $('#cycleStrip').addEventListener('click', ev => {
      if (ev.target.closest('[data-open-cycle]')) HL.openSettings('cycle');
    });

    $('#browseCard').addEventListener('click', ev => {
      const b = ev.target.closest('[data-item]');
      if (!b) return;
      HL.openItem(b.getAttribute('data-item'), b.getAttribute('data-cat'), b.getAttribute('data-key'));
    });
    $('#itemDetail').addEventListener('click', ev => {
      if (ev.target.closest('[data-detail-back]')) { HL.closeItem(); return; }
      const f = ev.target.closest('[data-file]');
      if (f) { HL.openFile(f.getAttribute('data-file')); return; }
      const row = ev.target.closest('[data-entry-id]');
      if (row) HL.openEntry({ id: row.getAttribute('data-entry-id') });
    });

    /* v18 — 병원 이력을 누르면 방문 상세(처방·메모·그날 컨디션) 시트 */
    $('#hospitalCard').addEventListener('click', ev => {
      const hit = ev.target.closest('[data-hosp-id]');
      if (hit) HL.openHosp(hit.getAttribute('data-hosp-id'));
    });
    $('#hospitalCard').addEventListener('input', ev => {
      if (ev.target && ev.target.id === 'hospQ') {
        HL.state.hq = ev.target.value;
        HL.hospListOnly();
      }
    });

    paintPresets();
    $('#presets').addEventListener('click', ev => {
      const b = ev.target.closest('.preset');
      if (!b) return;
      const text = b.getAttribute('data-text');
      const input = $('#lineInput');
      input.value = text;
      HL.submitLine(text);
      input.value = '';
      paintPresets();
    });

    $('#composerForm').addEventListener('submit', ev => {
      ev.preventDefault();
      const input = $('#lineInput');
      const t = input.value.trim();
      if (!t) { input.focus(); return; }
      /* v23 — submitLine 안에서 열려 있던 음성 세션을 먼저 끊으므로, 뒤늦은 onresult가
         비운 입력칸을 다시 채우지 않는다. 못 알아본 문장은 지우지 않고 남겨 고칠 수 있게. */
      if (HL.submitLine(t) !== false) input.value = '';
    });

    /* v20 — 날짜 배지를 누르면 오늘로 돌아간다 */
    const dayBadge = $('#lineDay');
    if (dayBadge) dayBadge.addEventListener('click', () => {
      const today = HL.today();
      if ((HL.state.selected || today) === today) return;
      HL.state.month = today.slice(0, 7);
      HL.state.selected = today;
      HL.renderAll();
      HL.toast('오늘 날짜로 돌아왔어요');
    });

    $('#doctorBtn').addEventListener('click', HL.openDoctor);
    $('#settingsBtn').addEventListener('click', () => HL.openSettings());

    window.addEventListener('resize', () => {
      if (!$('#entrySheet').hidden || !$('#doctorSheet').hidden || !$('#settingsSheet').hidden) {
        document.body.style.overflow = 'hidden';
      }
    });
  }

  /* ---------------- iOS 키보드가 올라올 때 시트·입력창이 가려지지 않게 ----------------
     v19 — 키보드가 올라온 높이(--kb)만큼 하단 고정 입력창(.composer)과 시트(.sheet)를
     키보드 바로 위로 올린다. iOS Safari는 layout viewport 높이(window.innerHeight)를 줄이지 않고
     visualViewport만 줄이므로 둘의 차이 + 화면이 밀린 만큼(offsetTop)을 키보드 높이로 본다. */
  function setupKeyboard() {
    const vv = window.visualViewport;
    const root = document.documentElement;
    const reveal = t => {
      try {
        if (!t || !t.closest) return;
        const sc = t.closest('.doc-body, .pagebody');
        if (!sc || !sc.clientHeight) return;
        const r = t.getBoundingClientRect(), sr = sc.getBoundingClientRect();
        if (r.top < sr.top + 10 || r.bottom > sr.bottom - 12) {
          sc.scrollTop += Math.round((r.top + r.bottom) / 2 - (sr.top + sr.bottom) / 2);
        }
      } catch (e) { }
    };
    const unpin = () => {
      /* 입력칸이 보이게 하려고 iOS가 페이지를 밀면 레이아웃이 위로 어긋남 → 되돌림 */
      if (window.scrollY || root.scrollTop || document.body.scrollTop || (vv && vv.offsetTop > 0)) {
        window.scrollTo(0, 0); root.scrollTop = 0; document.body.scrollTop = 0;
      }
    };
    const apply = () => {
      /* 키보드가 가린 높이 — Android처럼 innerHeight가 이미 줄면 0에 가깝게 나온다(그대로 두면 됨) */
      const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      const up = kb > 80;
      if (up) {
        root.style.setProperty('--vvh', Math.round(vv.height) + 'px');
        root.style.setProperty('--kb', kb + 'px');
        root.classList.add('kb-on');
      } else {
        root.style.removeProperty('--vvh');
        root.style.removeProperty('--kb');
        root.classList.remove('kb-on');
        return;
      }
      const act = document.activeElement;
      if (act && act.closest && act.closest('.sheet')) { unpin(); reveal(act); }
      else reveal(act);
    };
    if (vv) {
      vv.addEventListener('resize', apply);
      vv.addEventListener('scroll', apply);
      apply();
    }
    document.addEventListener('focusin', ev => {
      const t = ev.target;
      if (!t || !t.closest) return;
      /* 키보드 애니메이션(약 250~300ms)이 끝난 뒤 높이가 확정되므로 여러 번 맞춰 본다 */
      [90, 280, 560].forEach(ms => setTimeout(() => {
        if (document.activeElement !== t) return;
        if (vv) apply();
        else reveal(t);
      }, ms));
    }, true);
    document.addEventListener('focusout', () => setTimeout(() => {
      if (!vv) return;
      /* 키보드가 정말 내려갔을 때만 초기화 (입력칸 사이 이동에서는 그대로 둔다) */
      const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      if (kb <= 80) {
        root.style.removeProperty('--kb');
        root.style.removeProperty('--vvh');
        root.classList.remove('kb-on');
      }
    }, 150), true);
  }

  /* ---------------- 시작 ---------------- */
  function init() {
    bind();
    HL.bindSheets();
    /* v26 — 지난 기록에서 내가 쓴 말을 미리 배워 둔다(예전에 메모로 남은 '엉덩이 운동'까지) */
    if (HL.syncLearned && HL.syncLearned()) HL.save(true);
    if (HL.bindSupp) HL.bindSupp();
    if (HL.bindCheckup) HL.bindCheckup();
    HL.initMic();
    HL.renderAll();
    if (HL.renderCheckup) HL.renderCheckup();
    HL.renderCheckupView();
    maybeWelcome();
    setupKeyboard();
    if (HL.whFromUrl && HL.whFromUrl()) HL.toast('운동 허브 방을 연결했어요');
    setTimeout(() => { if (HL.whAutoStart) HL.whAutoStart(); }, 700);
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* 검증용 */
  window.__app = {
    state: () => HL.state,
    entries: () => HL.state.entries,
    parse: t => HL.parseLine(t),
    openItem: HL.openItem,
    openCat: c => HL.openCat(c),
    closeItem: HL.closeItem,
    setDayCondition: (k, lv) => HL.setDayCondition(k, lv),
    condDayEntry: k => HL.condDayEntry(k),
    setView: HL.setView,
    setPatTab: t => HL.setPatTab(t),
    setCkTab: t => HL.setCkTab(t),
    renderCheckupView: () => HL.renderCheckupView(),
    patternInfo: () => HL.patternInfo ? HL.patternInfo() : { list: HL.computePatterns(), excluded: [] },
    calFilter: () => HL.calFilter(),
    toggleCalFilter: c => HL.toggleCalFilter(c),
    toggleCalExpand: () => HL.toggleCalExpand(),
    issues: () => HL.issues(),
    addIssue: n => HL.addIssuePreset(n),
    openIssue: id => HL.openIssue(id),
    openHosp: id => HL.openHosp(id),
    closeHosp: () => HL.closeHosp(),
    hospSameDay: id => HL.hospSameDay(id),    issueSummary: () => HL.issueSummary(),
    openDoctor: HL.openDoctor,
    openSettings: HL.openSettings,
    computePatterns: () => HL.computePatterns(),
    today: HL.today,
    checkups: () => HL.checkups(),
    files: () => HL.state.files,
    importCheckupJSON: t => HL.importCheckupJSON(t),
    renderCheckup: () => HL.renderCheckup(),
    openFile: id => HL.openFile(id),
    weightEntries: () => HL.weightEntries(),
    sleepNights: () => HL.sleepNights(),
    openSupp: () => HL.openSuppPage(),
    closeSupp: () => HL.closeSuppPage(),
    openSuppSheet: o => HL.openSuppSheet(o),
    saveSupp: () => document.getElementById('suppSaveBtn').click(),
    suppProducts: () => HL.state.supp.products || [],
    suppCompare: () => HL.suppCompareList(),
    suppRevert: it => HL.suppRevert(it),
    whSet: o => HL.whSet(o),
    whPull: o => HL.whPull(o || {}),
    whStatus: () => HL.whStatusText(),
    hasAnyRecord: () => hasAnyRecord(),
    snapshotSafety: s => HL.snapshotSafety(s),
    foodTagsOf: e => HL.foodTagsOf(e),
    foodLabel: e => HL.foodLabel(e),
    inlineToggle: c => HL.inlineToggle(c),
    inlineSetSleepKind: k => HL.inlineSetSleepKind(k),
    inlineNapQuick: m => HL.inlineNapQuick(m),
    inlineAct: a => HL.inlineAct(a),
    inlineQuick: (c, n) => HL.inlineQuick(c, n),
    restoreSafety: () => HL.restoreSafety()
  };
})(window.HL);
