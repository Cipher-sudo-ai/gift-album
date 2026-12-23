/* 应用入口 Album.app：视图切换与启动
   v2：照片经 Album.photoApi 抽象——未登录只显示打包照片（guest），
   登录后合并展示该账号云端照片；导入/删除经 API 写账号数据。 */
(function (global) {
  "use strict";
  var Album = (global.Album = global.Album || {});
  var u = Album.util;

  var app = {
    state: { photos: [], view: "gift", user: null, api: null },
    _book: null,

    useApi: function () {
      var self = app;
      if (!self.state.api) {
        if (global.ALBUM_API_BASE) {
          self.state.api = Album.photoApi.http(global.ALBUM_API_BASE);
        } else {
          self.state.api = Album.photoApi.mock();
        }
      }
      return self.state.api;
    },

    /* 同步：以打包照片为初始相册（未登录时的全部内容） */
    syncPackaged: function () {
      var self = app;
      self.state.photos = Album.catalog.merge(Album.catalog.fromManifest(), []);
      return self.state.photos;
    },

    /* 异步：读会话与账号照片并合并；已打开翻页书则刷新 */
    refreshPhotos: function () {
      var self = app;
      var api = self.useApi();
      var packaged = Album.catalog.fromManifest();
      return api.me().then(function (user) {
        self.state.user = user || null;
        if (!user) return [];
        return api.list();
      }).then(function (imported) {
        self.state.photos = Album.catalog.merge(packaged, imported || []);
        if (self._book) {
          self._book.setUser(self.state.user);
          self._book.refresh(self.state.photos);
        }
        return self.state.photos;
      });
    },

    addPhotos: function (records) {
      var self = app;
      var chain = Promise.resolve();
      records.forEach(function (r) { chain = chain.then(function () { return self.state.api.add(r); }); });
      return chain.then(function () { return self.refreshPhotos(); });
    },

    /* 未登录 → 弹登录；登录成功回调后继续 onLoggedIn */
    requireLogin: function (onLoggedIn) {
      var self = app;
      if (self.state.user) { onLoggedIn(); return; }
      Album.pages.auth.open({
        api: self.useApi(),
        onLogin: function (user) {
          self.state.user = user;
          self.refreshPhotos().then(onLoggedIn);
        }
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
        user: self.state.user,
        onBack: self.showGift,
        onLogin: function () {
          Album.pages.auth.open({
            api: self.useApi(),
            onLogin: function (user) {
              self.state.user = user;
              self.refreshPhotos();
            }
          });
        },
        onLogout: function () {
          self.useApi().logout().then(function () {
            self.state.user = null;
            return self.refreshPhotos();
          });
        },
        onAdd: function () {
          self.requireLogin(function () {
            Album.pages.importer.open({}).then(function (records) {
              if (!records || !records.length) return;
              self.addPhotos(records);
            });
          });
        },
        onDelete: function (id) {
          self.useApi().remove(id).then(function () { return self.refreshPhotos(); });
        },
        onMovePhoto: function (id, posX, posY) {
          self.useApi().update(id, { posX: posX, posY: posY }).then(function () {
            self.state.photos.forEach(function (p) {
              if (p.id === id) { p.posX = posX; p.posY = posY; }
            });
          }).catch(function (e) {
            if (global.console) console.error("保存照片位置失败", e);
          });
        },
        onCrop: function (id) {
          var photo = self.state.photos.filter(function (p) { return p.id === id; })[0];
          if (!photo) return;
          var src = photo.url || (photo.blob ? URL.createObjectURL(photo.blob) : "");
          if (!src) return;
          Album.pages.cropper.open({ src: src }).then(function (res) {
            if (!res) return;
            self.useApi().update(id, {
              blob: res.blob, width: res.width, height: res.height
            }).then(function () { return self.refreshPhotos(); })
              .catch(function (e) {
                if (global.console) console.error("保存裁剪结果失败", e);
              });
          });
        }
      });
    },

    boot: function () {
      var self = app;
      Album.store.use(global.ALBUM_STORE_BACKEND === "memory" ? "memory" : "idb");
      self.useApi();
      self.syncPackaged();
      self.showGift();
      self.refreshPhotos().catch(function (e) {
        if (global.console) console.error("读取照片失败", e);
      });
      return self;
    }
  };

  Album.app = app;
  document.addEventListener("DOMContentLoaded", function () {
    if (!global.ALBUM_NO_AUTOBOOT) app.boot();
  });
})(window);
