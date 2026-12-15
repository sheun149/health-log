/* =========================================================
   바디체크 — 운동 허브 연동 (v11)
   운동 허브와 같은 Supabase '방'을 쓰면 그날 운동이 자동으로 들어옴
   ========================================================= */
(function (HL) {
  'use strict';

  const HUB_KEY = 'workout-hub-v1';     /* 운동 허브가 쓰는 localStorage 키 (같은 주소면 읽을 수 있음) */
  const MAX_DAYS = 180;                 /* 이 기간 안의 운동 기록만 가져옴 */

  function cfg() {
    if (!HL.state.wh || typeof HL.state.wh !== 'object') {
      HL.state.wh = { url: '', key: '', room: '', lastAt: '', lastCount: 0 };
    }
    return HL.state.wh;
  }
  HL.whCfg = cfg;
  HL.whReady = function () { const c = cfg(); return !!(c.url && c.key && c.room); };

  /* 같은 주소(사파리)에서 열었을 때 운동 허브가 저장해 둔 설정·기록 */
  function localHub() {
    try {
      const raw = localStorage.getItem(HUB_KEY);
      if (!raw) return null;
      const p = JSON.parse(raw);
      if (!p || !Array.isArray(p.logs)) return null;
      return p;
    } catch (e) { return null; }
  }
  HL.whLocalHub = localHub;

  /* 운동 허브가 이미 연결해 둔 방 설정을 그대로 가져오기 */
  HL.whDetect = function () {
    const p = localHub();
    if (!p) return null;
    const s = p.settings || {};
    return { url: s.sbUrl || '', key: s.sbKey || '', room: s.sbRoom || '', sync: !!s.sync, logs: p.logs.length };
  };

  HL.whSet = function (o) {
    const c = cfg();
    c.url = String(o.url || '').trim().replace(/\/+$/, '');
    c.key = String(o.key || '').trim();
    c.room = String(o.room || '').trim();
    HL.state.wh = c;
    HL.save(true);
  };
  HL.whOff = function () {
    const c = cfg();
    c.url = ''; c.key = ''; c.room = ''; c.lastAt = ''; c.lastCount = 0;
    HL.save(true);
  };

  function headers() {
    const c = cfg();
    return { 'apikey': c.key, 'Authorization': 'Bearer ' + c.key, 'Content-Type': 'application/json' };
  }

  function fetchRemote() {
    const c = cfg();
    return fetch(c.url + '/rest/v1/workouts?id=eq.' + encodeURIComponent(c.room) + '&select=id,data', { headers: headers() })
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(rows => {
        const row = rows && rows[0];
        const data = row && row.data;
        if (!data || !Array.isArray(data.logs)) return [];
        return data.logs;
      });
  }

  function within(date) {
    if (!date) return false;
    const from = HL.addDays(HL.today(), -MAX_DAYS);
    return date >= from && date <= HL.addDays(HL.today(), 1);
  }

  /* 운동 허브 기록 → 바디체크 운동 기록 (중복은 ref 로 막음) */
  HL.whMerge = function (logs) {
    if (!Array.isArray(logs)) return 0;
    const hidden = Array.isArray(HL.state.whHidden) ? HL.state.whHidden : (HL.state.whHidden = []);
    const have = {};
    (HL.state.entries || []).forEach(e => { if (e.ref) have[e.ref] = 1; });
    let added = 0;
    logs.forEach(l => {
      if (!l || !l.id || !l.date || !within(l.date)) return;
      const ref = 'wh:' + l.id;
      if (hidden.indexOf(ref) !== -1 || have[ref]) return;
      have[ref] = 1;
      HL.state.entries.push({
        id: 'wh' + String(l.id).replace(/[^A-Za-z0-9_-]/g, ''),
        ref: ref,
        date: l.date,
        time: l.time || '07:00',
        cat: 'exercise',
        name: l.title || l.part || '운동',
        part: l.part || '',
        tags: ['운동'],
        intensity: '',
        memo: '',
        src: 'workout-hub'
      });
      added++;
    });
    return added;
  };

  /* 앱 열 때 · 설정에서 '지금 불러오기' */
  HL.whPull = function (opt) {
    opt = opt || {};
    const local = localHub();
    const localLogs = local ? local.logs : null;

    const done = (added, from) => {
      const c = cfg();
      c.lastAt = new Date().toISOString();
      c.lastCount = added;
      HL.save(true);
      if (added) { if (!opt.silent) HL.renderAll(); else HL.renderAll(); }
      return { added: added, from: from };
    };

    if (!HL.whReady()) {
      /* 설정이 없어도 같은 주소에서 운동 허브 기록을 읽을 수 있으면 그걸로 */
      if (localLogs) return Promise.resolve(done(HL.whMerge(localLogs), 'local'));
      return Promise.resolve({ added: 0, from: 'none' });
    }
    return fetchRemote()
      .then(logs => done(HL.whMerge(logs), 'supabase'))
      .catch(err => {
        /* 서버가 막히면 이 기기의 운동 허브 기록으로라도 */
        if (localLogs) return done(HL.whMerge(localLogs), 'local');
        return { added: 0, from: 'error', error: String(err && err.message || err) };
      });
  };

  /* 앱을 열 때 한 번 — 허브 설정을 아직 안 넣었어도 같은 기기 기록이 있으면 그대로 */
  HL.whAutoStart = function () {
    const c = cfg();
    if (!c.url && !c.key && !c.room) {
      const d = HL.whDetect();
      if (d && d.url && d.key && d.room) {
        HL.whSet(d);
        HL.whPull({ silent: true }).then(r => {
          if (r.added) HL.toast('운동 허브에서 운동 ' + r.added + '개를 가져왔어요');
        });
        return;
      }
    }
    if (HL.whReady() || localHub()) {
      HL.whPull({ silent: true }).then(r => {
        if (r && r.added) {
          HL.renderAll();
          HL.toast('운동 허브에서 운동 ' + r.added + '개를 가져왔어요');
        }
      });
    }
  };

  HL.whStatusText = function () {
    const c = cfg();
    if (!HL.whReady()) {
      return localHub()
        ? '이 기기에서 운동 허브 기록을 읽어 오는 중 · 홈 화면 앱끼리는 방 연결이 필요해요'
        : '연결 안 됨 · 방을 연결하면 그날 운동이 자동으로 들어와요';
    }
    const t = c.lastAt ? new Date(c.lastAt) : null;
    const hhmm = t ? HL.pad(t.getHours()) + ':' + HL.pad(t.getMinutes()) : '';
    return '연결됨 · 방 ' + c.room + (hhmm ? ' · 마지막 확인 ' + hhmm : '') +
      (c.lastCount ? ' · ' + c.lastCount + '개 들어옴' : '');
  };

  /* 공유 링크(?wh=방코드) 만들기 — 홈 화면 앱 사이에서 설정을 옮길 때 */
  HL.whShareLink = function () {
    const c = cfg();
    if (!HL.whReady()) return '';
    const base = location.origin + location.pathname;
    return base + '?wh=' + encodeURIComponent(c.room) + '&k=' + encodeURIComponent(c.key) + '&u=' + encodeURIComponent(c.url);
  };

  /* 링크로 들어온 설정 받기 */
  HL.whFromUrl = function () {
    try {
      const q = new URLSearchParams(location.search);
      const room = q.get('wh'), key = q.get('k'), url = q.get('u');
      if (!room || !key || !url) return false;
      const c = cfg();
      if (c.room === room && c.key === key && c.url === url) return false;
      HL.whSet({ url: url, key: key, room: room });
      try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
      return true;
    } catch (e) { return false; }
  };
})(window.HL);
