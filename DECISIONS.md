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
