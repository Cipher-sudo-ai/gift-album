/* 本地存储层 Album.store：内存后端（测试用）+ IndexedDB 后端（默认） */
(function (global) {
  "use strict";
  var Album = (global.Album = global.Album || {});

  var DB_NAME = "gift-album";
  var STORE_NAME = "photos";
  var memoryData = [];

  function memoryBackend() {
    return {
      list: function () { return Promise.resolve(memoryData.slice()); },
      put: function (record) {
        memoryData = memoryData.filter(function (r) { return r.id !== record.id; });
        memoryData.push(record);
        return Promise.resolve(record);
      },
      remove: function (id) {
        memoryData = memoryData.filter(function (r) { return r.id !== id; });
        return Promise.resolve();
      },
      clear: function () { memoryData = []; return Promise.resolve(); },
      estimate: function () {
        var bytes = memoryData.reduce(function (s, r) { return s + (r.sizeBytes || 0); }, 0);
        return Promise.resolve({ usage: bytes, quota: 1024 * 1024 * 1024 });
      }
    };
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          var st = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          st.createIndex("order", "order");
          st.createIndex("source", "source");
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbBackend() {
    var dbPromise = null;
    function db() {
      if (!dbPromise) dbPromise = openDb();
      return dbPromise;
    }
    function tx(d, mode, fn) {
      return new Promise(function (resolve, reject) {
        var t = d.transaction(STORE_NAME, mode);
        var store = t.objectStore(STORE_NAME);
        var req = fn(store);
        t.oncomplete = function () { resolve(req && req.result !== undefined ? req.result : null); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error); };
      });
    }
    return {
      list: function () {
        return db().then(function (d) {
          return new Promise(function (resolve, reject) {
            var req = d.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
            req.onsuccess = function () { resolve(req.result || []); };
            req.onerror = function () { reject(req.error); };
          });
        });
      },
      put: function (record) { return db().then(function (d) { return tx(d, "readwrite", function (s) { return s.put(record); }); }); },
      remove: function (id) { return db().then(function (d) { return tx(d, "readwrite", function (s) { return s.delete(id); }); }); },
      clear: function () { return db().then(function (d) { return tx(d, "readwrite", function (s) { return s.clear(); }); }); },
      estimate: function () {
        if (navigator.storage && navigator.storage.estimate) {
          return navigator.storage.estimate().then(function (e) {
            return { usage: e.usage || 0, quota: e.quota || 0 };
          });
        }
        return Promise.resolve({ usage: 0, quota: 0 });
      }
    };
  }

  var backend = null;

  var s = {
    DB_NAME: DB_NAME,
    use: function (name) {
      backend = name === "memory" ? memoryBackend() : idbBackend();
      return s;
    },
    ensure: function () {
      if (!backend) backend = global.ALBUM_STORE_BACKEND === "memory" ? memoryBackend() : idbBackend();
      return backend;
    },
    list: function () { return s.ensure().list(); },
    put: function (record) { return s.ensure().put(record); },
    remove: function (id) { return s.ensure().remove(id); },
    clear: function () { return s.ensure().clear(); },
    estimate: function () { return s.ensure().estimate(); }
  };

  Album.store = s;
})(window);
