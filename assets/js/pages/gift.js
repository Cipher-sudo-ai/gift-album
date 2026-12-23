/* 礼盒首页 Album.pages.gift：渲染 + 滑动开盒 + 炫光礼花 */
(function (global) {
  "use strict";
  var Album = (global.Album = global.Album || {});
  var u = Album.util;

  var OPEN_MS = 1400;
  var SPARKLE_COUNT = 16;
  var SWIPE_PX = 60; /* 向上滑动阈值 */
  var CONFETTI_EMOJIS = ["🎉", "✨", "🎊", "🌟", "💙", "🎈"];
  var CONFETTI_COUNT = 26;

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
      u.el("div", { class: "gift-box-wrap", id: "gift-box", "data-gift-box": "1", title: "向上滑动打开礼物" }, [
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
      u.el("p", { class: "gift-hint", text: "✦ 点击或向上滑动打开礼物 ✦", "data-gift-hint": "1" }),
      u.el("button", { class: "gift-skip hidden", text: "跳过动画 ›", "data-gift-skip": "1" })
    ]);
    root.appendChild(view);

    var opened = false;
    var dragging = false;
    var startY = 0;
    var startX = 0;
    var timer = null;
    var onOpen = opts.onOpen || function () {};

    var box = view.querySelector("[data-gift-box]");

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
      spawnGlow();
      spawnConfetti();
      timer = setTimeout(finish, OPEN_MS);
    }

    function spawnGlow() {
      var flash = u.el("div", { class: "gift-flash", "data-gift-flash": "1" });
      var beam = u.el("div", { class: "gift-glare", "data-gift-glare": "1" });
      view.appendChild(flash);
      view.appendChild(beam);
      setTimeout(function () {
        if (flash.parentNode) flash.parentNode.removeChild(flash);
        if (beam.parentNode) beam.parentNode.removeChild(beam);
      }, 1100);
    }

    function spawnConfetti() {
      var wrap = u.el("div", { class: "gift-confetti", "data-gift-confetti": "1" });
      var k;
      for (k = 0; k < CONFETTI_COUNT; k++) {
        var c = u.el("span", {
          class: "gift-confetti-p",
          text: CONFETTI_EMOJIS[k % CONFETTI_EMOJIS.length]
        });
        c.style.left = (5 + Math.random() * 90) + "%";
        c.style.top = "-8%";
        c.style.fontSize = (18 + Math.random() * 18) + "px";
        c.style.setProperty("--cx", ((Math.random() - 0.5) * 260).toFixed(0) + "px");
        c.style.setProperty("--cy", (140 + Math.random() * 240).toFixed(0) + "px");
        c.style.setProperty("--cr", ((Math.random() - 0.5) * 720).toFixed(0) + "deg");
        c.style.animationDelay = (Math.random() * 0.4) + "s";
        c.style.animationDuration = (1.1 + Math.random() * 0.9) + "s";
        wrap.appendChild(c);
      }
      view.appendChild(wrap);
      setTimeout(function () {
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      }, 2400);
    }

    /* 滑动开盒：pointerdown 于礼盒 → 上滑超过阈值触发，不足回弹 */
    function onDown(e) {
      if (opened || view.classList.contains("opening")) return;
      dragging = true;
      startY = e.clientY;
      startX = e.clientX;
      box.classList.add("dragging");
    }

    function onMove(e) {
      if (!dragging) return;
      var dy = startY - e.clientY;
      var dx = e.clientX - startX;
      if (dy > 0) {
        box.style.setProperty("--lift", Math.min(dy * 0.45, 84).toFixed(1) + "px");
        box.style.setProperty("--tilt", Math.max(-9, Math.min(9, dx * 0.08)).toFixed(1) + "deg");
      } else {
        box.style.setProperty("--lift", "0px");
        box.style.setProperty("--tilt", "0deg");
      }
    }

    function onUp(e) {
      if (!dragging) return;
      dragging = false;
      var dy = startY - e.clientY;
      box.classList.remove("dragging");
      box.style.setProperty("--lift", "0px");
      box.style.setProperty("--tilt", "0deg");
      if (dy >= SWIPE_PX) start();
    }

    function onCancel() {
      if (!dragging) return;
      dragging = false;
      box.classList.remove("dragging");
      box.style.setProperty("--lift", "0px");
      box.style.setProperty("--tilt", "0deg");
    }

    var offDown = u.on(box, "pointerdown", onDown);
    var offMove = u.on(window, "pointermove", onMove);
    var offUp = u.on(window, "pointerup", onUp);
    var offCancel = u.on(window, "pointercancel", onCancel);
    var offClick = u.on(box, "click", function () { start(); });
    var offSkip = u.on(view.querySelector("[data-gift-skip]"), "click", finish);

    var api = { view: view, finish: finish, start: start, box: box, SWIPE_PX: SWIPE_PX };
    api.destroy = function () {
      offDown(); offMove(); offUp(); offCancel(); offClick(); offSkip();
      if (timer) clearTimeout(timer);
    };
    return api;
  }

  Album.pages = Album.pages || {};
  Album.pages.gift = { render: render, OPEN_MS: OPEN_MS, SWIPE_PX: SWIPE_PX };
})(window);
