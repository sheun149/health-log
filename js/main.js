/* =========================================================
   바디체크 (v8) — 이벤트 · 시작
   ========================================================= */
(function (HL) {
  'use strict';
  const $ = HL.$, esc = HL.esc;

  window.__errors = window.__errors || [];
  window.addEventListener('error', e => window.__errors.push(String(e.message || e)));
  window.addEventListener('unhandledrejection', e => window.__errors.push('promise: ' + (e.reason && e.reason.message || e.reason)));

  const PRESETS = [
    { t: '아침 혈압 118/76', l: '아침 혈압 118/76' },
    { t: '체중 52.4', l: '체중 52.4kg' },
    { t: '어젯밤 6시간 30분 잤어', l: '어젯밤 6시간 30분' },
    { t: '유독 피곤함', l: '유독 피곤함' },
    { t: '종일 졸림, 낮잠 3시간', l: '종일 졸림 · 낮잠' },
    { t: '오후 3시 디카페인, 눈 가려움', l: '디카페인 + 눈 가려움' },
    { t: '산전필테 40분', l: '산전필테 40분' },
    { t: '소청룡탕 복용', l: '소청룡탕 복용' },
    { t: '오늘 생리 시작', l: '생리 시작' }
  ];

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
    if (v === 'checkup' && HL.renderCheckup) HL.renderCheckup();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* ---------------- 첫 방문 ---------------- */
  function maybeWelcome() {
    if (localStorage.getItem('healthlog:welcomed')) return;
    if (HL.state.entries.length) return;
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
      localStorage.setItem('healthlog:welcomed', '1');
      if (b.getAttribute('data-welcome') === 'sample') {
        HL.loadSample(true);
        HL.state.month = HL.today().slice(0, 7);
        HL.state.selected = HL.today();
        HL.renderAll();
        HL.toast('샘플 기록을 채웠어요 · 눌러 보면서 둘러보세요');
      } else {
        HL.loadSample(true);
        HL.clearSample();
        HL.renderAll();
        HL.toast('준비됐어요 · 아래 한 줄 입력으로 첫 기록을 남겨 보세요');
      }
      div.remove();
    });
  }

  /* ---------------- 커다란 버튼들 ---------------- */
  function bind() {
    HL.$$('.seg-btn').forEach(b => b.addEventListener('click', () => HL.setView(b.getAttribute('data-view'))));

    $('#prevMonth').addEventListener('click', () => HL.shiftMonth(-1));
    $('#nextMonth').addEventListener('click', () => HL.shiftMonth(1));

    $('#grid').addEventListener('click', ev => {
      const cell = ev.target.closest('.day');
      if (!cell) return;
      const k = cell.getAttribute('data-key');
      HL.selectDate(k);
    });

    $('#cycleActions').addEventListener('click', ev => {
      const b = ev.target.closest('[data-cycle]');
      if (!b || b.disabled) return;
      if (b.getAttribute('data-cycle') === 'start') HL.togglePeriodStart(HL.state.selected);
      else HL.togglePeriodEnd(HL.state.selected);
    });

    $('#suppCard').addEventListener('click', ev => {
      if (ev.target.closest('[data-open-supp]')) { HL.openSettings('supp'); return; }
      if (ev.target.closest('[data-supp-all]')) { HL.toggleSuppAll(HL.state.selected); return; }
      const item = ev.target.closest('[data-supp]');
      if (item) HL.toggleSuppItem(HL.state.selected, item.getAttribute('data-supp'));
    });

    $('#timeline').addEventListener('click', ev => {
      const row = ev.target.closest('[data-id]');
      if (row) HL.openEntry({ id: row.getAttribute('data-id') });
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

    $('#hospitalCard').addEventListener('input', ev => {
      if (ev.target && ev.target.id === 'hospQ') {
        HL.state.hq = ev.target.value;
        HL.hospListOnly();
      }
    });

    $('#presets').innerHTML = PRESETS.map(p => '<button class="preset" type="button" data-text="' + esc(p.t) + '">' + esc(p.l) + '</button>').join('');
    $('#presets').addEventListener('click', ev => {
      const b = ev.target.closest('.preset');
      if (!b) return;
      const text = b.getAttribute('data-text');
      const input = $('#lineInput');
      input.value = text;
      HL.submitLine(text);
      input.value = '';
    });

    $('#composerForm').addEventListener('submit', ev => {
      ev.preventDefault();
      const input = $('#lineInput');
      const t = input.value.trim();
      if (!t) { input.focus(); return; }
      HL.submitLine(t);
      input.value = '';
    });

    $('#doctorBtn').addEventListener('click', HL.openDoctor);
    $('#settingsBtn').addEventListener('click', () => HL.openSettings());

    window.addEventListener('resize', () => {
      if (!$('#entrySheet').hidden || !$('#doctorSheet').hidden || !$('#settingsSheet').hidden) {
        document.body.style.overflow = 'hidden';
      }
    });
  }

  /* ---------------- 시작 ---------------- */
  function init() {
    bind();
    HL.bindSheets();
    if (HL.bindCheckup) HL.bindCheckup();
    HL.initMic();
    HL.renderAll();
    if (HL.renderCheckup) HL.renderCheckup();
    maybeWelcome();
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
    closeItem: HL.closeItem,
    setView: HL.setView,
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
    sleepNights: () => HL.sleepNights()
  };
})(window.HL);
