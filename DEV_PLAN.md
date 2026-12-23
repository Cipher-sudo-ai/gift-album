# 电子礼物相册 App — 开发计划（DEV_PLAN v1.0）

> 依据：[PRD.md](./PRD.md)（v1.0，需求已确认）
> 更新日期：2026-12-23
> 项目位置：`E:\相册APP\`（独立 Git 仓库）

---

## 1. 技术路线（关键决策）

| 决策 | 内容 | 原因 |
| --- | --- | --- |
| 架构 | 纯静态 HTML + CSS + JS，classic scripts（不用 ES modules），全局命名空间 `Album` | 无构建步骤；`file://` 双击打开必须可用（PRD AC-14），ES modules 在 file:// 下受 CORS 限制 |
| 样式 | 4 个 CSS：tokens / base / gift / book | 分层清晰，礼盒与翻页书样式独立 |
| 数据 | IndexedDB 存储导入照片；存储层支持**可注入内存后端** | 单元测试同步可复现，不依赖浏览器异步与文件系统 |
| 打包照片 | `images/manifest.json`（内容为 `window.ALBUM_MANIFEST = [...]` 的脚本式清单，以 `<script>` 引入） | 保持 PRD 的 manifest 文件名，同时兼容 file:// 与 GitHub Pages（fetch JSON 在 file:// 下被 CORS 拦截） |
| 图片压缩 | Canvas 压缩：最长边 ≤1600px、JPEG 质量 0.85 | 控制 IndexedDB 占用（PRD §5.4） |
| 测试 | `tests/*.test.html` + `tests/harness.js`（WBT 框架）+ `tests/run_tests.py`（Python 起本地 HTTP 服务，Edge headless `--dump-dom --virtual-time-budget` 采集结果） | 无 Node 环境；沿用旧项目已验证的 Edge headless 方案 |
| 动画 | CSS transition/transform 实现开盒与 3D 翻页，JS 只切状态 | 无第三方依赖 |
| 部署 | GitHub Pages；发布前需用户确认仓库名与网址 | PRD §11 |

**Edge 测试命令**：`python tests\run_tests.py`（全部）或 `python tests\run_tests.py tests\book.test.html`（单个）。
Edge 路径：`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`。

---

## 2. 目录结构

```
E:\相册APP\
├─ index.html              入口（两视图容器 + 脚本引入）
├─ PRD.md / DEV_PLAN.md / README.md / DECISIONS.md
├─ .gitignore
├─ images\
│  ├─ manifest.json        打包照片清单（脚本式，顺序即显示顺序）
│  └─ photo-01.svg ...     示例占位图（用户后续替换为真实照片）
├─ assets\
│  ├─ css\  tokens.css / base.css / gift.css / book.css
│  └─ js\
│     ├─ core\  util.js / store.js / catalog.js / compress.js
│     ├─ pages\ gift.js / book.js
│     └─ app.js            Album.app：视图切换与启动
└─ tests\
   ├─ harness.js / run_tests.py
   ├─ core.test.html       工具与数据层单元测试
   ├─ gift.test.html       礼盒页测试
   ├─ book.test.html       翻页书测试（含拖拽翻页）
   ├─ import.test.html     导入/删除/管理模式测试
   └─ integration.test.html 全流程 AC 冒烟
```

---

## 3. 批次计划（按顺序连续执行）

每个批次完成即添加并运行对应测试，全部通过才进入下一批次；失败先定位修复。不删除、不跳过、不降低任何测试。

### 批次 0：项目骨架 + 测试基架
- 产出：目录结构、`index.html`、`tokens.css`、`base.css`、`util.js`、`tests/harness.js`、`tests/run_tests.py`、`tests/core.test.html`（util 用例）
- 测试：`python tests\run_tests.py tests\core.test.html` 通过；`index.html` 在 file:// 打开无脚本报错
- AC：—

### 批次 1：本地数据层
- 产出：`store.js`（内存后端 + IndexedDB 后端：加载/保存/删除/清空、容量估算）、`catalog.js`（manifest 解析、打包+导入合并排序、封面/封底/奇数留白页模型）、`compress.js`（Canvas 压缩）、`images/manifest.json` + 4 张占位图
- 测试：core.test.html 扩展（store 内存后端 CRUD、catalog 页模型、合并顺序、奇数留白、压缩尺寸）
- AC：07、09、10（数据部分）、16、18

