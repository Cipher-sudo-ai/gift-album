# -*- coding: utf-8 -*-
"""Edge headless 测试运行器：起本地 HTTP 服务，逐个跑 tests/*.test.html，采集 WBT 结果。"""
import http.server
import os
import re
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

ROOT = Path(__file__).resolve().parent.parent
TESTS_DIR = ROOT / "tests"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

PASS_RE = re.compile(r"WBT (PASS|FAIL) (.+)")


def find_targets(argv):
    files = [Path(a) for a in argv[1:]]
    if not files:
        files = sorted(TESTS_DIR.glob("*.test.html"))
    rel = []
    for f in files:
        f = f.resolve()
        if not str(f).startswith(str(ROOT.resolve())):
            print("跳过项目外文件: %s" % f)
            continue
        rel.append(str(f.relative_to(ROOT)).replace("\\", "/"))
    return rel


def run_one(url, profile_dir):
    cmd = [
        EDGE, "--headless=new", "--disable-gpu", "--no-first-run", "--mute-audio",
        "--user-data-dir=%s" % profile_dir,
        "--virtual-time-budget=30000",
        "--dump-dom", url,
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=90)
    except subprocess.TimeoutExpired:
        return None, ["WBT TIMEOUT %s" % url]
    html = proc.stdout or ""
    lines = PASS_RE.findall(html)
    results = []
    for status, name in lines:
        results.append("WBT %s %s" % (status, name))
    if "WBT DONE" not in html:
        results.append("WBT ERROR 页面未完成（WBT DONE 缺失）: %s" % url)
    return html, results


def main():
    targets = find_targets(sys.argv)
    if not targets:
        print("没有找到测试文件")
        return 1
    print("=" * 60)
    total_pass = total_fail = 0
    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0),
        lambda *a, **kw: http.server.SimpleHTTPRequestHandler(*a, directory=str(ROOT), **kw),
    )
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    try:
        for rel in targets:
            profile = tempfile.mkdtemp(prefix="wbt-edge-")
            url = "http://127.0.0.1:%d/%s" % (port, rel)
            html, results = run_one(url, profile)
            print(rel)
            fails = [r for r in results if r.startswith("WBT FAIL") or r.startswith("WBT ERROR") or r.startswith("WBT TIMEOUT")]
            passes = [r for r in results if r.startswith("WBT PASS")]
            for r in results:
                print("  " + r)
            if fails:
                print("  RESULT FAIL %d/%d" % (len(passes), len(results)))
                # 失败时输出页面脚本错误线索
                m = re.findall(r"(Uncaught [^\n<]{0,200})", html)
                for err in m[:5]:
                    print("  JS: " + err)
            else:
                print("  RESULT PASS %d/%d" % (len(passes), len(results)))
            total_pass += len(passes)
            total_fail += len(fails)
            print("=" * 60)
    finally:
        server.shutdown()
    print("ALL: %d passed, %d failed" % (total_pass, total_fail))
    return 0 if total_fail == 0 and total_pass > 0 else 1


if __name__ == "__main__":
    sys.exit(main())
