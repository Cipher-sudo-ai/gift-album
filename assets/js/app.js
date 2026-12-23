/* 应用入口 Album.app：视图切换与启动（打包照片同步渲染，导入照片异步补充） */
(function (global) {
  "use strict";
  var Album = (global.Album = global.Album || {});
  var u = Album.util;

  var app = {
    state: { photos: [], view: "gift" },
    _book: null,

    /* 同步：以打包照片为初始相册 */
    syncPackaged: function () {
      var self = app;
      self.state.photos = Album.catalog.merge(Album.catalog.fromManifest(), []);
      return self.state.photos;
    },

    /* 异步：读入导入照片并合并，若已打开翻页书则刷新 */
    refreshPhotos: function () {
      var self = app;
      var packaged = Album.catalog.fromManifest();
      return Album.store.list().then(function (imported) {
        self.state.photos = Album.catalog.merge(packaged, imported);
        if (self._book) self._book.refresh(self.state.photos);
        return self.state.photos;
      });
    },

    showGift: function () {
      var self = app;
      if (self._book) { self._book.destroy(); self._book = null; }
      self.state.view = "gift";
      Album.pages.gift.render(u.byId("app-root"), { onOpen: self.showBook });
    },

    showBook: function () {
      var self = app;
      self.state.view = "book";
      var root = u.byId("app-root");
      self._book = Album.pages.book.render(root, {
        photos: self.state.photos,
        onBack: self.showGift,
        onAdd: function () {
          Album.pages.importer.open({}).then(function (records) {
            if (!records || !records.length) return;
            var chain = Promise.resolve();
            records.forEach(function (r) { chain = chain.then(function () { return Album.store.put(r); }); });
            chain.then(function () { return self.refreshPhotos(); });
          });
        },
        onDelete: function (id) {
          Album.store.remove(id).then(function () {
            return self.refreshPhotos();
          }).then(function () {
            if (self._book) self._book.refresh(self.state.photos);
          });
        }
      });
    },

    boot: function () {
      var self = app;
      Album.store.use(global.ALBUM_STORE_BACKEND === "memory" ? "memory" : "idb");
      self.syncPackaged();
      self.showGift();
      self.refreshPhotos().catch(function (e) {
        if (global.console) console.error("读取本地照片失败", e);
      });
      return self;
    }
  };

  Album.app = app;
  document.addEventListener("DOMContentLoaded", function () {
    if (!global.ALBUM_NO_AUTOBOOT) app.boot();
  });
})(window);
