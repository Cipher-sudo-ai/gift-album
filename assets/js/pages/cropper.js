/* 裁剪弹窗 Album.pages.cropper：
   open({src}) → Promise<{blob,width,height} | null>
   选框可拖动（box 整体）与四角缩放（nw/ne/sw/se），裁剪输出 JPEG 0.9。 */
(function (global) {
  "use strict";
  var Album = (global.Album = global.Album || {});
  var u = Album.util;

  Album.pages = Album.pages || {};

  Album.pages.cropper = {
    open: function (opts) {
      return new Promise(function (resolve) {
        var overlay = u.el("div", { class: "modal-overlay", "data-cropper": "1" });
        var img = u.el("img", { class: "cropper-img", "data-cropper-img": "1", alt: "" });
        img.draggable = false;
        var box = u.el("div", { class: "cropper-box", "data-cropper-box": "1" }, [
          u.el("span", { class: "cropper-h", "data-cropper-h": "nw" }),
          u.el("span", { class: "cropper-h", "data-cropper-h": "ne" }),
          u.el("span", { class: "cropper-h", "data-cropper-h": "sw" }),
          u.el("span", { class: "cropper-h", "data-cropper-h": "se" })
        ]);
        var wrap = u.el("div", { class: "cropper-wrap", "data-cropper-wrap": "1" }, [img, box]);
        var stage = u.el("div", { class: "cropper-stage", "data-cropper-stage": "1" }, wrap);
        var modal = u.el("div", { class: "importer-modal cropper-modal", role: "dialog" },
          u.el("div", { class: "importer-head" },
            u.el("div", { class: "importer-title", text: "裁剪照片" })),
          stage,
          u.el("p", { class: "confirm-sub", text: "拖动选框移动，拖动四角调整大小；裁剪结果会覆盖原照片" }),
          u.el("div", { class: "importer-foot" },
            u.el("button", { type: "button", class: "btn btn-ghost", "data-cropper-cancel": "1" }, "取消"),
            u.el("button", { type: "button", class: "btn btn-primary", "data-cropper-ok": "1" }, "裁剪")));
        overlay.appendChild(modal);
        u.byId("modal-root").appendChild(overlay);

        var boxState = null;

        function close(val) {
          if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
          resolve(val);
        }

        u.on(overlay.querySelector("[data-cropper-cancel]"), "click", function () { close(null); });
        u.on(overlay, "click", function (e) { if (e.target === overlay) close(null); });

        u.on(overlay.querySelector("[data-cropper-ok]"), "click", function () {
          if (!boxState || !img.naturalWidth || !img.clientWidth) return;
          var sx = boxState.x * img.naturalWidth / img.clientWidth;
          var sy = boxState.y * img.naturalHeight / img.clientHeight;
          var sw = boxState.w * img.naturalWidth / img.clientWidth;
          var sh = boxState.h * img.naturalHeight / img.clientHeight;
          var canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(sw));
          canvas.height = Math.max(1, Math.round(sh));
          canvas.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(function (blob) {
            if (blob) close({ blob: blob, width: canvas.width, height: canvas.height });
            else close(null);
          }, "image/jpeg", 0.9);
        });

        function applyBox() {
          box.style.left = boxState.x + "px";
          box.style.top = boxState.y + "px";
          box.style.width = boxState.w + "px";
          box.style.height = boxState.h + "px";
        }

        function initBox() {
          if (boxState || !img.clientWidth) return;
          boxState = {
            x: Math.round(img.clientWidth * 0.1),
            y: Math.round(img.clientHeight * 0.1),
            w: Math.round(img.clientWidth * 0.8),
            h: Math.round(img.clientHeight * 0.8)
          };
          applyBox();
        }

        function startDrag(e, mode) {
          if (!boxState) return;
          e.preventDefault();
          var startX = e.clientX, startY = e.clientY;
          var orig = { x: boxState.x, y: boxState.y, w: boxState.w, h: boxState.h };
          function onMove(ev) {
            var dx = ev.clientX - startX, dy = ev.clientY - startY;
            var L = orig.x, T = orig.y, R = orig.x + orig.w, B = orig.y + orig.h;
            if (mode === "move") {
              L += dx; T += dy; R += dx; B += dy;
            } else {
              if (mode.indexOf("w") === 0) L += dx;
              if (mode === "ne" || mode === "se") R += dx;
              if (mode.charAt(0) === "n") T += dy;
              if (mode === "sw" || mode === "se") B += dy;
              if (R - L < 24) {
                if (mode.indexOf("w") === 0) L = R - 24; else R = L + 24;
              }
              if (B - T < 24) {
                if (mode.charAt(0) === "n") T = B - 24; else B = T + 24;
              }
            }
            var mw = img.clientWidth, mh = img.clientHeight;
            var shiftX = L < 0 ? -L : (R > mw ? mw - R : 0);
            var shiftY = T < 0 ? -T : (B > mh ? mh - B : 0);
            L += shiftX; R += shiftX; T += shiftY; B += shiftY;
            boxState = { x: L, y: T, w: R - L, h: B - T };
            applyBox();
          }
          function onUp() {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
          }
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        }

        u.on(box, "pointerdown", function (e) { startDrag(e, "move"); });
        box.querySelectorAll("[data-cropper-h]").forEach(function (h) {
          u.on(h, "pointerdown", function (e) {
            e.stopPropagation();
            startDrag(e, h.getAttribute("data-cropper-h"));
          });
        });

        img.onload = initBox;
        img.onerror = function () { close(null); };
        img.src = opts.src || "";
        if (img.complete && img.naturalWidth) initBox();
      });
    }
  };
})(window);
