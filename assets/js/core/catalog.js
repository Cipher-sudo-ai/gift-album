/* 相册目录 Album.catalog：打包照片清单 + 导入照片合并 → 双页对开页模型 */
(function (global) {
  "use strict";
  var Album = (global.Album = global.Album || {});

  var c = {};

  /* manifest 顺序即显示顺序；file 字段相对 images/（测试页可用 ALBUM_IMAGES_BASE 覆盖基路径） */
  c.fromManifest = function () {
    var manifest = global.ALBUM_MANIFEST || [];
    var base = global.ALBUM_IMAGES_BASE || "images/";
    return manifest.map(function (entry, i) {
      return {
        id: "pkg-" + i,
        source: "packaged",
        order: i,
        name: entry.file,
        addedAt: null,
        width: null,
        height: null,
        sizeBytes: null,
        blob: null,
        file: base + entry.file
      };
    });
  };

  /* 打包在前（保持 manifest 顺序），导入照片按 addedAt 追加在后，统一重排 order */
  c.merge = function (packaged, imported) {
    var importedSorted = imported.slice().sort(function (a, b) {
      return (a.addedAt || 0) - (b.addedAt || 0);
    });
    var all = packaged.concat(importedSorted);
    all.forEach(function (r, i) { r.order = i; });
    return all;
  };

  /* 页模型：[封面, 双页1, 双页2, ..., 封底]；照片奇数时最后一页右留白 */
  c.buildSpreads = function (photos) {
    var spreads = [{ kind: "cover" }];
    for (var i = 0; i < photos.length; i += 2) {
      spreads.push({ kind: "photo", left: photos[i], right: photos[i + 1] || null });
    }
    spreads.push({ kind: "back" });
    return spreads;
  };

  c.importedOf = function (photos) {
    return photos.filter(function (p) { return p.source === "imported"; });
  };

  Album.catalog = c;
})(window);
