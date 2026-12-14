/* =========================================================
   오늘몸 — 컨디션 · 증상 · 원인 기록 (인터랙티브 시안 v1)
   데모 데이터는 2026-11-15 ~ 2026-12-14 에 고정되어 있습니다.
   ========================================================= */
(function () {
  'use strict';

  window.__errors = window.__errors || [];
  window.addEventListener('error', function (e) { window.__errors.push(String(e.message || e)); });

  var TODAY = '2026-12-14';

  var CAT = {
    exercise: { label: '운동',      short: '운동',  color: '#F4879F', tint: '#FDECF0', deep: '#BC4B6B' },
    symptom:  { label: '증상',      short: '증상',  color: '#F09A5C', tint: '#FEF1E7', deep: '#B9602A' },
    food:     { label: '식사·야식', short: '식사',  color: '#E8BE4E', tint: '#FDF6E2', deep: '#9E7A16' },
    caffeine: { label: '카페인',    short: '카페인', color: '#9E8EE0', tint: '#F1EEFC', deep: '#63519E' },
    med:      { label: '약',        short: '약',    color: '#4FC3A8', tint: '#E6F7F1', deep: '#1E8A72' },
    hospital: { label: '병원',      short: '병원',  color: '#6BA3E4', tint: '#EAF2FD', deep: '#2F6CB0' }
  };
  var ORDER = ['exercise', 'symptom', 'food', 'caffeine', 'med', 'hospital'];
  // 달력 띠에 보여줄 때의 우선순위 (증상·병원을 앞에)
  var DISPLAY = ['symptom', 'hospital', 'med', 'food', 'caffeine', 'exercise'];
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];

  /* ---------------- helpers ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function toKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function toDate(k) { var p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function addDays(k, n) { var d = toDate(k); d.setDate(d.getDate() + n); return toKey(d); }
  function md(k) { var d = toDate(k); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function fmtLong(k) { var d = toDate(k); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DOW[d.getDay()] + '요일'; }
  function diffDays(a, b) { return Math.round((toDate(b) - toDate(a)) / 86400000); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  /* ---------------- demo data ---------------- */
  var RAW = [
    ['2026-11-17', '22:40', 'food',     '떡볶이',       ['야식', '밀가루', '매운맛'], '야식 · 밀가루'],
    ['2026-11-18', '09:20', 'symptom',  '눈 가려움',    ['눈가려움', '알레르기'],     '아침부터'],
    ['2026-11-23', '23:10', 'food',     '라면',         ['야식', '밀가루'],          '야식 · 밀가루'],
    ['2026-11-24', '08:50', 'symptom',  '눈 가려움',    ['눈가려움', '알레르기'],     ''],
    ['2026-11-26', '19:00', 'exercise', '순환운동',     ['운동', '유산소'],          '20분'],
    ['2026-11-28', '22:20', 'food',     '차이나',       ['야식', '밀가루'],          '야식 · 밀가루'],
    ['2026-11-29', '10:10', 'symptom',  '눈 가려움',    ['눈가려움', '알레르기'],     '오전'],

    ['2026-12-01', '17:20', 'exercise', '산책',         ['운동', '야외'],            '25분'],
    ['2026-12-01', '22:30', 'food',     '떡볶이',       ['야식', '밀가루', '매운맛'], '야식 · 밀가루'],
    ['2026-12-02', '09:10', 'symptom',  '눈 가려움',    ['눈가려움', '알레르기'],     '아침부터'],
    ['2026-12-02', '09:30', 'symptom',  '콧물',         ['콧물', '비염'],            '맑은 콧물'],
    ['2026-12-02', '21:10', 'med',      '유산균',       ['영양제'],                  '1포'],
    ['2026-12-03', '08:30', 'med',      '유산균',       ['영양제'],                  '1포'],
    ['2026-12-03', '19:00', 'exercise', '순환운동',     ['운동', '유산소'],          '20분'],
    ['2026-12-04', '07:40', 'exercise', '순환운동',     ['운동', '유산소'],          '20분'],
    ['2026-12-04', '14:20', 'caffeine', '아메리카노',   ['카페인'],                  '1잔'],
    ['2026-12-04', '21:00', 'symptom',  '어깨 담',      ['어깨담', '근육'],          '오른쪽'],
    ['2026-12-05', '09:40', 'symptom',  '콧물',         ['콧물', '비염'],            '맑은 콧물'],
    ['2026-12-05', '11:00', 'hospital', '이비인후과',   ['병원', '비염'],            '코 점막 부종 · 비염 소견'],
    ['2026-12-05', '16:10', 'caffeine', '아메리카노',   ['카페인'],                  '1잔'],
    ['2026-12-06', '02:30', 'symptom',  '불면',         ['불면', '수면'],            '새벽 2시 넘어 잠'],
    ['2026-12-06', '15:00', 'exercise', '산책',         ['운동', '야외'],            '30분'],
    ['2026-12-07', '10:30', 'hospital', '한의원',       ['병원', '한약'],            '소청룡탕 7일분 처방'],
    ['2026-12-08', '08:10', 'med',      '소청룡탕',     ['한약'],                    '1일째'],
    ['2026-12-08', '08:30', 'med',      '유산균',       ['영양제'],                  '1포'],
    ['2026-12-08', '19:30', 'exercise', '순환운동',     ['운동', '유산소'],          '25분'],
    ['2026-12-09', '08:10', 'med',      '소청룡탕',     ['한약'],                    '2일째'],
    ['2026-12-09', '15:40', 'caffeine', '아메리카노',   ['카페인'],                  '1잔'],
    ['2026-12-09', '18:30', 'symptom',  '콧물',         ['콧물', '비염'],            '저녁에 심해짐'],
    ['2026-12-09', '22:40', 'food',     '곱창',         ['야식', '기름진'],          '야식 · 기름진'],
    ['2026-12-10', '01:20', 'symptom',  '불면',         ['불면', '수면'],            '한 시간 넘게 뒤척'],
    ['2026-12-10', '08:10', 'med',      '소청룡탕',     ['한약'],                    '3일째'],
    ['2026-12-11', '08:10', 'med',      '소청룡탕',     ['한약'],                    '4일째'],
    ['2026-12-11', '09:30', 'exercise', '산전필테',     ['운동', '근력'],            '40분'],
    ['2026-12-11', '20:40', 'symptom',  '어깨 담',      ['어깨담', '근육'],          '왼쪽'],
    ['2026-12-11', '21:10', 'med',      '유산균',       ['영양제'],                  '1포'],
    ['2026-12-12', '08:10', 'med',      '소청룡탕',     ['한약'],                    '5일째'],
    ['2026-12-12', '15:00', 'caffeine', '디카페인 라떼', ['카페인', '디카페인'],      '1잔'],
    ['2026-12-12', '21:40', 'food',     '차이나',       ['야식', '밀가루'],          '야식 · 짜장면'],
    ['2026-12-13', '02:10', 'symptom',  '불면',         ['불면', '수면'],            '새벽까지 뒤척'],
    ['2026-12-13', '08:10', 'med',      '소청룡탕',     ['한약'],                    '6일째'],
    ['2026-12-13', '08:40', 'symptom',  '눈 가려움',    ['눈가려움', '알레르기'],     '눈을 자꾸 비빔'],
    ['2026-12-13', '22:20', 'food',     '떡볶이',       ['야식', '밀가루', '매운맛'], '야식 · 밀가루'],
    ['2026-12-14', '08:10', 'med',      '소청룡탕',     ['한약'],                    '7일째 · 마지막 날'],
    ['2026-12-14', '09:30', 'symptom',  '눈 가려움',    ['눈가려움', '알레르기'],     '아침부터'],
    ['2026-12-14', '10:05', 'symptom',  '콧물',         ['콧물', '비염'],            '맑은 콧물'],
    ['2026-12-14', '14:50', 'caffeine', '디카페인 라떼', ['카페인', '디카페인'],      '1잔'],
    ['2026-12-14', '19:20', 'exercise', '순환운동',     ['운동', '유산소'],          '25분'],
    ['2026-12-14', '21:00', 'med',      '유산균',       ['영양제'],                  '1포']
  ];

  var uid = 0;
  function seedEntries() {
    return RAW.map(function (r) {
      return { id: 's' + (++uid), date: r[0], time: r[1], cat: r[2], name: r[3], tags: r[4].slice(), detail: r[5], isNew: false };
    });
  }
  var entries = seedEntries();

  var EPISODES = [
    { date: '2026-11-18', cat: 'symptom',  title: '눈 가려움 첫 기록', desc: '아침에 눈이 가렵고 붓는 느낌. 11/17 야식 떡볶이 다음 날이었어요.', pills: ['증상'], link: '에피소드 시작' },
    { date: '2026-12-02', cat: 'symptom',  title: '눈시림 · 콧물이 같이', desc: '전날 떡볶이 야식. 눈 가려움과 맑은 콧물이 함께 왔어요.', pills: ['증상'], link: '야식 D-1 겹침' },
    { date: '2026-12-05', cat: 'hospital', title: '이비인후과 진료', desc: '코 점막 부종 · 비염 소견. 처방 3일 복용하고 콧물은 줄었어요.', pills: ['병원'], link: '12/2 콧물에서 이어짐' },
    { date: '2026-12-07', cat: 'hospital', title: '한의원 · 소청룡탕 7일분', desc: '콧물·코막힘으로 처방. 12/8부터 복용을 시작했어요.', pills: ['병원', '한약'], link: '이비인후과 진료 후' },
    { date: '2026-12-13', cat: 'symptom',  title: '눈 가려움이 다시', desc: '전날 차이나(짜장) 야식. 새벽 불면까지 겹친 날이에요.', pills: ['증상'], link: '야식 D-1 겹침' },
    { date: '2026-12-14', cat: 'symptom',  title: '회복 중 · 아직 가려움', desc: '소청룡탕 마지막 날. 콧물은 줄었지만 눈 가려움은 남아 있어요.', pills: ['진행 중'], link: '오늘', now: true }
  ];

  /* ---------------- state ---------------- */
  var state = {
    view: 'calendar',
    month: '2026-12',
    selected: TODAY,
    symptom: null,
    lens: null,
    newIds: []
  };

  /* ---------------- index ---------------- */
  function indexByDate() {
    var map = new Map();
    entries.forEach(function (e) {
      if (!map.has(e.date)) map.set(e.date, []);
      map.get(e.date).push(e);
    });
    map.forEach(function (list) { list.sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; }); });
    return map;
  }
  function dayEntries(date, map) { return (map || indexByDate()).get(date) || []; }
  function firstNameFor(date, cat, map) {
    var list = dayEntries(date, map).filter(function (e) { return e.cat === cat; });
    return list.length ? list[0].name : CAT[cat].short;
  }
  function hasSymptomNamed(date, cat, name, map) {
    if (cat !== 'symptom') return false;
    return dayEntries(date, map).some(function (e) { return e.cat === 'symptom' && e.name === name; });
  }
  function dayCats(date, map) {
    var seen = {}, out = [];
    dayEntries(date, map).forEach(function (e) { if (!seen[e.cat]) { seen[e.cat] = 1; out.push(e.cat); } });
    return out;
  }

  function monthDates(mk) {
    var y = +mk.split('-')[0], m = +mk.split('-')[1];
    var last = new Date(y, m, 0).getDate(), out = [];
    for (var i = 1; i <= last; i++) out.push(y + '-' + pad(m) + '-' + pad(i));
    return out;
  }

  /* ---------------- lens engine ---------------- */
  function computeLens(sym, dates) {
    var map = indexByDate();
    var symDays = dates.filter(function (k) {
      return dayEntries(k, map).some(function (e) { return e.cat === 'symptom' && e.name === sym; });
    });
    if (!symDays.length) return { sym: sym, total: 0, rows: [], tokens: [], hitDays: [], trigDays: [], trigCats: {}, weak: true };

    var per = symDays.map(function (k) {
      var toks = new Map();
      [addDays(k, -1), k].forEach(function (dk) {
        dayEntries(dk, map).forEach(function (e) {
          if (e.cat === 'symptom') return;
          e.tags.forEach(function (t) {
            if (!toks.has(t)) toks.set(t, { date: dk, entry: e });
          });
        });
      });
      return { day: k, toks: toks };
    });

    var freq = new Map();
    per.forEach(function (p) {
      p.toks.forEach(function (v, t) {
        if (!freq.has(t)) freq.set(t, new Set());
        freq.get(t).add(p.day);
      });
    });

    var ranked = Array.from(freq.entries()).sort(function (a, b) { return b[1].size - a[1].size; });
    var tokens = [], covered = new Set();
    ranked.forEach(function (pair) {
      var t = pair[0], set = pair[1];
      if (!tokens.length) { tokens.push(t); covered = new Set(set); return; }
      if (tokens.length >= 2) return;
      var superset = true;
      covered.forEach(function (d) { if (!set.has(d)) superset = false; });
      if (superset) tokens.push(t);
    });

    var hitDays = [], trigDays = [], trigCats = {}, rows = [];
    var matchedKeys = new Set();
    per.forEach(function (p) {
      var found = null;
      p.toks.forEach(function (v, t) {
        if (tokens.indexOf(t) === -1) return;
        if (!found) found = { date: v.date, entry: v.entry };
      });
      if (!found) return;
      hitDays.push(p.day);
      matchedKeys.add(found.entry.id);
      if (!trigDays.includes(found.date)) trigDays.push(found.date);
      (trigCats[found.date] = trigCats[found.date] || {})[found.entry.cat] = 1;
      rows.push({ from: found.date, to: p.day, entry: found.entry });
    });

    var total = symDays.length;
    var cov = covered.size;
    return {
      sym: sym, total: total, coverage: cov, pct: Math.round((cov / total) * 100),
      tokens: tokens, label: tokens.join('·'), rows: rows, hitDays: hitDays, trigDays: trigDays,
      trigCats: trigCats, matchedKeys: matchedKeys, partial: ranked.slice(0, 3),
      weak: cov / total < 0.67, empty: false
    };
  }

  function allDatesBetween(a, b) {
    var out = [], k = a, guard = 0;
    while (k <= b && guard++ < 400) { out.push(k); k = addDays(k, 1); }
    return out;
  }

  /* ---------------- render: calendar ---------------- */
  function renderCalendar() {
    var mk = state.month;
    var y = +mk.split('-')[0], m = +mk.split('-')[1];
    var lead = new Date(y, m - 1, 1).getDay();
    var last = new Date(y, m, 0).getDate();
    var total = Math.ceil((lead + last) / 7) * 7;
    var map = indexByDate();
    var lens = state.lens;
    var hit = lens && !lens.empty ? new Set(lens.hitDays) : null;
    var trig = lens && !lens.empty ? new Set(lens.trigDays) : null;
    var trigCats = (lens && lens.trigCats) || {};

    $('#calMonth').textContent = y + '년 ' + m + '월';

    var html = '';
    for (var i = 0; i < total; i++) {
      var dayNum = i - lead + 1;
      var d = new Date(y, m - 1, dayNum);
      var key = toKey(d);
      var inMonth = dayNum >= 1 && dayNum <= last;
      var wd = d.getDay();
      var cls = ['day'];
      if (!inMonth) cls.push('out');
      if (wd === 0) cls.push('sun');
      if (wd === 6) cls.push('sat');
      if (key === TODAY) cls.push('today');
      if (key === state.selected) cls.push('sel');
      if (hit) {
        if (hit.has(key)) cls.push('hit');
        else if (!(trig && trig.has(key))) cls.push('dim');
      }
      if (trig && trig.has(key)) cls.push('trig');

      var cats = inMonth ? dayCats(key, map).filter(function (c) { return ORDER.indexOf(c) !== -1; }) : [];
      var glowSet = trig && trig.has(key) ? (trigCats[key] || {}) : {};
      var symName = lens && lens.sym ? lens.sym : null;
      cats.sort(function (a, b) {
        var ga = glowSet[a] ? 0 : 1, gb = glowSet[b] ? 0 : 1;
        if (ga !== gb) return ga - gb;
        var sa = (symName && hasSymptomNamed(key, a, symName, map)) ? 0 : 1;
        var sb = (symName && hasSymptomNamed(key, b, symName, map)) ? 0 : 1;
        if (sa !== sb) return sa - sb;
        return DISPLAY.indexOf(a) - DISPLAY.indexOf(b);
      });

      var bands = '<span class="bands"></span>';
      var more = '';
      if (cats.length) {
        var shown = cats.slice(0, 2);
        bands = '<span class="bands">' + shown.map(function (c) {
          var label = (symName && hasSymptomNamed(key, c, symName, map)) ? symName : firstNameFor(key, c, map);
          var glow = glowSet[c] ? ' glow' : '';
          return '<span class="b' + glow + '" style="--c:' + CAT[c].color + ';--t:' + CAT[c].tint + ';--d:' + CAT[c].deep + '">' + esc(label) + '</span>';
        }).join('') + '</span>';
        if (cats.length > 2) more = '<span class="more">+' + (cats.length - 2) + '</span>';
      }

      html += '<button type="button" class="' + cls.join(' ') + '" data-key="' + key + '" role="gridcell" aria-label="' + m + '월 ' + d.getDate() + '일 기록 ' + cats.length + '건">' +
        '<span class="dnum">' + d.getDate() + '</span>' + bands + more + '</button>';
    }
    $('#grid').innerHTML = html;

    // 이번 달 요약
    var stat = { exercise: 0, symptom: 0, caffeine: 0, hospital: 0 };
    var dates = monthDates(mk);
    dates.forEach(function (k) {
      var dc = dayCats(k, map);
      if (dc.indexOf('exercise') !== -1) stat.exercise++;
      if (dc.indexOf('symptom') !== -1) stat.symptom++;
      if (dc.indexOf('caffeine') !== -1) stat.caffeine++;
      stat.hospital += dayEntries(k, map).filter(function (e) { return e.cat === 'hospital'; }).length;
    });
    $('#msum').innerHTML =
      ['exercise', 'symptom', 'caffeine'].map(function (c) {
        return '<span style="--c:' + CAT[c].color + '"><i></i>' + CAT[c].label + ' <b>' + stat[c] + '일</b></span>';
      }).join('') +
      '<span style="--c:' + CAT.hospital.color + '"><i></i>병원 <b>' + stat.hospital + '회</b></span>';
  }

  /* ---------------- render: timeline ---------------- */
  function renderTimeline() {
    var k = state.selected;
    var map = indexByDate();
    var list = dayEntries(k, map);
    var d = toDate(k);
    var el = $('#tlDate');
    el.innerHTML = fmtLong(k) + (k === TODAY ? '<span class="today-chip">오늘</span>' : '');
    $('#tlSub').textContent = list.length
      ? (k === TODAY ? '오늘 남긴 기록' : '이 날 남긴 기록')
      : '아직 기록이 없어요';
    $('#tlCount').textContent = list.length + '건';

    var cats = dayCats(k, map).sort(function (a, b) { return ORDER.indexOf(a) - ORDER.indexOf(b); });
    $('#tlCats').innerHTML = cats.map(function (c) {
      return '<span class="tl-cat" style="--c:' + CAT[c].color + ';--t:' + CAT[c].tint + ';--d:' + CAT[c].deep + '">' + CAT[c].label + '</span>';
    }).join('');

    if (!list.length) {
      $('#timeline').innerHTML = '<div class="empty"><p>이 날은 기록이 없어요</p><small>아래 한 줄 입력으로 바로 남길 수 있어요</small></div>';
      return;
    }

    var lens = state.lens;
    var html = list.map(function (e) {
      var c = CAT[e.cat];
      var hl = lens && lens.matchedKeys && lens.matchedKeys.has(e.id) ? ' hl' : '';
      var nw = state.newIds.indexOf(e.id) !== -1 ? ' new' : '';
      var meta = e.detail || c.label;
      return '<div class="tl-row' + hl + nw + '" style="--c:' + c.color + ';--t:' + c.tint + ';--d:' + c.deep + '">' +
        '<span class="tl-time">' + e.time + '</span>' +
        '<span class="tl-bar"></span>' +
        '<div class="tl-body"><div class="tl-name">' + (hl ? '<mark>' + esc(e.name) + '</mark>' : esc(e.name)) + '</div>' +
        '<div class="tl-meta">' + esc(meta) + '</div></div>' +
        '<span class="tl-cat" style="--t:' + c.tint + ';--d:' + c.deep + '">' + c.short + '</span></div>';
    }).join('');
    $('#timeline').innerHTML = html;
  }

  /* ---------------- render: lens card + chips ---------------- */
  function renderLens() {
    var mk = state.month;
    var map = indexByDate();
    var dates = monthDates(mk);

    // chips
    var counts = {};
    dates.forEach(function (k) {
      dayEntries(k, map).forEach(function (e) {
        if (e.cat === 'symptom') counts[e.name] = (counts[e.name] || 0) + 1;
      });
    });
    var syms = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 4);
    var PREF = ['눈 가려움', '콧물', '불면', '어깨 담'];
    syms.sort(function (a, b) {
      var ia = PREF.indexOf(a), ib = PREF.indexOf(b);
      if (ia === -1 && ib === -1) return counts[b] - counts[a];
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    $('#symptomChips').innerHTML = syms.length
      ? syms.map(function (s) {
          return '<button type="button" class="chip' + (state.symptom === s ? ' is-on' : '') + '" data-sym="' + esc(s) + '">' + esc(s) + ' <b>' + counts[s] + '</b></button>';
        }).join('')
      : '<span style="font-size:11px;font-weight:600;color:#B78D6F">이 달에는 증상 기록이 없어요</span>';

    $('#lensBar').classList.toggle('is-on', !!state.symptom);
    $('#view-calendar').classList.toggle('lens-on', !!state.symptom);
    $('#lensOff').hidden = !state.symptom;
    var lab = document.querySelector('.lens-label');
    if (lab) lab.style.display = state.symptom ? 'none' : '';

    var card = $('#lensCard');
    if (!state.symptom) { card.hidden = true; card.innerHTML = ''; return; }

    var lens = state.lens || computeLens(state.symptom, dates);
    card.hidden = false;

    if (lens.empty || lens.total === 0) {
      card.className = 'lens-card lc-weak';
      card.innerHTML = '<div class="lc-head"><span class="lc-badge"><i></i>' + esc(state.symptom) + '</span>' +
        '<span class="lc-title">원인 돋보기</span>' +
        '<button class="lc-x" type="button" data-lens-close aria-label="닫기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 5l14 14M19 5 5 19"/></svg></button></div>' +
        '<p class="lc-claim">이 달에는 <b>' + esc(state.symptom) + '</b> 기록이 아직 없어요.</p>' +
        '<p class="lc-note">다른 달로 넘기거나, 증상 칩을 눌러 보세요.</p>';
      return;
    }

    card.className = 'lens-card' + (lens.weak ? ' lc-weak' : '');
    var head = '<div class="lc-head"><span class="lc-badge"><i></i>' + esc(state.symptom) + '</span>' +
      '<span class="lc-title">' + lens.total + '일 기록 · 원인 돋보기</span>' +
      (lens.weak ? '' : '<span class="lc-pct">' + lens.pct + '%</span>') +
      '<button class="lc-x" type="button" data-lens-close aria-label="닫기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 5l14 14M19 5 5 19"/></svg></button></div>';

    var body;
    if (lens.weak) {
      body = '<p class="lc-claim">' + lens.total + '일 중 <b>' + lens.coverage + '일</b>에만 겹치는 항목이 있어요. 아직 뚜렷한 원인은 아니에요.</p>' +
        '<div class="lc-part">' + lens.partial.map(function (p) {
          var pct = Math.round((p[1].size / lens.total) * 100);
          return '<div class="lc-part-row"><span>' + esc(p[0]) + '</span><span class="bar"><i style="width:' + pct + '%"></i></span><span class="num">' + p[1].size + '/' + lens.total + '</span></div>';
        }).join('') + '</div>' +
        '<p class="lc-note">기록이 더 쌓이면 원인이 또렷해져요. 지금은 참고만 해 주세요.</p>';
    } else {
      var allWord = lens.coverage === lens.total ? ' 모두' : '';
      body = '<p class="lc-claim">' + lens.total + '일 중 <b>' + lens.coverage + '일</b>' + allWord + ' 전날·당일에 <mark>' + esc(lens.label) + '</mark>가 겹쳤어요</p>' +
        '<div class="lc-rows">' + lens.rows.slice(0, 3).map(function (r) {
          return '<div class="lc-row"><span class="lc-date">' + md(r.from) + '</span>' +
            '<span class="lc-what">' + esc(r.entry.name) + '</span>' +
            '<span class="lc-arrow">→</span>' +
            '<span class="lc-date">' + md(r.to) + '</span>' +
            '<span class="lc-sym">' + esc(lens.sym) + '</span></div>';
        }).join('') + '</div>' +
        '<p class="lc-note">' + (lens.total <= 3
          ? lens.total + '일치는 아직 적어요. 비슷한 날이 2~3번 더 쌓이면 확실해져요.'
          : '겹치는 날이 더 쌓이면 원인이 또렷해져요. 지금은 참고만 해 주세요.') + '</p>';
    }

    card.innerHTML = head + body;
  }

  /* ---------------- render: episode ---------------- */
  function renderEpisode() {
    var start = '2026-11-18';
    var map = indexByDate();
    var dates = allDatesBetween(start, TODAY);
    var symDays = dates.filter(function (k) {
      return dayEntries(k, map).some(function (e) { return e.cat === 'symptom'; });
    }).length;
    var hosp = dates.reduce(function (n, k) {
      return n + dayEntries(k, map).filter(function (e) { return e.cat === 'hospital'; }).length;
    }, 0);

    $('#epiRange').textContent = '11월 18일 첫 기록 → 오늘까지 ' + diffDays(start, TODAY) + '일';
    $('#epiStats').innerHTML =
      '<div class="epi-stat"><b>' + diffDays(start, TODAY) + '일</b><span>에피소드 기간</span></div>' +
      '<div class="epi-stat"><b>' + symDays + '일</b><span>증상 있던 날</span></div>' +
      '<div class="epi-stat"><b>' + hosp + '회</b><span>병원 진료</span></div>';

    $('#epiList').innerHTML = EPISODES.map(function (ep) {
      var c = CAT[ep.cat];
      return '<div class="epi-item' + (ep.now ? ' now' : '') + '" style="--c:' + c.color + '">' +
        '<div class="epi-card"><div class="epi-date">' + ep.date.replace(/-/g, '.') + ' · ' + DOW[toDate(ep.date).getDay()] + '</div>' +
        '<div class="epi-title"><span class="dot" style="--c:' + c.color + '"></span>' + esc(ep.title) + '</div>' +
        '<div class="epi-desc">' + esc(ep.desc) + '</div>' +
        '<div class="epi-foot">' + ep.pills.map(function (p) {
          return '<span class="epi-pill" style="--t:' + c.tint + ';--d:' + c.deep + '">' + esc(p) + '</span>';
        }).join('') + '<span class="epi-link">' + esc(ep.link) + '</span></div></div></div>';
    }).join('');
  }

  /* ---------------- doctor sheet ---------------- */
  function buildDoctor() {
    var start = addDays(TODAY, -29);
    var win = entries.filter(function (e) { return e.date >= start && e.date <= TODAY; });

    // 증상 빈도
    var symMap = new Map();
    win.forEach(function (e) {
      if (e.cat !== 'symptom') return;
      if (!symMap.has(e.name)) symMap.set(e.name, new Set());
      symMap.get(e.name).add(e.date);
    });
    var syms = Array.from(symMap.entries()).map(function (p) { return { name: p[0], n: p[1].size }; })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 4);
    var maxN = syms.length ? syms[0].n : 1;

    // 약
    var medMap = new Map();
    win.forEach(function (e) {
      if (e.cat !== 'med') return;
      if (!medMap.has(e.name)) medMap.set(e.name, { first: e.date, last: e.date, days: new Set(), detail: e.detail });
      var m = medMap.get(e.name);
      m.days.add(e.date);
      if (e.date < m.first) m.first = e.date;
      if (e.date >= m.last) { m.last = e.date; m.detail = e.detail; }
    });

    // 병원
    var hosp = win.filter(function (e) { return e.cat === 'hospital'; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });

    // 패턴
    var dates30 = allDatesBetween(start, TODAY);
    var lensEye = computeLens('눈 가려움', dates30);
    var lensIns = computeLens('불면', dates30);

    var html = '';

    html += '<div class="doc-sec"><h3>주요 증상 <span class="n">최근 30일</span></h3>' +
      syms.map(function (s) {
        var c = CAT.symptom;
        return '<div class="sx"><span class="sx-name">' + esc(s.name) + '</span>' +
          '<span class="sx-bar"><i style="width:' + Math.max(8, Math.round((s.n / maxN) * 100)) + '%;background:' + (s.name === '불면' ? '#9E8EE0' : c.color) + '"></i></span>' +
          '<span class="sx-n">' + s.n + '<small>일</small></span></div>';
      }).join('') + '</div>';

    // 약: 최근 복용 순
    var meds = Array.from(medMap.entries()).sort(function (a, b) {
      if (a[1].last !== b[1].last) return a[1].last < b[1].last ? 1 : -1;
      return b[1].days.size - a[1].days.size;
    });

    html += '<div class="doc-sec"><h3>복용 중인 약 · 영양제</h3>' +
      meds.map(function (p) {
        var name = p[0], m = p[1];
        var note = name === '유산균'
          ? '최근 ' + md(m.last) + ' · ' + m.days.size + '일 복용'
          : md(m.first) + ' 시작 · ' + m.days.size + '일 복용' +
            (m.last === TODAY && /마지막/.test(m.detail || '') ? ' · 오늘로 마무리' : '');
        return '<div class="doc-item"><span class="k" style="background:' + CAT.med.tint + ';color:' + CAT.med.deep + '">' + md(m.last) + '</span>' +
          '<div class="v"><b>' + esc(name) + '</b><span>' + note + '</span></div></div>';
      }).join('') + '</div>';

    html += '<div class="doc-sec"><h3>진료 · 처방 이력</h3>' +
      (hosp.length ? hosp.map(function (e) {
        return '<div class="doc-item"><span class="k" style="background:' + CAT.hospital.tint + ';color:' + CAT.hospital.deep + '">' + md(e.date) + '</span>' +
          '<div class="v"><b>' + esc(e.name) + '</b><span>' + esc(e.detail) + '</span></div></div>';
      }).join('') : '<div class="doc-item"><div class="v"><span>최근 30일 진료 기록이 없어요.</span></div></div>') + '</div>';

    html += '<div class="doc-sec"><h3>의심 생활 패턴 <span class="n">앱이 찾은 겹침</span></h3>';
    if (!lensEye.empty && !lensEye.weak) {
      html += '<div class="pattern"><div class="pt"><b>' + esc(lensEye.label) + ' → 다음 날 눈 가려움</b><em>' + lensEye.coverage + '/' + lensEye.total + ' · ' + lensEye.pct + '%</em></div>' +
        '<p>눈 가려움이 있던 ' + lensEye.total + '일 모두 전날 야식이 있었어요.</p></div>';
    }
    if (!lensIns.empty && !lensIns.weak) {
      html += '<div class="pattern"><div class="pt"><b>' + esc(lensIns.label) + ' → 불면</b><em>' + lensIns.coverage + '/' + lensIns.total + ' · ' + lensIns.pct + '%</em></div>' +
        '<p>불면이 있던 ' + lensIns.total + '일 모두 전날 카페인이 있었어요 (디카페인 포함).</p></div>';
    }
    html += '</div>';

    html += '<p class="doc-warn">이 화면은 앱에 기록된 내용을 정리한 것이고, 진단이 아닙니다. 증상은 ' +
      (syms.length ? syms.map(function (s) { return s.name + ' ' + s.n + '일'; }).join(', ') : '기록 없음') + ' 순으로 나타났어요.</p>';

    $('#docRange').textContent = '최근 30일 · ' + start.replace(/-/g, '.') + ' – ' + TODAY.slice(5).replace('-', '.');
    $('#docBody').innerHTML = html;
    return { start: start, syms: syms, meds: Array.from(medMap.entries()), hosp: hosp, lensEye: lensEye, lensIns: lensIns };
  }

  function doctorText(d) {
    var lines = ['진료실 요약 (오늘몸)', '최근 30일 · ' + d.start.replace(/-/g, '.') + ' – ' + TODAY.replace(/-/g, '.')];
    lines.push('', '[주요 증상]');
    d.syms.forEach(function (s) { lines.push('· ' + s.name + ' ' + s.n + '일'); });
    lines.push('', '[복용 중인 약 · 영양제]');
    d.meds.forEach(function (p) {
      lines.push('· ' + p[0] + ' — 최근 ' + md(p[1].last) + ', ' + p[1].days.size + '일 복용');
    });
    lines.push('', '[진료 · 처방 이력]');
    d.hosp.forEach(function (e) { lines.push('· ' + e.date.replace(/-/g, '.') + ' ' + e.name + ' — ' + e.detail); });
    lines.push('', '[의심 생활 패턴]');
    if (!d.lensEye.empty && !d.lensEye.weak) lines.push('· ' + d.lensEye.label + ' → 다음 날 눈 가려움 (' + d.lensEye.coverage + '/' + d.lensEye.total + ')');
    if (!d.lensIns.empty && !d.lensIns.weak) lines.push('· ' + d.lensIns.label + ' → 불면 (' + d.lensIns.coverage + '/' + d.lensIns.total + ')');
    return lines.join('\n');
  }

  /* ---------------- parser ---------------- */
  var DICT = [
    { cat: 'exercise', words: ['순환운동', '순환 운동'], name: '순환운동', tags: ['운동', '유산소'] },
    { cat: 'exercise', words: ['산전필테', '산전 필테', '필테'], name: '산전필테', tags: ['운동', '근력'] },
    { cat: 'exercise', words: ['산책'], name: '산책', tags: ['운동', '야외'] },
    { cat: 'exercise', words: ['필라테스'], name: '필라테스', tags: ['운동', '근력'] },
    { cat: 'exercise', words: ['요가', '스트레칭'], name: '스트레칭', tags: ['운동'] },
    { cat: 'symptom', words: ['눈 가려움', '눈가려움', '눈 간지', '눈이 간지', '눈 간지러', '가려움', '눈시림', '눈 시림', '눈이 시'], name: '눈 가려움', tags: ['눈가려움', '알레르기'] },
    { cat: 'symptom', words: ['콧물', '코막힘', '코 막힘', '재채기'], name: '콧물', tags: ['콧물', '비염'] },
    { cat: 'symptom', words: ['불면', '잠이 안', '잠 안', '뒤척', '잠을 못', '잠못'], name: '불면', tags: ['불면', '수면'] },
    { cat: 'symptom', words: ['어깨 담', '어깨담', '담 결', '담결', '어깨 뻐근', '어깨뻐근'], name: '어깨 담', tags: ['어깨담', '근육'] },
    { cat: 'symptom', words: ['두통', '머리 아', '머리아'], name: '두통', tags: ['두통'] },
    { cat: 'food', words: ['떡볶이'], name: '떡볶이', tags: ['야식', '밀가루', '매운맛'] },
    { cat: 'food', words: ['곱창'], name: '곱창', tags: ['야식', '기름진'] },
    { cat: 'food', words: ['차이나', '짜장', '짬뽕', '중국집'], name: '차이나', tags: ['야식', '밀가루'] },
    { cat: 'food', words: ['치킨'], name: '치킨', tags: ['야식', '튀김'] },
    { cat: 'food', words: ['라면'], name: '라면', tags: ['야식', '밀가루'] },
    { cat: 'food', words: ['빵', '케이크', '과자'], name: '빵', tags: ['야식', '밀가루', '당'] },
    { cat: 'food', words: ['피자', '햄버거'], name: '패스트푸드', tags: ['야식', '밀가루'] },
    { cat: 'caffeine', words: ['디카페인'], name: '디카페인 라떼', tags: ['카페인', '디카페인'] },
    { cat: 'caffeine', words: ['아메리카노', '아아', '커피', '라떼', '카페인', '카페'], name: '아메리카노', tags: ['카페인'] },
    { cat: 'med', words: ['소청룡탕'], name: '소청룡탕', tags: ['한약'] },
    { cat: 'med', words: ['유산균'], name: '유산균', tags: ['영양제'] },
    { cat: 'med', words: ['영양제', '비타민'], name: '영양제', tags: ['영양제'] },
    { cat: 'med', words: ['약 먹', '약먹', '복용'], name: '약', tags: ['약'] },
    { cat: 'hospital', words: ['한의원'], name: '한의원', tags: ['병원'] },
    { cat: 'hospital', words: ['이비인후과'], name: '이비인후과', tags: ['병원'] },
    { cat: 'hospital', words: ['병원', '진료', '소아과'], name: '병원', tags: ['병원'] }
  ];

  function toMin(t) { var p = t.split(':'); return (+p[0]) * 60 + (+p[1]); }
  function fromMin(m) { m = Math.max(0, Math.min(23 * 60 + 59, m)); return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }

  function parseTime(text) {
    var m = text.match(/(오전|오후|아침|점심|저녁|밤|새벽)?\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/);
    if (m) {
      var h = +m[2], mi = m[3] ? +m[3] : 0, ap = m[1] || '';
      if (/오후|저녁|밤/.test(ap) && h < 12) h += 12;
      if (/오전|새벽/.test(ap) && h === 12) h = 0;
      if (h > 23) h = 23;
      return pad(h) + ':' + pad(mi);
    }
    if (/새벽/.test(text)) return '02:30';
    if (/아침/.test(text)) return '08:10';
    if (/점심/.test(text)) return '12:40';
    if (/오후/.test(text)) return '15:00';
    if (/저녁/.test(text)) return '19:30';
    if (/밤|야식/.test(text)) return '22:30';
    return null;
  }

  function parseLine(text) {
    var segs = text.split(/\s*(?:,|、|\n|·|그리고|하고|먹고|마시고|갔고|더니|해서)\s*/g);
    var out = [];
    segs.forEach(function (seg) {
      var t = seg.trim();
      if (!t) return;
      var hit = null;
      for (var i = 0; i < DICT.length && !hit; i++) {
        for (var j = 0; j < DICT[i].words.length; j++) {
          if (t.indexOf(DICT[i].words[j]) !== -1) { hit = DICT[i]; break; }
        }
      }
      if (!hit) return;
      var detail = '';
      var mins = t.match(/(\d{1,3})\s*분/);
      if (mins && hit.cat === 'exercise') detail = mins[1] + '분';
      if (hit.cat === 'food') detail = /야식|밤|자다/.test(t) ? '야식' : '식사';
      if (hit.cat === 'caffeine') detail = '1잔';
      var time = parseTime(t);
      out.push({ cat: hit.cat, name: hit.name, tags: hit.tags.slice(), detail: detail, time: time });
    });

    // 시간을 안 쓴 항목은 '지금'부터 앞선 기록 뒤로 이어 붙인다
    var cursor = 22 * 60 + 23;
    out.forEach(function (o) { if (o.time && toMin(o.time) > cursor) cursor = toMin(o.time); });
    out.forEach(function (o) {
      if (!o.time) { cursor += 6; o.time = fromMin(cursor); }
    });
    return out;
  }

  /* ---------------- toast ---------------- */
  var toastTimer = null;
  function showToast(msg, undoIds) {
    var toast = $('#toast');
    toast.innerHTML = '<span class="tk"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg><span>' + esc(msg) + '</span></span>' +
      (undoIds && undoIds.length ? '<button type="button" id="undoBtn">되돌리기</button>' : '');
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, undoIds ? 5600 : 3200);
    if (undoIds && undoIds.length) {
      $('#undoBtn').addEventListener('click', function () {
        entries = entries.filter(function (e) { return undoIds.indexOf(e.id) === -1; });
        state.newIds = [];
        refreshLens();
        renderAll();
        toast.hidden = true;
        showToast('되돌렸어요', null);
      });
    }
  }

  /* ---------------- actions ---------------- */
  function refreshLens() {
    if (!state.symptom) { state.lens = null; return; }
    state.lens = computeLens(state.symptom, monthDates(state.month));
  }

  function renderAll() {
    renderCalendar();
    renderTimeline();
    renderLens();
    renderEpisode();
  }

  function selectDate(k) {
    state.selected = k;
    renderCalendar();
    renderTimeline();
  }

  function toggleLens(sym) {
    if (state.symptom === sym) { state.symptom = null; state.lens = null; }
    else { state.symptom = sym; refreshLens(); }
    renderCalendar();
    renderTimeline();
    renderLens();
  }

  function submitLine(text) {
    var parsed = parseLine(text);
    if (!parsed.length) {
      showToast('어떤 기록인지 못 알아들었어요 · "떡볶이 먹고 눈 간지러움"처럼 써 보세요', null);
      return;
    }
    var added = parsed.map(function (p, i) {
      var e = { id: 'n' + (++uid), date: TODAY, time: p.time, cat: p.cat, name: p.name, tags: p.tags, detail: p.detail };
      entries.push(e);
      return e;
    });
    state.month = TODAY.slice(0, 7);
    state.selected = TODAY;
    state.newIds = added.map(function (e) { return e.id; });
    refreshLens();
    renderAll();
    $('#lineInput').value = '';
    showToast(added.length + '건 기록했어요 · ' + added.map(function (e) { return CAT[e.cat].short + ' ' + e.name; }).join(', '),
      added.map(function (e) { return e.id; }));
    setTimeout(function () { state.newIds = []; }, 2600);
  }

  /* ---------------- events ---------------- */
  function setView(v) {
    state.view = v;
    $('#seg').setAttribute('data-view', v);
    Array.prototype.forEach.call(document.querySelectorAll('.seg-btn'), function (b) {
      var on = b.getAttribute('data-view') === v;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('#view-calendar').hidden = v !== 'calendar';
    $('#view-episode').hidden = v !== 'episode';
    $('#composer').style.display = v === 'calendar' ? '' : 'none';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openDoctor() {
    openDoctor._data = buildDoctor();
    $('#backdrop').hidden = false;
    $('#doctorSheet').hidden = false;
    document.body.style.overflow = 'hidden';
    $('#docBody').scrollTop = 0;
  }
  function closeDoctor() {
    $('#backdrop').hidden = true;
    $('#doctorSheet').hidden = true;
    document.body.style.overflow = '';
  }

  function shiftMonth(n) {
    var y = +state.month.split('-')[0], m = +state.month.split('-')[1] + n;
    var d = new Date(y, m - 1, 1);
    var key = d.getFullYear() + '-' + pad(d.getMonth() + 1);
    state.month = key;
    var dates = monthDates(key);
    var map = indexByDate();
    var hasSel = dates.indexOf(state.selected) !== -1;
    if (!hasSel) {
      var withData = dates.filter(function (k) { return dayEntries(k, map).length; });
      state.selected = withData.length ? withData[withData.length - 1] : dates[0];
    }
    refreshLens();
    renderCalendar();
    renderTimeline();
    renderLens();
  }

  function bind() {
    document.querySelectorAll('.seg-btn').forEach(function (b) {
      b.addEventListener('click', function () { setView(b.getAttribute('data-view')); });
    });

    $('#prevMonth').addEventListener('click', function () { shiftMonth(-1); });
    $('#nextMonth').addEventListener('click', function () { shiftMonth(1); });

    $('#grid').addEventListener('click', function (ev) {
      var cell = ev.target.closest('.day');
      if (!cell) return;
      var k = cell.getAttribute('data-key');
      if (k.slice(0, 7) !== state.month) { state.month = k.slice(0, 7); state.selected = k; refreshLens(); renderCalendar(); renderTimeline(); renderLens(); return; }
      selectDate(k);
    });

    $('#symptomChips').addEventListener('click', function (ev) {
      var chip = ev.target.closest('.chip');
      if (!chip) return;
      toggleLens(chip.getAttribute('data-sym'));
    });

    $('#lensOff').addEventListener('click', function () {
      state.symptom = null; state.lens = null;
      renderCalendar(); renderTimeline(); renderLens();
    });

    $('#lensCard').addEventListener('click', function (ev) {
      if (ev.target.closest('[data-lens-close]')) {
        state.symptom = null; state.lens = null;
        renderCalendar(); renderTimeline(); renderLens();
      }
    });

    $('#presets').addEventListener('click', function (ev) {
      var p = ev.target.closest('.preset');
      if (!p) return;
      var text = p.getAttribute('data-text');
      var input = $('#lineInput');
      input.value = text;
      input.focus();
      setTimeout(function () { submitLine(text); }, 220);
    });

    $('#composerForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var t = $('#lineInput').value.trim();
      if (!t) { $('#lineInput').focus(); return; }
      submitLine(t);
    });

    var recording = false;
    var micSamples = [
      '밤 11시에 떡볶이 먹고 자다가 눈이 간지러웠어',
      '오후 3시 디카페인 라떼, 밤에 눈 가려움',
      '산전필테 40분 하고 왔어',
      '아침에 소청룡탕 먹고 콧물이 줄었어'
    ];
    $('#micBtn').addEventListener('click', function () {
      if (recording) return;
      recording = true;
      $('#micBtn').classList.add('rec');
      $('#listen').hidden = false;
      $('#listenText').textContent = '듣고 있어요…';
      var pick = micSamples[Math.floor(Math.random() * micSamples.length)];
      setTimeout(function () {
        $('#lineInput').value = pick;
        $('#micBtn').classList.remove('rec');
        $('#listenText').textContent = '이렇게 들렸어요 · 전송을 눌러 주세요';
        setTimeout(function () { $('#listen').hidden = true; recording = false; }, 1600);
      }, 1400);
    });

    $('#doctorBtn').addEventListener('click', openDoctor);
    $('#backdrop').addEventListener('click', closeDoctor);
    $('#docClose').addEventListener('click', closeDoctor);
    $('#docDone').addEventListener('click', closeDoctor);
    $('#docCopy').addEventListener('click', function () {
      var text = doctorText(openDoctor._data || buildDoctor());
      var done = function () { showToast('요약을 복사했어요 · 문자로 붙여넣기 하세요', null); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { showToast('복사가 막혔어요. 화면을 그대로 보여주세요', null); });
      } else {
        var ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { showToast('복사가 막혔어요. 화면을 그대로 보여주세요', null); }
        document.body.removeChild(ta);
      }
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !$('#doctorSheet').hidden) closeDoctor();
    });

    window.addEventListener('resize', function () {
      if ($('#doctorSheet').hidden) document.body.style.overflow = '';
    });
  }

  /* ---------------- init ---------------- */
  function init() {
    bind();
    state.selected = TODAY;
    renderAll();
    // 오늘 기록 살짝 강조
    setTimeout(function () { state.newIds = []; }, 10);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 디버그용 (검증 스크립트에서 사용)
  window.__todayLog = { entries: function () { return entries; }, state: state, parseLine: parseLine };
})();
