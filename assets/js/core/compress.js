/* 图片压缩 Album.compress：最长边 ≤1600px，JPEG 质量 0.85 */
(function (global) {
  "use strict";
  var Album = (global.Album = global.Album || {});

  var c = {
    MAX_SIDE: 1600,
    QUALITY: 0.85,

    file: function (file, opts) {
      opts = opts || {};
      var maxSide = opts.maxSide || c.MAX_SIDE;
      var quality = opts.quality != null ? opts.quality : c.QUALITY;
      return new Promise(function (resolve, reject) {
        var url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () {
          URL.revokeObjectURL(url);
          var w = img.naturalWidth, h = img.naturalHeight;
          var scale = Math.min(1, maxSide / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * scale));
          var ch = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement("canvas");
          canvas.width = cw;
          canvas.height = ch;
          var ctx = canvas.getContext("2d");
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          canvas.toBlob(function (blob) {
            if (!blob) { reject(new Error("压缩失败（toBlob 返回空）")); return; }
            resolve({ blob: blob, width: cw, height: ch, sizeBytes: blob.size });
          }, "image/jpeg", quality);
        };
        img.onerror = function () {
          URL.revokeObjectURL(url);
          reject(new Error("无法读取图片：" + file.name));
        };
        img.src = url;
      });
    }
  };

  Album.compress = c;
})(window);
