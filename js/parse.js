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
    let m = text.match(/(수면|숙면|잠|잤|자고)[^\d]{0,8}(\d{1,2})\s*시간(?:\s*(\d{1,2})\s*분)?/);
    let h, mi;
    if (m) { h = +m[2]; mi = +(m[3] || 0); }
    else {
      m = text.match(/(\d{1,2})\s*시간(?:\s*(\d{1,2})\s*분)?[^\d]{0,8}(?:잤|잠들|수면|자고)/);
      if (!m) return null;
      h = +m[1]; mi = +(m[2] || 0);
    }
    if (h > 16) return null;
    if (/(\d{1,2})\s*시간\s*반/.test(text)) { h += 0.5; mi = 0; }
    let wakes = null;
    const w = text.match(/(\d{1,2})\s*번\s*(?:깼|깸|깨|깨서|깨어)/);
    if (w) wakes = +w[1];
    let quality = '';
    if (/(푹 잤|푹잤|깊이 잤|잘 잤|개운|숙면)/.test(text)) quality = '좋음';
    else if (/(설쳤|설침|설쳐|뒤척|자주 깨|자꾸 깨|뒤척임)/.test(text)) quality = '설침';
    const hours = Math.round((h + mi / 60) * 100) / 100;
    return { hours, mins: mi, wakes, quality, detail: h + '시간' + (mi ? ' ' + mi + '분' : '') };
  }

  /* 체중 · 인바디 수치 */
  function weightIn(text) {
    if (!/(체중|몸무게|인바디|체지방|골격근|내장지방)/.test(text)) return null;
    const out = {};
    let m = text.match(/(?:체중|몸무게)\s*(?:은|는|이|가|:)?\s*(\d{2,3}(?:\.\d{1,2})?)\s*(?:kg|킬로|키로)?/);
    if (m) out.weight = +m[1];
    if (out.weight == null) {
      m = text.match(/(?:인바디|체성분)[^\d]{0,6}(\d{2,3}(?:\.\d{1,2})?)\s*(?:kg|킬로|키로)/);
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
    if (out.weight != null && !(out.weight >= 25 && out.weight <= 220)) delete out.weight;
    if (out.muscle != null && !(out.muscle >= 5 && out.muscle <= 90)) delete out.muscle;
    if (out.fatPct != null && !(out.fatPct >= 3 && out.fatPct <= 65)) delete out.fatPct;
    if (out.fatMass != null && !(out.fatMass >= 1 && out.fatMass <= 90)) delete out.fatMass;
    if (out.visceral != null && !(out.visceral >= 1 && out.visceral <= 40)) delete out.visceral;
    return Object.keys(out).length ? out : null;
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
        time: parseTime(raw)
      });
      weightRest = rest
        .replace(/(?:체중|몸무게)\s*(?:은|는|이|가|:)?\s*\d{2,3}(?:\.\d{1,2})?\s*(?:kg|킬로|키로)?/g, ' ')
        .replace(/골격근(?:량)?\s*(?:은|는|이|가|:)?\s*\d{1,2}(?:\.\d{1,2})?\s*(?:kg)?/g, ' ')
        .replace(/체지방률\s*(?:은|는|이|가|:)?\s*\d{1,2}(?:\.\d{1,2})?\s*(?:%|퍼센트)?/g, ' ')
        .replace(/체지방량\s*(?:은|는|이|가|:)?\s*\d{1,2}(?:\.\d{1,2})?\s*(?:kg)?/g, ' ')
        .replace(/내장지방\s*(?:레벨|지수|등급)?\s*(?:은|는|이|가|:)?\s*\d{1,2}/g, ' ')
        .replace(/인바디|체성분/g, ' ');
      rest = weightRest;
    }

    /* --- 수면 시간 --- */
    const sl = sleepIn(rest);
    if (sl) {
      const explicit = /(\d{1,2})\s*시(?!간)/.test(raw) || /\d{1,2}:\d{2}/.test(raw);
      res.items.push({
        cat: 'sleep', name: '수면', tags: ['수면'], detail: sl.detail, hours: sl.hours,
        wakes: sl.wakes != null ? sl.wakes : null, quality: sl.quality || '',
        time: explicit ? parseTime(raw) : '07:30'
      });
      rest = rest.replace(/(수면|숙면|잠|잤|자고)[^\d]{0,8}\d{1,2}\s*시간(?:\s*\d{1,2}\s*분)?/g, ' ');
      rest = rest.replace(/\d{1,2}\s*시간(?:\s*\d{1,2}\s*분)?\s*(?:반)?\s*(?:잤|잠들|자고|수면)/g, ' ');
      rest = rest.replace(/(어젯?밤|어제|오늘|아침에?)\s*(에)?\s*(잤|잠|잤어)/g, ' ');
      rest = rest.replace(/\d{1,2}\s*번\s*(?:깼|깸|깨|깨서|깨어)/g, ' ');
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
