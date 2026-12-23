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

---

## 6. v2 批次（账号与云端 + 照片编辑，2026-12-23）

前提（用户已确认）：Cloudflare Workers + R2；未登录可看打包照片；AppID 占位、部署前替换；AppSecret 只进 Worker secrets。

### v2-1 照片云端 API 抽象（photoApi）
- 产出：`assets/js/core/photoApi.js` —— `mock`（localStorage 会话 + Album.store 照片）与 `http`（Worker fetch）两实现，接口：`me / mockLogin / logout / list / add / update / remove`；`app.js` 改造为 API 驱动（guest=打包照片，登录后合并账号照片）；`catalog.merge` 支持 `posX/posY` 透传。
- 测试：`tests/api.test.html`（mock：登录/登出状态、CRUD、按账号隔离、位置字段持久化）。

### v2-2 登录 UI
- 产出：book 工具栏「登录」/头像昵称/「退出」；登录弹窗（mock：昵称+头像色；http：微信二维码地址/跳转）；未登录点「＋」先弹登录；登录/登出后刷新照片列表。
- 测试：`tests/auth.test.html`（mock 登录后工具栏变化、未登录导入被拦截、退出后照片隐藏）。

### v2-3 不贴边 / 无黑边
- 产出：书页照片四周内边距加大；`.book-photo` 背景透明、深阴影改柔和浅阴影；导入缩略图 `contain` + 透明底；裁剪画布透明底。
- 测试：book.test / importer.test 增 computed style 断言（padding 下限、background 透明、object-fit）。

### v2-4 页内自由摆放
- 产出：管理模式导入照片出现「移动」标记；拖拽照片在页内移动（限制不出页）；松手写 `posX/posY`（相对页百分比）经 API 保存；管理模式禁用翻页拖拽避免冲突；打包照片不可移动。
- 测试：`tests/position.test.html`（拖拽改位置且不越界、保存回调、打包照片无移动标记、管理模式翻页热区仍可用）。

### v2-5 裁剪
- 产出：`assets/js/pages/cropper.js`（canvas 裁剪弹窗：拖动选框、确定后输出 JPEG Blob）；管理模式导入照片「裁剪」入口；确认后经 API 覆盖原图并刷新。
- 测试：`tests/cropper.test.html`（选框尺寸、确认生成新尺寸 Blob、取消不变、mock API 覆盖调用）。

### v2-6 Cloudflare Worker 后端 ✅ 完成
- 产出（实际实现与计划略有出入，以实际为准）：
  - `backend/worker.js`（ES module，单文件）：`/api/me`、`/api/login/url`（qrconnect，AppID 占位返回 503）、`/api/oauth/callback`（code→openid→userinfo→会话 KV→302 回 state）、`/api/logout`、`/api/photos` GET/POST（multipart file+meta）、`/api/photos/:id` PATCH（JSON 或 multipart 换文件）/DELETE、`/api/photos/:id/file` GET（`<img>` 带 Cookie 读取 R2）；会话 Cookie `album_session`（HttpOnly、SameSite=Lax、30 天）；照片元数据 KV `user:<openid>`、文件 R2 `openid/照片id`；CORS 白名单 `ALLOWED_ORIGINS`；未配置 AppID 时登录接口返回 503 提示。
  - `backend/wrangler.toml`（KV/R2 绑定、WECHAT_APPID 占位、ALLOWED_ORIGINS）、`backend/README.md`（部署步骤：wrangler login、KV namespace、R2 bucket、secret put WECHAT_SECRET、微信开放平台回调域）。
- 测试：`tests/worker.test.html`（19 例：假 KV/R2 + stub 微信 fetch；会话流转、登录回调、照片 CRUD、账号隔离、CORS、占位 AppID 503；注：浏览器按规范不暴露 Set-Cookie 响应头，改为断言会话 KV 写入 + cookieString 格式单测）；`tests/http.test.html`（10 例：前端 http 客户端请求形状/契约，stub fetch 不触网）。

### v2-7 集成回归与交付（进行中）
- 已完成：全量回归 104/104（api 7、book 17、core 13、crop 6、gift 5、http 10、importer 9、integration 13、position 5、worker 19）；README 更新（云模式、功能与测试说明）。
- 剩余：PRD/DECISIONS 同步、Git 提交推送、Pages 部署验证。
- AC：19~28 + 全量旧 AC 回归。

