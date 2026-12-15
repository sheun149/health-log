/* =========================================================
   바디체크 (v8) — 건강검진: 연도별 수치 비교 + 원본(PDF·사진) 보관
   ========================================================= */
(function (HL) {
  'use strict';
  const $ = HL.$, esc = HL.esc;

  /* ---------------- 항목 정의 ---------------- */
  /* judge: 'ok' 정상 · 'border' 경계 · 'warn' 주의 · 'none' 판정 없음
     better: 값이 'low'면 낮을수록, 'high'면 높을수록 좋은 항목 (증감 색) */
  const M = [
    { key: 'height', label: '신장', unit: 'cm', group: '신체계측', step: '0.1', better: 'none', judge: () => 'none' },
    { key: 'weight', label: '체중', unit: 'kg', group: '신체계측', step: '0.1', better: 'none', judge: () => 'none' },
    { key: 'bmi', label: 'BMI', unit: 'kg/m²', group: '신체계측', step: '0.1', better: 'low', judge: v => (v < 18.5 || v >= 25) ? 'warn' : v >= 23 ? 'border' : 'ok' },
    { key: 'waist', label: '허리둘레', unit: 'cm', group: '신체계측', step: '0.1', better: 'low', judge: v => v >= 85 ? 'warn' : v >= 80 ? 'border' : 'ok' },

    { key: 'sbp', label: '수축기', unit: 'mmHg', group: '혈압', step: '1', better: 'low', judge: v => v >= 140 ? 'warn' : v >= 120 ? 'border' : 'ok' },
    { key: 'dbp', label: '이완기', unit: 'mmHg', group: '혈압', step: '1', better: 'low', judge: v => v >= 90 ? 'warn' : v >= 80 ? 'border' : 'ok' },

    { key: 'glucose', label: '공복혈당', unit: 'mg/dL', group: '혈액 · 대사', step: '1', better: 'low', judge: v => v >= 126 ? 'warn' : v >= 100 ? 'border' : 'ok' },
    { key: 'hba1c', label: '당화혈색소', unit: '%', group: '혈액 · 대사', step: '0.1', better: 'low', judge: v => v >= 6.5 ? 'warn' : v >= 5.7 ? 'border' : 'ok' },
    { key: 'chol', label: '총콜레스테롤', unit: 'mg/dL', group: '혈액 · 대사', step: '1', better: 'low', judge: v => v >= 240 ? 'warn' : v >= 200 ? 'border' : 'ok' },
    { key: 'hdl', label: 'HDL', unit: 'mg/dL', group: '혈액 · 대사', step: '1', better: 'high', judge: v => v < 40 ? 'warn' : v < 60 ? 'border' : 'ok' },
    { key: 'ldl', label: 'LDL', unit: 'mg/dL', group: '혈액 · 대사', step: '1', better: 'low', judge: v => v >= 160 ? 'warn' : v >= 130 ? 'border' : 'ok' },
    { key: 'tg', label: '중성지방', unit: 'mg/dL', group: '혈액 · 대사', step: '1', better: 'low', judge: v => v >= 200 ? 'warn' : v >= 150 ? 'border' : 'ok' },

    { key: 'ast', label: 'AST', unit: 'IU/L', group: '간 · 신장 · 빈혈', step: '1', better: 'low', judge: v => v > 50 ? 'warn' : v > 40 ? 'border' : 'ok' },
    { key: 'alt', label: 'ALT', unit: 'IU/L', group: '간 · 신장 · 빈혈', step: '1', better: 'low', judge: v => v > 45 ? 'warn' : v > 35 ? 'border' : 'ok' },
    { key: 'ggt', label: '감마GTP', unit: 'IU/L', group: '간 · 신장 · 빈혈', step: '1', better: 'low', judge: v => v > 63 ? 'warn' : v > 35 ? 'border' : 'ok' },
    { key: 'hgb', label: '혈색소', unit: 'g/dL', group: '간 · 신장 · 빈혈', step: '0.1', better: 'high', judge: v => v < 10 ? 'warn' : v < 12 ? 'border' : 'ok' },
    { key: 'cr', label: '크레아티닌', unit: 'mg/dL', group: '간 · 신장 · 빈혈', step: '0.01', better: 'low', judge: v => v > 1.4 ? 'warn' : v > 1.1 ? 'border' : 'ok' },
    { key: 'egfr', label: 'eGFR', unit: 'mL/min', group: '간 · 신장 · 빈혈', step: '1', better: 'high', judge: v => v < 60 ? 'warn' : v < 90 ? 'border' : 'ok' }
  ];
  HL.CK_METRICS = M;
  HL.CK_GROUPS = ['신체계측', '혈압', '혈액 · 대사', '간 · 신장 · 빈혈'];
  const STATUS_TEXT = { ok: '정상', border: '경계', warn: '주의', none: '' };

  /* 한글·영문 키를 모두 받아준다 (피클이 뽑아 준 JSON 붙여넣기용) */
  const ALIAS = {
    '신장': 'height', '키': 'height', 'height': 'height',
    '체중': 'weight', '몸무게': 'weight', 'weight': 'weight',
    'bmi': 'bmi', '체질량지수': 'bmi',
    '허리둘레': 'waist', '허리': 'waist', 'waist': 'waist',
    '수축기': 'sbp', '수축기혈압': 'sbp', 'sbp': 'sbp', 'systolic': 'sbp',
    '이완기': 'dbp', '이완기혈압': 'dbp', 'dbp': 'dbp', 'diastolic': 'dbp',
    '혈압': 'bp',
    '공복혈당': 'glucose', '혈당': 'glucose', 'glucose': 'glucose',
    '당화혈색소': 'hba1c', 'hba1c': 'hba1c',
    '총콜레스테롤': 'chol', '콜레스테롤': 'chol', 'chol': 'chol', 'totalcholesterol': 'chol',
    'hdl': 'hdl', 'hdl콜레스테롤': 'hdl',
    'ldl': 'ldl', 'ldl콜레스테롤': 'ldl',
    '중성지방': 'tg', 'tg': 'tg', 'triglyceride': 'tg',
    'ast': 'ast', 'alt': 'alt', '감마gtp': 'ggt', 'ggt': 'ggt', '감마지티피': 'ggt',
    '혈색소': 'hgb', '헤모글로빈': 'hgb', 'hgb': 'hgb', 'hemoglobin': 'hgb',
    '크레아티닌': 'cr', 'cr': 'cr', 'creatinine': 'cr',
    'egfr': 'egfr', '사구체여과율': 'egfr',
    '골격근량': 'muscle', '골격근': 'muscle', 'muscle': 'muscle', 'skeletalmuscle': 'muscle', 'smm': 'muscle',
    '체지방률': 'fatPct', 'fatpct': 'fatPct', 'bodyfat': 'fatPct', 'pbf': 'fatPct', '체지방': 'fatPct',
    '체지방량': 'fatMass', 'fatmass': 'fatMass', 'bodyfatmass': 'fatMass',
    '내장지방': 'visceral', '내장지방레벨': 'visceral', 'visceral': 'visceral', 'visceralfat': 'visceral'
  };
  const normKey = k => ALIAS[String(k).toLowerCase().replace(/\s|_|-/g, '')] || ALIAS[String(k).replace(/\s|_|-/g, '')] || ALIAS[k] || null;

  const num = v => {
    if (v == null || v === '') return null;
    const n = parseFloat(String(v).replace(/[^0-9.\-]/g, ''));
    return isNaN(n) ? null : n;
  };
  const fmtVal = (v, m) => {
    if (v == null) return '–';
    const s = String(v);
    return s;
  };

  /* ---------------- 데이터 ---------------- */
  HL.checkups = function () {
    return (HL.state.checkups || []).slice().sort((a, b) => (a.year || 0) - (b.year || 0));
  };
  HL.checkupYears = function () {
    return HL.checkups().map(c => c.year);
  };
  HL.upsertCheckup = function (obj, opts) {
    opts = opts || {};
    const list = HL.state.checkups || (HL.state.checkups = []);
    const year = +obj.year;
    let hit = list.find(c => +c.year === year);
    if (!hit) {
      hit = { id: HL.uid('ck'), year, date: obj.date || (year + '-01-01'), items: {}, verdict: '', memo: '', src: obj.src || 'user' };
      list.push(hit);
    }
    if (opts.replace) hit.items = {};
    Object.keys(obj.items || {}).forEach(k => {
      if (obj.items[k] == null || obj.items[k] === '') return;
      hit.items[k] = obj.items[k];
    });
    if (obj.date) hit.date = obj.date;
    if (obj.verdict != null && obj.verdict !== '') hit.verdict = obj.verdict;
    if (obj.memo != null && obj.memo !== '') hit.memo = obj.memo;
    if (obj.src) hit.src = obj.src;
    HL.save(true);
    return hit;
  };

  function statusOf(metric, v) {
    if (v == null) return 'none';
    return metric.judge(v) || 'none';
  }
  function statusText(s) { return STATUS_TEXT[s] || ''; }

  /* 연도별 시리즈 (값이 있는 해만) */
  function seriesOf(key) {
    return HL.checkups().map(c => ({ year: c.year, v: c.items ? c.items[key] : null }))
      .filter(p => p.v != null);
  }

  /* ---------------- 연도 카드 ---------------- */
  function yearsHtml() {
    const list = HL.checkups().slice().reverse();
    if (!list.length) {
      return '<div class="ck-empty"><b>아직 검진 기록이 없어요</b>' +
        '<span>결과지 PDF·사진을 올리거나, 피클이 정리해 준 JSON을 붙여넣으면 연도별 비교표가 바로 만들어져요.</span></div>';
    }
    return list.map(c => {
      const items = c.items || {};
      const stats = [];
      if (items.weight != null) stats.push(['체중', items.weight, 'kg']);
      if (items.bmi != null) stats.push(['BMI', items.bmi, '']);
      if (items.glucose != null) stats.push(['공복혈당', items.glucose, '']);
      if (items.sbp != null) stats.push(['혈압', items.sbp + '/' + (items.dbp || '-'), '']);
      const files = (HL.state.files || []).filter(f => f.src !== 'photo' && +f.year === +c.year);
      const vClass = /정상/.test(c.verdict || '') ? 'ok' : /경계/.test(c.verdict || '') ? 'border' : c.verdict ? 'warn' : 'none';
      return '<div class="ck-year" data-ck-id="' + c.id + '">' +
        '<div class="ck-y-head">' +
        '<span class="ck-y-year">' + c.year + '</span>' +
        '<span class="ck-y-date">' + (c.date || '').replace(/-/g, '.') + '</span>' +
        (c.verdict ? '<span class="ck-badge ' + vClass + '">' + esc(c.verdict) + '</span>' : '') +
        '<span class="ck-y-tools">' +
        '<button type="button" class="ck-mini" data-ck-edit="' + c.id + '">편집</button>' +
        '<button type="button" class="ck-mini warn" data-ck-del="' + c.id + '">삭제</button>' +
        '</span></div>' +
        '<div class="ck-y-stats">' + stats.map(s =>
          '<span><em>' + esc(s[0]) + '</em><b>' + esc(String(s[1])) + (s[2] ? '<small>' + s[2] + '</small>' : '') + '</b></span>'
        ).join('') + '</div>' +
        (c.memo ? '<p class="ck-y-memo">' + esc(c.memo) + '</p>' : '') +
        '<div class="ck-y-files">' +
        files.map(f => '<button type="button" class="ck-fchip" data-file="' + f.id + '">' + fileIcon(f) + esc(f.name) + '</button>').join('') +
        '<button type="button" class="ck-fadd" data-ck-upload="' + c.year + '">＋ 원본</button>' +
        '</div></div>';
    }).join('');
  }

  /* ---------------- 비교표 ---------------- */
  function deltaHtml(cur, prev, metric) {
    if (cur == null || prev == null) return '';
    const d = Math.round((cur - prev) * 100) / 100;
    if (d === 0) return '<span class="ck-delta flat">±0</span>';
    const up = d > 0;
    let good = null;
    if (metric.better === 'low') good = !up;
    else if (metric.better === 'high') good = up;
    const cls = good === null ? 'flat' : good ? 'good' : 'bad';
    return '<span class="ck-delta ' + cls + '">' + (up ? '▲ +' : '▼ ') + (up ? d : Math.abs(d)) + '</span>';
  }

  function sparkline(key) {
    const pts = seriesOf(key);
    if (pts.length < 2) return '';
    const W = 46, H = 16, pad = 2;
    const vs = pts.map(p => p.v);
    let lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs);
    if (hi === lo) { hi = lo + 1; lo -= 1; }
    const X = i => pad + (W - pad * 2) * (i / (pts.length - 1));
    const Y = v => pad + (H - pad * 2) * (1 - (v - lo) / (hi - lo));
    const d = pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(' ');
    return '<svg class="ck-spark" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' +
      '<path d="' + d + '" fill="none" stroke="#8C88A8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="' + X(pts.length - 1).toFixed(1) + '" cy="' + Y(vs[vs.length - 1]).toFixed(1) + '" r="1.8" fill="#5B5FD6"/></svg>';
  }

  function compareHtml() {
    const years = HL.checkups().map(c => c.year);
    if (!years.length) return '';
    const byYear = {};
    HL.checkups().forEach(c => { byYear[c.year] = c; });
    let html = '<div class="ck-c-head"><h3>연도별 비교</h3>' +
      '<span class="n">' + years.length + '개 연도 · ▲▼ 전년 대비</span></div>';
    html += '<div class="ck-table-wrap"><table class="ck-table"><thead><tr><th class="ck-th-item">항목</th>' +
      years.map(y => '<th>' + y + '</th>').join('') + '<th class="ck-th-spark"></th></tr></thead><tbody>';
    HL.CK_GROUPS.forEach(g => {
      html += '<tr class="ck-group"><td colspan="' + (years.length + 2) + '">' + g + '</td></tr>';
      M.filter(m => m.group === g).forEach(m => {
        const cells = years.map((y, i) => {
          const v = byYear[y].items ? byYear[y].items[m.key] : null;
          const st = statusOf(m, v);
          const prev = i > 0 ? (byYear[years[i - 1]].items || {})[m.key] : null;
          return '<td class="ck-cell ' + st + '"><b>' + fmtVal(v, m) + '</b>' +
            (v != null && m.unit ? '<small>' + m.unit + '</small>' : '') +
            deltaHtml(v, prev, m) + '</td>';
        }).join('');
        html += '<tr><th class="ck-th-item">' + m.label + '<span class="ck-ref">' + refText(m) + '</span></th>' +
          cells + '<td class="ck-th-spark">' + sparkline(m.key) + '</td></tr>';
      });
    });
    /* 판정 · 소견 */
    html += '<tr class="ck-group"><td colspan="' + (years.length + 2) + '">판정 · 소견</td></tr>' +
      '<tr><th class="ck-th-item">판정</th>' + years.map(y =>
        '<td class="ck-cell verdict">' + (byYear[y].verdict ? esc(byYear[y].verdict) : '–') + '</td>').join('') + '<td></td></tr>' +
      '<tr><th class="ck-th-item">소견</th>' + years.map(y =>
        '<td class="ck-cell memo">' + (byYear[y].memo ? esc(byYear[y].memo) : '–') + '</td>').join('') + '<td></td></tr>';
    html += '</tbody></table></div>' +
      '<div class="ck-legend"><span class="ok">정상</span><span class="border">경계</span><span class="warn">주의</span>' +
      '<span class="ck-legend-note">기준치는 일반 성인 여성 기준이에요 · 진단이 아니에요</span></div>';
    return html;
  }

  function refText(m) {
    switch (m.key) {
      case 'bmi': return '18.5–22.9';
      case 'waist': return '<85';
      case 'sbp': return '<120';
      case 'dbp': return '<80';
      case 'glucose': return '<100';
      case 'hba1c': return '<5.7';
      case 'chol': return '<200';
      case 'hdl': return '≥60';
      case 'ldl': return '<130';
      case 'tg': return '<150';
      case 'ast': return '≤40';
      case 'alt': return '≤35';
      case 'ggt': return '≤35';
      case 'hgb': return '≥12';
      case 'cr': return '≤1.1';
      case 'egfr': return '≥90';
      default: return '';
    }
  }

  /* ---------------- 원본 파일 ---------------- */
  function fileIcon(f) {
    const isPdf = /pdf/i.test(f.type || '') || /\.pdf$/i.test(f.name || '');
    return '<i class="ck-fic ' + (isPdf ? 'pdf' : 'img') + '">' + (isPdf ? 'PDF' : 'IMG') + '</i>';
  }
  function bytes(n) {
    if (!n) return '';
    if (n < 1024) return n + 'B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + 'KB';
    return (n / 1024 / 1024).toFixed(1) + 'MB';
  }
  function filesHtml() {
    const files = (HL.state.files || []).filter(f => f.src !== 'photo').slice().sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
    const years = HL.checkupYears();
    const rows = files.map(f => {
      const opts = ['<option value="">연도 없음</option>'].concat(years.map(y =>
        '<option value="' + y + '"' + (+f.year === +y ? ' selected' : '') + '>' + y + '</option>')).join('');
      return '<div class="ck-file">' +
        '<button class="ck-file-open" type="button" data-file="' + f.id + '">' + fileIcon(f) +
        '<span class="ck-file-nm">' + esc(f.name) + '</span></button>' +
        '<span class="ck-file-size">' + bytes(f.size) + '</span>' +
        '<select class="ck-file-year" data-file-year="' + f.id + '" aria-label="연도 지정">' + opts + '</select>' +
        '<button class="ck-file-del" type="button" data-file-del="' + f.id + '" aria-label="원본 지우기">✕</button>' +
        '</div>';
    }).join('');
    return '<div class="ck-c-head"><h3>검진 원본</h3><span class="n">' + files.length + '개</span>' +
      '<button class="ck-mini" type="button" id="ckUpload2">＋ 올리기</button></div>' +
      (files.length ? '<div class="ck-file-list">' + rows + '</div>'
        : '<p class="ck-empty-note">결과지 PDF나 사진을 올려 두면 이 기기(IndexedDB)에만 보관되고, 눌러서 바로 열어볼 수 있어요.</p>');
  }

  /* ---------------- 화면 ---------------- */
  HL.renderCheckup = function () {
    const y = $('#ckYears'), c = $('#ckCompare'), f = $('#ckFiles');
    if (!y) return;
    y.innerHTML = yearsHtml();
    c.innerHTML = compareHtml();
    f.innerHTML = filesHtml();
  };

  /* ---------------- 원본 열람 모달 ---------------- */
  let viewerUrl = null;
  HL.openFile = function (id) {
    HL.idb.get(id).then(rec => {
      if (!rec || !rec.blob) { HL.toast('원본을 찾지 못했어요'); return; }
      const v = $('#viewer');
      const isPdf = /pdf/i.test(rec.type || '') || /\.pdf$/i.test(rec.name || '');
      if (viewerUrl) { URL.revokeObjectURL(viewerUrl); viewerUrl = null; }
      viewerUrl = URL.createObjectURL(rec.blob);
      $('#vwName').textContent = rec.name || '원본';
      $('#vwMeta').textContent = (isPdf ? 'PDF' : '이미지') + (rec.size ? ' · ' + bytes(rec.size) : '');
      $('#vwBody').innerHTML = isPdf
        ? '<p class="vw-hint">PDF가 보이지 않으면 위의 <b>새 창</b>이나 <b>저장</b>을 눌러 주세요.</p>' +
          '<iframe class="vw-pdf" src="' + viewerUrl + '" title="검진 결과지 PDF"></iframe>'
        : '<div class="vw-imgwrap"><img class="vw-img" src="' + viewerUrl + '" alt="검진 결과지" /></div>';
      $('#vwOpen').onclick = () => window.open(viewerUrl, '_blank');
      $('#vwDown').onclick = () => {
        const a = document.createElement('a');
        a.href = viewerUrl; a.download = rec.name || '검진결과지';
        document.body.appendChild(a); a.click(); a.remove();
      };
      v.hidden = false;
      document.body.style.overflow = 'hidden';
      $('#vwBody').scrollTop = 0;
      if (!isPdf) {
        const img = $('#vwBody .vw-img');
        if (img) img.addEventListener('click', () => img.classList.toggle('zoomed'));
      }
    }).catch(() => HL.toast('원본을 열지 못했어요'));
  };
  HL.closeFile = function () {
    const v = $('#viewer');
    if (!v) return;
    $('#vwBody').innerHTML = '';
    v.hidden = true;
    document.body.style.overflow = '';
    if (viewerUrl) { URL.revokeObjectURL(viewerUrl); viewerUrl = null; }
  };

  /* ---------------- 업로드 ---------------- */
  let uploadYear = null;
  HL.pickCheckupFiles = function (year) {
    uploadYear = year || null;
    const inp = $('#ckFileInput');
    if (!inp) return;
    inp.click();
  };
  function handleFiles(fileList) {
    const files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    let done = 0, failed = 0;
    files.forEach(file => {
      const okType = /^image\//.test(file.type || '') || /pdf/i.test(file.type || '') || /\.(pdf|jpe?g|png|heic|webp)$/i.test(file.name || '');
      if (!okType) { failed++; return; }
      HL.idb.addFile(file).then(rec => {
        HL.state.files = (HL.state.files || []).concat([{
          id: rec.id, name: rec.name, type: rec.type, size: rec.size,
          year: uploadYear || null, src: 'checkup', addedAt: Date.now()
        }]);
        HL.save(true);
        done++;
      }).catch(() => { failed++; }).then(() => {
        if (done + failed === files.length) {
          HL.renderCheckup();
          HL.toast(failed ? done + '개 올렸어요 · ' + failed + '개는 올리지 못했어요' : '검진 원본 ' + done + '개를 이 기기에 보관했어요');
        }
      });
    });
    if (uploadYear) uploadYear = null;
  }

  /* ---------------- JSON 가져오기 ---------------- */
  function normalizeCheckup(raw) {
    const out = { items: {}, year: null, date: '', verdict: '', memo: '' };
    const src = raw && typeof raw === 'object' ? raw : {};
    out.year = num(src.year || src.연도 || src.검진연도 || src.checkupYear);
    out.date = String(src.date || src.검진일 || src.검진일자 || '').replace(/[./]/g, '-');
    if (!out.year && out.date) out.year = +out.date.slice(0, 4);
    out.verdict = String(src.verdict || src.판정 || src.종합판정 || '').trim();
    out.memo = String(src.memo || src.소견 || src.비고 || '').trim();
    const items = src.items || src.수치 || src.results || src.검사결과 || null;
    const bag = items && typeof items === 'object' ? items : src;
    Object.keys(bag).forEach(k => {
      const nk = normKey(k);
      if (!nk) return;
      if (nk === 'bp') {
        const bpv = bag[k];
        if (typeof bpv === 'string') {
          const mm = bpv.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
          if (mm) { out.items.sbp = +mm[1]; out.items.dbp = +mm[2]; }
        } else if (bpv && typeof bpv === 'object') {
          const s = num(bpv.systolic || bpv.sbp || bpv.수축기);
          const d = num(bpv.diastolic || bpv.dbp || bpv.이완기);
          if (s != null) out.items.sbp = s;
          if (d != null) out.items.dbp = d;
        }
        return;
      }
      const v = num(bag[k]);
      if (v != null) out.items[nk] = v;
    });
    return out;
  }
  /* 인바디 결과지 JSON 한 건 → 체중·인바디 기록 */
  function isBodyRecord(o) {
    if (!o || typeof o !== 'object') return false;
    const kind = String(o.type || o.kind || o.종류 || '');
    if (/인바디|inbody|체성분/.test(kind)) return true;
    if (num(o.year || o.연도 || o.검진연도)) return false;
    const bag = (o.items && typeof o.items === 'object') ? o.items : o;
    const keys = ['weight', '체중', '몸무게', 'fatPct', '체지방률', 'muscle', '골격근량', 'visceral', '내장지방'];
    return keys.some(k => bag[k] != null) && !!(o.date || o.날짜 || o.측정일);
  }
  function addBodyRecord(o) {
    const bag = (o.items && typeof o.items === 'object') ? Object.assign({}, o.items, o) : o;
    const out = {};
    Object.keys(bag).forEach(k => {
      const nk = normKey(k);
      if (!nk) return;
      const v = num(bag[k]);
      if (v != null && !out[nk]) out[nk] = v;
    });
    const date = String(o.date || o.날짜 || o.측정일 || '').replace(/[./]/g, '-').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    if (out.weight == null && out.fatPct == null && out.muscle == null) return false;
    const e = {
      id: HL.uid('e'), date, time: o.time || o.시각 || '07:30', cat: 'weight',
      name: out.weight != null ? '체중' : '인바디', tags: ['체중', '인바디'],
      detail: '', intensity: '', src: 'json', memo: String(o.memo || o.메모 || ''),
      weight: out.weight != null ? out.weight : null,
      muscle: out.muscle != null ? out.muscle : null,
      fatPct: out.fatPct != null ? out.fatPct : null,
      fatMass: out.fatMass != null ? out.fatMass : null,
      visceral: out.visceral != null ? out.visceral : null
    };
    HL.state.entries.push(e);
    return true;
  }

  HL.importCheckupJSON = function (text) {
    let data;
    try { data = JSON.parse(text); }
    catch (e) { HL.toast('JSON 형식을 읽지 못했어요 · { } 모양을 확인해 주세요'); return false; }
    const arr = Array.isArray(data) ? data : [data];
    let n = 0, wn = 0, skipped = 0;
    for (let i = 0; i < arr.length; i++) {
      if (isBodyRecord(arr[i])) {
        if (addBodyRecord(arr[i])) wn++; else skipped++;
        continue;
      }
      const norm = normalizeCheckup(arr[i]);
      if (!norm.year) { skipped++; continue; }
      if (!Object.keys(norm.items).length && !norm.memo) { skipped++; continue; }
      HL.upsertCheckup(norm, { replace: false });
      n++;
    }
    if (!n && !wn) {
      HL.toast(skipped ? '연도(year)나 날짜(date)가 빠졌어요 · 예: "year": 2025' : '넣을 수치를 찾지 못했어요');
      return false;
    }
    HL.save(true);
    HL.renderAll();
    HL.renderCheckup();
    const parts = [];
    if (n) parts.push('검진 ' + n + '개 연도');
    if (wn) parts.push('체중·인바디 ' + wn + '건');
    HL.toast(parts.join(' · ') + '을 반영했어요' + (skipped ? ' (건너뜀 ' + skipped + ')' : ''));
    return true;
  };

  /* ---------------- 직접 입력 시트 ---------------- */
  let ckDraft = null;
  function openCheckupSheet(idOrYear) {
    let ck = null;
    if (typeof idOrYear === 'string') ck = HL.checkups().find(c => c.id === idOrYear);
    else if (typeof idOrYear === 'number') ck = HL.checkups().find(c => +c.year === idOrYear);
    if (ck) {
      ckDraft = { id: ck.id, year: ck.year, date: ck.date || '', verdict: ck.verdict || '정상', memo: ck.memo || '', items: Object.assign({}, ck.items) };
      $('#ckTitle').textContent = ck.year + ' 검진 수정';
      $('#ckDel').hidden = false;
    } else {
      const years = HL.checkupYears();
      const nextYear = years.length ? Math.max.apply(null, years) + 1 : new Date().getFullYear();
      ckDraft = { id: null, year: nextYear, date: nextYear + '-01-01', verdict: '정상', memo: '', items: {} };
      $('#ckTitle').textContent = '검진 기록 추가';
      $('#ckDel').hidden = true;
    }
    $('#ckYear').value = ckDraft.year;
    $('#ckDate').value = ckDraft.date;
    $('#ckMemo').value = ckDraft.memo;
    document.querySelectorAll('#ckVerdict button').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-v') === ckDraft.verdict));
    $('#ckFields').innerHTML = HL.CK_GROUPS.map(g =>
      '<div class="ck-fgroup"><h4>' + g + '</h4><div class="ck-fgrid">' +
      M.filter(m => m.group === g).map(m =>
        '<label class="fcol"><span>' + m.label + (m.unit ? ' <em>(' + m.unit + ')</em>' : '') + '</span>' +
        '<input type="number" inputmode="decimal" step="' + m.step + '" data-ck-field="' + m.key + '" value="' +
        (ckDraft.items[m.key] != null ? ckDraft.items[m.key] : '') + '" placeholder="–" /></label>'
      ).join('') + '</div></div>'
    ).join('');
    HL.openSheet('ckSheet');
    $('#ckSheet').scrollTop = 0;
  }
  HL.openCheckupSheet = openCheckupSheet;

  function saveCheckup() {
    const year = num($('#ckYear').value);
    if (!(year >= 1990 && year <= 2100)) { HL.toast('연도를 확인해 주세요 (예: 2025)'); $('#ckYear').focus(); return; }
    const items = {};
    HL.$$('#ckFields [data-ck-field]').forEach(inp => {
      const k = inp.getAttribute('data-ck-field');
      const v = num(inp.value);
      if (v != null) items[k] = v;
    });
    const verdict = (document.querySelector('#ckVerdict .is-on') || {}).getAttribute
      ? document.querySelector('#ckVerdict .is-on').getAttribute('data-v') : '';
    const obj = {
      year, date: $('#ckDate').value || (year + '-01-01'), items, verdict,
      memo: $('#ckMemo').value.trim(), src: 'user'
    };
    if (ckDraft.id) {
      const hit = (HL.state.checkups || []).find(c => c.id === ckDraft.id);
      if (hit) {
        const other = (HL.state.checkups || []).find(c => c.id !== ckDraft.id && +c.year === +year);
        if (other && +hit.year !== +year) {
          /* 연도를 바꿔 이미 있는 해와 겹치면 그 해 기록에 합친다 */
          Object.assign(other.items, items);
          if (obj.memo) other.memo = obj.memo;
          if (obj.verdict) other.verdict = obj.verdict;
          HL.state.checkups = HL.state.checkups.filter(c => c.id !== hit.id);
          HL.save(true);
          HL.closeSheets(); HL.renderCheckup();
          HL.toast(year + ' 검진에 합쳤어요');
          return;
        }
        Object.assign(hit, obj, { id: hit.id });
        HL.save(true);
      }
    } else {
      HL.upsertCheckup(obj, { replace: false });
    }
    HL.save(true);
    HL.closeSheets();
    HL.renderCheckup();
    HL.toast(year + ' 검진을 저장했어요');
  }

  function deleteCheckup(id) {
    const list = HL.state.checkups || [];
    const hit = list.find(c => c.id === id);
    if (!hit) return;
    HL.state.checkups = list.filter(c => c.id !== id);
    HL.save(true);
    HL.renderCheckup();
    HL.toast(hit.year + ' 검진을 지웠어요', {
      label: '되돌리기', fn: () => {
        HL.state.checkups = (HL.state.checkups || []).concat([hit]);
        HL.save(true); HL.renderCheckup(); HL.toast('되돌렸어요');
      }
    });
  }

  function deleteFile(id) {
    HL.state.files = (HL.state.files || []).filter(f => f.id !== id);
    HL.idb.del(id).catch(() => {});
    HL.save(true);
    HL.renderCheckup();
    HL.toast('원본을 지웠어요');
  }

  /* ---------------- 이벤트 ---------------- */
  HL.bindCheckup = function () {
    const view = $('#view-checkup');
    if (!view) return;

    view.addEventListener('click', ev => {
      const t = ev.target;
      if (t.closest('#ckUpload') || t.closest('#ckUpload2')) { HL.pickCheckupFiles(null); return; }
      const up = t.closest('[data-ck-upload]');
      if (up) { HL.pickCheckupFiles(+up.getAttribute('data-ck-upload')); return; }
      if (t.closest('#ckPaste')) { openJsonSheet(); return; }
      if (t.closest('#ckAdd')) { openCheckupSheet(null); return; }
      const ed = t.closest('[data-ck-edit]');
      if (ed) { openCheckupSheet(ed.getAttribute('data-ck-edit')); return; }
      const del = t.closest('[data-ck-del]');
      if (del) { deleteCheckup(del.getAttribute('data-ck-del')); return; }
      const fdel = t.closest('[data-file-del]');
      if (fdel) { ev.stopPropagation(); deleteFile(fdel.getAttribute('data-file-del')); return; }
      const f = t.closest('[data-file]');
      if (f) { HL.openFile(f.getAttribute('data-file')); return; }
    });

    view.addEventListener('change', ev => {
      const sel = ev.target.closest('[data-file-year]');
      if (!sel) return;
      const id = sel.getAttribute('data-file-year');
      const rec = (HL.state.files || []).find(f => f.id === id);
      if (!rec) return;
      rec.year = sel.value ? +sel.value : null;
      HL.save(true);
      HL.renderCheckup();
    });

    const input = $('#ckFileInput');
    if (input) input.addEventListener('change', ev => { handleFiles(ev.target.files); ev.target.value = ''; });

    /* 보기 모달 */
    $('#vwClose').addEventListener('click', HL.closeFile);
    $('#vwBackdrop').addEventListener('click', HL.closeFile);
    document.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && !$('#viewer').hidden) HL.closeFile();
    });

    /* 검진 입력 시트 */
    document.querySelectorAll('#ckVerdict button').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#ckVerdict button').forEach(x => x.classList.remove('is-on'));
      b.classList.add('is-on');
    }));
    $('#ckSave').addEventListener('click', saveCheckup);
    $('#ckClose').addEventListener('click', HL.closeSheets);
    $('#ckDel').addEventListener('click', () => {
      if (!ckDraft || !ckDraft.id) return;
      const id = ckDraft.id;
      HL.closeSheets();
      deleteCheckup(id);
    });

    /* JSON 시트 */
    $('#ckJsonClose').addEventListener('click', HL.closeSheets);
    $('#ckJsonApply').addEventListener('click', () => {
      const txt = $('#ckJsonText').value.trim();
      if (!txt) { HL.toast('JSON을 붙여넣어 주세요'); return; }
      if (HL.importCheckupJSON(txt)) { HL.closeSheets(); $('#ckJsonText').value = ''; }
    });
    $('#ckJsonPick').addEventListener('click', () => $('#ckJsonFile').click());
    $('#ckJsonFile').addEventListener('change', ev => {
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      if (!file) return;
      const r = new FileReader();
      r.onload = () => { $('#ckJsonText').value = String(r.result || ''); HL.toast('파일을 불러왔어요 · 적용을 눌러 주세요'); };
      r.onerror = () => HL.toast('파일을 읽지 못했어요');
      r.readAsText(file);
    });
    $('#ckJsonCopy').addEventListener('click', () => {
      const txt = $('#ckSchema').textContent;
      const done = () => HL.toast('스키마를 복사했어요');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done, () => fallbackCopy(txt, done));
      } else fallbackCopy(txt, done);
    });
  };

  function fallbackCopy(txt, done) {
    const ta = document.createElement('textarea');
    ta.value = txt; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { HL.toast('복사가 막혔어요 · 직접 선택해 주세요'); }
    ta.remove();
  }

  function openJsonSheet() {
    $('#ckJsonText').value = '';
    HL.openSheet('ckJsonSheet');
    $('#ckJsonSheet').scrollTop = 0;
  }
  HL.openCheckupJSON = openJsonSheet;
})(window.HL);
