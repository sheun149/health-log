/* =========================================================
   오늘몸 v1 — 한 줄 입력 파서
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
    if (/아침/.test(text)) return '08:10';
    if (/점심/.test(text)) return '12:40';
    if (/오후/.test(text)) return '15:00';
    if (/저녁/.test(text)) return '19:30';
    if (/야식|자기 전/.test(text)) return '22:30';
    if (/밤/.test(text)) return '21:00';
    return null;
  }
  HL.parseTime = parseTime;

  function parseBP(raw) {
    let sys = null, dia = null, pulse = null;
    let m = raw.match(/혈압[^\d]{0,8}(\d{2,3})\s*(?:\/|에|하고|,|\s)\s*(\d{2,3})/);
    if (!m) m = raw.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
    if (!m) m = raw.match(/수축기[^\d]{0,4}(\d{2,3})[^\d]{1,8}이완기[^\d]{0,4}(\d{2,3})/);
    if (m) {
      const a = +m[1], b = +m[2];
      if (a >= 60 && a <= 260 && b >= 30 && b <= 170) {
        sys = Math.max(a, b); dia = Math.min(a, b);
      }
    }
    const p = raw.match(/(?:맥박|심박수?|맥)\s*(?:은|이|는|:)?\s*(\d{2,3})/);
    if (p && +p[1] >= 30 && +p[1] <= 220) pulse = +p[1];
    if (!sys && pulse) return null;
    return sys ? { sys, dia, pulse } : null;
  }

  function sleepIn(text) {
    if (/낮잠/.test(text)) return null;   // 낮잠은 '졸림' 기록으로
    let m = text.match(/(수면|숙면|잠|잤)[^\d]{0,6}(\d{1,2})\s*시간(?:\s*(\d{1,2})\s*분)?/);
    let h, mi;
    if (m) { h = +m[2]; mi = +(m[3] || 0); }
    else {
      m = text.match(/(\d{1,2})\s*시간(?:\s*(\d{1,2})\s*분)?\s*(?:잤|잠들|수면)/);
      if (!m) return null;
      h = +m[1]; mi = +(m[2] || 0);
    }
    if (h > 16) return null;
    return { hours: h, mins: mi, detail: h + '시간' + (mi ? ' ' + mi + '분' : '') };
  }

  function intensityOf(t) {
    if (/(심해|심함|심하고|너무|유독|계속|종일|하루 종일|못 견|극심)/.test(t)) return '심함';
    if (/(약간|조금|살짝|좀|가끔)/.test(t)) return '약함';
    return '';
  }

  HL.parseLine = function (text, date) {
    const raw = String(text || '').trim();
    const day = date || HL.today();
    const res = { items: [], period: null, supp: [], suppAll: false, text: raw, matched: false };
    if (!raw) return res;

    let rest = raw;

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
        time: parseTime(raw)
      });
      rest = rest.replace(/혈압[^\d]{0,8}\d{2,3}\s*(?:\/|에|하고|,|\s)\s*\d{2,3}/, ' ');
      rest = rest.replace(/\d{2,3}\s*\/\s*\d{2,3}/, ' ');
      rest = rest.replace(/(?:맥박|심박수?|맥)\s*(?:은|이|는|:)?\s*\d{2,3}/, ' ');
    }

    /* --- 수면 시간 --- */
    const sl = sleepIn(rest);
    if (sl) {
      const explicit = /(\d{1,2})\s*시(?!간)/.test(raw) || /\d{1,2}:\d{2}/.test(raw);
      res.items.push({ cat: 'symptom', name: '수면', tags: ['수면'], detail: sl.detail, time: explicit ? parseTime(raw) : '07:30' });
      rest = rest.replace(/(수면|숙면|잠|잤)[^\d]{0,6}\d{1,2}\s*시간(?:\s*\d{1,2}\s*분)?/, ' ');
      rest = rest.replace(/(어젯?밤|어제|오늘|아침에?)\s*(에)?\s*(잤|잠|잤어)/g, ' ');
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

    /* --- 조각내서 사전 매칭 --- */
    const segs = rest.split(/\s*(?:[,、·\n]|그리고|하고|먹고|마시고|갔고|더니|해서|했는데|했어|였어)\s*/g);
    const now = HL.nowTime();
    let cursor = toMin(now) - 20;
    let first = true;

    segs.forEach(seg => {
      const t = seg.trim();
      if (!t || /^[\s.~!?]*$/.test(t)) return;
      let hit = null;
      for (let i = 0; i < HL.DICT.length && !hit; i++) {
        const d = HL.DICT[i];
        for (let j = 0; j < d.words.length; j++) {
          if (t.indexOf(d.words[j]) !== -1) { hit = d; break; }
        }
      }
      if (!hit) return;

      res.matched = true;
      let detail = '';
      const mins = t.match(/(\d{1,3})\s*분/);
      const hrs = t.match(/(\d{1,2})\s*시간/);
      if (hit.cat === 'exercise') {
        if (mins) detail = mins[1] + '분';
        else if (hrs) detail = hrs[1] + '시간';
      }
      if (hit.cat === 'food') detail = /야식|밤|자기 전|늦게/.test(t) ? '야식' : '식사';
      if (hit.cat === 'caffeine') detail = /(\d)\s*잔/.test(t) ? t.match(/(\d)\s*잔/)[1] + '잔' : '1잔';
      if (hit.cat === 'symptom') {
        if (hit.name === '졸림' && /낮잠/.test(t)) {
          detail = /낮잠\s*(\d{1,2})\s*시간/.test(t) ? '낮잠 ' + t.match(/낮잠\s*(\d{1,2})\s*시간/)[1] + '시간'
            : /낮잠\s*(\d{1,3})\s*분/.test(t) ? '낮잠 ' + t.match(/낮잠\s*(\d{1,3})\s*분/)[1] + '분' : '낮잠';
        }
        if (hit.name === '수면' && sl) detail = sl.detail;
        if (hit.name === '피로' && /오후|아침|저녁/.test(t)) detail = t.match(/오후|아침|저녁/)[0] + '부터';
      }
      if (hit.cat === 'hospital') {
        const rx = t.match(/처방[^,.]*/);
        if (rx) detail = rx[0];
      }
      let tt = parseTime(t);
      if (!tt && hit.cat === 'symptom' && hit.name === '졸림' && /낮잠/.test(t)) tt = '14:00';
      res.items.push({
        cat: hit.cat, name: hit.name, tags: hit.tags.slice(), detail,
        intensity: hit.cat === 'symptom' || hit.cat === 'exercise' ? intensityOf(t) : '',
        time: tt
      });
    });

    /* --- 시간이 없는 항목은 지금부터 차례로 --- */
    const merged = [];
    res.items.forEach(it => {
      const same = merged.find(x => x.cat === it.cat && x.name === it.name && it.cat !== 'bp');
      if (same) {
        if (!same.detail && it.detail) same.detail = it.detail;
        if (!same.time && it.time) same.time = it.time;
        if (it.intensity === '심함') same.intensity = '심함';
        else if (it.intensity && !same.intensity) same.intensity = it.intensity;
      } else merged.push(it);
    });
    res.items = merged;
    res.items.forEach(it => {
      if (it.time) { cursor = Math.max(cursor, toMin(it.time)); }
    });
    res.items.forEach((it, i) => {
      if (!it.time) { cursor += 3; it.time = fromMin(cursor + 3); }
    });
    res.items.sort((a, b) => toMin(a.time) - toMin(b.time));

    if (res.items.length || res.period || res.supp.length || res.suppAll) res.matched = true;
    return res;
  };
})(window.HL);