**估算**：7 个批次，约 24~30 小时工作量。测试总规模从 51 例扩至 104 例（v2-1..v2-6 均已完成并通过测试）。

---

## 7. v3 批次（视觉与交互美化，2026-12-23，用户提出 5 条）

### v3-1 滑动开盒 + 炫光礼花 ✅ 完成
- 产出：`gift.js` 重构——开盒改为 pointer 手势：在礼盒上按下并**向上滑 ≥60px** 触发开盒（拖动过程礼盒随手上浮/倾斜，不足阈值松手回弹）；**点击礼盒不再开盒**；开盒时动态插入炫光（径向白光 `gift-flash` + 旋转光扫 `gift-glare`）与 🎉 礼花（26 个 emoji 粒子 `gift-confetti`，随机方向/旋转/延迟飞散后自清理）；`destroy()` 完整解绑窗口手势监听。
- 测试：`gift.test.html` 重写（新增 PointerEvent 滑动辅助函数）：滑动开盒/点击不开盒/不足阈值回弹/连续滑动只触发一次/动画结束与跳过仍生效/炫光与礼花元素断言。11 例全过；`integration.test.html` 的开盒步骤同步改为滑动手势。

### v3-2 蓝色 3D 礼盒 + 银白丝带 ✅ 完成
- 产出：`gift.css` 重写——礼盒改蓝色系渐变（#5fa8ff→#2f72e6→#143a86），容器 `perspective:1000px`，盒盖/盒身用 `::before/::after` 挤出左右侧面（rotateY ±90°），默认 `rotateY(-12°) rotateX(6°)` 悬浮；竖/横丝带与蝴蝶结改银白渐变（白/浅银灰/深银灰）；光点改蓝白色调。
- 测试：gift.test 增 3 例 computed style 断言（蓝色渐变、丝带含白渐变、perspective+matrix3d 侧面）。注意：浏览器把 hex 序列化为 rgb()，断言用 `rgb(47, 114, 230)` 形式。

### v3-3 行楷字体 ✅ 完成
- 产出：内置开源行书字体 `assets/fonts/zhi-mang-xing-chinese-simplified.woff2`（Zhi Mang Xing，OFL 授权，1.9MB，jsdelivr fontsource 下载并校验 wOF2 魔数）；`tokens.css` 注册 `@font-face "Album Xingkai"` 并把 `--font` 改为 `"STXingkai","华文行楷","Album Xingkai","KaiTi","楷体",cursive`——Windows 用系统真·行楷，其他设备用内置字体，全程离线。
- 测试：`tests/fonts.test.html` 3 例（@font-face 注册与 woff2 指向、全局字体栈、`document.fonts.load` 真实加载成功）。

### v3-4 回归与交付（进行中）
- 全量回归 113/113 通过（api 7、book 17、core 13、crop 6、fonts 3、gift 11、http 10、importer 9、integration 13、position 5、worker 19）。
- 剩余：PRD/README/DECISIONS 同步（已做）、Git 提交推送、Pages 部署验证。
- AC：29~34 + 全量旧 AC 回归。

---

## 8. v4 批次（交互简化，2026-12-23，用户提出 2 条）

### v4-1 点击开盒（保留滑动兼容） ✅ 完成
- 产出：`gift.js` 在滑动开盒基础上增加礼盒 `click` 开盒（点击即开盒动画；上滑开盒保留，两种方式均可；同一次会话只开一次）。
- 测试：`gift.test.html` 改 2 例（点击礼盒开盒；滑动开盒仍可用），11 例全过。

### v4-2 去按钮，点击两侧 / 滑动翻页 ✅ 完成
- 产出：`book.js` 移除书页两侧 ◀ ▶ 三角按钮（hotzone 内不再渲染箭头 span），翻页改为点击照片左右两侧热区 + 拖动书页左右平移 + 键盘 ←/→；`book.css` 删除 `.book-arrow` 样式。
- 测试：`book.test.html` 改 2 例（无三角按钮元素；点击两侧/键盘翻页照常），17 例全过；`integration.test.html` 同步更新（无按钮 + 点击两侧翻页），13 例全过。

### v4-3 回归与交付 ✅ 完成
- 全量回归 113/113 通过（api 7、book 17、core 13、crop 6、fonts 3、gift 11、http 10、importer 9、integration 13、position 5、worker 19）。
- PRD §14、README、DECISIONS #17 同步。
- AC：35~37 + 全量旧 AC 回归。
