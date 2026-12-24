/* 바디체크 — offline cache (v35) */
const CACHE = 'healthlog-v35';
const ASSETS = [
  './',
  './index.html',
  './app.css',
  './js/core.js',
  './js/db.js',
  './js/parse.js',
  './js/calendar.js',
  './js/patterns.js',
  './js/issues.js',
  './js/sheets.js',
  './js/checkup.js',
  './js/supp.js',
  './js/wh.js',
  './js/main.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './favicon-32.png'
];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(CACHE).then(c => Promise.all(
    ASSETS.map(a => c.add(a).catch(() => null))
  )).then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (req.mode === 'navigate') {
    ev.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  /* 캐시를 먼저 주되, 뒤에서 새 파일로 갱신 (버전 올린 앱이 바로 반영되게) */
  ev.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
