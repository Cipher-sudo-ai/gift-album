/* 照片云端 API 抽象 Album.photoApi：
   - mock：本地模式（localStorage 会话 + Album.store 照片），供 file:// 与自动化测试
   - http：真实模式（Cloudflare Worker /api/*），照片随账号存云端（R2）
   记录字段：id/source/name/addedAt/width/height/sizeBytes/blob/url/posX/posY/createdAt/updatedAt
   posX、posY：照片在书页内的相对位置（0~1 百分比），null = 默认居中。 */
(function (global) {
  "use strict";
  var Album = (global.Album = global.Album || {});

  var SESSION_KEY = "album-session-v1";
  var COLORS = ["#07c160", "#4a90d9", "#e0853c", "#8b5fbf", "#d9557c"];

  function now() { return Date.now(); }

  /* 深拷贝；带 Blob 的记录原样返回（Blob 不可 JSON 序列化） */
  function clone(r) {
    if (!r) return r;
    if (r.blob || (typeof r.url === "string" && r.url.indexOf("blob:") === 0)) return r;
    return JSON.parse(JSON.stringify(r));
  }

  function sessionOf() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function sessionSet(user) {
    try {
      if (!global.localStorage) return;
      if (user) global.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
      else global.localStorage.removeItem(SESSION_KEY);
    } catch (e) { /* 隐私模式下忽略 */ }
  }

  function avatarFor(nickname, color) {
    var ch = (String(nickname || "微").charAt(0)).replace(/[<>"&]/g, "");
    return "data:image/svg+xml;utf8," + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48">' +
      '<rect width="48" height="48" rx="24" fill="' + color + '"/>' +
      '<text x="24" y="31" font-size="20" fill="#fff" text-anchor="middle" font-family="sans-serif">' + ch + "</text></svg>"
    );
  }

  function defaultPos(r) {
    return (r && typeof r.posX === "number" && typeof r.posY === "number") ? r : null;
  }

  /* ---------- mock 实现 ---------- */
  function mock() {
    var user = sessionOf();
    return {
      mock: true,
      /* 会话 */
      me: function () { return Promise.resolve(user ? clone(user) : null); },
      mockLogin: function (nickname) {
        var n = String(nickname || "微信用户").slice(0, 24);
        var idx = (n.charCodeAt(0) || 0) % COLORS.length;
        user = { openid: "mock-" + n, nickname: n, avatar: avatarFor(n, COLORS[idx]) };
        sessionSet(user);
        return Promise.resolve(clone(user));
      },
      logout: function () { user = null; sessionSet(null); return Promise.resolve(null); },
      /* 照片 CRUD（本地存储，按账号 owner 隔离） */
      list: function () {
        if (!user) return Promise.resolve([]);
        return Album.store.list().then(function (all) {
          return all.filter(function (r) { return r.owner === user.openid; });
        });
      },
      add: function (r) {
        if (!user) return Promise.reject(new Error("not logged in"));
        var rec = Object.assign({}, r, {
          id: r.id || ("p-" + now() + "-" + Math.floor(Math.random() * 1e6)),
          owner: user.openid,
          addedAt: r.addedAt || now(),
          createdAt: now(),
          updatedAt: now()
        });
        var pos = defaultPos(rec);
        rec.posX = pos ? pos.posX : null;
        rec.posY = pos ? pos.posY : null;
        return Album.store.put(rec).then(function () { return clone(rec); });
      },
      update: function (id, patch) {
        if (!user) return Promise.reject(new Error("not logged in"));
        return Album.store.list().then(function (all) {
          var i = -1;
          all.forEach(function (r, k) { if (r.id === id && r.owner === user.openid) i = k; });
          if (i < 0) return Promise.reject(new Error("photo not found: " + id));
          var rec = Object.assign({}, all[i], patch, { updatedAt: now() });
          if (rec.blob && rec.blob.size) rec.sizeBytes = rec.blob.size;
          return Album.store.put(rec).then(function () { return clone(rec); });
        });
      },
      remove: function (id) {
        if (!user) return Promise.reject(new Error("not logged in"));
        return Album.store.list().then(function (all) {
          var target = all.filter(function (r) { return r.id === id && r.owner === user.openid; })[0];
          if (!target) return Promise.reject(new Error("photo not found: " + id));
          return Album.store.remove(id).then(function () { return null; });
        });
      }
    };
  }

  /* ---------- http 实现（Cloudflare Worker） ---------- */
  function http(base) {
    var root = String(base || "").replace(/\/+$/, "");
    function req(path, opts) {
      var o = opts || {};
      var init = { method: o.method || "GET", credentials: "include" };
      if (o.json !== undefined) {
        init.headers = { "Content-Type": "application/json" };
        init.body = JSON.stringify(o.json);
      }
      if (o.form) init.body = o.form;
      return fetch(root + path, init).then(function (res) {
        return res.json().catch(function () { return null; }).then(function (data) {
          if (!res.ok) {
            var err = new Error((data && data.error) || ("HTTP " + res.status));
            err.status = res.status;
            return Promise.reject(err);
          }
          return data;
        });
      });
    }
    return {
      mock: false,
      me: function () { return req("/api/me").then(function (d) { return d && d.user; }); },
      loginUrl: function (state) {
        return req("/api/login/url?state=" + encodeURIComponent(state || "")).then(function (d) { return d && d.url; });
      },
      logout: function () { return req("/api/logout", { method: "POST" }).then(function () { return null; }); },
      list: function () { return req("/api/photos").then(function (d) { return d && d.photos; }); },
      add: function (r) {
        var fd = new FormData();
        fd.append("file", r.blob, r.name || "photo.jpg");
        fd.append("meta", JSON.stringify({
          name: r.name, width: r.width, height: r.height,
          sizeBytes: r.sizeBytes, addedAt: r.addedAt || now(),
          posX: r.posX, posY: r.posY
        }));
        return req("/api/photos", { method: "POST", form: fd }).then(function (d) { return d && d.photo; });
      },
      update: function (id, patch) {
        var p = patch || {};
        if (p.blob) {
          var fd = new FormData();
          fd.append("file", p.blob, p.name || "photo.jpg");
          var meta = Object.assign({}, p);
          delete meta.blob;
          fd.append("meta", JSON.stringify(meta));
          return req("/api/photos/" + encodeURIComponent(id), { method: "PATCH", form: fd }).then(function (d) { return d && d.photo; });
        }
        return req("/api/photos/" + encodeURIComponent(id), { method: "PATCH", json: p }).then(function (d) { return d && d.photo; });
      },
      remove: function (id) { return req("/api/photos/" + encodeURIComponent(id), { method: "DELETE" }).then(function () { return null; }); }
    };
  }

  Album.photoApi = { mock: mock, http: http, SESSION_KEY: SESSION_KEY };
})(window);
