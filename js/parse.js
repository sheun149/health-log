/* =========================================================
   바디체크 (v8) — 한 줄 입력 파서
   "오후 3시 디카페인 라떼, 밤에 눈 가려움"
   "아침 혈압 118에 76" · "오늘 생리 시작" · "유독 피곤함"
   ========================================================= */
(function (HL) {
  'use strict';

  const toMin = t => { const p = String(t).split(':'); return (+p[0]) * 60 + (+p[1] || 0); };
  const fromMin = m => {
    m = HL.clamp(m, 0, 23 * 60 + 59);
    return HL.pad(Math.floor(m / 60)) + ':' + HL.pad(m % 60);
  };
  HL.toMin = toMin; HL.fromMin = fromMin;

  function parseTime(text) {
    let m = text.match(/(오전|오후|아침|점심|저녁|밤|새벽|낮)\s*(\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분)?/);
    if (m) {
      let h = +m[2], mi = m[3] ? +m[3] : 0;
      const ap = m[1];
      if (/오후|저녁|밤/.test(ap) && h < 12) h += 12;
      if (/오전|새벽/.test(ap) && h === 12) h = 0;
      return HL.pad(HL.clamp(h, 0, 23)) + ':' + HL.pad(HL.clamp(mi, 0, 59));
    }
    m = text.match(/(\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분)?/);
    if (m) {
      let h = +m[1];
      if (h >= 1 && h <= 7) h += 12; // "3시" → 오후 3시
      return HL.pad(HL.clamp(h, 0, 23)) + ':' + HL.pad(+(m[2] || 0));
    }
    if (/새벽/.test(text)) return '02:30';
    if (/오전/.test(text)) return '10:00';
    if (/아침/.test(text)) return '08:10';
    if (/점심/.test(text)) return '12:40';
    if (/오후/.test(text)) return '15:00';
    if (/저녁/.test(text)) return '19:30';
    if (/야식|자기 전/.test(text)) return '22:30';
    if (/밤/.test(text)) return '21:00';
    return null;
  }
  HL.parseTime = parseTime;

  /* 혈압 — '혈압'이라는 말 없이도 수치만으로 알아듣는다(v22).
     '120/80' · '120에 80' · '118하고 76' · '120 80 mmHg' · '수축기 120 이완기 80' */
  const BP_MMHG = '(?:mmHg|mmhg|MMHG|밀리미터\\s*수은주)';   /* 문자열 — 다른 정규식에 이어 붙인다 */
  function bpPair(a, b) {
    if (!(a >= 60 && a <= 260 && b >= 30 && b <= 170)) return null;
    if (Math.max(a, b) - Math.min(a, b) < 8) return null;   /* 120 120 같은 같은 값은 혈압이 아니다 */
    return { sys: Math.max(a, b), dia: Math.min(a, b) };
  }

  function parseBP(raw) {
    let sys = null, dia = null, pulse = null;
    let m = raw.match(/혈압[^\d]{0,8}(\d{2,3})\s*(?:\/|에|하고|,|\s)\s*(\d{2,3})/);
    if (!m) m = raw.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
    if (!m) m = new RegExp('(\\d{2,3})\\s*(?:에|하고|,)\\s*(\\d{2,3})\\s*' + BP_MMHG).exec(raw);
    if (!m) m = new RegExp('(\\d{2,3})\\s+(\\d{2,3})\\s*' + BP_MMHG).exec(raw);
    if (!m) m = raw.match(/수축기[^\d]{0,4}(\d{2,3})[^\d]{1,8}이완기[^\d]{0,4}(\d{2,3})/);
    if (!m) {
      /* 단위도 '혈압'도 없이 '120에 80'만 — 값이 혈압 범위일 때만 (분·개·원 같은 단위가 붙으면 제외) */
      const n = raw.match(/(\d{2,3})\s*(?:에|하고)\s*(\d{2,3})(?!\d)(?!\s*(?:분|시간|개|잔|회|번|세트|원|kg|㎏|g|ml|L|명|살|일|%))/);
      if (n && +n[1] >= 80 && +n[2] >= 40 && Math.abs(+n[1] - +n[2]) >= 15) m = n;
    }
    if (m) {
      const pr = bpPair(+m[1], +m[2]);
      if (pr) { sys = pr.sys; dia = pr.dia; }
    }
    const p = raw.match(/(?:맥박|심박수?|맥박수|맥)\s*(?:은|이|는|:)?\s*(\d{2,3})/) ||
      raw.match(/(\d{2,3})\s*(?:bpm|BPM|비피엠)/);
    if (p && +p[1] >= 30 && +p[1] <= 220) pulse = +p[1];
    /* 맥박만 있고 혈압 수치가 없으면 혈압 기록으로 만들지 않는다(평균·차트가 빈 혈압을 세지 않게) */
    return sys ? { sys, dia, pulse } : null;
  }

  function sleepIn(text) {
    if (/낮잠/.test(text)) return null;   // v38 — 낮잠은 napOf가 따로 처리한다
    /* v33 — '6.5시간'·'6.5h'처럼 소수 시간·h 단위도 수면 시간으로 */
    let m = text.match(/(수면|숙면|잠|잤|자고)[^\d]{0,8}(\d{1,2}(?:\.\d{1,2})?)\s*(?:시간|h\b|H\b)(?:\s*(\d{1,2})\s*분)?/);
    let h, mi;
    if (m) { h = +m[2]; mi = +(m[3] || 0); }
    else {
      m = text.match(/(\d{1,2}(?:\.\d{1,2})?)\s*(?:시간|h\b|H\b)(?:\s*(\d{1,2})\s*분)?[^\d]{0,8}(?:잤|잠들|수면|자고)/);
      if (!m) return null;
      h = +m[1]; mi = +(m[2] || 0);
    }
    if (h > 16) return null;
    if (!/^\d+$/.test(String(h))) { const whole = Math.floor(h); mi += Math.round((h - whole) * 60); h = whole; }
    else if (/(^|[^\d.])\d{1,2}\s*시간\s*반/.test(text)) { h += 0.5; mi = 0; }
    let wakes = null;
    const w = text.match(/(\d{1,2})\s*번\s*(?:깼|깸|깨|깨서|깨어)/);
    if (w) wakes = +w[1];
    let quality = '';
    if (/(푹 잤|푹잤|깊이 잤|잘 잤|개운|숙면)/.test(text)) quality = '좋음';
    else if (SLEEP_BAD_W.test(text)) quality = '설침';
    const hours = Math.round((h + mi / 60) * 100) / 100;
    return { hours, mins: mi, wakes, quality, detail: h + '시간' + (mi ? ' ' + mi + '분' : '') };
  }

  /* ---------------- 잠든 · 일어난 시각 (v15) ---------------- */
  /* 문장 안의 시각을 순서대로 뽑는다 — '밤 12시', '11시 반', '23:30', '7시 30분' */
  function timeTokens(text) {
    const out = [];
    let m;
    const re1 = /(\d{1,2})\s*:\s*(\d{2})(?!\d)/g;
    while ((m = re1.exec(text))) {
      out.push({ start: m.index, end: m.index + m[0].length, h: +m[1], mi: +m[2], ap: '', raw: m[0] });
    }
    const re2 = /(오전|오후|아침|점심|저녁|밤|새벽|낮)?\s*(\d{1,2})\s*시(?!간)(?:\s*(반|\d{1,2}\s*분))?\s*(쯤|즈음|경)?/g;
    while ((m = re2.exec(text))) {
      const s = m.index, e = m.index + m[0].length;
      if (out.some(t => s < t.end && t.start < e)) continue;
      const mi = m[3] === '반' ? 30 : m[3] ? (parseInt(m[3], 10) || 0) : 0;
      out.push({ start: s, end: e, h: +m[2], mi: mi, ap: m[1] || '', raw: m[0].trim() });
    }
    return out.sort((a, b) => a.start - b.start);
  }

  const SLEEP_START_W = /(자서|자고|잤|잠들|취침|자는|잠자리|눕|누워|누웠|잘\s*때|잠에\s*들|자러)/;
  const SLEEP_END_W = /(일어났|일어나|일어|기상|깨어|깨서|깼|눈\s*떴|눈떴|눈\s*뜸)/;
  const SLEEP_HINT = /(수면|숙면|잠|잤|자서|자고|자는|취침|기상|일어|깨|깼|눕|누워|눈\s*떴|눈떴|눈\s*뜸|눈뜸|자러)/;
  /* '못 자다가'·'뒤척'·'잠귀'처럼 수면 질이 나빴다는 말 */
  const SLEEP_BAD_W = /(설쳤|설쳐|설침|뒤척|자주 깨|자꾸 깨|뒤척임|못\s*자|못잤|못\s*잤|한참\s*못|잠귀|자다\s*깸|자다\s*깨)/;

  /* v17 — 날짜말: '어젯밤 11시 취침'은 어제, '오늘 아침 7시 기상'은 오늘 */
  const PREV_DAY_W = /(어젯밤|어젠밤|어제\s*밤|어제|간밤|지난\s*밤|지난밤|어저께)/;
  const NIGHT_W = /(어젯밤|어젠밤|어제\s*밤|간밤|지난\s*밤|지난밤)/;

  /* ---------------- 날짜말 (v20) ----------------
     달력에서 12/16을 골라 둔 상태에서 한 줄로 기록하면 그 날짜로 들어간다.
     문장에 날짜를 직접 쓰면 그쪽이 이긴다 — '오늘'은 실제 오늘, '어제'는 고른 날짜의 전날,
     '그제'는 이틀 전, '내일'은 다음 날, '12/16'·'12월 16일'은 그 날짜. */
  const TODAY_W = /(오늘|금일)/;
  const GGEU_W = /(그저께|그끄저께|그끄제|그제)/;
  const NEXT_DAY_W = /(내일|모레|명일)/;

  /* '12월 16일' · '12/16' — 혈압 118/76처럼 수치에 붙은 슬래시는 날짜로 보지 않는다 */
  function explicitDate(text, base) {
    let mo = 0, dy = 0;
    const m = text.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
    if (m) { mo = +m[1]; dy = +m[2]; }
    if (!mo) {
      const re = /(^|[^\d/])(\d{1,2})\s*\/\s*(\d{1,2})(?![\d/])/g;
      let s;
      while ((s = re.exec(text))) {
        const at = s.index + s[1].length;
        const before = text.slice(Math.max(0, at - 8), at);
        if (/혈압|맥박|심박|체중|몸무게|인바디|체지방|골격근|내장지방/.test(before)) continue;
        mo = +s[2]; dy = +s[3];
        break;
      }
    }
    if (!mo || mo > 12 || dy < 1 || dy > 31) return null;
    const y = +String(base).slice(0, 4);
    const mk = yy => yy + '-' + HL.pad(mo) + '-' + HL.pad(dy);
    let k = mk(y);
    if (HL.toDate(k).getDate() !== dy) return null;          /* 2/30 같은 날짜 거르기 */
    /* 연말·연초를 넘는 날짜말은 가까운 쪽 해로 */
    if (HL.diffDays(k, base) > 200) k = mk(y + 1);
    else if (HL.diffDays(base, k) > 200) k = mk(y - 1);
    return k;
  }

  /* 문장에 날짜말이 있으면 그 날짜, 없으면 null (고른 날짜를 그대로 쓴다) */
  function dayFromText(text, base) {
    const ex = explicitDate(text, base);
    if (ex) return ex;
    if (GGEU_W.test(text)) return HL.addDays(base, -2);
    if (PREV_DAY_W.test(text)) return HL.addDays(base, -1);
    if (NEXT_DAY_W.test(text)) return HL.addDays(base, 1);
    if (TODAY_W.test(text)) return realToday(text, base) ? HL.today() : base;
    return null;
  }

  /* '오늘'을 실제 오늘로 볼지 — 문장에 다른 날짜말(어젯밤·그제·내일·12/16)이 같이 있으면
     고른 날짜를 기준으로 한 이야기로 보고 '오늘'을 고른 날짜로 읽는다.
     (12/16을 고른 채 "어젯밤 11시에 자서 오늘 7시에 일어났어" → 12/15 23:00 → 12/16 07:00) */
  function realToday(text, base) {
    return !(PREV_DAY_W.test(text) || GGEU_W.test(text) || NEXT_DAY_W.test(text) || explicitDate(text, base));
  }
  HL.dayFromText = dayFromText;
  HL.realTodayWord = realToday;

  /* "11시 반에 자서 6시 반에 일어났어" · "밤 12시 취침 7시 기상" · "23:30~06:30 수면"
     v16 — "아침 기상 7시"처럼 기상·취침 중 하나만 말한 단독 시각도 잡는다.
     partial: start만 있으면 { start, end: null }, end만 있으면 { start: null, end }
     v17 — 잠든 날짜(startDate) · 일어난 날짜(endDate)까지 잡는다. */
  function sleepWindow(text, day, dayDefault, todayReal) {
    if (!SLEEP_HINT.test(text)) return null;
    if (/낮잠/.test(text)) return null;   /* v38 — 낮잠은 napOf가 따로 처리한다 */
    const base = day || HL.today();
    const dflt = dayDefault || base;     /* 날짜말이 시각에 안 붙어 있으면 이 날짜(v20) */
    const toks = timeTokens(text);
    if (!toks.length) return null;
    let s = null, e = null;
    toks.forEach((t, i) => {
      const tail = text.slice(t.end, i + 1 < toks.length ? toks[i + 1].start : Math.min(text.length, t.end + 12));
      const head = text.slice(Math.max(0, t.start - 7), t.start);
      if (!s && (SLEEP_START_W.test(tail) || SLEEP_START_W.test(head))) s = t;
      else if (!e && (SLEEP_END_W.test(tail) || SLEEP_END_W.test(head))) e = t;
    });

    /* 단독 기상·취침 시각 (v16) — 역할 키워드가 붙은 시각 하나면 그쪽만 채운다.
       역할을 모르는 시각 하나(예: "오후 3시 미팅")는 수면으로 판단하지 않는다. */
    if (toks.length === 1) {
      const t0 = toks[0];
      if (s && !e) {
        const h = hourRole(t0, 'start');
        return {
          start: fmtClock(h, t0.mi), end: null, partial: true,
          startDate: dateNear(t0, h), detail: '취침 ' + fmtClock(h, t0.mi)
        };
      }
      if (e && !s) {
        const h = hourRole(t0, 'end');
        return {
          start: null, end: fmtClock(h, t0.mi), partial: true,
          endDate: dateNear(t0, h), detail: '기상 ' + fmtClock(h, t0.mi)
        };
      }
      return null;
    }

    /* "23:30~06:30 수면"처럼 말이 없으면 앞이 잠든 시각, 뒤가 일어난 시각 */
    if (!s || !e || s === e) {
      s = s || toks[0];
      e = (e && e !== s) ? e : toks.filter(t => t !== s)[0];
    }
    if (!s || !e) return null;

    const sH = hourRole(s, 'start'), eH = hourRole(e, 'end');
    const sMin = sH * 60 + Math.min(59, s.mi);
    const eMin = eH * 60 + Math.min(59, e.mi);
    let sd = dateNear(s, sH), ed = dateNear(e, eH);
    /* 같은 날 23:30 → 07:00은 자정을 넘긴 것 → 잠든 날짜를 전날로 */
    if (sd === ed && eMin <= sMin) sd = HL.addDays(ed, -1);
    let d = HL.diffDays(sd, ed) * 1440 + (eMin - sMin);
    if (d < 10 || d > 20 * 60) {          /* 날짜말이 시각과 안 맞으면 같은 날로 본다 */
      sd = ed;
      d = eMin - sMin;
      if (d <= 0) d += 24 * 60;
    }
    if (d < 10 || d > 20 * 60) return null;
    const hh = Math.floor(d / 60), mm = d % 60;
    return {
      start: HL.pad(Math.floor(sMin / 60) % 24) + ':' + HL.pad(sMin % 60),
      end: HL.pad(Math.floor(eMin / 60) % 24) + ':' + HL.pad(eMin % 60),
      startDate: sd, endDate: ed,
      mins: mm, hours: Math.round((d / 60) * 100) / 100, cross: sd !== ed,
      detail: hh + '시간' + (mm ? ' ' + mm + '분' : '')
    };

    /* 시각 옆에 붙은 날짜말로 그 시각의 날짜를 정한다.
       '어젯밤 12시'·'어젯밤 2시'처럼 자정 직후를 가리키는 말은 오늘 새벽으로 본다. */
    function dateNear(t, hour) {
      const near = text.slice(Math.max(0, t.start - 9), Math.min(text.length, t.end + 3));
      if (NIGHT_W.test(near) && hour < 5) return base;
      if (PREV_DAY_W.test(near)) return HL.addDays(base, -1);
      if (GGEU_W.test(near)) return HL.addDays(base, -2);
      if (NEXT_DAY_W.test(near)) return HL.addDays(base, 1);
      if (TODAY_W.test(near)) return todayReal ? HL.today() : base;
      return dflt;
    }

    /* 시각 → 0~23시 역할별 보정 */
    function hourRole(t, role) {
      let h = t.h;
      if (/밤/.test(t.ap) && h === 12) h = 0;
      else if (/밤|새벽/.test(t.ap) && role === 'start' && h >= 1 && h <= 5) h = h;   /* '밤 2시' = 02:00 */
      else if (/오후|저녁|밤/.test(t.ap) && h < 12) h += 12;
      else if (/오전|새벽|아침/.test(t.ap) && h === 12) h = 0;
      else if (!t.ap && role === 'start') {
        if (h === 12) h = 0;
        else if (h >= 6 && h <= 11) h += 12;   /* '11시에 자서' → 23시 */
      }
      return HL.clamp(h, 0, 23);
    }
    function fmtClock(h, mi) {
      return HL.pad(HL.clamp(h, 0, 23)) + ':' + HL.pad(Math.min(59, mi || 0));
    }
  }

  /* ---------------- v38 — 낮잠 ----------------
     "낮잠 40분" · "낮잠 1시간 30분" · "낮잠 1시간 반" · "오후 2시 낮잠 1시간"
     · "오후 2시~3시반 낮잠" · "어제 낮잠 30분" → 수면(cat sleep) + sleepKind 'nap'
     예전에는 '낮잠'이 증상 '졸림' 키워드라 "낮잠 40분"도 졸림으로 잘못 들어갔다. */
  function napFmt(hours) {
    const total = Math.round(hours * 60), hh = Math.floor(total / 60), mm = total % 60;
    if (!hh) return mm + '분';
    return hh + '시간' + (mm ? ' ' + mm + '분' : '');
  }
  function napOf(text, base, day) {
    const at = text.indexOf('낮잠');
    if (at === -1) return null;
    const len = text.length;
    const spans = [[at, at + 2]];
    const allTok = timeTokens(text);
    const overlapsTok = (a, b) => allTok.some(t => a < t.end && t.start < b);
    const connGap = s => /^[\s~∼〜\-–—]*(?:부터|에서|에)?[\s~∼〜\-–—]*$/.test(s) && s.length <= 8;
    /* 낮잠 길이: '40분' · '1시간 30분' · '1시간 반' · '한 시간 반' — '오후 2시 30분'의 30분은 시각이므로 거른다.
       낮잠과 연결어만 두고 붙어 있는 것 중 가장 가까운 것을 고른다("수면 7시간, 낮잠 1시간"에서 7시간은 수면 길이). */
    let hours = null, detail = '', durSpan = null;
    const KOR_H = { '한': 1, '하나': 1, '두': 2, '둘': 2, '세': 3, '셋': 3, '네': 4, '넷': 4, '다섯': 5 };
    const re = /(?:(\d{1,2})\s*시간(?:\s*(\d{1,2})\s*분)?|(한|하나|두|둘|세|셋|네|넷|다섯)\s*시간)\s*(반)?|(\d{1,3})\s*분/g;
    const durCands = [];
    let m;
    while ((m = re.exec(text))) {
      const a = m.index, b = a + m[0].length;
      if (overlapsTok(a, b)) continue;
      if (b <= at - 16 || a >= at + 2 + 24) continue;
      if (a >= at + 2) { if (!connGap(text.slice(at + 2, a))) continue; }
      else if (b <= at) { if (!connGap(text.slice(b, at))) continue; }
      else continue;
      let h = 0, mi = 0;
      if (m[5]) { mi = +m[5]; }
      else {
        h = m[1] ? +m[1] : (KOR_H[m[3]] || 0);
        mi = m[2] ? +m[2] : 0;
        if (m[4]) h += 0.5;             /* '1시간 반' */
      }
      if (mi >= 60 || h > 12) continue;
      const mins = h * 60 + mi;
      if (mins < 5 || mins > 12 * 60) continue;
      durCands.push({ a: a, b: b, hours: Math.round((mins / 60) * 100) / 100, dist: Math.abs((a + b) / 2 - at) });
    }
    if (durCands.length) {
      durCands.sort((x, y) => x.dist - y.dist);
      durSpan = [durCands[0].a, durCands[0].b];
      hours = durCands[0].hours; detail = napFmt(hours); spans.push(durSpan);
    }
    /* 낮잠·길이 덩어리 바로 옆(연결어만 사이에 둔) 시각 토큰만 이 낮잠의 시각으로 본다.
       "낮잠 30분, 오후 3시 산책"의 '오후 3시'는 쉼표로 떨어져 있어 낮잠 시각이 아니다. */
    const clEnd = durSpan && durSpan[0] >= at ? durSpan[1] : at + 2;
    const clStart = durSpan && durSpan[1] <= at ? durSpan[0] : at;
    const after = [];
    let curE = clEnd;
    allTok.forEach(t => {
      if (after.length >= 2 || t.start < clEnd) return;
      if (connGap(text.slice(curE, t.start))) { after.push(t); curE = t.end; }
    });
    const before = [];
    let curS = clStart;
    for (let i = allTok.length - 1; i >= 0 && before.length < 2; i--) {
      const t = allTok[i];
      if (t.end > clStart) continue;
      if (connGap(text.slice(t.end, curS))) { before.unshift(t); curS = t.start; }
    }
    const toks = (before.length + after.length <= 2) ? before.concat(after)
      : (before.length >= 2 ? before.slice(-2) : before.concat(after).slice(0, 2));
    const napDateOf = t => {
      const nearTxt = text.slice(Math.max(0, t.start - 9), Math.min(len, t.end + 3));
      if (PREV_DAY_W.test(nearTxt)) return HL.addDays(base, -1);
      if (GGEU_W.test(nearTxt)) return HL.addDays(base, -2);
      if (NEXT_DAY_W.test(nearTxt)) return HL.addDays(base, 1);
      if (TODAY_W.test(nearTxt)) return base;
      return day || base;
    };
    const hourOf = (t, isEnd, sH) => {
      let h = t.h;
      if (/밤/.test(t.ap) && h === 12) h = 0;
      else if (/오후|저녁|밤|낮/.test(t.ap) && h < 12) h += 12;
      else if (/오전|새벽|아침/.test(t.ap) && h === 12) h = 0;
      else if (!t.ap) {
        if (isEnd && sH != null && sH >= 12 && h < 12) h += 12;   /* 2시~3시반 → 14:00~15:30 */
        else if (h >= 1 && h <= 7) h += 12;                        /* '낮잠 2시' → 오후 2시 */
      }
      return HL.clamp(h, 0, 23);
    };
    let sleepStart = null, sleepEnd = null, sd = '', ed = '', onlyEnd = false;
    if (toks.length >= 1) {
      const t0 = toks[0];
      spans.push([t0.start, t0.end]);
      if (toks.length >= 2) {
        const t1 = toks[1];
        spans.push([t1.start, t1.end]);
        const sH = hourOf(t0, false, null), eH = hourOf(t1, true, sH);
        const sM = sH * 60 + Math.min(59, t0.mi), eM = eH * 60 + Math.min(59, t1.mi);
        sleepStart = HL.pad(sH) + ':' + HL.pad(Math.min(59, t0.mi));
        sleepEnd = HL.pad(eH) + ':' + HL.pad(Math.min(59, t1.mi));
        sd = napDateOf(t0); ed = napDateOf(t1);
        if (sd === ed && eM <= sM) ed = HL.addDays(sd, 1);   /* 자정을 넘긴 낮잠 */
        let d = HL.diffDays(sd, ed) * 1440 + (eM - sM);
        if (d < 5 || d > 12 * 60) {                         /* 순서가 뒤집힌 시각은 같은 날로 본다 */
          ed = sd; d = eM - sM;
          if (d < 5) { sleepEnd = null; ed = ''; d = 0; }
        }
        if (d >= 5 && d <= 12 * 60) { hours = Math.round((d / 60) * 100) / 100; detail = napFmt(hours); }
      } else {
        onlyEnd = /(까지|쯤 일어|기상|깼|깬)/.test(text.slice(t0.end, t0.end + 5));
        const h0 = hourOf(t0, onlyEnd, null);
        const clock = HL.pad(h0) + ':' + HL.pad(Math.min(59, t0.mi));
        const d0 = napDateOf(t0);
        if (onlyEnd) { sleepEnd = clock; ed = d0; } else { sleepStart = clock; sd = d0; }
      }
    }
    const explicit = toks.length > 0;
    const date = ed || sd || day || base;
    const time = sleepEnd || sleepStart || '14:00';
    return {
      hours: hours, detail: detail || (hours != null ? napFmt(hours) : ''),
      sleepStart: sleepStart, sleepEnd: sleepEnd,
      sleepStartDate: sd || null, sleepEndDate: ed || null,
      date: date, time: time, timeStated: explicit,
      spans: spans
    };
  }

  /* v17 — '기상 직후'·'일어나자마자'·'눈 뜨자마자'가 붙은 항목은 일어난 시각 바로 뒤로 시각을 잡는다 */
  const WAKE_SOON_W = /(기상\s*(?:직후|바로\s*뒤|한\s*참\s*뒤)|기상\s*후|일어나자마자|일어\s+나자마자|일어나서\s*바로|눈\s*뜨자마자|눈뜨자마자|눈\s*뜨고\s*바로|깬\s*(?:직후|바로)|잠\s*깨자마자|깨어나자마자|일어난\s*직후|일어나자\s*마자)/;

  function wakeMeta(text) {
    const w = text.match(/(\d{1,2})\s*번\s*(?:깼|깸|깨|깨서|깨어)/);
    let quality = '';
    if (/(푹 잤|푹잤|깊이 잤|잘 잤|개운|숙면)/.test(text)) quality = '좋음';
    else if (SLEEP_BAD_W.test(text)) quality = '설침';
    return { wakes: w ? +w[1] : null, quality: quality };
  }

  /* ---------------- 체중 · 인바디 ----------------
     v22 — 단위만 말해도 체중으로 알아듣는다: "60kg" · "60 kg" · "58.4킬로" · "60㎏"
     다만 골격근량 24kg · 체지방량 15kg 같은 다른 항목이나 스쿼트 60kg · 덤벨 10kg 같은
     운동 무게로 명시된 것은 체중이 아니다. */
  const KG_UNIT = 'kg|㎏|킬로그램|킬로그람|킬로|키로그램|키로그람|키로|kilo';
  const KG_OTHER_W = /(골격근|근육|제지방|체지방|지방량|내장지방|수분|단백질|무기질|골밀도|스쿼트|벤치|데드|런지|랫풀|풀업|푸시업|레그|컬|프레스|로우|덤벨|바벨|아령|케틀벨|역기|웨이트|중량|무게|세트|아기|아이|고양이|사료|모래|쌀|설탕|짐|가방|택배)/;
  const KG_FAR_W = /(걷|걸었|걸어|뛰|달리|운전|드라이브|거리|킬로미터|코스|주행|왕복|마라톤)/;

  /* 문장 안에서 단위가 붙은 체중 후보 — { value, raw } 또는 null */
  function unitWeight(text) {
    const re = new RegExp('(\\d{2,3}(?:\\.\\d{1,2})?)\\s*(' + KG_UNIT + ')', 'gi');
    let m;
    while ((m = re.exec(text))) {
      const v = +m[1];
      if (!(v >= 25 && v <= 220)) continue;
      const before = text.slice(Math.max(0, m.index - 8), m.index);
      if (KG_OTHER_W.test(before)) continue;
      /* '킬로'는 거리(km)로도 쓰인다 — 걷기·달리기 말이 붙으면 체중이 아니다 */
      if (!/^(?:kg|㎏|kilo)/i.test(m[2])) {
        const near = text.slice(Math.max(0, m.index - 10), Math.min(text.length, m.index + m[0].length + 10));
        if (KG_FAR_W.test(near)) continue;
      }
      return { value: v, raw: m[0] };
    }
    return null;
  }

  /* v35 — 단위 없이 숫자만 말해도 체중으로: "55.4", "56" (30~150)
     혈압(118에 76)·운동 무게(스쿼트 60kg)·시간·분·개수와 헷갈리지 않게 단위와 운동말 주변은 거른다. */
  const STANDALONE_UNIT_W = /^\s*(?:분|시간|잔|개|회|번|세트|set|원|%|퍼센트|살|명|일|개월|시|월|년|kg|㎏|킬로|g|ml|L|mmHg|bpm|걸음|kcal|칼로리|도|℃|°C)/i;
  function standaloneWeight(text) {
    const re = /(?:^|[^\d.])(\d{2,3}(?:\.\d{1,2})?)(?![\d.])/g;
    let m;
    while ((m = re.exec(text))) {
      const raw = m[1];
      const v = +raw;
      if (!(v >= 30 && v <= 150)) continue;
      const at = m.index + (m[0].length - raw.length);
      const before = text.slice(Math.max(0, at - 8), at);
      const after = text.slice(at + raw.length, Math.min(text.length, at + raw.length + 10));
      if (STANDALONE_UNIT_W.test(after)) continue;
      if (KG_OTHER_W.test(before)) continue;
      if (/체온|온도|혈당|맥박|심박|수축|이완/.test(before)) continue;
      if (/[:/]\s*$/.test(before) || /^\s*[:/]/.test(after)) continue;
      return { value: v, raw: raw };
    }
    return null;
  }

  function weightIn(text) {
    const unit = unitWeight(text);
    const kw = /(체중|몸무게|인바디|체지방|골격근|내장지방)/.test(text);
    const standalone = (!unit && !kw) ? standaloneWeight(text) : null;
    if (!kw && !unit && !standalone) return null;
    const out = {};
    let m = text.match(/(?:체중|몸무게)\s*(?:은|는|이|가|:)?\s*(\d{2,3}(?:\.\d{1,2})?)\s*(?:kg|㎏|킬로|키로)?/);
    if (m) out.weight = +m[1];
    if (out.weight == null) {
      m = text.match(/(?:인바디|체성분)[^\d]{0,6}(\d{2,3}(?:\.\d{1,2})?)\s*(?:kg|㎏|킬로|키로)/);
      if (m) out.weight = +m[1];
    }
    m = text.match(/골격근(?:량)?\s*(?:은|는|이|가|:)?\s*(\d{1,2}(?:\.\d{1,2})?)\s*(?:kg)?/);
    if (m) out.muscle = +m[1];
    m = text.match(/체지방률\s*(?:은|는|이|가|:)?\s*(\d{1,2}(?:\.\d{1,2})?)\s*(?:%|퍼센트)?/);
    if (m) out.fatPct = +m[1];
    m = text.match(/체지방량\s*(?:은|는|이|가|:)?\s*(\d{1,2}(?:\.\d{1,2})?)\s*(?:kg)?/);
    if (m) out.fatMass = +m[1];
    m = text.match(/내장지방\s*(?:레벨|지수|등급)?\s*(?:은|는|이|가|:)?\s*(\d{1,2})/);
    if (m) out.visceral = +m[1];
    /* v22 — 키워드로 못 잡았으면 단위만 보고 체중으로
       v35 — 단위 없는 단독 숫자(30~150)도 체중으로 */
    if (out.weight == null && unit) { out.weight = unit.value; out.unitRaw = unit.raw; }
    if (out.weight == null && standalone) { out.weight = standalone.value; out.raw = standalone.raw; }
    if (out.weight != null && !(out.weight >= 25 && out.weight <= 220)) delete out.weight;
    if (out.muscle != null && !(out.muscle >= 5 && out.muscle <= 90)) delete out.muscle;
    if (out.fatPct != null && !(out.fatPct >= 3 && out.fatPct <= 65)) delete out.fatPct;
    if (out.fatMass != null && !(out.fatMass >= 1 && out.fatMass <= 90)) delete out.fatMass;
    if (out.visceral != null && !(out.visceral >= 1 && out.visceral <= 40)) delete out.visceral;
    if (out.weight == null) delete out.unitRaw;
    return Object.keys(out).length ? out : null;
  }

  /* 한 조각 안에 들어 있는 사전 항목을 모두 찾는다.
     긴 말을 먼저 차지시키고('디카페인 라떼' > '디카페인' > '라떼'), 이미 차지된 구간과
     겹치는 후보는 버린다 → 같은 말이 두 항목으로 중복되지 않는다. */
  /* v26 — 학습한 말을 정규식으로 미리 만들어 둔다(매번 다시 만들지 않게).
     학습 목록이 바뀌면(서명이 달라지면) 다시 만든다. */
  let learnedCache = null, learnedSig = '';
  function learnedMatchers() {
    const list = (HL.learnedList ? HL.learnedList() : [])
      .filter(it => HL.LEARN_CATS.indexOf(it.cat) !== -1 && String(it.name || '').replace(/\s+/g, '').length >= 2);
    const sig = list.map(it => it.name + '|' + it.cat).join(',');
    if (learnedCache && sig === learnedSig) return learnedCache;
    learnedSig = sig;
    learnedCache = list.map(it => {
      const chars = String(it.name || '').replace(/\s+/g, '');
      const pat = chars.split('').map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*');
      return { re: new RegExp(pat, 'gi'), cat: it.cat, name: it.name, tags: [(HL.CAT[it.cat] || {}).short || ''] };
    });
    return learnedCache;
  }

  function dictHits(t) {
    const cands = [];
    HL.DICT.forEach(d => {
      (d.words || []).forEach(w => {
        if (!w) return;
        let from = 0, idx;
        while ((idx = t.indexOf(w, from)) !== -1) {
          cands.push({ d, len: w.length, pri: 0, start: idx, end: idx + w.length });
          from = idx + 1;
        }
      });
    });
    /* v26 — 내가 등록해 둔 말 (시트에서 운동으로 저장한 '엉덩이 운동' 같은 말).
       사전과 겹치면 내 쪽을 믿는다(pri). 공백은 어디에 있든 상관없이 같은 말로 본다. */
    learnedMatchers().forEach(L => {
      const re = L.re;
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(t)) !== null) {
        if (!m[0]) { re.lastIndex++; continue; }
        cands.push({
          d: { cat: L.cat, name: L.name, learned: true, tags: L.tags, words: [L.name] },
          len: m[0].length, pri: 1, start: m.index, end: m.index + m[0].length
        });
      }
    });
    /* 긴 말이 먼저, 같은 길이면 내가 등록한 말이 먼저 */
    cands.sort((a, b) => b.len - a.len || b.pri - a.pri || a.start - b.start);
    const taken = [];
    cands.forEach(c => {
      if (taken.some(u => c.start < u.end && u.start < c.end)) return;
      taken.push({ d: c.d, start: c.start, end: c.end });
    });
    taken.sort((a, b) => a.start - b.start);
    return taken;
  }

  /* 항목 사이 구간에 시간말('점심'·'오후 3시')이 있으면 그 앞은 앞 항목, 뒤는 다음 항목 몫으로 자른다.
     "산전필테 40분 점심 아메리카노" → 산전필테는 '40분', 아메리카노는 '점심'을 갖는다. */
  const TIME_CUT = /(?:오전|오후|아침|점심|저녁|밤|새벽|자기 전|야식|\d{1,2}\s*시(?!간))/;
  function timeCut(gap) {
    const m = gap.match(TIME_CUT);
    return m ? m.index : -1;
  }
  function ctxOf(t, hits, i) {
    /* 첫 항목은 조각 앞머리를 모두 갖는다('아침 9시 순환운동 20분') */
    let start = i === 0 ? 0 : hits[i].start, end = hits[i].end;
    if (i > 0) {
      const gap = t.slice(hits[i - 1].end, hits[i].start);
      const k = timeCut(gap);
      if (k >= 0) start = hits[i].start - (gap.length - k);
    }
    if (i < hits.length - 1) {
      const gap = t.slice(hits[i].end, hits[i + 1].start);
      const k = timeCut(gap);
      if (k > 0) end = hits[i].end + k;          /* 시간말 앞까지는 이 항목 몫 */
      else if (k < 0) end = hits[i].end + gap.length;  /* 시간말이 없으면 사이 말은 앞 항목 몫 */
    } else {
      end = t.length;   /* 마지막 항목은 조각 끝까지('낮잠 3시간') */
    }
    return t.slice(start, end).trim();
  }

  /* v37 — 단독 강도 말('재채기 약'·'코막힘 중'·'목 뻐근함 심') 판별.
     '약 먹음'·'약 복용'·'약 처방'처럼 뒤에 복용 말이 오는 '약'은 강도가 아니라 약(medicine)이라 거른다. */
  function hasLoneIntensity(t, ch) {
    const re = new RegExp('(?:^|\\s)' + ch + '(?=\\s|$|[,.!?])', 'g');
    let m;
    while ((m = re.exec(t))) {
      const after = t.slice(m.index + m[0].length).replace(/^\s+/, '');
      if (ch === '약' && /^(?:먹|복용|처방|챙|넣|바|타|드|줄|받|사|놓)/.test(after)) continue;
      if (ch === '중') {
        const before = t.slice(0, m.index).trim().split(/\s+/).pop() || '';
        if (/^(?:운동|산책|식사|외출|진행|치료|기상|수면|작업|공부|통화|이동)$/.test(before)) continue;
      }
      return true;
    }
    return false;
  }
  /* v37 — 강도 말 전수 보강: '약함/약한/약하게/약해/약했/경미', '보통/중간/중정도', '심한/심하게/심했/엄청/되게/많이'와
     단독 '약'·'중'·'심'까지. '덜 심함'은 약함, '조금 심함'·'좀 심해'처럼 둘이 겹치면 심함 우선. */
  function intensityOf(t) {
    const s = String(t || '');
    const deol = /덜\s*심/.test(s);
    if (!deol && (/(심해|심하|심함|심한|심했|너무|유독|계속|종일|하루\s*종일|못\s*견|극심|최악|엄청|되게|많이|꽤\s*심|진짜\s*심)/.test(s) || hasLoneIntensity(s, '심'))) return '심함';
    if (/(보통|중간|중정도|적당)/.test(s) || hasLoneIntensity(s, '중')) return '보통';
    if (deol || /(약함|약한|약하게|약해|약했|약하|경미|약간|조금|살짝|좀|가끔|살살|은근)/.test(s) || hasLoneIntensity(s, '약')) return '약함';
    return '';
  }

  /* ---------------- v25 — 사전에 없는 말도 버리지 않는다 ----------------
     "컨디션 좀 안 좋음" · "피부 가려움" · "물 1L 마심"처럼 HL.DICT에 없는 말도
     날짜·시각·강도 말만 걷어 낸 핵심 문구로 남긴다.
     핵심 문구에 몸이 아프거나 불편하다는 말이 있으면 증상·컨디션,
     그 밖의 생활 말(물 · 차 · 산책 다녀옴)이면 메모 줄로 저장한다. */
  const FREE_DATE_W = /(오늘|금일|어젯밤|어젠밤|어제\s*밤|어제|간밤|지난\s*밤|지난밤|그저께|그끄저께|그끄제|그제|내일|모레|명일)/g;
  const FREE_TIME_W = /(자기\s*전|야식|오전|오후|아침|점심|저녁|새벽|밤|낮)/g;
  const FREE_INTENSITY_W = /(하루\s*종일|심하게|심하고|심함|심한|심해|심하|심했|너무나|너무|유독|계속|종일|약하게|약함|약한|약해|약했|약하|경미|약간|조금|살짝|살살|은근|가끔|많이|정말|진짜|완전|엄청|아주|되게|별로|그냥|갑자기|보통|중간|중정도|적당|꽤)/g;
  const FREE_PART_W = /(넘어서|지나서|부터|까지|정도|즈음|같아|같음|느낌|기분|요즘|인데|는데|그런데|했어|했음|했다|했는데|났어|났음|나서|나고|해서|지만)/g;
  const FREE_JO_W = /^(이|가|은|는|을|를|에|에서|에게|으로|로|와|과|도|만|랑|이랑|하고|그리고|또|및|좀|만큼|보다|처럼|이나|나|요|서|쯤|그|저|뭐|뭐지|그러니까|그니까|저기|이거|그거|막|약간|어|으|음|아)$/;
  /* 몸이 아프거나 불편하다는 말 → 증상·컨디션으로 */
  const FREE_SYM_W = /(아프|아팠|아플|아픔|아파|아픈|아린|따가|따끔|쓰리|쓰라|쑤시|쑤셔|결리|결림|뭉침|뭉친|뻐근|시림|시린|시려|부음|부어|붓기|붓는|부종|답답|어지|현기|울렁|메스꺼|구역|토할|컨디션|몸살|피곤|기력|무기력|불편|통증|염증|열남|미열|발열|한기|오한|저림|저리|경련|쥐남|쥐가|가려|간지|두드러기|발진|가렵|시큰|욱신|아려|찌릿|쑤셔|부었|결려|뻐근하|힘이 없|기운이 없|숨이 차|숨차|목이 잠|갈증|불편하|무거|무겁|쳐지|처짐|찝힘|찝혀|찝히|이물감|비염|등근육)/;
  /* '1시간'·'30분'처럼 숫자·단위만 남은 조각은 기록이 아니다 */
  const FREE_UNIT_ONLY = /^(?:\d{1,3}|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)?\s*(?:시간|분|회|번|잔|개|세트|명|살|일|kg|㎏|g|ml|L|원|%)$/;
  /* 한 문장에서 다른 항목이 이미 잡혔는데 남은 것이 '찍었어'·'먹었어' 같은 동사 꼬리뿐이면 기록으로 만들지 않는다 */
  const FREE_TAIL_ONLY = /^(먹었어|먹었음|먹음|먹고|먹었다|마셨어|마셨음|마시고|마셨다|찍었어|찍었음|찍음|쟀어|쟀음|재봤어|봤어|다녀왔어|다녀옴|갔어|갔다|왔어|잤어|잤음|잤다|일어났어|일어났음|일어났다|일어남|깼어|씻었어|씻음|냈어|줬어|샀어|사옴|틀었어|꺼놨어|나왔어|잠|함|했어|했음|해요|했다|옴|감)$/;;

  function freeformPhrase(seg) {
    let t = ' ' + String(seg || '') + ' ';
    t = t.replace(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/g, ' ');
    t = t.replace(/(^|[^\d/])\d{1,2}\s*\/\s*\d{1,2}(?![\d/])/g, '$1 ');
    t = t.replace(FREE_DATE_W, ' ');
    /* '오후 3시 30분' · '3시' · '15:00' — '3시간'의 '시간'은 건드리지 않는다 */
    t = t.replace(/(오전|오후|아침|점심|저녁|밤|새벽|낮)?\s*\d{1,2}\s*시(?!간)(?:\s*\d{1,2}\s*분|\s*반)?\s*(?:쯤|즈음|경)?/g, ' ');
    t = t.replace(/\d{1,2}\s*:\s*\d{2}/g, ' ');
    t = t.replace(FREE_TIME_W, ' ');
    t = t.replace(FREE_INTENSITY_W, ' ');
    t = t.replace(FREE_PART_W, ' ');
    const toks = t.split(/\s+/)
      .map(s => s.replace(/^[,.·、\-~()\[\]'"!?]+/, '').replace(/[,.·、\-~()\[\]'"!?]+$/, ''))
      .filter(w => w && !FREE_JO_W.test(w));
    if (toks.length && toks.every(w => FREE_UNIT_ONLY.test(w))) return null;   /* '1시간 30분' · '두 잔'만 남으면 무시 */
    let phrase = toks.join(' ').replace(/\s+/g, ' ').trim();
    if (!phrase) return null;
    if (!/[가-힣A-Za-z]/.test(phrase)) return null;          /* 숫자·단위만 남으면 무시 */
    if (FREE_UNIT_ONLY.test(phrase)) return null;
    if (phrase.replace(/[^가-힣A-Za-z0-9]/g, '').length < 2) return null;   /* 1자 조사만 남은 조각 */
    let sym = FREE_SYM_W.test(phrase);
    /* v37 — 증상 구절 끝에 남은 단독 강도 말('약'·'중'·'심')은 이름에서 뺀다: "피부 가려움 약" → "피부 가려움" */
    if (sym) {
      const p2 = phrase.replace(/(^|\s)(?:약|중|심)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
      if (p2) { phrase = p2; sym = FREE_SYM_W.test(phrase); }
    }
    /* '아기랑 산책'처럼 앞말만 떨어져 나온 2자 낱말은 기록이 아니다 */
    if (!sym && phrase.replace(/[^가-힣A-Za-z0-9]/g, '').length < 3) return null;
    return { phrase: phrase.length > 40 ? phrase.slice(0, 40) : phrase, sym: sym };
  }
  HL.freeformPhrase = freeformPhrase;

  /* v29 — "정형외과 목 찝힘"·"이비인후과 목 이물감"처럼 병원명 옆에 붙은 증상·이유를 방문 이유(reasons)로.
     처방·진료·다녀왔 같은 말이 섞이면 이유로 보지 않는다(예전 처방·소견 해석 유지). */
  const HOSP_NOT_REASON = /(처방|진료|검진|재진|초진|예약|다녀|갔|왔|방문|진찰|약국|수납|접수)/;
  const HOSP_REASON_FILLER = /(가서|가고|갔다가|갔더니|하러|때문에|때문|위해|보러|받으러|다녀와서|다녀와|에서)/g;
  function hospitalReasonFrom(t, h, win) {
    const word = t.slice(h.start, h.end);
    if (!word) return '';
    let rest = win;
    const at = rest.indexOf(word);
    rest = at === -1 ? rest.replace(word, ' ') : (rest.slice(0, at) + ' ' + rest.slice(at + word.length));
    if (!rest.trim()) return '';
    if (HOSP_NOT_REASON.test(rest)) return '';
    rest = rest.replace(HOSP_REASON_FILLER, ' ');
    const fp = freeformPhrase(rest);
    if (!fp) return '';
    const phrase = String(fp.phrase || '').replace(/\s+/g, ' ').trim();
    if (!phrase || phrase.length > 20) return '';
    return phrase;
  }

  /* v22 — '커피 두 잔'·'아아 세잔'처럼 숫자를 말로 써도 잔 수를 센다 */
  const CUP_WORD = { '한': 1, '하나': 1, '두': 2, '둘': 2, '세': 3, '셋': 3, '네': 4, '넷': 4,
    '다섯': 5, '여섯': 6, '일곱': 7, '여덟': 8, '아홉': 9, '열': 10 };
  function cupCount(t) {
    const m = t.match(/(\d{1,2})\s*잔/) || t.match(/(한|하나|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟|아홉|열)\s*잔/);
    if (!m) return '1잔';
    const n = /\d/.test(m[1]) ? +m[1] : CUP_WORD[m[1]];
    return (n >= 1 && n <= 20 ? n : 1) + '잔';
  }

  HL.parseLine = function (text, date) {
    const raw = String(text || '').trim();
    const base = date || HL.today();             /* 기준일 = 달력에서 고른 날짜 */
    const dayWord = dayFromText(raw, base);      /* 문장에 쓴 날짜말이 있으면 그쪽 (v20) */
    const day = dayWord || base;
    const exDate = explicitDate(raw, base);      /* '12/16'·'12월 16일'이면 시각 말이 없어도 그 날짜 */
    const todayReal = realToday(raw, base);
    const res = { items: [], period: null, supp: [], suppAll: false, text: raw, day: day, matched: false };
    if (!raw) return res;

    let rest = raw;

    /* v35 — '기상 후 콧물'은 수면 기록 유무와 상관없이 별도 증상 이름으로 남긴다.
       수면 처리(기상·일어나… 말 정리)가 이 말을 지우지 않게 잠깐 자리표시로 바꿔 두고,
       조각내기 직전에 원래 말로 되돌린다. */
    const WAKE_RHIN_RE = /(기상\s*직후\s*콧물|기상\s*후\s*콧물|일어나자마자\s*콧물|아침\s*콧물)/g;
    const wakeRhinSaved = [];
    rest = rest.replace(WAKE_RHIN_RE, m => {
      const flat = m.replace(/\s+/g, '');
      const canon = /직후/.test(flat) ? '기상 직후 콧물' : /^기상/.test(flat) ? '기상 후 콧물'
        : /^일어나자마자/.test(flat) ? '일어나자마자 콧물' : '아침 콧물';
      const mark = '\uE000' + wakeRhinSaved.length + '\uE001';
      wakeRhinSaved.push(canon);
      return mark;
    });

    /* --- 생리 주기 --- */
    if (/생리/.test(raw)) {
      if (/(생리[^\s]{0,4}(끝|종료|마지막|끝났|끝남)|생리\s*끝)/.test(raw)) res.period = 'end';
      else if (/(생리\s*(시작|했|나왔|터졌)|생리가\s*시작|생기\s*시작)/.test(raw)) res.period = 'start';
      rest = rest.replace(/(오늘|아침|방금)?\s*생리[^\s,.·]*(\s*(시작|했|끝|끝났|종료|마지막))?/g, ' ');
    }

    /* --- 혈압 --- */
    const bp = parseBP(rest);
    if (bp) {
      res.items.push({
        cat: 'bp', name: '', tags: ['혈압'], detail: '',
        sys: bp.sys, dia: bp.dia, pulse: bp.pulse,
        time: parseTime(raw),
        timeStated: /(\d{1,2})\s*시(?!간)/.test(raw) || /\d{1,2}:\d{2}/.test(raw)
      });
      rest = rest.replace(/혈압[^\d]{0,8}\d{2,3}\s*(?:\/|에|하고|,|\s)\s*\d{2,3}/, ' ');
      rest = rest.replace(/\d{2,3}\s*\/\s*\d{2,3}/, ' ');
      /* v22 — 단위·'혈압' 없이 쓴 형태도 걷어 낸다
         v25 — 문자열로 조립하면 역슬래시가 두 번 먹어 정규식이 안 맞았다('120에 80'이 남던 원인) → 리터럴로 */
      rest = rest.replace(/\d{2,3}\s*(?:에|하고|,)\s*\d{2,3}(?!\d)(?!\s*(?:분|시간|개|잔|회|번|세트|원|kg|㎏|g|ml|L|명|살|일))/, ' ');
      rest = rest.replace(new RegExp('\\d{2,3}\\s+\\d{2,3}\\s*' + BP_MMHG), ' ');
      /* v25 — '수축기 120 이완기 80' 형태도 걷어 낸다 */
      rest = rest.replace(/수축기[^\d]{0,4}\d{2,3}[^\d]{1,8}이완기[^\d]{0,4}\d{2,3}/, ' ');
      rest = rest.replace(/(?:맥박|심박수?|맥박수|맥)\s*(?:은|이|는|:)?\s*\d{2,3}/, ' ');
      rest = rest.replace(/\d{2,3}\s*(?:bpm|BPM|비피엠)/, ' ');
    }

    /* --- 체중 · 인바디 --- */
    const wt = weightIn(rest);
    let weightRest = rest;
    if (wt) {
      res.items.push({
        cat: 'weight', name: (wt.fatPct != null && wt.weight == null) ? '인바디' : '체중', tags: ['체중', '인바디'],
        detail: '', weight: wt.weight != null ? wt.weight : null,
        muscle: wt.muscle != null ? wt.muscle : null,
        fatPct: wt.fatPct != null ? wt.fatPct : null,
        fatMass: wt.fatMass != null ? wt.fatMass : null,
        visceral: wt.visceral != null ? wt.visceral : null,
        time: parseTime(raw),
        timeStated: /(\d{1,2})\s*시(?!간)/.test(raw) || /\d{1,2}:\d{2}/.test(raw)
      });
      /* v22 — 단위만 보고 잡은 체중(`60kg`·`58.4킬로`)은 그 토큰만 정확히 걷어 낸다.
         v35 — 단위 없이 단독 숫자로 잡은 체중(`55.4`)도 그 숫자만 걷어 낸다. */
      if (wt.unitRaw) {
        const escUnit = String(wt.unitRaw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        weightRest = weightRest.replace(new RegExp(escUnit, 'i'), ' ');
      } else if (wt.raw) {
        weightRest = weightRest.replace(String(wt.raw), ' ');
      }
      weightRest = weightRest
        .replace(/(?:체중|몸무게)\s*(?:은|는|이|가|:)?\s*\d{2,3}(?:\.\d{1,2})?\s*(?:kg|㎏|킬로|키로)?/g, ' ')
        .replace(/골격근(?:량)?\s*(?:은|는|이|가|:)?\s*\d{1,2}(?:\.\d{1,2})?\s*(?:kg|㎏)?/g, ' ')
        .replace(/체지방률\s*(?:은|는|이|가|:)?\s*\d{1,2}(?:\.\d{1,2})?\s*(?:%|퍼센트)?/g, ' ')
        .replace(/체지방량\s*(?:은|는|이|가|:)?\s*\d{1,2}(?:\.\d{1,2})?\s*(?:kg|㎏)?/g, ' ')
        .replace(/내장지방\s*(?:레벨|지수|등급)?\s*(?:은|는|이|가|:)?\s*\d{1,2}/g, ' ')
        .replace(/인바디|체성분/g, ' ');
      rest = weightRest;
    }

    /* --- 수면: 잠든·일어난 시각 → 총 수면 시간 자동 계산 (v15) ---
        v16 — 기상·취침 중 하나만 말한 단독 시각도 기록 (partial)
        v38 — 낮잠(낮잠 40분 · 오후 2시~3시반 낮잠)은 밤잠과 따로 sleepKind 'nap'으로 */
    const np = napOf(rest, base, day);
    if (np) {
      res.items.push({
        cat: 'sleep', name: '수면', sleepKind: 'nap', tags: ['수면', '낮잠'],
        detail: np.detail, hours: np.hours, wakes: null, quality: '',
        sleepStart: np.sleepStart, sleepEnd: np.sleepEnd,
        sleepStartDate: np.sleepStartDate, sleepEndDate: np.sleepEndDate,
        date: np.date, time: np.time, timeStated: np.timeStated
      });
      /* 낮잠 말 덩어리(낮잠·시각·길이)를 지워 다른 항목으로 또 잡히지 않게 (글자 사이에 빈칸을 넣지 않는다) */
      const arr = rest.split('');
      np.spans.forEach(sp => { for (let i = Math.max(0, sp[0]); i < Math.min(arr.length, sp[1]); i++) arr[i] = ' '; });
      rest = arr.join('');
      /* '낮잠 자고 일어났어'의 동사 꼬리는 다른 기록으로 만들지 않는다 */
      rest = rest.replace(/(?:^|\s)(?:자고|자서|자는|잤어|잤음|잤다|일어났어|일어났음|일어났다|일어남|깼어)(?=\s|$|[,.])/g, ' ');
    }
    /* 같은 문장에 밤잠도 있으면("수면 7시간, 낮잠 1시간") 낮잠 덩어리를 지운 글에서 밤잠을 이어서 잡는다 */
    const sw = sleepWindow(rest, base, exDate || base, todayReal);
    const sl = sleepIn(rest);
    if (sw && sw.partial) {
      const meta = wakeMeta(rest);
      res.items.push({
        cat: 'sleep', name: '수면', tags: ['수면'],
        detail: sw.detail, hours: null,
        wakes: meta.wakes, quality: meta.quality,
        sleepStart: sw.start, sleepEnd: sw.end,
        sleepStartDate: sw.startDate || null, sleepEndDate: sw.endDate || null,
        date: sw.endDate || sw.startDate || day,
        time: sw.start || sw.end, timeStated: true
      });
      /* 시각과 수면 말을 걷어 내 다른 항목으로 또 잡히지 않게 */
      rest = rest.replace(/(\d{1,2})\s*(?:시|:)\s*(?:반|\d{1,2}\s*분|\d{2})?/g, ' ')
        .replace(/(수면|숙면|취침|기상|일어났\S*|일어나\S*|일어남|깨어|깼|자서|자고|자는|잠들\S*|누워|누웠\S*|눕|잠에\s*들|자러|눈\s*떴|눈떴|눈\s*뜸|못\s*자\S*|한참|설쳤|설쳐|설침|뒤척\S*|잠귀|자다\s*깸|자다\s*깨)/g, ' ');
    } else if (sw || sl) {
      const meta = wakeMeta(rest);
      const explicit = /(\d{1,2})\s*시(?!간)/.test(raw) || /\d{1,2}:\d{2}/.test(raw);
      res.items.push({
        cat: 'sleep', name: '수면', tags: ['수면'],
        detail: sw ? sw.detail : sl.detail, hours: sw ? sw.hours : sl.hours,
        wakes: meta.wakes, quality: meta.quality,
        sleepStart: sw ? sw.start : null, sleepEnd: sw ? sw.end : null,
        sleepStartDate: sw ? (sw.startDate || null) : null, sleepEndDate: sw ? (sw.endDate || null) : null,
        date: sw ? (sw.endDate || day) : day,
        time: sw ? sw.end : (explicit ? parseTime(raw) : '07:30'), timeStated: true
      });
      if (sw) {
        /* 시각과 '자고·일어났' 말을 걷어 내 다른 항목으로 또 잡히지 않게 */
        rest = rest.replace(/(\d{1,2})\s*(?:시|:)\s*(?:반|\d{1,2}\s*분|\d{2})?/g, ' ')
          .replace(/(수면|숙면|취침|기상|일어났\S*|일어나\S*|일어남|깨어|깼|자서|자고|자는|잠들\S*|누워|누웠\S*|눕|잠에\s*들|자러|눈\s*떴|눈떴|눈\s*뜸|못\s*자\S*|한참|설쳤|설쳐|설침|뒤척\S*|잠귀|자다\s*깸|자다\s*깨)/g, ' ');
      } else {
        rest = rest.replace(/(수면|숙면|잠|잤|자고)[^\d]{0,8}\d{1,2}(?:\.\d{1,2})?\s*(?:시간|h\b|H\b)(?:\s*\d{1,2}\s*분)?/g, ' ');
        rest = rest.replace(/\d{1,2}(?:\.\d{1,2})?\s*(?:시간|h\b|H\b)(?:\s*\d{1,2}\s*분)?\s*(?:반)?\s*(?:잤|잠들|자고|수면)/g, ' ');
        rest = rest.replace(/(어젯?밤|어제|오늘|아침에?)\s*(에)?\s*(잤|잠|잤어)/g, ' ');
      }
      rest = rest.replace(/\d{1,2}\s*번\s*(?:깼|깸|깨|깨서|깨어)/g, ' ');
    }

    /* --- v17 기상 직후: "기상 직후 콧물 코막힘"은 지금이 아니라 일어난 시각 바로 뒤로 ---
       같은 문장에서 잡은 일어난 시각 → 오늘 기록에 저장된 일어난 시각 순으로 기준을 찾는다. */
    const wakeSoon = WAKE_SOON_W.test(raw);
    let wakeBase = null;
    if (wakeSoon) {
      const swEnd = (res.items.filter(i => i.cat === 'sleep' && i.sleepEnd)[0] || {}).sleepEnd;
      /* 오늘 기록 중 일어난 시각이 있는 가장 최근 수면 기록 */
      const daySleep = ((HL.state && HL.state.entries) || [])
        .filter(x => x.cat === 'sleep' && x.date === day && x.sleepEnd).slice(-1)[0] || null;
      wakeBase = swEnd || (daySleep && daySleep.sleepEnd) || null;
      if (wakeBase) rest = rest.replace(WAKE_SOON_W, ' ');
    }

    /* --- 영양제 (루틴 체크) --- */
    const suppItems = HL.suppItemsFor(day);
    suppItems.forEach(name => {
      if (name && rest.indexOf(name) !== -1) { res.supp.push(name); rest = rest.split(name).join(' '); }
    });
    if (/영양제\s*(다|모두|전부|전체|세트|체크|먹었|챙겼)/.test(raw) || /영양제\s*(다|모두|전부)\s*(먹|챙)/.test(raw)) {
      res.suppAll = true;
    }
    if (!suppItems.length && /영양제/.test(raw) && !res.items.length) res.suppAll = true;

    /* 분리한 '기상 후 콧물' 말을 되돌린다 (그 뒤 사전 매칭에서 별도 증상 이름으로 잡힌다) */
    if (wakeRhinSaved.length) wakeRhinSaved.forEach((p, i) => { rest = rest.split('\uE000' + i + '\uE001').join(p); });

    /* --- 조각내서 사전 매칭 --- */
    /* '아프고·결리고'처럼 증상 말줄기에 붙는 어미는 경계에서 빼 둔다 —
       '목 아프고'가 '목 '으로 잘리면 '목 아프'를 못 찾는다. (사전에 어미형 단어를 넣어 처리) */
    const SPLIT = /\s*(?:[,、·\n]|그다음|다음에|그리고|이랑|하고|하구|해서|했는데|했어|였어|있고|나고|갔고|먹고|먹구|마시고|마시구|더니|및|또|랑)\s*/g;
    /* v35 — 간식 종류 태그(간식·외식·야식)는 한 조각이 아니라 문장 전체 기준으로 모은다.
       "외식, 햄버거" · "햄버거, 외식" · "외식하고 햄버거" 모두 '외식 · 햄버거' 1건으로,
       "외식, 외식"은 '외식' 1건만 남긴다. (v43 — '식사' → '간식' 교체) */
    const allFoodHits = dictHits(rest).filter(h => h.d.cat === 'food');
    const sentenceHasFoodName = allFoodHits.some(h => HL.FOOD_KINDS.indexOf(h.d.name) === -1);
    const sentenceFoodKinds = allFoodHits.length ? HL.foodKindsFromText(rest) : null;
    let kindOnlyTaken = false;
    const segs = rest.split(SPLIT);
    const now = HL.nowTime();
    const freeSegs = [];    /* v25 — 사전에 아무것도 안 걸린 조각 */

    segs.forEach(seg => {
      const t = seg.trim();
      if (!t || !/[0-9A-Za-z가-힣]/.test(t)) return;
      const hits = dictHits(t);
      if (!hits.length) {
        const prevIt = res.items[res.items.length - 1] || null;
        /* v37 — "재채기, 약함"처럼 쉼표 뒤에 강도만 따로 온 조각은 바로 앞 증상·운동의 강도로 붙인다 */
        const pi = intensityOf(t);
        if (pi && !freeformPhrase(t) && prevIt && (prevIt.cat === 'symptom' || prevIt.cat === 'exercise') && !prevIt.intensity) {
          prevIt.intensity = pi;
          res.matched = true;
          return;
        }
        freeSegs.push({ t: t, prev: prevIt });
        return;
      }
      /* '소청룡탕 복용' → 약 이름이 있으면 두루뭉실한 '약'은 따로 만들지 않는다(병원도 같다) */
      [['med', '약'], ['hospital', '병원']].forEach(pair => {
        if (!hits.some(h => h.d.cat === pair[0] && h.d.name !== pair[1])) return;
        for (let i = hits.length - 1; i >= 0; i--) {
          if (hits[i].d.cat === pair[0] && hits[i].d.name === pair[1]) hits.splice(i, 1);
        }
      });
      if (!hits.length) return;

      /* v28 — 한 조각에 '외식'·'야식' 종류말과 음식 이름이 함께 있으면
         따로 기록을 만들지 않고 음식 기록의 종류 태그로 붙인다.
         v35 — 문장 전체 기준: 다른 조각에 있어도 음식 이름이 있으면 종류말은 태그로만 쓰고,
         종류말만 있으면 문장에서 한 번만 기록한다. */
      const foodHitInfos = [];
      hits.forEach((h, i) => { if (h.d.cat === 'food') foodHitInfos.push({ h: h, i: i, kind: HL.FOOD_KINDS.indexOf(h.d.name) !== -1 }); });
      let foodKindTags = null;
      if (foodHitInfos.length) {
        foodKindTags = sentenceFoodKinds || HL.foodKindsFromText(t);
        if (sentenceHasFoodName) {
          foodHitInfos.filter(x => x.kind).forEach(x => { hits[x.i].__drop = true; });
        } else {
          foodHitInfos.forEach(x => {
            if (!x.kind) return;
            if (kindOnlyTaken) hits[x.i].__drop = true;
            else kindOnlyTaken = true;
          });
        }
        if (!hits.some(h => !h.__drop)) return;   /* 종류말만 남아 이미 기록된 조각은 건너뛴다 */
      }

      res.matched = true;
      hits.forEach((h, hi) => {
        if (h.__drop) return;
        const win = ctxOf(t, hits, hi);
        const hit = h.d;
        if (hit.cat === 'sleep' && (sw || sl)) return;   /* 이미 시각/시간으로 잡은 수면 */
        let detail = '';
        const mins = win.match(/(\d{1,3})\s*분/);
        const hrs = win.match(/(\d{1,2})\s*시간/);
        if (hit.cat === 'exercise') {
          if (mins) detail = mins[1] + '분';
          else if (hrs) detail = hrs[1] + '시간';
          /* v22 — 운동 무게·세트도 함께 ("스쿼트 60kg 3세트" → 60kg 3세트) */
          const kg = win.match(/(\d{2,3}(?:\.\d{1,2})?)\s*(?:kg|㎏)/i);
          const set = win.match(/(\d{1,2})\s*(?:세트|set)/i);
          const ds = [detail];
          if (kg) ds.push(kg[1] + 'kg');
          if (set) ds.push(set[1] + '세트');
          detail = ds.filter(Boolean).join(' ');
        }
        /* v28 — 간식·야식 안의 종류(간식 · 외식 · 야식)를 태그로 저장 (v43 — '식사' → '간식') */
        let foodTags = null;
        if (hit.cat === 'food') {
          foodTags = foodKindTags || HL.foodKindsFromText(win);
          detail = foodTags.join(' · ');
        }
        if (hit.cat === 'caffeine') detail = cupCount(win);
        if (hit.cat === 'symptom') {
          if (hit.name === '졸림' && /낮잠/.test(win)) {
            detail = /낮잠\s*(\d{1,2})\s*시간/.test(win) ? '낮잠 ' + win.match(/낮잠\s*(\d{1,2})\s*시간/)[1] + '시간'
              : /낮잠\s*(\d{1,3})\s*분/.test(win) ? '낮잠 ' + win.match(/낮잠\s*(\d{1,3})\s*분/)[1] + '분' : '낮잠';
          }
          if (hit.name === '수면' && sl) detail = sl.detail;
          if (hit.name === '피로' && /오후|아침|저녁/.test(win)) detail = win.match(/오후|아침|저녁/)[0] + '부터';
        }
        if (hit.cat === 'hospital') {
          const rx = win.match(/처방[^,.]*/);
          if (rx) detail = rx[0];
        }
        /* v29 — 병원명 옆에 붙은 말을 방문 이유(reasons)로 연결 */
        let hospReasons = null;
        if (hit.cat === 'hospital') {
          const rr = hospitalReasonFrom(t, h, win);
          if (rr) hospReasons = HL.normReasons([rr]);
        }
        let tt = parseTime(win);
        if (!tt && hit.cat === 'food' && foodHitInfos.length > 1) tt = parseTime(t);
        if (!tt && hit.cat === 'symptom' && hit.name === '졸림' && /낮잠/.test(win)) tt = '14:00';
        const item = {
          cat: hit.cat, name: hit.name, tags: hit.tags.slice(), detail,
          intensity: hit.cat === 'symptom' || hit.cat === 'exercise' ? intensityOf(win) : '',
          time: tt,
          /* 시각을 숫자로 직접 말했는지 — '기상 직후' 항목을 일어난 시각 뒤로 밀 때 쓴다 */
          timeStated: tt ? /(\d{1,2})\s*시(?!간)/.test(win) || /\d{1,2}:\d{2}/.test(win) : false
        };
        if (hospReasons && hospReasons.length) item.reasons = hospReasons;
        if (foodTags) item.foodTags = foodTags;
        /* v33 — 시각·시간 없이 '수면 설침'·'숙면'처럼 질만 남긴 수면 기록에도 질을 저장 */
        if (hit.cat === 'sleep') {
          const sm = wakeMeta(t);
          if (sm.quality) item.quality = sm.quality;
          if (sm.wakes != null) item.wakes = sm.wakes;
        }
        if (hit.cat === 'condition') {
          const lv = HL.COND_SCORE[hit.name] != null ? hit.name : HL.condLevelFromName(hit.name);
          item.name = lv; item.cond = lv; item.condScore = HL.COND_SCORE[lv];
          item.tags = ['컨디션', lv]; item.intensity = ''; item.detail = '';
        }
        res.items.push(item);
      });
    });

    /* --- v25 — 사전에 안 걸린 조각도 버리지 않는다 ---
       날짜·시각·강도 말을 걷어 낸 핵심 문구가 남으면 저장한다.
       몸이 아프거나 불편하다는 말이면 증상·컨디션, 아니면 일반 메모. */
    freeSegs.forEach(seg => {
      const segText = (seg && typeof seg === 'object') ? seg.t : seg;
      const free = freeformPhrase(segText);
      if (!free) return;
      const phrase = free.phrase, sym = free.sym;
      /* v29 — "정형외과 목 찝힘, 등근육 부족"처럼 병원 뒤에 이어 붙은 증상 말은 그 병원의 방문 이유로 */
      const prev = (seg && typeof seg === 'object') ? seg.prev : null;
      if (sym && prev && prev.cat === 'hospital' && Array.isArray(prev.reasons) && prev.reasons.length) {
        prev.reasons = HL.normReasons(prev.reasons.concat([phrase]));
        res.matched = true;
        return;
      }
      /* '영양제 다 먹었어'는 영양제 체크로 이미 끝난 문장 — 메모를 또 만들지 않는다 */
      if (res.suppAll && /영양제/.test(phrase)) return;
      /* 다른 항목이 이미 잡힌 문장의 동사 꼬리('오늘 아침 52.4kg 찍었어')는 버린다 */
      if (!sym && (res.items.length || res.supp.length || res.period) && FREE_TAIL_ONLY.test(phrase)) return;
      const tt = parseTime(segText);
      const condPhrase = /(컨디션|몸\s*상태|몸이?\s*안\s*좋|몸이?\s*좋|몸이?\s*나쁘|몸이?\s*최악)/.test(phrase);
      if (condPhrase) {
        const lv = HL.condLevelFromName(phrase);
        res.items.push({
          cat: 'condition', name: lv, cond: lv, condScore: HL.COND_SCORE[lv],
          tags: ['컨디션', lv], detail: '', intensity: '', time: tt,
          timeStated: !!tt && (/(\d{1,2})\s*시(?!간)/.test(segText) || /\d{1,2}:\d{2}/.test(segText))
        });
      } else {
        res.items.push({
          cat: sym ? 'symptom' : 'memo',
          name: phrase,
          tags: sym ? ['증상'] : [],
          detail: '',
          intensity: sym ? intensityOf(segText) : '',
          time: tt,
          timeStated: !!tt && (/(\d{1,2})\s*시(?!간)/.test(segText) || /\d{1,2}:\d{2}/.test(segText))
        });
      }
      res.matched = true;
    });

    /* --- 같은 항목 병합: 같은 시간대이거나 한쪽에 시간이 없을 때만 ---
       '오전 아메리카노, 오후 아메리카노'는 시간대가 달라 두 건으로 남긴다. */
    const hourOf = s => String(s || '').slice(0, 2);
    const merged = [];
    res.items.forEach(it => {
      const same = merged.find(x => x.cat === it.cat && x.name === it.name && it.cat !== 'bp' &&
        (!x.time || !it.time || hourOf(x.time) === hourOf(it.time)));
      if (same) {
        if (!same.detail && it.detail) same.detail = it.detail;
        if (!same.time && it.time) same.time = it.time;
        if (!same.sleepStart && it.sleepStart) { same.sleepStart = it.sleepStart; same.sleepEnd = it.sleepEnd; }
        if (it.reasons && it.reasons.length) same.reasons = HL.normReasons((same.reasons || []).concat(it.reasons));
        if (it.foodTags && it.foodTags.length) {
          const mt = HL.sortFoodKinds((same.foodTags || []).concat(it.foodTags));
          if (mt.length) same.foodTags = mt;
        }
        if (it.intensity === '심함') same.intensity = '심함';
        else if (it.intensity && !same.intensity) same.intensity = it.intensity;
        if (it.quality && !same.quality) same.quality = it.quality;
        if (it.wakes != null && same.wakes == null) same.wakes = it.wakes;
      } else merged.push(it);
    });
    res.items = merged;

    /* --- 시간이 없는 항목: 시간이 적힌 항목이 있으면 그 뒤로, 없으면 지금부터 차례로 ---
       v17 — '기상 직후' 문장이면 지금 대신 일어난 시각(07:00)에서 5분·8분 뒤로 붙인다. */
    const timed = res.items.filter(it => it.time).map(it => toMin(it.time));
    let cursor = timed.length ? Math.max.apply(null, timed) : toMin(now) - 20;
    let wStep = 2;
    res.items.forEach(it => {
      const wakeShift = !!wakeBase && it.cat !== 'sleep' && !it.timeStated;
      if (it.time && !wakeShift) return;
      if (wakeBase && it.cat !== 'sleep') { wStep += 3; it.time = fromMin(toMin(wakeBase) + wStep); }
      else { cursor += 4; it.time = fromMin(cursor); }
    });
    res.items.sort((a, b) => toMin(a.time) - toMin(b.time));

    if (res.items.length || res.period || res.supp.length || res.suppAll) res.matched = true;
    return res;
  };
})(window.HL);
