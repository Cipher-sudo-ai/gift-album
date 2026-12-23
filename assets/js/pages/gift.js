/* 礼盒首页 Album.pages.gift：渲染 + 开盒动画 */
(function (global) {
  "use strict";
  var Album = (global.Album = global.Album || {});
  var u = Album.util;

  var OPEN_MS = 1400;
  var SPARKLE_COUNT = 16;

  function render(root, opts) {
    opts = opts || {};
    root.innerHTML = "";
    root.className = "gift-root";

    var sparkles = u.el("div", { class: "gift-sparkles", id: "gift-sparkles" });
    var i;
    for (i = 0; i < SPARKLE_COUNT; i++) {
      var dot = u.el("span", { class: "gift-sparkle" });
      dot.style.left = (8 + Math.random() * 84) + "%";
      dot.style.top = (12 + Math.random() * 76) + "%";
      dot.style.animationDelay = (Math.random() * 3) + "s";
      dot.style.animationDuration = (2 + Math.random() * 2.5) + "s";
      var dx = (Math.random() - 0.5) * 340;
      var dy = (Math.random() - 0.6) * 300;
      dot.style.setProperty("--dx", dx.toFixed(0) + "px");
      dot.style.setProperty("--dy", dy.toFixed(0) + "px");
      sparkles.appendChild(dot);
    }

    var view = u.el("div", { class: "gift-view", id: "gift-view" }, [
      sparkles,
      u.el("h1", { class: "gift-title", text: "一份礼物", "data-gift-title": "1" }),
      u.el("div", { class: "gift-box-wrap", id: "gift-box", "data-gift-box": "1", title: "打开礼物" }, [
        u.el("div", { class: "gift-lid" }),
        u.el("div", { class: "gift-ribbon-v" }),
        u.el("div", { class: "gift-body" }, [
          u.el("div", { class: "gift-ribbon-h" }),
          u.el("div", { class: "gift-bow" }, [
            u.el("span", { class: "bow-loop bow-loop-l" }),
            u.el("span", { class: "bow-loop bow-loop-r" }),
            u.el("span", { class: "bow-knot" })
          ])
        ])
      ]),
      u.el("p", { class: "gift-hint", text: "✦ 点击礼盒打开 ✦", "data-gift-hint": "1" }),
      u.el("button", { class: "gift-skip hidden", text: "跳过动画 ›", "data-gift-skip": "1" })
    ]);
    root.appendChild(view);

    var opened = false;
    var timer = null;
    var onOpen = opts.onOpen || function () {};

    function finish() {
      if (opened) return;
      opened = true;
      if (timer) clearTimeout(timer);
      onOpen();
    }

    function start() {
      if (opened) return;
      if (view.classList.contains("opening")) return;
      view.classList.add("opening");
      view.querySelector("[data-gift-skip]").classList.remove("hidden");
      timer = setTimeout(finish, OPEN_MS);
    }

    u.on(view.querySelector("[data-gift-box]"), "click", start);
    u.on(view.querySelector("[data-gift-skip]"), "click", finish);

    return { view: view, finish: finish, start: start };
  }

  Album.pages = Album.pages || {};
  Album.pages.gift = { render: render, OPEN_MS: OPEN_MS };
})(window);
