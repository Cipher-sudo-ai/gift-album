/* 通用工具库 Album.util */
(function (global) {
  "use strict";

  var u = {};

  u.clamp = function (n, min, max) {
    return Math.max(min, Math.min(max, n));
  };

  u.pad2 = function (n) {
    n = parseInt(n, 10);
    return (n < 10 ? "0" : "") + n;
  };

  u.uid = function () {
    return "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  };

  u.escapeHtml = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  u.formatBytes = function (n) {
    if (!n && n !== 0) return "0 B";
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(1) + " MB";
  };

  u.byId = function (id) { return document.getElementById(id); };

  /* 创建元素：u.el("button", {attrs}, childA, childB, [c1, c2], ...) 变参子节点，数组会展开 */
  u.el = function (tag, attrs) {
    var node = document.createElement(tag);
    var k;
    if (attrs) {
      for (k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) {
          if (k === "class") node.className = attrs[k];
          else if (k === "text") node.textContent = attrs[k];
          else if (k === "html") node.innerHTML = attrs[k];
          else if (k.indexOf("data-") === 0) node.setAttribute(k, attrs[k]);
          else node[k] = attrs[k];
        }
      }
    }
    var args = Array.prototype.slice.call(arguments, 2);
    args.forEach(function (c) {
      var list = Array.isArray(c) ? c : [c];
      list.forEach(function (cc) {
        if (cc != null) node.appendChild(typeof cc === "string" ? document.createTextNode(cc) : cc);
      });
    });
    return node;
  };

  u.on = function (el, type, fn) {
    el.addEventListener(type, fn);
    return function () { el.removeEventListener(type, fn); };
  };

  u.debounce = function (fn, ms) {
    var t = null;
    return function () {
      var args = arguments, self = this;
      if (t) clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  };

  global.Album = global.Album || {};
  global.Album.util = u;
})(window);
