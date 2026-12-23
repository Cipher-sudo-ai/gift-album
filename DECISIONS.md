# 技术决策记录

记录开发过程中确定下来的关键决策与原因，供后续维护参考。

## 1. 纯静态、无构建、经典脚本

- 决策：不引入 Node/npm/打包器，全部使用 `<script>` 经典脚本（IIFE 挂到 `window.Album`）。
- 原因：App 必须支持双击 `index.html` 通过 `file://` 直接打开；ES Module 在 `file://` 下会被 CORS 拦截，任何构建产物都需要额外工具链。经典脚本 + 全局命名空间在两个环境（`file://` 与 HTTP）下行为一致。

## 2. IndexedDB 而非 localStorage

- 决策：导入照片的压缩 Blob 存 IndexedDB，库名 `gift-album`，对象仓库 `photos`。
- 原因：照片体积远超 localStorage 的 5MB 上限；IndexedDB 异步 API 更适合 Blob 存储，且 Chromium/Edge 本地环境可用。
- 降级：不提供回退方案。PRD 已明确第一版目标平台为「主要电脑 + Edge 内核浏览器」。

## 3. 打包照片与导入照片物理分离

- 决策：打包照片永远从 `images/` 目录读取（manifest.json 清单），只有使用者导入的照片进 IndexedDB。
- 原因：重新部署/更新打包照片时不清空使用者的数据；删除打包照片没有物理意义，管理模式下打包照片显示「🎁 礼物照片」且不可删（只删导入照片）。

## 4. 页模型

- 决策：`catalog.buildSpreads` 把照片列表映射为 `[封面, 双页1, 双页2, …, 封底]`；奇数张时最后一页右留白；窄屏模式由同一模型展开为单页粒度（封面/每张/封底）。
- 原因：宽窄屏只改「页粒度」，不碰数据模型，翻页、页码、边界判断共用一套逻辑。

## 5. 图片压缩参数

- 决策：导入时最长边 >1600px 的图片等比缩到 1600，输出 JPEG（quality 0.85）；小图不放大、按原图入库。
- 原因：PRD 验收标准 AC-15；兼顾清晰度（1600 足够屏幕观看）与 IndexedDB 容量。

## 6. 测试基础设施（无 Node）

- 决策：测试是普通 HTML 页面，用 `tests/harness.js`（同步 + 异步用例、真实时间超时）；`tests/run_tests.py` 起本地 HTTP 服务，用 Edge headless `--dump-dom` 逐页跑，正则采集 `WBT PASS/FAIL` 行。
- 原因：环境没有 Node/npm；Edge 是目标浏览器，headless 结果即真实引擎行为。

## 7. headless 测试的三个坑（经验）

- 虚拟时间：Edge `--virtual-time-budget` 会让真实 setTimeout 快进，异步用例改用 `Date.now()` 判定真实超时，并在定时器里重挂 250ms 虚拟定时器防止引擎提前结束。
- 视口：headless 默认视口 800×600，会命中 <1100px 的窄屏判断。测试页通过 `ALBUM_FORCE_WIDE / ALBUM_FORCE_SINGLE` 覆盖 `isSingle()`。
- IndexedDB 在 headless 下会挂起：涉及存储的测试一律用内存后端（`ALBUM_STORE_BACKEND="memory"`），IndexedDB 本身在真实浏览器冒烟中验证。

## 8. 图片基路径可覆盖

- 决策：`catalog.fromManifest` 用 `window.ALBUM_IMAGES_BASE`（默认 `"images/"`）拼路径；测试页设 `"../images/"`。
- 原因：manifest 的 `file` 字段约定相对 `images/`，但测试页位于 `tests/` 子目录，URL 相对解析基准不同。

## 9. 翻页动画与测试的同步性

- 决策：`next()/prev()` 带动画（350ms setTimeout 后重绘），`goTo(i)` 同步重绘。
- 原因：真实体验需要动画；测试断言页面内容必须用 `goTo`（同步），否则断言落在动画前的旧页面上——集成测试初版因此误报，后改为 `goTo`。

## 10. 删除照片必须先确认

- 决策：管理模式下删除导入照片弹确认框（「把这张照片从相册里拿掉？」），取消不删、确认才回调删除。
- 原因：删除不可恢复（无回收站），PRD AC-11 要求确认；打包照片无删除入口。

## 11. 翻页体验三改（三角提示 / 图片完整展示 / 不用写实 3D）

- 决策（用户后续需求）：①左右热区内加 ◀ ▶ 三角符号提示；②照片 `object-fit: contain` 原比例完整展示，书页下方加丝带装饰连接照片（宽屏中间蝴蝶结、窄屏无结）；③拖拽翻页与切页过渡全部改为平移 + 渐显，去掉 `rotateY`/`perspective`/`--curl` 写实 3D。
- 原因：用户明确要求「图片完整展示」「翻页效果不连贯，不做写实的翻页效果」；三角符号让热区可发现。拖拽翻页语义保留（横向拖动过阈值翻页、松手回弹），只换动画语言。
- 实现要点：`attachDrag` 改为 `translateX` 平移（阈值 0.35，commit 150ms 后翻页）；`pageNext/pagePrev` 关键帧纯位移渐显；测试新增 4 例（三角提示、object-fit contain + 丝带、单页无蝴蝶结、无 perspective），book.test 16/16。测试页需要 `<link>` 引入真实 CSS 才能断言 computed style（初版没引 CSS 导致 objectFit 恒为 fill）。

