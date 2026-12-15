/* =========================================================
   바디체크 — 영양제 제품 스펙 · 비교 (v11)
   매일 체크(짧은 성분명)는 그대로 두고, 제품 스펙은 따로 관리
   ========================================================= */
(function (HL) {
  'use strict';
  const $ = HL.$, esc = HL.esc;

  /* ---------------- 자주 쓰는 제품 스펙 (이름 키워드로 자동 채움) ---------------- */
  HL.SUPP_CATALOG = [
    { item: '오메가3', k: ['나우푸드', '울트라', '노르딕', '오메가3', 'EE', '에틸에스테르'],
      name: '나우푸드 울트라 오메가3', amount: 'EPA+DHA 800mg', form: 'EE', dose: '1캡슐 · 저녁 식후' },
    { item: '오메가3', k: ['스포츠리서치', '트리플 스트렝스'],
      name: '스포츠리서치 트리플 스트렝스', amount: 'EPA+DHA 1,040mg', form: 'rTG', dose: '1캡슐 · 저녁 식후' },
    { item: '오메가3', k: ['무브피크'],
      name: '무브피크 오메가3 1000', amount: 'EPA+DHA 1,000mg', form: 'TG', dose: '1캡슐 · 저녁 식후' },
    { item: '오메가3', k: ['얼라이브', '크릴'],
      name: '얼라이브 크릴 오메가3', amount: 'EPA+DHA 500mg', form: '인지질(크릴)', dose: '2캡슐 · 저녁 식후' },
    { item: '유산균', k: ['락토핏', '종근당', '프로바이오', '유산균', '비오비타'],
      name: '락토핏 골드', amount: '100억 CFU / 1포', form: '분말 포', dose: '1포 · 아침 공복' },
    { item: '유산균', k: ['락토핏 생유산균', '코어'],
      name: '락토핏 생유산균 코어', amount: '10억 CFU / 1포', form: '분말 포', dose: '1포 · 아침 공복' },
    { item: '유산균', k: ['비오비타', '일동'],
      name: '비오비타 배배 유산균', amount: '100억 CFU / 1포', form: '분말 포', dose: '1포 · 아침 공복' },
    { item: '비타민D', k: ['나우푸드', 'D3', '비타민D', '디', '2000', '4000'],
      name: '나우푸드 D3 2,000IU', amount: '비타민D 2,000IU', form: '소프트젤', dose: '1정 · 점심 식후' },
    { item: '비타민D', k: ['비타민D', 'D3 4000', '고용량'],
      name: '나우푸드 D3 4,000IU', amount: '비타민D 4,000IU', form: '소프트젤', dose: '1정 · 점심 식후' },
    { item: '마그네슘', k: ['마그네슘', '시트레이트', '나우푸드', '글리시네이트'],
      name: '나우푸드 마그네슘 시트레이트', amount: '마그네슘 400mg', form: '시트레이트', dose: '2정 · 저녁' },
    { item: '마그네슘', k: ['마그네슘', '글리시네이트', '솔가'],
      name: '솔가 마그네슘 글리시네이트', amount: '마그네슘 200mg', form: '글리시네이트', dose: '2정 · 저녁' },
    { item: '철분', k: ['철분', '헤모', '훼로바', '솔가', '아이언'],
      name: '훼로바-유 철분', amount: '철 80mg', form: '서방정', dose: '1정 · 저녁 식후' },
    { item: '비타민C', k: ['비타민C', '메가도스', '아스코르빈'],
      name: '고려은단 비타민C 1000', amount: '비타민C 1,000mg', form: '정', dose: '1정 · 아침 식후' },
    { item: '엽산', k: ['엽산', '폴산', '솔가'],
      name: '솔가 엽산 400', amount: '엽산 400μg', form: '정', dose: '1정 · 아침' },
    { item: '아연', k: ['아연', '징크', '나우푸드'],
      name: '나우푸드 아연 50mg', amount: '아연 50mg', form: '정', dose: '1정 · 저녁 식후' },
    { item: '칼슘', k: ['칼슘', '시트레이트', '솔가'],
      name: '솔가 칼슘 시트레이트', amount: '칼슘 500mg', form: '정', dose: '2정 · 저녁' },
    { item: '코엔자임Q10', k: ['코큐텐', '코엔자임', 'Q10', '나우푸드'],
      name: '나우푸드 CoQ10 100mg', amount: 'CoQ10 100mg', form: '소프트젤', dose: '1캡슐 · 점심 식후' },
    { item: '루테인', k: ['루테인', '지아잔틴', '안국'],
      name: '안국 루테인 지아잔틴', amount: '루테인 20mg', form: '정', dose: '1정 · 아침 식후' }
  ];

  /* ---------------- 데이터 도우미 ---------------- */
  function bag() {
    if (!HL.state.supp || typeof HL.state.supp !== 'object') HL.state.supp = { sets: [] };
    if (!Array.isArray(HL.state.supp.products)) HL.state.supp.products = [];
    return HL.state.supp.products;
  }
  const byFrom = (a, b) => (a.from || '') < (b.from || '') ? -1 : (a.from || '') > (b.from || '') ? 1 : 0;

  HL.suppProducts = function (item) {
    return bag().filter(p => !item || p.item === item).slice().sort(byFrom);
  };
  HL.suppCurrentOf = function (item) {
    const open = bag().filter(p => p.item === item && !p.to).sort(byFrom);
    return open[open.length - 1] || null;
  };
  /* 지금 먹는 제품 (성분 순서: 매일 체크 세트 순서 → 나머지) */
  HL.suppCurrentList = function () {
    const order = HL.suppItemsFor(HL.today());
    const out = [];
    order.forEach(it => { const p = HL.suppCurrentOf(it); out.push({ item: it, product: p }); });
    bag().filter(p => !p.to && order.indexOf(p.item) === -1).forEach(p => {
      if (!out.some(x => x.item === p.item)) out.push({ item: p.item, product: p });
    });
    return out;
  };
  /* 교체 이력이 있는 성분 (이전 제품 → 현재 제품) */
  HL.suppCompareList = function () {
    const seen = [], out = [];
    HL.suppCurrentList().forEach(row => {
      const all = HL.suppProducts(row.item);
      if (!row.product || all.length < 2) return;
      if (seen.indexOf(row.item) !== -1) return;
      seen.push(row.item);
      const ended = all.filter(p => p.to && p.id !== row.product.id).sort(byFrom);
      if (!ended.length) return;
      out.push({ item: row.item, prev: ended[ended.length - 1], cur: row.product, count: all.length });
    });
    return out;
  };
  HL.suppHistoryList = function () {
    return bag().filter(p => p.to).sort((a, b) => (a.to || '') < (b.to || '') ? 1 : -1);
  };

  function ymd(k) { return String(k || '').replace(/-/g, '.'); }
  function ym(k) { return String(k || '').slice(0, 7).replace('-', '.'); }
  function monthsBetween(a, b) {
    if (!a || !b) return '';
    const d = Math.max(1, HL.diffDays(a, b) + 1);
    const m = Math.round(d / 30.4 * 10) / 10;
    if (d < 31) return d + '일';
    return (m % 1 === 0 ? m : m.toFixed(1)) + '개월';
  }
  function fromLabel(p) { return p ? ym(p.from) + '~' + (p.to ? ym(p.to).slice(5) : '') : ''; }

  /* 함량에서 숫자·단위 뽑기 (예: "EPA+DHA 1,040mg") */
  function parseAmt(text) {
    const m = String(text || '').replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(mg|g|IU|μg|mcg|억|CFU)/i);
    if (!m) return null;
    let unit = m[2].toLowerCase();
    if (unit === 'mcg' || unit === 'μg') unit = 'μg';
    if (unit === '억') unit = '억CFU';
    return { n: +m[1], unit: unit };
  }
  function deltaText(a, b) {
    const pa = parseAmt(a), pb = parseAmt(b);
    if (pa && pb && pa.unit === pb.unit) {
      const d = Math.round((pb.n - pa.n) * 1000) / 1000;
      if (!d) return null;
      return d > 0 ? '▲ +' + d.toLocaleString('ko-KR') + pb.unit : '▼ −' + Math.abs(d).toLocaleString('ko-KR') + pb.unit;
    }
    return null;
  }

  /* ---------------- 페이지 상태 · 열기/닫기 ---------------- */
  let pageView = { view: 'list', item: null };

  HL.openSuppPage = function (item) {
    pageView = { view: item ? 'cmp' : 'list', item: item || null };
    const el = $('#pageSupp');
    el.hidden = false;
    document.body.style.overflow = 'hidden';
    HL.renderSuppPage();
    el.querySelector('.pagebody').scrollTop = 0;
  };
  HL.closeSuppPage = function () {
    const el = $('#pageSupp');
    if (!el || el.hidden) return;
    if (pageView.view === 'cmp') { pageView = { view: 'list', item: null }; HL.renderSuppPage(); el.querySelector('.pagebody').scrollTop = 0; return; }
    el.hidden = true;
    document.body.style.overflow = '';
  };

  const BACK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  const PLUS_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5.5v13M5.5 12h13"/></svg>';
  const CHEV_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
  const RIGHT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 7l5 5-5 5"/></svg>';
  const UP_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V6M6 12l6-6 6 6"/></svg>';
  const INFO_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.6"/></svg>';

  HL.renderSuppPage = function () {
    const el = $('#pageSupp');
    if (!el || el.hidden) return;
    const nav = el.querySelector('.subnav');
    const body = el.querySelector('.pagebody');
    const foot = el.querySelector('.pagefoot');
    if (pageView.view === 'cmp') {
      const item = pageView.item;
      const all = HL.suppProducts(item);
      nav.innerHTML = '<button class="navbtn" type="button" data-supp-back aria-label="뒤로">' + BACK_SVG + '</button>' +
        '<h2>' + esc(item) + ' 비교</h2><span class="nav-r plain">이력 ' + all.length + '</span>';
      body.innerHTML = compareHtml(item);
      foot.innerHTML = '<div class="btnrow2"><button class="btn ghost" type="button" data-supp-edit="' + esc(item) + '">제품 정보 수정</button>' +
        '<button class="btn solid" type="button" data-supp-revert="' + esc(item) + '">이전 제품으로 되돌리기</button></div>';
      return;
    }
    nav.innerHTML = '<button class="navbtn" type="button" data-supp-back aria-label="뒤로">' + BACK_SVG + '</button>' +
      '<h2>영양제 스펙</h2><button class="nav-r" type="button" data-supp-add>' + PLUS_SVG + '제품 추가</button>';
    body.innerHTML = listHtml();
    foot.innerHTML = '<button class="cta" type="button" data-supp-add>' + PLUS_SVG + '새 제품 추가 / 교체</button>';
  };

  /* ---------------- 목록 화면 ---------------- */
  function listHtml() {
    const rows = HL.suppCurrentList();
    const cmps = HL.suppCompareList();
    const hist = HL.suppHistoryList();
    const now = new Date();
    const today = HL.today();

    let h = '<div class="listhead"><h3>복용 중인 제품</h3><span class="n">' + rows.filter(r => r.product).length + '종</span>' +
      '<span class="r">' + now.getFullYear() + '년 ' + (now.getMonth() + 1) + '월 기준</span></div>' +
      '<div class="plist">' + rows.map(r => {
        const p = r.product;
        const cnt = HL.suppProducts(r.item).length;
        const sw = cnt > 1 ? '<span class="hist">교체 ' + (cnt - 1) + '</span>' : '';
        if (!p) {
          return '<button class="prow" type="button" data-supp-add="' + esc(r.item) + '">' +
            '<span class="pbadge">' + esc(r.item) + '</span>' +
            '<span><span class="pname">제품 미등록</span><span class="pspec">먹는 제품 이름과 스펙을 넣어 두세요</span></span>' +
            '<span class="psince"><em>＋</em></span></button>';
        }
        return '<button class="prow" type="button" data-supp-row="' + esc(r.item) + '">' +
          '<span class="pbadge">' + esc(r.item) + '</span>' +
          '<span><span class="pname">' + esc(p.name) + '</span><span class="pspec">' +
          '<b>' + esc(p.amount || '함량 미입력') + '</b>' + (p.form ? ' · ' + esc(p.form) : '') + (p.dose ? ' · ' + esc(p.dose) : '') +
          '</span></span>' +
          '<span class="psince"><em>' + ym(p.from) + '~</em>' + sw + '</span></button>';
      }).join('') + '</div>';

    if (cmps.length) {
      h += '<div class="listhead" style="margin-top:12px"><h3>제품 비교</h3><span class="r">바꾼 성분 ' + cmps.length + '</span></div>';
      h += cmps.map(c => compareCard(c)).join('');
    }

    h += '<div class="listhead" style="margin-top:14px"><h3>매일 체크 세트</h3><span class="r">짧은 성분명</span></div>' +
      '<div class="setmini"><div class="chip-edit" style="margin:0">' +
      (HL.suppItemsFor(today).length ? HL.suppItemsFor(today).map(n => '<span class="ce">' + esc(n) + '</span>').join('') : '<span class="set-note" style="margin:0">아직 없어요</span>') +
      '</div><button class="btn sm" type="button" data-supp-set>세트 편집</button></div>';

    if (hist.length) {
      h += '<div class="listhead" style="margin-top:14px"><h3>복용 이력</h3><span class="n">' + hist.length + '</span><span class="r">끝난 제품</span></div>' +
        '<div class="plist">' + hist.slice(0, 12).map(p => {
          return '<button class="prow" type="button" data-supp-hist="' + esc(p.id) + '">' +
            '<span class="pbadge muted">' + esc(p.item) + '</span>' +
            '<span><span class="pname">' + esc(p.name) + '</span><span class="pspec">' +
            [p.amount, p.form, p.dose].filter(Boolean).map(esc).join(' · ') + '</span></span>' +
            '<span class="psince"><em>' + ym(p.from) + '~' + ym(p.to).slice(5) + '</em><span class="endpill">' + monthsBetween(p.from, p.to) + '</span></span></button>';
        }).join('') + '</div>';
    }

    if (!rows.length && !hist.length) {
      h = '<div class="empty"><p>아직 넣은 제품이 없어요</p><small>먹는 영양제 이름을 넣으면 핵심 함량·형태까지<br />자동으로 채워 드려요</small></div>' + h;
    }
    return h;
  }

  function compareCard(c) {
    const dAmt = deltaText(c.prev.amount, c.cur.amount);
    const deltas = [];
    if (dAmt) deltas.push('<span class="dl">' + UP_SVG + '함량 ' + esc(dAmt.replace('▲ ', '').replace('▼ ', '−')) + '</span>');
    if ((c.prev.form || '') !== (c.cur.form || '') && c.cur.form) deltas.push('<span class="dl">' + UP_SVG + '형태 ' + esc(c.cur.form) + '</span>');
    if (!deltas.length) deltas.push('<span class="dl" style="color:#8A6AB0;background:#F6F1FC;border-color:rgba(138,106,176,.25)">스펙 바뀜</span>');
    return '<button class="cmpcard" type="button" data-supp-cmp="' + esc(c.item) + '">' +
      '<span class="cmphead"><span class="t">' + esc(c.item) + '</span>' +
      '<span class="sub">' + esc(fromLabel(c.prev)) + ' → ' + esc(ym(c.cur.from)) + ' ~</span>' +
      '<span class="go">자세히' + CHEV_SVG + '</span></span>' +
      '<span class="cmp2">' +
      '<span class="cmpcol"><span class="lbl">이전 제품</span><span class="nm">' + esc(c.prev.name) + '</span>' +
      '<span class="vl">' + esc(c.prev.amount || '-') + '</span><span class="pd">' + [c.prev.form, c.prev.dose].filter(Boolean).map(esc).join(' · ') + '</span></span>' +
      '<span class="cmparrow">' + RIGHT_SVG + '</span>' +
      '<span class="cmpcol cur"><span class="lbl">현재 제품</span><span class="nm">' + esc(c.cur.name) + '</span>' +
      '<span class="vl">' + esc(c.cur.amount || '-') + '</span><span class="pd">' + [c.cur.form, c.cur.dose].filter(Boolean).map(esc).join(' · ') + '</span></span>' +
      '</span><span class="deltas">' + deltas.join('') + '</span></button>';
  }

  /* ---------------- 전/후 비교 상세 ---------------- */
  function compareHtml(item) {
    const all = HL.suppProducts(item);
    const cur = all.filter(p => !p.to).slice(-1)[0] || null;
    const ended = all.filter(p => p.to && (!cur || p.id !== cur.id)).sort(byFrom);
    const prev = ended[ended.length - 1] || null;
    if (!cur || !prev) {
      return '<div class="empty"><p>아직 비교할 제품이 없어요</p><small>제품을 한 번 바꾸면 이전 제품과 나란히 비교돼요</small></div>';
    }
    const dAmt = deltaText(prev.amount, cur.amount);
    const same = (a, b) => String(a || '').trim() === String(b || '').trim();

    const row = (k, a, b, badge) =>
      '<div class="trow' + (badge && badge.chg ? ' chg' : '') + '"><div class="rh"><span class="k">' + k + '</span>' +
      (badge ? '<span class="d' + (badge.chg ? '' : ' mut') + '">' + badge.text + '</span>' : '') + '</div>' +
      '<div class="rv"><span>' + a + '</span><span class="cur">' + b + '</span></div></div>';

    const amtBadge = dAmt ? { chg: true, text: UP_SVG + dAmt.replace('▲ ', '').replace('▼ ', '−') } : (same(prev.amount, cur.amount) ? { chg: false, text: '같음' } : { chg: true, text: '바뀜' });
    const formBadge = same(prev.form, cur.form) ? { chg: false, text: '같음' } : { chg: true, text: esc(cur.form || '바뀜') };
    const doseBadge = same(prev.dose, cur.dose) ? { chg: false, text: '같음' } : { chg: true, text: '바뀜' };

    return '<div class="duo">' +
      '<div class="pcard"><div class="lbl"><i></i>이전 제품</div><div class="nm">' + esc(prev.name) + '</div>' +
      '<div class="pd">' + ymd(prev.from) + ' ~ ' + ymd(prev.to) + '</div></div>' +
      '<div class="arrow2">' + RIGHT_SVG + '</div>' +
      '<div class="pcard cur"><div class="lbl"><i></i>현재 제품</div><div class="nm">' + esc(cur.name) + '</div>' +
      '<div class="pd">' + ymd(cur.from) + ' ~ 복용 중</div></div></div>' +

      '<div class="ctable">' +
      row('핵심 함량', esc(prev.amount || '-'), esc(cur.amount || '-'), amtBadge) +
      row('원료 · 형태', esc(prev.form || '-'), esc(cur.form || '-'), formBadge) +
      row('1일 복용량', esc(prev.dose || '-'), esc(cur.dose || '-'), doseBadge) +
      row('복용 기간', ymd(prev.from) + ' ~ ' + ymd(prev.to) + '<small>' + monthsBetween(prev.from, prev.to) + '</small>',
        ymd(cur.from) + ' ~ <small>복용 ' + (HL.diffDays(cur.from, HL.today()) + 1) + '일째</small>', null) +
      row('느낀 점 · 메모', esc(prev.memo || '-'), esc(cur.memo || '-'), null) +
      '</div>' +

      '<div class="note">' + INFO_SVG + '<p>바꾼 날(<b>' + ymd(cur.from) + '</b>)까지의 영양제 체크는 그대로 남고, 이전 제품은 <b>이력</b>에 보관돼요.</p></div>' +

      '<div class="histcard"><div class="hh">' + esc(item) + ' 이력 <span>' + all.length + '</span><em>최신이 위</em></div><div class="hlist">' +
      all.slice().reverse().map(p =>
        '<div class="hrow' + (p.to ? '' : ' on') + '"><i class="hd"></i><div class="t">' + esc(p.name) + (p.to ? '' : '<span class="now">현재</span>') + '</div>' +
        '<div class="m">' + ymd(p.from) + ' ~ ' + (p.to ? ymd(p.to) : '') + ' · ' + [p.amount, p.form].filter(Boolean).map(esc).join(' · ') + '</div></div>'
      ).join('') + '</div></div>';
  }

  /* ---------------- 제품 추가 / 교체 시트 ---------------- */
  let sd = null;

  function setItems() { return HL.suppItemsFor(HL.today()); }

  HL.openSuppSheet = function (opt) {
    opt = opt || {};
    let base = { item: opt.item || '', name: '', amount: '', form: '', dose: '', from: HL.today(), memo: '', id: null, custom: false };
    if (opt.id) {
      const p = bag().find(x => x.id === opt.id);
      if (p) base = { item: p.item, name: p.name, amount: p.amount || '', form: p.form || '', dose: p.dose || '', from: p.from, memo: p.memo || '', id: p.id, custom: false };
    }
    sd = base;
    if (!sd.item) {
      const list = HL.suppCurrentList();
      const cand = list.filter(r => !r.product)[0] || list.filter(r => r.product)[0] || list[0];
      sd.item = cand ? cand.item : '';
    }
    paintSuppSheet();
    HL.openSheet('suppSheet');
    $('#suppSheet .doc-body').scrollTop = 0;
  };

  function isCustomItem() { return !!sd.item && setItems().indexOf(sd.item) === -1; }

  function paintSuppSheet() {
    const items = setItems();
    const cur = sd.item ? HL.suppCurrentOf(sd.item) : null;
    const replacing = !!(cur && (!sd.id || cur.id !== sd.id));
    const editing = !!sd.id;

    $('#suppTitle').textContent = editing ? '제품 정보 수정' : '제품 추가 / 교체';

    const step1 = '<div class="step"><div class="step-h"><span class="no">1</span><span class="t">성분 고르기</span></div>' +
      '<div class="catpick">' +
      items.map(n => '<button class="catp' + (sd.item === n ? ' on' : '') + '" type="button" data-sd-item="' + esc(n) + '">' + esc(n) + '</button>').join('') +
      '<button class="catp' + (sd.custom ? ' on' : '') + '" type="button" data-sd-custom>+ 직접 입력</button></div>' +
      (sd.custom ? '<div class="searchbox" style="padding:0 10px;height:40px"><input id="sdItem" class="sd-input" type="text" value="' + esc(isCustomItem() ? sd.item : '') + '" placeholder="성분 이름 (예: 아연)" autocomplete="off" /></div>' : '') +
      '</div>';

    const step2 = '<div class="step"><div class="step-h"><span class="no">2</span><span class="t">제품 이름</span><span class="auto">이름으로 스펙 자동 채움</span></div>' +
      '<div class="searchbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>' +
      '<input id="sdName" class="sd-input" type="text" value="' + esc(sd.name) + '" placeholder="예: 나우푸드 울트라 오메가3" autocomplete="off" />' +
      (sd.auto ? '<span class="auto2">자동</span>' : '') + '</div>' +
      '<div id="sdSug">' + sugHtml() + '</div>' +
      '</div>';

    const step3 = '<div class="step"><div class="step-h"><span class="no">3</span><span class="t">스펙 확인</span><span class="auto">고칠 수 있어요</span></div>' +
      '<div class="fields">' +
      frow('핵심 함량', 'sdAmount', sd.amount, '예: EPA+DHA 1,040mg', sd.auto) +
      frow('원료·형태', 'sdForm', sd.form, '예: rTG', sd.auto) +
      frow('1일 복용', 'sdDose', sd.dose, '예: 1캡슐 · 저녁 식후', sd.auto) +
      frow('복용 시작', 'sdFrom', sd.from, '', false, 'date') +
      '</div></div>' +
      '<div class="step"><div class="step-h"><span class="t" style="font-size:9.5px">느낀 점 · 메모</span></div>' +
      '<div class="fields"><div class="frow"><input id="sdMemo" class="sd-input" type="text" value="' + esc(sd.memo) + '" placeholder="예: 어취 없음 · 속 편함" autocomplete="off" /></div></div></div>';

    const keep = replacing
      ? '<div class="keep">' + INFO_SVG + '<p>지금 먹는 <b>' + esc(cur.name || sd.item) + '</b>(' + esc(fromLabel(cur)) + ')는 지우지 않고 <b>이전 이력</b>으로 보관돼요. 저장하면 바로 전/후 비교가 열려요.</p></div>'
      : '';

    const addSet = (!isCustomItem() && sd.custom) ? '' :
      (!editing && sd.item && items.indexOf(sd.item) === -1
        ? '<label class="keep addset"><input type="checkbox" id="sdAddSet" class="cb1" ' + (sd.addToSet !== false ? 'checked' : '') + ' /><p>매일 체크 세트에도 <b>' + esc(sd.item) + '</b>을 넣을게요 (짧은 이름으로 체크)</p></label>' : '');

    $('#suppBody').innerHTML = step1 + step2 + step3 + keep + addSet;
    $('#suppSaveBtn').textContent = editing ? '저장' : (replacing ? '이 제품으로 교체' : '제품 추가');
  }

  function frow(k, id, v, ph, auto, type) {
    return '<div class="frow"><span class="k">' + k + '</span>' +
      '<input id="' + id + '" class="sd-input" type="' + (type || 'text') + '" value="' + esc(v) + '" placeholder="' + esc(ph) + '" autocomplete="off" />' +
      (auto ? '<span class="auto2">자동</span>' : '<span></span>') + '</div>';
  }

  function sugHtml() {
    const list = suggestions();
    if (!list.length) return '';
    return '<div class="sug">' + list.map((s, i) =>
      '<button class="srow" type="button" data-sd-pick="' + i + '"><span class="nm2">' + esc(s.name) + '</span>' +
      '<span class="sp">' + [s.amount, s.form, s.dose].filter(Boolean).map(esc).join(' · ') + '</span>' +
      '<span class="chk"></span></button>').join('') + '</div>';
  }

  function suggestions() {
    const q = (sd.name || '').trim();
    const cat = HL.SUPP_CATALOG || [];
    if (!q && !sd.item) return [];
    let pool = cat;
    if (sd.item) {
      const mine = cat.filter(c => c.item === sd.item);
      if (mine.length) pool = mine;
    }
    if (q) {
      const qq = q.replace(/\s/g, '');
      const byName = pool.filter(c => c.name.replace(/\s/g, '').indexOf(qq) !== -1);
      const byKey = pool.filter(c => byName.indexOf(c) === -1 &&
        (c.k || []).some(k => k.replace(/\s/g, '').indexOf(qq) !== -1));
      const hit = byName.concat(byKey);
      pool = hit.length ? hit : pool;
    }
    return pool.filter(c => c.name !== sd.name).slice(0, 3);
  }

  function bindSuppSheetEvents() {
    const body = $('#suppBody');
    body.addEventListener('input', ev => {
      const t = ev.target;
      if (t.id === 'sdName') {
        sd.name = t.value;
        sd.auto = false;
        const box = $('#sdSug'); if (box) box.innerHTML = sugHtml();
        const badge = document.querySelector('#suppBody .searchbox .auto2');
        if (badge) badge.remove();
      } else if (t.id === 'sdAmount') { sd.amount = t.value; }
      else if (t.id === 'sdForm') { sd.form = t.value; }
      else if (t.id === 'sdDose') { sd.dose = t.value; }
      else if (t.id === 'sdFrom') { sd.from = t.value; }
      else if (t.id === 'sdMemo') { sd.memo = t.value; }
      else if (t.id === 'sdItem') { sd.item = t.value.trim(); sd.custom = true; }
    });
    body.addEventListener('change', ev => {
      if (ev.target.id === 'sdAddSet') sd.addToSet = ev.target.checked;
    });
    body.addEventListener('click', ev => {
      const b = ev.target.closest('[data-sd-item],[data-sd-custom],[data-sd-pick]');
      if (!b) return;
      if (b.hasAttribute('data-sd-custom')) { sd.custom = true; sd.item = ''; paintSuppSheet(); const el = $('#sdItem'); if (el) el.focus(); return; }
      if (b.hasAttribute('data-sd-item')) {
        sd.item = b.getAttribute('data-sd-item'); sd.custom = false;
        if (!sd.id) { sd.name = ''; sd.amount = ''; sd.form = ''; sd.dose = ''; sd.auto = false; }
        paintSuppSheet(); return;
      }
      const i = +b.getAttribute('data-sd-pick');
      const s = suggestions()[i];
      if (!s) return;
      sd.name = s.name; sd.amount = s.amount; sd.form = s.form; sd.dose = s.dose; sd.auto = true;
      paintSuppSheet();
      HL.toast('스펙을 채웠어요 · 다르면 고쳐 주세요');
    });
  }

  function saveSupp() {
    const item = (sd.item || '').trim();
    if (!item) { HL.toast('성분을 골라 주세요'); return; }
    const name = ($('#sdName') && $('#sdName').value || sd.name || '').trim();
    if (!name) { HL.toast('제품 이름을 적어 주세요'); $('#sdName') && $('#sdName').focus(); return; }
    const from = ($('#sdFrom') && $('#sdFrom').value) || sd.from || HL.today();
    const amount = ($('#sdAmount') && $('#sdAmount').value || '').trim();
    const form = ($('#sdForm') && $('#sdForm').value || '').trim();
    const dose = ($('#sdDose') && $('#sdDose').value || '').trim();
    const memo = ($('#sdMemo') && $('#sdMemo').value || '').trim();
    const list = bag();
    const today = HL.today();

    if (sd.id) {
      const p = list.find(x => x.id === sd.id);
      if (!p) return;
      Object.assign(p, { item, name, amount, form, dose, memo, from });
      HL.save(true); HL.closeSheets(); HL.renderSuppPage();
      HL.toast('제품 정보를 저장했어요');
      return;
    }

    const cur = HL.suppCurrentOf(item);
    const replacing = !!cur;
    if (replacing) {
      const end = HL.addDays(from, -1);
      cur.to = end;
      if (cur.from > end) cur.from = end;   /* 시작일보다 앞선 날로 바꾸면 1일 이력으로 정리 */
    }
    list.push({ id: HL.uid('sp'), item, name, amount, form, dose, memo, from, to: null, addedAt: new Date().toISOString() });

    /* 매일 체크 세트에 새 성분 넣기 */
    const setNow = setItems();
    if (!replacing && setNow.indexOf(item) === -1) {
      const addSet = $('#sdAddSet');
      const wantAdd = addSet ? addSet.checked : true;
      if (wantAdd) {
        const items = setNow.concat([item]);
        HL.state.supp.sets = (HL.state.supp.sets || []).filter(x => x.from !== today)
          .concat([{ from: today, items }]).sort((a, b) => a.from < b.from ? -1 : 1);
      }
    } else if (replacing && setNow.indexOf(item) === -1) {
      const items = setNow.concat([item]);
      HL.state.supp.sets = (HL.state.supp.sets || []).filter(x => x.from !== today)
        .concat([{ from: today, items }]).sort((a, b) => a.from < b.from ? -1 : 1);
    }

    HL.save(true);
    HL.closeSheets();
    HL.renderAll();
    if (!$('#pageSupp').hidden) {
      pageView = replacing ? { view: 'cmp', item } : { view: 'list', item: null };
      HL.renderSuppPage();
    }
    HL.toast(replacing ? item + ' 제품을 바꿨어요 · 이전 제품은 이력에 보관' : item + ' 제품을 추가했어요');
  }

  /* ---------------- 이전 제품으로 되돌리기 ---------------- */
  HL.suppRevert = function (item) {
    const all = HL.suppProducts(item);
    const cur = all.filter(p => !p.to).slice(-1)[0] || null;
    const ended = all.filter(p => p.to && (!cur || p.id !== cur.id)).sort(byFrom);
    const prev = ended[ended.length - 1];
    if (!prev) { HL.toast('되돌릴 이전 제품이 없어요'); return; }
    const today = HL.today();
    const list = bag();
    if (cur) {
      const end = HL.addDays(today, -1);
      cur.to = end;
      if (cur.from > end) cur.from = end;
    }
    list.push(Object.assign({}, prev, { id: HL.uid('sp'), from: today, to: null, addedAt: new Date().toISOString() }));
    HL.save(true);
    HL.renderSuppPage();
    HL.toast('이전 제품(' + prev.name + ')으로 되돌렸어요 · 바뀐 제품은 이력에 남아요');
  };

  /* ---------------- 바인딩 (한 번만) ---------------- */
  HL.bindSupp = function () {
    const page = $('#pageSupp');
    page.addEventListener('click', ev => {
      if (ev.target.closest('[data-supp-back]')) { HL.closeSuppPage(); return; }
      const add = ev.target.closest('[data-supp-add]');
      if (add) { HL.openSuppSheet({ item: add.getAttribute('data-supp-add') || '' }); return; }
      const cmp = ev.target.closest('[data-supp-cmp]');
      if (cmp) { pageView = { view: 'cmp', item: cmp.getAttribute('data-supp-cmp') }; HL.renderSuppPage(); page.querySelector('.pagebody').scrollTop = 0; return; }
      const row = ev.target.closest('[data-supp-row]');
      if (row) {
        const it = row.getAttribute('data-supp-row');
        const p = HL.suppCurrentOf(it);
        if (HL.suppCompareList().some(c => c.item === it)) { pageView = { view: 'cmp', item: it }; HL.renderSuppPage(); }
        else HL.openSuppSheet({ id: p ? p.id : null, item: it });
        page.querySelector('.pagebody').scrollTop = 0;
        return;
      }
      const hist = ev.target.closest('[data-supp-hist]');
      if (hist) { HL.openSuppSheet({ id: hist.getAttribute('data-supp-hist') }); return; }
      if (ev.target.closest('[data-supp-set]')) { HL.closeSuppPage(); HL.openSettings('supp'); return; }
      const ed = ev.target.closest('[data-supp-edit]');
      if (ed) {
        const it = ed.getAttribute('data-supp-edit');
        const p = HL.suppCurrentOf(it);
        if (p) HL.openSuppSheet({ id: p.id });
        return;
      }
      const rv = ev.target.closest('[data-supp-revert]');
      if (rv) { HL.suppRevert(rv.getAttribute('data-supp-revert')); return; }
    });
    bindSuppSheetEvents();
    $('#suppClose').addEventListener('click', HL.closeSheets);
    $('#suppSaveBtn').addEventListener('click', saveSupp);
  };

  /* 앱 진입: 설정에서 스펙 화면 열기 */
  HL.openSuppFromCard = function () { HL.openSuppPage(); };
})(window.HL);
