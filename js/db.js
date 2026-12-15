/* =========================================================
   바디체크 (v8) — IndexedDB (사진·PDF 원본 보관)
   외부 서버로 보내지 않고 이 브라우저에만 저장합니다.
   ========================================================= */
(function (HL) {
  'use strict';

  const DB_NAME = 'healthlog-files';
  const STORE = 'files';
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('no-idb')); return; }
      let req;
      try { req = indexedDB.open(DB_NAME, 1); }
      catch (e) { reject(e); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('idb-open-failed'));
      req.onblocked = () => reject(new Error('idb-blocked'));
    }).catch(err => { dbp = null; throw err; });
    return dbp;
  }

  function tx(mode) {
    return open().then(db => db.transaction(STORE, mode).objectStore(STORE));
  }

  HL.idb = {    /** { id, name, type, size, blob } 저장 */
    put(rec) {
      return tx('readwrite').then(store => new Promise((resolve, reject) => {
        const req = store.put(rec);
        req.onsuccess = () => resolve(rec);
        req.onerror = () => reject(req.error || new Error('idb-put-failed'));
      }));
    },
    get(id) {
      return tx('readonly').then(store => new Promise((resolve, reject) => {
        const req = store.get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error || new Error('idb-get-failed'));
      }));
    },
    del(id) {
      return tx('readwrite').then(store => new Promise((resolve, reject) => {
        const req = store.delete(id);
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error || new Error('idb-del-failed'));
      }));
    },
    all() {
      return tx('readonly').then(store => new Promise((resolve, reject) => {
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error || new Error('idb-all-failed'));
      }));
    },
    keys() {
      return tx('readonly').then(store => new Promise((resolve, reject) => {
        const req = store.getAllKeys();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error || new Error('idb-keys-failed'));
      }));
    },
    /** 파일 하나 읽어서 idb에 넣고 메타 돌려주기 */
    addFile(file, meta) {
      const id = (meta && meta.id) || HL.uid('f');
      const rec = {
        id, name: (meta && meta.name) || file.name || '파일',
        type: file.type || (meta && meta.type) || '',
        size: file.size || 0,
        blob: file
      };
      // 파일 자체가 이미 저장된 레코드(blob)인 경우도 지원
      if (file && file.blob) { rec.blob = file.blob; rec.name = file.name || rec.name; rec.type = file.type || rec.type; rec.size = file.size || rec.size; }
      return HL.idb.put(rec).then(() => rec);
    },
    /** 저장된 blob의 ObjectURL (사용 후 revoke) */
    urlOf(id) {
      return HL.idb.get(id).then(rec => {
        if (!rec || !rec.blob) throw new Error('not-found');
        return { url: URL.createObjectURL(rec.blob), rec };
      });
    }
  };
  /* 썸네일: 목록에 [data-thumb="파일id"]를 두면 사진을 채워 넣는다 */
  const thumbCache = new Map();
  HL.hydrateThumbs = function (root) {
    const box = root || document;
    const nodes = box.querySelectorAll ? box.querySelectorAll('[data-thumb]') : [];
    Array.prototype.forEach.call(nodes, el => {
      const id = el.getAttribute('data-thumb');
      if (!id) return;
      const cached = thumbCache.get(id);
      if (cached) { el.innerHTML = '<img src="' + cached + '" alt="" />'; return; }
      HL.idb.urlOf(id).then(res => {
        thumbCache.set(id, res.url);
        el.innerHTML = '<img src="' + res.url + '" alt="" />';
      }).catch(() => { el.innerHTML = '<span class="wt-ph">인바디</span>'; });
    });
  };
})(window.HL);
