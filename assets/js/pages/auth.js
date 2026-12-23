/* 登录弹窗 Album.pages.auth：
   - mock 模式：昵称 + 头像色模拟微信登录（本地/自动化测试）
   - http 模式：打开微信扫码登录链接（open.weixin.qq.com），轮询 /api/me 直到登录成功 */
(function (global) {
  "use strict";
  var Album = (global.Album = global.Album || {});
  var u = Album.util;

  function open(opts) {
    opts = opts || {};
    var api = opts.api;
    var finished = false;

    function closeBox(user) {
      if (finished) return;
      finished = true;
      if (overlay._authStop) overlay._authStop();
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (user && opts.onLogin) opts.onLogin(user);
      else if (!user && opts.onClose) opts.onClose();
    }

    var box = u.el("div", { class: "importer-modal auth-modal", role: "dialog" },
      u.el("div", { class: "importer-head" },
        u.el("div", { class: "importer-title" }, "微信登录"),
        u.el("button", { type: "button", class: "importer-close", "aria-label": "关闭", "data-auth-close": "1" }, "×")),
      u.el("div", { class: "auth-body", "data-auth-body": "1" },
        u.el("p", { class: "auth-tip" },
          api.mock ? "登录后，你导入的照片会跟随这个账号保存。" : "请使用微信扫一扫登录。")));

    var overlay = u.el("div", { class: "modal-overlay", "data-auth-modal": "1" });
    overlay.appendChild(box);

    if (api.mock) {
      var input = u.el("input", { type: "text", class: "auth-input", placeholder: "给自己起个微信昵称", maxlength: "24", "data-auth-nick": "1" });
      var btn = u.el("button", { type: "button", class: "btn btn-primary auth-btn", "data-auth-go": "1" }, "登录");
      var form = u.el("div", { class: "auth-form" }, [
        input,
        btn,
        u.el("p", { class: "auth-note" }, "这是本地模拟登录；真实微信登录在部署后端后启用。")
      ]);
      box.querySelector("[data-auth-body]").appendChild(form);
      function doLogin() {
        var n = input.value.trim();
        if (!n) { input.focus(); return; }
        api.mockLogin(n).then(function (user) { closeBox(user); });
      }
      btn.addEventListener("click", doLogin);
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") doLogin(); });
      setTimeout(function () { try { input.focus(); } catch (e) { /* ignore */ } }, 0);
    } else {
      var qrBox = u.el("div", { class: "auth-qr", "data-auth-qr": "1" }, "正在生成登录链接…");
      box.querySelector("[data-auth-body]").appendChild(qrBox);
      var win = null;
      var timer = null;
      api.loginUrl(global.location.href).then(function (url) {
        if (finished) return;
        qrBox.innerHTML = "";
        qrBox.appendChild(u.el("a", {
          href: url, target: "_blank", rel: "noopener", class: "btn btn-primary", "data-auth-qr-link": "1"
        }, "打开微信扫码登录"));
        if (opts.autoOpen !== false) win = global.open(url, "_blank");
        (function poll() {
          if (finished) return;
          timer = setTimeout(function () {
            api.me().then(function (user) {
              if (user) { closeBox(user); return; }
              poll();
            });
          }, 1200);
        })();
      }).catch(function () {
        qrBox.textContent = "登录服务不可用，请稍后再试。";
      });
      overlay._authStop = function () {
        if (timer) clearTimeout(timer);
        if (win) { try { win.close(); } catch (e) { /* ignore */ } }
      };
    }

    overlay.addEventListener("click", function (e) { if (e.target === overlay) closeBox(null); });
    box.querySelector("[data-auth-close]").addEventListener("click", function () { closeBox(null); });
    u.byId("modal-root").appendChild(overlay);
    return overlay;
  }

  Album.pages.auth = { open: open };
})(window);
