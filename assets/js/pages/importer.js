/* 导入照片弹窗 Album.pages.importer：选择/拖拽多张照片，压缩后追加到相册末尾 */
(function (global) {
  "use strict";
  var Album = (global.Album = global.Album || {});
  var u = Album.util;

  var pages = (Album.pages = Album.pages || {});

  pages.importer = {
    /* opts: { maxSide, quality } → Promise<Array<photo> | null> */
    open: function (opts) {
      opts = opts || {};
      var maxSide = opts.maxSide || 1600;
      var quality = typeof opts.quality === "number" ? opts.quality : 0.85;

      var overlay = u.el("div", { "class": "modal-overlay", "data-importer": "" });
      var modal = u.el("div", { "class": "importer-modal", role: "dialog" });
      overlay.appendChild(modal);

      var head = u.el("div", { "class": "importer-head" },
        u.el("div", { "class": "importer-title" }, "导入照片"),
        u.el("button", { "type": "button", "class": "btn-plain importer-close", "aria-label": "关闭" }, "×"));
      var drop = u.el("div", { "class": "importer-drop", tabindex: "0" },
        u.el("div", { "class": "importer-drop-icon" }, "🖼"),
        u.el("div", { "class": "importer-drop-text" }, "拖拽照片到这里，或点击选择"),
        u.el("div", { "class": "importer-drop-hint" }, "支持多选 · 最长边压缩到 1600px · 追加到相册末尾"));
      var list = u.el("div", { "class": "importer-list" });
      var empty = u.el("div", { "class": "importer-empty" }, "还没有选择照片");
      list.appendChild(empty);
      var foot = u.el("div", { "class": "importer-foot" },
        u.el("button", { "type": "button", "class": "btn btn-ghost", "data-importer-cancel": "" }, "取消"),
        u.el("button", { "type": "button", "class": "btn btn-primary", "data-importer-ok": "", disabled: "disabled" }, "导入（0 张）"));
      modal.appendChild(head);
      modal.appendChild(drop);
      modal.appendChild(list);
      modal.appendChild(foot);

      var input = u.el("input", { type: "file", accept: "image/*", multiple: "multiple", style: "display:none" });
      modal.appendChild(input);

      var items = []; /* { file, status, blob, width, height, sizeBytes, rowEl, badgeEl } */
      var resolving = false;
      var resolve;
      var promise = new Promise(function (r) { resolve = r; });

      function statusOf(it) { return it.status; }

      function update() {
        var okCount = items.filter(function (i) { return i.status === "done"; }).length;
        var busy = items.some(function (i) { return i.status === "pending" || i.status === "processing"; });
        var btn = modal.querySelector("[data-importer-ok]");
        if (okCount === 0 || busy) btn.setAttribute("disabled", "disabled");
        else btn.removeAttribute("disabled");
        btn.textContent = "导入（" + okCount + " 张）";
        empty.style.display = items.length ? "none" : "";
      }

      function renderItem(it) {
        var badge = u.el("span", { "class": "importer-status" }, "");
        var row = u.el("div", { "class": "importer-item" },
          u.el("img", { "class": "importer-thumb", alt: "" }),
          u.el("div", { "class": "importer-meta" },
            u.el("div", { "class": "importer-name" }, it.file.name),
            u.el("div", { "class": "importer-size" }, u.formatBytes(it.file.size))),
          badge);
        it.rowEl = row;
        it.badgeEl = badge;
        list.appendChild(row);
      }

      function setStatus(it, status, text) {
        it.status = status;
        it.badgeEl.className = "importer-status is-" + status;
        it.badgeEl.textContent = text;
        update();
      }

      function processAll(files) {
        var arr = Array.prototype.slice.call(files || []).filter(function (f) { return /^image\//.test(f.type); });
        var batch = [];
        arr.forEach(function (f) {
          var it = { file: f, status: "pending" };
          items.push(it);
          batch.push(it);
          renderItem(it);
          setStatus(it, "pending", "待压缩");
        });
        var chain = Promise.resolve();
        batch.forEach(function (it) {
          chain = chain.then(function () {
            setStatus(it, "processing", "压缩中…");
            return Album.compress.file(it.file, { maxSide: maxSide, quality: quality }).then(function (out) {
              it.blob = out.blob;
              it.width = out.width;
              it.height = out.height;
              it.sizeBytes = out.sizeBytes;
              it.rowEl.querySelector(".importer-thumb").src = URL.createObjectURL(out.blob);
              setStatus(it, "done", "完成 " + u.formatBytes(out.sizeBytes));
            }).catch(function () {
              setStatus(it, "error", "无法处理");
            });
          });
        });
        return chain;
      }

      overlay.__imp = { addFiles: processAll, items: items };

      function finish(result) {
        if (resolving) return;
        resolving = true;
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        resolve(result);
      }

      drop.addEventListener("click", function () { input.click(); });
      drop.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); }
      });
      drop.addEventListener("dragover", function (e) { e.preventDefault(); drop.classList.add("is-active"); });
      drop.addEventListener("dragleave", function () { drop.classList.remove("is-active"); });
      drop.addEventListener("drop", function (e) {
        e.preventDefault();
        drop.classList.remove("is-active");
        if (e.dataTransfer && e.dataTransfer.files) processAll(e.dataTransfer.files);
      });
      input.addEventListener("change", function () { if (input.files) processAll(input.files); });
      modal.querySelector("[data-importer-cancel]").addEventListener("click", function () { finish(null); });
      modal.querySelector(".importer-close").addEventListener("click", function () { finish(null); });
      modal.querySelector("[data-importer-ok]").addEventListener("click", function () {
        var records = items.filter(function (i) { return i.status === "done"; }).map(function (it) {
          return {
            id: "imp-" + u.uid(),
            source: "imported",
            order: 0,
            name: it.file.name,
            addedAt: Date.now(),
            width: it.width,
            height: it.height,
            sizeBytes: it.sizeBytes,
            blob: it.blob
          };
        });
        finish(records);
      });
      overlay.addEventListener("click", function (e) { if (e.target === overlay) finish(null); });

      u.byId("modal-root").appendChild(overlay);
      return promise;
    }
  };
})(window);