### 批次 2：礼盒首页 + 开盒动画
- 产出：`gift.js`、`gift.css`（标题/盒身/盒盖/丝带/蝴蝶结/光点/浮动）、开盒动画、跳过按钮、进入翻页书
- 测试：gift.test.html（元素齐全、点击进入书视图、跳过动画直接进入）
- AC：01、02

### 批次 3：翻页书基础渲染与翻页
- 产出：`book.js`、`book.css`（双页对开、封面封底、书脊、热区、页码、键盘 ←/→、边界禁用、空状态）
- 测试：book.test.html（渲染、翻页、页码、边界、空状态）
- AC：03、04、06、12

### 批次 4：拖拽翻页动画
- 产出：页角拖拽、3D 翻页光影动画、松手回弹/翻过、快速连续翻页防抖
- 测试：book.test.html 增拖拽用例（合成 Pointer/Mouse 事件断言翻页与回弹）
- AC：05

### 批次 5：导入照片
- 产出：导入弹窗（拖拽区/文件多选/缩略图预览）、压缩、写入 store、追加相册末尾、刷新持久化、配额提示
- 测试：import.test.html（内存后端 + 真实 File 对象合成：多选、压缩、追加、持久化）
- AC：08、09、10

### 批次 6：照片管理与收尾交互
- 产出：管理模式（导入照片「×」删除 + 确认弹窗）、打包照片礼物标记与保护、返回礼盒
- 测试：import.test.html 扩展（管理删除、打包保护、确认弹窗）
- AC：11

### 批次 7：窄屏适配 + 集成验收 + 文档
- 产出：`@media (max-width: 1099px)` 单页翻页、integration.test.html 全流程冒烟、README、DECISIONS、.gitignore
- 测试：全量 `python tests\run_tests.py` 全部通过（含集成冒烟）；窄屏单页断言
- AC：13、14（本地部分）、15、17、18

### 批次 8：GitHub Pages 部署
- 产出：Git 初始化与提交、GitHub 仓库创建、启用 Pages、验证公开网址
- 前提：**执行前请用户确认仓库名与公开范围**（PRD §11）
- 注意：本机失效代理 `127.0.0.1:7689`，git 推送用 `-c http.proxy=`，gh 用 `NO_PROXY=*`
- AC：14（线上部分）

**估算**：共 9 个批次，约 20~26 小时工作量。

---

## 4. AC 映射总表

| AC | 覆盖位置 |
| --- | --- |
| 01 礼盒首页元素 | 批次2 gift.test |
| 02 开盒动画与跳过 | 批次2 gift.test |
| 03 双页对开与封面 | 批次3 book.test |
| 04 三种翻页与边界 | 批次3/4 book.test |
| 05 拖拽 3D 翻页 | 批次4 book.test |
| 06 页码 | 批次3 book.test |
| 07 manifest 顺序/奇数留白 | 批次1 core.test + 批次7 integration |
| 08 导入弹窗多选预览 | 批次5 import.test |
| 09 追加末尾+持久化 | 批次1/5 |
| 10 压缩规则 | 批次1 core.test（compress） |
| 11 管理删除与打包保护 | 批次6 import.test |
| 12 空状态 | 批次3 book.test |
| 13 窄屏单页 | 批次7 integration |
| 14 file:// 与公开网址 | 批次7（本地）/ 批次8（线上） |
| 15 无配文/音乐入口 | 批次7 integration |
| 16 多浏览器数据隔离 | 批次1 core.test（store 隔离说明） |
| 17 替换打包照片生效 | 批次7 integration（manifest 重载） |
| 18 断网可用/无上传 | 批次7 integration |

---

## 5. 风险与对策

| 风险 | 对策 |
| --- | --- |
| file:// 下 ES modules / fetch 受限 | classic scripts + 脚本式 manifest（见 §1） |
| Edge headless 异步结果过早 dump | `--virtual-time-budget=3000` 等待异步测试完成 |
| IndexedDB 测试受浏览器状态污染 | 测试用内存后端；页面测试用独立 db 名并清理 |
| 拖拽事件在 headless 中不稳定 | 合成 PointerEvent/MouseEvent 序列，断言状态而非像素 |
| 大图导入拖慢/超配额 | Canvas 压缩 + 写前容量检查（store.estimate） |
| GitHub 网络需绕过失效代理 | git `-c http.proxy=`；gh `NO_PROXY=*`（旧项目已验证） |
