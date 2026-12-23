/* 翻页书 Album.pages.book：双页对开渲染、翻页、页码、键盘、管理模式（拖拽翻页在阶段4） */
(function (global) {
  "use strict";
  var Album = (global.Album = global.Album || {});
  var u = Album.util;

  var WIDE_BP = 1100;

  function isSingle() {
    if (global.ALBUM_FORCE_WIDE) return false;
    if (global.ALBUM_FORCE_SINGLE) return true;
    return typeof window.matchMedia === "function" &&
      window.matchMedia("(max-width: " + (WIDE_BP - 1) + "px)").matches;
  }

  /* 宽屏：spread 粒度；窄屏：单页粒度（封面/每张照片/封底） */
  function makePages(spreads, single) {
    if (!single) {
      return spreads.map(function (s, i) { return { spread: s, index: i }; });
    }
    var pages = [{ spread: spreads[0], index: 0 }];
    spreads.forEach(function (s) {
      if (s.kind !== "photo") return;
      pages.push({ spread: s, side: "left", photo: s.left, index: pages.length });
      if (s.right) pages.push({ spread: s, side: "right", photo: s.right, index: pages.length });
    });
    pages.push({ spread: spreads[spreads.length - 1], index: pages.length });
    return pages;
  }

  function render(root, opts) {
    opts = opts || {};
    var inst = {
      photos: opts.photos || [],
      spreads: Album.catalog.buildSpreads(opts.photos || []),
      index: 0,
      manage: false,
      user: opts.user || null,
      turnMs: opts.instant ? 0 : 350,
      root: root,
      _urls: {},
      _key: null,
      _mq: null,
      _destroyed: false,
      _singleForce: typeof opts.single === "boolean" ? opts.single : null
    };

    function modePages() {
      var single = typeof inst._singleForce === "boolean" ? inst._singleForce : isSingle();
      return { single: single, pages: makePages(inst.spreads, single) };
    }

    function imgSrc(photo) {
      if (photo.source === "packaged") return photo.file;
      if (typeof photo.url === "string" && photo.url) return photo.url;
      if (!photo.blob) return "";
      var key = photo.id + ":" + (photo.updatedAt || "");
      if (!inst._urls[key]) inst._urls[key] = URL.createObjectURL(photo.blob);
      return inst._urls[key];
    }

    function paint() {
      if (inst._destroyed) return;
      var mp = modePages();
      if (inst.index >= mp.pages.length) inst.index = mp.pages.length - 1;
      var page = mp.pages[inst.index];
      root.innerHTML = "";
      root.className = "book-root" + (mp.single ? " single" : "");

      var toolbar = u.el("div", { class: "book-toolbar" }, [
        u.el("button", { class: "btn-ghost", text: "‹ 返回礼盒", "data-book-back": "1" }),
        u.el("div", { class: "book-pageinfo", text: "第 " + (inst.index + 1) + " / " + mp.pages.length + " 页", "data-book-page": "1" }),
        userChip(),
        u.el("button", { class: "btn-ghost", text: inst.manage ? "完成" : "管理", "data-book-manage": "1" })
      ]);

      /* 登录区：未登录显示「微信登录」，登录后显示头像昵称与「退出」 */
      function userChip() {
        if (inst.user) {
          return u.el("div", { class: "book-user", "data-book-user": "1" }, [
            u.el("img", { src: inst.user.avatar || "", alt: "", class: "book-user-avatar", "data-book-avatar": "1" }),
            u.el("span", { class: "book-user-name", text: inst.user.nickname || "微信用户", "data-book-nick": "1" }),
            u.el("button", { class: "btn-ghost book-user-logout", text: "退出", "data-book-logout": "1" })
          ]);
        }
        return u.el("button", {
          class: "btn-ghost book-login", text: "微信登录",
          "data-book-login": "1", title: "登录后导入你自己的照片"
        });
      }

      var areaEl = u.el("div", { class: "book-area", "data-book-area": "1" });
      var stage = u.el("div", { class: "book-stage" }, [
        areaEl,
        u.el("div", {
          class: "book-hotzone book-hotzone-l" + (inst.index === 0 ? " disabled" : ""),
          "data-book-prev": "1"
        }, [
          u.el("span", { class: "book-arrow", text: "◀", "data-book-arrow-prev": "1" })
        ]),
        u.el("div", {
          class: "book-hotzone book-hotzone-r" + (inst.index === mp.pages.length - 1 ? " disabled" : ""),
          "data-book-next": "1"
        }, [
          u.el("span", { class: "book-arrow", text: "▶", "data-book-arrow-next": "1" })
        ])
      ]);
      root.appendChild(toolbar);
      root.appendChild(stage);

      function pageNode(sideCls, kind, photo) {
        var page = u.el("div", { class: "book-page book-page-" + sideCls });
        if (kind === "cover") {
          page.classList.add("is-cover");
          page.appendChild(u.el("div", { class: "book-cover-text" }, [
            u.el("h2", { class: "book-cover-title", text: "一份礼物", "data-book-cover-title": "1" }),
            u.el("p", { class: "book-cover-sub", text: "翻开这一页，都是想给你的" })
          ]));
        } else if (kind === "back") {
          page.classList.add("is-back");
          page.appendChild(u.el("div", { class: "book-back-text" }, [
            u.el("p", { class: "book-back-title", text: "—— 完 ——", "data-book-back-end": "1" }),
            u.el("p", { class: "book-back-sub", text: "愿这些画面，常伴你左右" })
          ]));
        } else if (kind === "blank") {
          page.classList.add("is-blank");
          page.appendChild(u.el("span", { class: "book-blank-note", text: "空白页" }));
        } else {
          var pos = (typeof photo.posX === "number" && typeof photo.posY === "number");
          var imgEl = u.el("img", {
            src: imgSrc(photo), alt: photo.name || "照片",
            class: "book-photo" + (pos ? " is-positioned" : ""),
            "data-book-photo": photo.id
          });
          imgEl.draggable = false;
          if (pos) {
            imgEl.style.left = (photo.posX * 100) + "%";
            imgEl.style.top = (photo.posY * 100) + "%";
          }
          page.appendChild(imgEl);
          if (inst.manage) {
            if (photo.source === "imported") {
              page.appendChild(u.el("div", { class: "book-photo-tools" }, [
                u.el("button", {
                  class: "book-tool-move", text: "✥ 移动", title: "拖动照片调整位置",
                  "data-book-move": photo.id
                }),
                u.el("button", {
                  class: "book-tool-crop", text: "✂ 裁剪", title: "裁剪这张照片",
                  "data-book-crop": photo.id
                }),
                u.el("button", {
                  class: "book-del", text: "×", title: "删除这张照片",
                  "data-book-del": photo.id
                })
              ]));
            } else {
              page.appendChild(u.el("span", {
                class: "book-gift-badge", text: "🎁 礼物照片",
                "data-book-gift": "1"
              }));
            }
          }
        }
        return page;
      }

      /* 丝带：横跨书页连接左右照片，中间打蝴蝶结（窄屏单页无蝴蝶结） */
      function ribbonNode(withBow) {
        var kids = [
          u.el("span", { class: "book-ribbon-strip" })
        ];
        if (withBow) kids.push(u.el("span", { class: "book-ribbon-bow", "data-book-ribbon-bow": "1" }));
        kids.push(u.el("span", { class: "book-ribbon-strip" }));
        return u.el("div", { class: "book-ribbon", "data-book-ribbon": "1" }, kids);
      }

      var spread = page.spread;
      if (spread.kind === "cover") {
        areaEl.appendChild(pageNode("cover", "cover"));
      } else if (spread.kind === "back") {
        areaEl.appendChild(pageNode("single", "back"));
      } else if (mp.single) {
        var sp = pageNode("single", "photo", page.photo);
        areaEl.appendChild(sp);
        if (inst.manage && page.photo && page.photo.source === "imported") {
          attachMove(sp.querySelector("[data-book-photo]"), page.photo, sp);
        } else {
          attachDrag(sp, 1);
        }
        areaEl.appendChild(ribbonNode(false));
      } else {
        areaEl.appendChild(u.el("div", { class: "book-stack book-stack-l" }));
        var pl = pageNode("l", "photo", spread.left);
        areaEl.appendChild(pl);
        if (spread.left) {
          if (inst.manage && spread.left.source === "imported") {
            attachMove(pl.querySelector("[data-book-photo]"), spread.left, pl);
          } else {
            attachDrag(pl, -1);
          }
        }
        areaEl.appendChild(u.el("div", { class: "book-spine" }));
        var pr = pageNode("r", spread.right ? "photo" : "blank", spread.right);
        areaEl.appendChild(pr);
        if (spread.right) {
          if (inst.manage && spread.right.source === "imported") {
            attachMove(pr.querySelector("[data-book-photo]"), spread.right, pr);
          } else {
            attachDrag(pr, 1);
          }
        }
        areaEl.appendChild(u.el("div", { class: "book-stack book-stack-r" }));
        areaEl.appendChild(ribbonNode(true));
      }

      if (!inst.photos || inst.photos.length === 0) {
        stage.appendChild(u.el("div", { class: "book-empty", "data-book-empty": "1" }, [
          u.el("p", { class: "book-empty-title", text: "还没有照片" }),
          u.el("p", { class: "book-empty-sub", text: "点击右下角 ＋ 添加照片，把回忆放进来" })
        ]));
      }

      root.appendChild(u.el("div", { class: "book-footer" }, [
        u.el("button", { class: "btn-add", text: "＋", title: "添加照片", "data-book-add": "1" })
      ]));

      wirePaint(root, mp);
    }

    function go(delta, dir) {
      var mp = modePages();
      var target = u.clamp(inst.index + delta, 0, mp.pages.length - 1);
      if (target === inst.index) return;
      inst.index = target;
      if (inst.turnMs > 0) {
        root.classList.add(dir === -1 ? "turning-prev" : "turning-next");
        var r = root;
        setTimeout(function () {
          if (!inst._destroyed) { r.classList.remove("turning-prev", "turning-next"); paint(); }
        }, inst.turnMs);
      } else {
        paint();
      }
    }

    /* 拖拽翻页：dir=1 右页向左拖（下一页），dir=-1 左页向右拖（上一页）；只用平移动画，不做写实 3D 翻页 */
    function attachDrag(target, dir) {
      var startX = 0, width = 300, progress = 0, dragging = false;

      function onMove(e) {
        if (!dragging) return;
        var dx = e.clientX - startX;
        progress = u.clamp(Math.abs(dx) / width, 0, 1);
        target.style.transform = "translateX(" + (dx * 0.55) + "px)";
      }
      function onUp() {
        if (!dragging) return;
        dragging = false;
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        target.classList.remove("is-dragging");
        if (progress >= 0.35) {
          target.style.transition = "transform 0.18s ease";
          target.style.transform = dir === 1 ? "translateX(-105%)" : "translateX(105%)";
          setTimeout(function () {
            if (!inst._destroyed && inst._dragActive !== false) {
              if (dir === 1) inst.next(); else inst.prev();
            }
          }, 150);
        } else {
          target.style.transition = "transform 0.22s ease";
          target.style.transform = "";
          setTimeout(function () {
            target.style.transition = "";
          }, 240);
        }
      }
      function onDown(e) {
        if (inst._destroyed) return;
        if (e.pointerType && e.pointerType === "mouse" && e.button !== 0 && e.button !== undefined) return;
        dragging = true;
        startX = e.clientX;
        width = target.getBoundingClientRect().width || 300;
        progress = 0;
        target.style.transition = "none";
        target.classList.add("is-dragging");
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        e.preventDefault();
      }
      u.on(target, "pointerdown", onDown);
      return onDown;
    }

    /* 管理模式：拖拽导入照片在书页内自由摆放，松手经 opts.onMovePhoto 保存 posX/posY */
    function attachMove(img, photo, pageEl) {
      function onDown(e) {
        if (inst._destroyed) return;
        if (e.pointerType && e.pointerType === "mouse" && e.button !== 0 && e.button !== undefined) return;
        e.preventDefault();
        e.stopPropagation();
        var pr = pageEl.getBoundingClientRect();
        if (!pr.width || !pr.height) return;
        var startX = (typeof photo.posX === "number") ? photo.posX : 0.5;
        var startY = (typeof photo.posY === "number") ? photo.posY : 0.5;
        var downX = e.clientX, downY = e.clientY;
        var curX = startX, curY = startY;
        function onMove(ev) {
          curX = u.clamp(startX + (ev.clientX - downX) / pr.width, 0.02, 0.98);
          curY = u.clamp(startY + (ev.clientY - downY) / pr.height, 0.02, 0.98);
          img.classList.add("is-positioned", "is-moving");
          img.style.left = (curX * 100) + "%";
          img.style.top = (curY * 100) + "%";
        }
        function onUp() {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          img.classList.remove("is-moving");
          if (opts.onMovePhoto) opts.onMovePhoto(photo.id, curX, curY);
        }
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      }
      u.on(img, "pointerdown", onDown);
    }

    /* 删除确认弹窗：先确认，再走 opts.onDelete(id) */
    function confirmDelete(id, name) {
      var overlay = u.el("div", { class: "modal-overlay", "data-book-confirm": "1" });
      var box = u.el("div", { class: "importer-modal confirm-modal", role: "dialog" },
        u.el("div", { class: "importer-head" },
          u.el("div", { class: "importer-title" }, "删除照片")),
        u.el("p", { class: "confirm-text", text: "把这张照片从相册里拿掉？" }),
        u.el("p", { class: "confirm-sub", text: name || "" }),
        u.el("div", { class: "importer-foot" },
          u.el("button", { type: "button", class: "btn btn-ghost", "data-confirm-cancel": "1" }, "取消"),
          u.el("button", { type: "button", class: "btn btn-danger", "data-confirm-ok": "1" }, "删除")));
      overlay.appendChild(box);
      u.byId("modal-root").appendChild(overlay);
      function close() {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }
      u.on(box.querySelector("[data-confirm-cancel]"), "click", close);
      u.on(box.querySelector("[data-confirm-ok]"), "click", function () {
        close();
        if (opts.onDelete) opts.onDelete(id);
      });
      u.on(overlay, "click", function (e) { if (e.target === overlay) close(); });
    }

    function wirePaint(rootEl, mp) {
      var back = rootEl.querySelector("[data-book-back]");
      var mgr = rootEl.querySelector("[data-book-manage]");
      var prev = rootEl.querySelector("[data-book-prev]");
      var next = rootEl.querySelector("[data-book-next]");
      var add = rootEl.querySelector("[data-book-add]");
      if (back) u.on(back, "click", function () { if (opts.onBack) opts.onBack(); });
      if (mgr) u.on(mgr, "click", function () {
        inst.manage = !inst.manage;
        paint();
      });
      if (prev) u.on(prev, "click", function () { go(-1, -1); });
      if (next) u.on(next, "click", function () { go(1, 1); });
      if (add) u.on(add, "click", function () { if (opts.onAdd) opts.onAdd(); });
      var login = rootEl.querySelector("[data-book-login]");
      var logout = rootEl.querySelector("[data-book-logout]");
      if (login) u.on(login, "click", function () { if (opts.onLogin) opts.onLogin(); });
      if (logout) u.on(logout, "click", function () { if (opts.onLogout) opts.onLogout(); });
      rootEl.querySelectorAll("[data-book-del]").forEach(function (btn) {
        u.on(btn, "click", function () {
          var id = btn.getAttribute("data-book-del");
          var photo = inst.photos.filter(function (p) { return p.id === id; })[0];
          confirmDelete(id, photo ? photo.name : "");
        });
      });
      rootEl.querySelectorAll("[data-book-crop]").forEach(function (btn) {
        u.on(btn, "click", function () {
          if (opts.onCrop) opts.onCrop(btn.getAttribute("data-book-crop"));
        });
      });
    }

    if (!inst._key) {
      inst._key = u.on(document, "keydown", function (e) {
        if (e.key === "ArrowLeft") go(-1, -1);
        else if (e.key === "ArrowRight") go(1, 1);
      });
    }

    var mq = window.matchMedia("(max-width: " + (WIDE_BP - 1) + "px)");
    inst._mq = u.on(mq, "change", function () { paint(); });

    inst.next = function () { go(1, 1); };
    inst.prev = function () { go(-1, -1); };
    inst.goTo = function (i) { var mp = modePages(); inst.index = u.clamp(i, 0, mp.pages.length - 1); paint(); };
    inst.setManage = function (on) { inst.manage = !!on; paint(); };
    inst.setUser = function (user) { inst.user = user || null; paint(); };
    inst.refresh = function (photos) {
      inst.photos = photos || [];
      inst.spreads = Album.catalog.buildSpreads(inst.photos);
      var mp = modePages();
      inst.index = u.clamp(inst.index, 0, mp.pages.length - 1);
      paint();
    };
    inst.destroy = function () {
      inst._destroyed = true;
      if (inst._key) { inst._key(); inst._key = null; }
      if (inst._mq) { inst._mq(); inst._mq = null; }
      Object.keys(inst._urls).forEach(function (k) { URL.revokeObjectURL(inst._urls[k]); });
      inst._urls = {};
      root.innerHTML = "";
      root.className = "";
    };

    paint();
    return inst;
  }

  Album.pages = Album.pages || {};
  Album.pages.book = { render: render, isSingle: isSingle, WIDE_BP: WIDE_BP };
})(window);
