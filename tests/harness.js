/* WBT 测试框架：同步/异步用例，结果写入 #wbt-out 供 run_tests.py 采集 */
(function (global) {
  "use strict";

  var WBT = {
    _tests: [],
    results: [],
    test: function (name, fn) { this._tests.push({ name: name, fn: fn, async: false }); },
    asyncTest: function (name, fn) { this._tests.push({ name: name, fn: fn, async: true }); },

    assert: function (cond, msg) {
      if (!cond) throw new Error(msg || "assert 失败");
    },
    eq: function (actual, expected, msg) {
      if (actual !== expected) {
        throw new Error((msg || "eq") + "：期望 " + JSON.stringify(expected) + "，实际 " + JSON.stringify(actual));
      }
    },
    contains: function (haystack, needle, msg) {
      if (String(haystack).indexOf(needle) < 0) {
        throw new Error((msg || "contains") + "：未找到 " + JSON.stringify(needle));
      }
    },
    count: function (list, n, msg) {
      var got = list ? list.length : 0;
      if (got !== n) throw new Error((msg || "count") + "：期望 " + n + " 个，实际 " + got + " 个");
    },

    run: function () {
      var self = this;
      var out = null;
      function report(pass, name, err) {
        var line = "WBT " + (pass ? "PASS " : "FAIL ") + name + (err ? " | " + err.message : "");
        self.results.push(line);
        if (!out) {
          out = document.createElement("pre");
          out.id = "wbt-out";
          document.body.appendChild(out);
        }
        out.textContent = (out.textContent ? out.textContent + "\n" : "") + line;
      }
      var queue = this._tests.slice();
      var failed = false;
      function next() {
        if (!queue.length) {
          var summary = "WBT SUMMARY " + (self.results.length - self.results.filter(function (r) { return r.indexOf("WBT FAIL") === 0; }).length) + "/" + self.results.length;
          out.textContent += "\n" + summary;
          document.title = "WBT DONE";
          return;
        }
        var t = queue.shift();
        try {
          if (t.async) {
            var doneCalled = false;
            /* 10 秒真实时间超时：headless 虚拟时间会快进 setTimeout，必须用 Date.now() 判定真实经过 */
            var realStart = Date.now();
            var timer = null;
            (function armTimeout() {
              timer = setTimeout(function () {
                if (doneCalled) return;
                if (Date.now() - realStart >= 10000) {
                  doneCalled = true;
                  failed = true;
                  report(false, t.name, new Error("异步用例超时（10s）"));
                  next();
                } else {
                  armTimeout();
                }
              }, 250);
            })();
            try {
              t.fn(function done() {
                if (doneCalled) return;
                doneCalled = true;
                clearTimeout(timer);
                report(true, t.name);
                next();
              });
            } catch (e) {
              if (!doneCalled) { doneCalled = true; clearTimeout(timer); failed = true; report(false, t.name, e); next(); }
            }
          } else {
            t.fn();
            report(true, t.name);
            next();
          }
        } catch (e) {
          failed = true;
          report(false, t.name, e);
          next();
        }
      }
      next();
    }
  };

  global.WBT = WBT;
  document.addEventListener("DOMContentLoaded", function () {
    if (document.getElementById("wbt-out")) return;
    WBT.run();
  });
})(window);