## 12. v2 云模式架构（用户确认：Cloudflare Workers + R2；未登录可看打包照片；AppID 占位）
- 决策：`photoApi` 双实现——本地模式 `mock`（localStorage 会话 + Album.store，owner=openid 隔离）；配置 `window.ALBUM_API_BASE` 后走 `http`（Worker fetch，credentials: include）。
- 原因：本地双击打开无后端可用，云模式是可选升级；mock 保证全部功能离线可测，http 与 Worker 契约一致。
- 关键点：打包照片永远从 `images/` 读，导入照片才走账号/云端；未登录点「＋」先弹登录；登录/退出即时刷新照片列表。会话 Cookie `album_session`（HttpOnly、SameSite=Lax、30 天）；照片元数据 KV `user:<openid>`、文件 R2 `openid/照片id`；`/api/photos/:id/file` 让 `<img>` 带 Cookie 直读 R2。

## 13. 页内自由摆放与裁剪（用户需求 4、5）
- 决策：管理模式导入照片出现工具条（✥ 移动 / ✂ 裁剪 / × 删除）；拖动照片改 `posX/posY`（相对页百分比 0.02~0.98 钳制），松手经 API 保存；打包照片只有礼物标记、无工具。
- 裁剪：`cropper.js` 弹窗（拖动选框四角手柄），确定输出 JPEG 0.9 Blob 经 `api.update({blob,width,height})` 覆盖原图并刷新（`imgSrc` 缓存键含 `updatedAt` 保证换图）。管理模式禁用翻页拖拽避免手势冲突。
- 原因：照片摆放因人而异、相册照片常需裁掉多余边缘；覆盖而非新增，避免相册顺序被打乱。

## 14. v2 测试契约：后端逻辑在浏览器单测（本机无 Node）
- 决策：`worker.test.html` 直接 `import ../backend/worker.js`（ES module），注入假 KV/R2 + stub 全局 fetch（应答微信接口，其余地址 503 防真实网络）；`http.test.html` 用 stub fetch 验证前端 http 客户端请求形状。
- 原因：本机没有 Node/npm，Worker 无法本地跑 wrangler dev；真实部署冒烟交给 `backend/README.md` 的 curl 清单人工执行。
- 教训（测试环境的浏览器规范行为，非产品 bug）：① `new Request` 的 headers 初始化会静默丢弃禁止头 `Cookie` → 测试用请求垫片透传；② Chromium 按 Fetch 规范把 `Set-Cookie` 作为禁止响应头剥离 → 断言真实效果（会话 KV / 之后 /api/me），`cookieString` 单独单测格式；③ `harness.js` 曾把 `fail` 参数漏传，异步断言错误被吞、只剩超时 → 修复后错误信息可见。

## 15. 头像与昵称（无后端时）
- 决策：mock 登录昵称存 localStorage；头像用昵称首字符 + 循环色板（红/橙/金/绿/蓝/紫/粉/青）生成内联 SVG data URL，不做真实微信头像拉取。
- 原因：第一版云模式未接微信用户资料回传前，先有可用外观；颜色循环保证不同账号视觉可区分。

## 16. v3 视觉与交互（滑动开盒 / 蓝 3D 礼盒 / 行楷 / 炫光礼花）
- 决策：① 开盒从点击改为**向上滑动 ≥60px**（pointer 手势，拖动跟手、不足回弹），点击礼盒不再开盒——完全按用户「点击按钮切换改成滑动切换」执行，跳过错动画按钮保留；② 礼盒改蓝色系渐变 + 丝带银白渐变 + CSS 3D（perspective 1000px、盒盖盒身 ::before/::after 挤出侧面、默认 -12°/-6° 倾角）；③ 字体：`--font` 栈改为 `STXingkai / 华文行楷 / Album Xingkai / KaiTi…`，并内置 OFL 开源行书 Zhi Mang Xing（woff2 1.9MB，jsdelivr 下载校验魔数 wOF2）——Windows 显示真行楷、其他设备离线可用；④ 开盒动画加炫光（径向闪光 + conic-gradient 旋转光扫）与 26 个 🎉✨ emoji 礼花粒子（CSS 变量驱动轨迹，1.1~2s 后自清理）。
- 实现要点：gift.js 手势监听挂在 box(pointerdown)+window(move/up/cancel)，destroy 解绑；拖动时给盒设 `--lift/--tilt` CSS 变量并 `animation:none` 覆盖悬浮动画（否则 CSS 动画的 transform 会盖过内联变换）。
- 测试教训：computed backgroundImage 会把 hex 序列化为 `rgb()`，断言蓝/白时要用 `rgb(47, 114, 230)`、`rgb(255, 255, 255)` 形式；integration 的开盒步骤也必须同步改成滑动手势，否则「点击不开盒」会连锁打破集成用例。



## 17. v4 交互简化（点击开盒 / 无按钮翻页）
- 决策：① 开盒改回**点击礼盒开盒**（点击即开盒动画），同时保留 v3 的向上滑动开盒作为兼容，两种方式均可触发；② 翻页**去掉 ◀ ▶ 三角按钮**，改为点击照片左右两侧热区翻页、拖动书页左右平移翻页，键盘 ←/→ 保留；「跳过动画」按钮保留。
- 原因：用户明确要求「点击礼盒打开礼盒」「去掉按钮，点击照片两侧或滑动翻页」；多入口共存不冲突（开盒 click 与滑动手势共用同一状态守卫，翻页热区点击与拖拽按位移阈值区分）。
- 实现要点：book.js 的 hotzone 点击（无位移或位移 < 阈值）触发翻页、拖拽（位移 ≥ 阈值）触发平移翻页；gift.js 在 box 上加 click 监听，与 pointer 手势共用 opening 守卫。
