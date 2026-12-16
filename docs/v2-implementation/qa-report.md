# 浮光宇宙 v2 · 独立 QA 验收报告

> **v0.3 增补（2026-12-16 15:40 +08，由 Lead 回归，不替代独立 QA 对 v2 的原始验收）**
> 老板验收反馈四点优化后，构建更新为 **`7ErINiBXkiNnW7CVzYTxh`**；`npm run typecheck` 与 `npm run build` 通过。
> 全量 `node tests/qa/run-all.mjs --no-build` → **84 / 84 PASS，0 fail，0 skip**：api 23、gate 15、explore 17、**v03 8**、wallpaper 5、responsive 9、a11y 7。
> 其中 v03 套件（`tests/qa/v03.suite.mjs`）覆盖：三处庆科黄油体字体加载、双屏随机轮播设备池、真实居中时钟、暂停/继续与 reduced-motion、Ticker 分类/设备/全部跳转、弹层与详情页清晰度切换+真实下载、下载 API `res` 参数与 52 个变体文件像素、390 视口无溢出。
> 证据：`tests/artifacts/qa-results.json`、`tests/artifacts/v03-full-qa2.log`。v0.3 具体契约与说明见 [v0.3-optimizations.md](v0.3-optimizations.md)。以下 76/76 内容为 v2 阶段历史报告。

- 日期：2026-12-16（Asia/Shanghai）
- 被测仓库 / 分支：`D:\BZTEST-网站项目\site` · `redesign/v2`（本地验收；未 push、未部署，未动 `main` 与 4188 旧 demo）
- 被测构建：**`aiap1VkmSIjX9U6VmR6Un`**（`.next/BUILD_ID`，写入时间 2026-12-16 12:57:32；`build.ran=false` 的最终轮复用同一构建）
- 最终全量：**2026-12-16 13:11:23 – 13:14:55**，隔离服务 `http://127.0.0.1:3199`
- 报告作者：qa-engineer（独立 QA；只写 `tests/**` 与本报告，**不改 app / components / lib / data**）
- 同行审查：`review-ux.md`（PASS / 0 blocker）、`review-security.md`（本地验收通过、上线仍阻断）——本报告只对 QA 负责的范围作结论

## 0. 最终结论

> **PASS —— 76 / 76 项检查通过，0 FAIL，0 SKIP。建议本地验收通过（构建 `aiap1VkmSIjX9U6VmR6Un`）。**

- 6 个 suite 全绿：**API 23/23 · 星门 gate 15/15 · 首页 explore 17/17 · wallpaper 5/5 · responsive 9/9 · a11y 7/7 = 76/76**。
- 唯一进入过全量失败结果的检查是 **EX-11**（12:57 轮，1/76）。经定位为 **Playwright 自动滚动 × CSS smooth scroll 的测试驱动时序竞态**，不是产品功能缺陷；同 build 单跑 17/17、Lead 独立复测通过、加 `clickAfterScrollSettles` 加固后全量 76/76（详见 §4.4）。
- 最终结果文件：`tests/artifacts/qa-results.json`（`meta.generatedAt = 2026-12-16T05:14:55.823Z`；`meta.build.buildId = aiap1VkmSIjX9U6VmR6Un`）。
- 验收边界：本结论只覆盖本地构建 + 本地隔离实例；**上线仍阻断**（首要是 Next 14.2.35 升级），见 §6.2 与 `review-security.md` §14。

### 0.1 最终检查计数

| suite | 检查项 | PASS | FAIL | SKIP | 覆盖 |
|---|---:|---:|---:|---:|---|
| api | 23 | 23 | 0 | 0 | API 契约（brief §3）：works / me / like / download / submissions / 限流 / 持久化 |
| gate | 15 | 15 | 0 | 0 | 星门入口 `/`：4 旋臂 / 36 items / 388·276 粒子 / 拖拽 / 三档缩放 / 重置 / 暂停 / 键盘 / 悬停·聚焦·点击 / 双入口 / reduced-motion / 无 console 错误 |
| explore | 17 | 17 | 0 | 0 | 首页 `/explore`：8 品类 / 36 / 初始 12 / 手机 20 / 叠加 6 / 搜索 / 空态 / 排序 / 加载更多 / 详情 / 喜欢 / 下载 / 投稿 / 深链 / 移动菜单 / 无 console 错误 |
| wallpaper | 5 | 5 | 0 | 0 | `/wallpaper/[id]`：200 内容、规格、返回/分类/下载入口、未知 slug 404 |
| responsive | 9 | 9 | 0 | 0 | 1440×900 / 768×1024 / 390×844 × 星门 / 首页 / 详情页：无横向溢出 |
| a11y | 7 | 7 | 0 | 0 | axe-core（WCAG 2 A/AA + 2.1 A/AA）4 次 + 结构检查 3 次（唯一 h1 / alt / 可访问名 / 无重复 id / lang） |
| **合计** | **76** | **76** | **0** | **0** | |

### 0.2 运行命令与环境

```powershell
cd D:\BZTEST-网站项目\site

# 构建 + 全量（12:57 首次全量所用；产出最终构建 aiap1…）
node tests/qa/run-all.mjs --build

# 复用现有构建 + 全量（13:11 最终结果所用；不重建、不改 .next）
node tests/qa/run-all.mjs --no-build

# 其它：只跑某套 / 换隔离端口
node tests/qa/run-all.mjs --no-build --suites=explore
node tests/qa/run-all.mjs --no-build --port=3198
```

- 环境：Windows（win32）· Node **v24.14.1** · Next **14.2.35** · Chrome **158.0.8127.108**（`C:/Program Files/Google/Chrome/Application/chrome.exe`，Playwright-core **1.66.0**）· axe-core **4.10.3** · 视口 1440×900 / 768×1024 / 390×844。
- Runner 行为：`freePort` 预检 → API 套件、UI 套件各起一个全新 `next start`（默认 **3199**）并指向全新数据目录 → 断言 `BUILD_ID` 与首页实际由该构建提供（HTML 引用的 12 个 `/_next/static/*` JS/CSS 全 200 且非 `text/html`）→ 再跑套件 → 结束后停掉自己起的进程。
- **数据隔离**：只用 `tests/artifacts/qa-data-api`、`tests/artifacts/qa-data-ui`（每轮 fresh），通过 `FUGUANG_DATA_DIR` 指向；**不读写 3100 / 4188 的数据**。3100 由 Lead 维护（最终快照同一 BUILD_ID `aiap1…`，Lead/UX 已核对）；`preview-acceptance/.data` 的测试写痕迹由 Lead 自行清理。
- **并发构建防护（build guard）**：`.next/BUILD_ID` 与 mtime 在开跑前记录；每套结束后核对 `buildStamp` 未变，否则立即中止并声明本轮无效；`startServer` 校验 served assets。12:42 与 12:48 两轮即因其他成员并发 `next build`（出现 chunk 500 / MIME `text/html`、build 戳变化）被作废，**不计缺陷、不计结果**。

### 0.3 轮次时间线（75/76 → 76/76）

| 时间（+08） | 动作 | 结果 |
|---|---|---|
| 12:19–12:56 | 并行实现中；两次构建因在写 TypeScript 错误失败 → owner 修复（§4.2） | — |
| 12:42、12:48 | 两轮全量遇到并发 `next build` | 作废（build guard 生效） |
| 12:57:16–13:01:22 | 最终 `--build` 全量（build 12:57:32 `aiap1…`） | **75 / 76**；唯一 FAIL = EX-11（§4.4） |
| 13:02:01–13:03:23 | 同 build 单跑 `--suites=explore`（不改任何东西） | explore **17 / 17**，EX-11 PASS |
| 13:04–13:06 | 探针定位 EX-11 → 加 `clickAfterScrollSettles` 加固测试；probe 6/6 | — |
| 13:06:31–13:10:06 | 同 build 全量 `--no-build`（`final-run-console-2.log`） | **76 / 76** |
| 13:11:17 | 仅修 RWD 检查标题里的 `undefined` 文案（`vp.label`→`vp.name`，不改断言） | — |
| 13:11:23–13:14:55 | 同 build 再全量 `--no-build` → **最终 `qa-results.json`** | **76 / 76** |

> 源码冻结时间：应用源码最后 mtime 12:53:59（explore `Ranking.tsx`）< 构建 12:57:32；`gate.css` 12:52:56、platform API 12:51:04。13:04 以后 QA 只改过 `tests/**`，没有重建 `.next`；最终结果与 3100 快照同 BUILD_ID。
> 首次全量失败态备份：`tests/artifacts/final-run-results-initial.json`；通过轮日志：`final-run-console-2.log`（13:06）、`runner.log`（当前 = 13:11 轮）、`final-run-console.log`（12:57 轮）。

---

## 1. 覆盖矩阵：brief §4「qa-engineer」清单 → 检查

| brief QA 要求 | 覆盖检查 | 结果 |
|---|---|---|
| 路由 200/404：`/`、`/explore`、`/wallpaper/tianque-xuanyu`、`/wallpaper/nope`；SSR HTML 有关键内容/链接 | GATE-01、EX-01、WP-01、WP-04、API-01/02/12/13 | PASS |
| 星门：4 旋臂、36 items、桌面 388 / 手机 276 粒子（`window.__fuguangGate` 诊断） | GATE-02、GATE-03、GATE-04、GATE-05 | PASS |
| 星门：拖拽改变 yaw/pitch；滚轮/按钮放大且 ≥3 档进入 detail；重置；暂停/继续；键盘旋转缩放；点击星粒；悬停/聚焦 tooltip；双入口到 `/explore`；无 console/pageerror；reduced-motion 不转且有内容 | GATE-06、07、08、09、10、11、12、13、14、15 | PASS |
| 首页：8 品类；36 总数；初始 12；手机 tab → 20；题材/色系/风格叠加（手机+国风+红 = 6）；搜索（极光、玄猫、留白、天空列车、国风）；空结果与重置；排序；加载更多到 36；详情（上一个/下一个/Esc/遮罩/焦点）；喜欢 +1 → 刷新保持 → 取消；下载触发 + 服务端计数 +1；投稿（非法邮箱、合法成功、蜜罐不落盘、成功态）；移动菜单；锚点/入口；无 console 报错 | EX-01 – EX-17 | PASS |
| `/wallpaper/[id]`：SSR 200 内容、规格、返回/分类/下载入口；未知 slug 404 | WP-01 – WP-05 | PASS |
| 三视口 390 / 768 / 1440 无水平溢出（星门/首页/详情页） | RWD-1440/768/390 × home/explore/wallpaper（9） | PASS |
| 可访问性基础：唯一 h1、按钮可访问名、图片 alt、对话框 role/aria-modal/焦点、对比度（axe-core）、duplicate-id | A11Y-axe-gate / explore / wallpaper / explore-390；A11Y-struct-*（3）；EX-10 焦点陷阱/Tab 不出圈/焦点回退；GATE-10 键盘；EX-16 菜单 aria-expanded/Esc | PASS |
| 缺陷记录：ID、owner、复现、期望/实际、证据；修复后回归 | §4；GATE-07、GATE-11（两轮）、EX-11（测试时序） | 已闭环 / 说明 |
| API 契约（brief §3；platform-engineer 参考） | API-01 – API-23：works 分页/筛选/搜索/排序/非法参数、me/cookie、like 幂等/隔离、download、submissions 校验/蜜罐/落盘/限流、真实重启持久化 | PASS |

补充说明：

- **388 / 276** 直接读 `window.__fuguangGate` 诊断（`count/particles/particleCount/state.particles.length`）并与 `#particleCount` 文本交叉核对；36 item slug 集合与 `data/fuguang/works.json` 全量比对（非只数数）。
- **筛选数字与顺序** 均由 `data/fuguang/works.json` 独立重算模型校验（不引用组件常量），并核对卡片 `data-slug` 集合、状态条文案、`aria-pressed`、URL 与「加载更多」剩余数。
- **喜欢/下载/投稿** 除浏览器端实测外，同时断言磁盘状态 `tests/artifacts/qa-data-ui/**/likes.json | downloads.json | submissions.json` 与 `/api/me`、`/api/works/[slug]` 一致；API 套件在全新数据目录 + **真实 `next start` 重启**（API-22，1.8s）验证 likes/downloads/submissions/限流计数持久。
- **投稿边界**：非法邮箱/空 name/超长字段/非 http(s) 链接的客户端提示与 `aria-invalid` 焦点回填（EX-15）；服务端 400 逐字段中文 `error.fields`（API-19）；蜜罐 `website` 填写 → 201 `id:"discarded"` 且 `submissions.json` 不增（API-20、EX-15）；限流第 6 次/分钟 → 429 + `Retry-After`（API-23）。
- **详情弹层**：字段 16 项齐全、焦点进入并 Tab 不出圈、滚动锁定、上一张/下一张按**完整筛选列表**循环（含未加载页，手机筛选 20 张序列）、Esc / 遮罩 / 关闭按钮三条关闭路径、焦点回触发元素、关闭后滚动位置不变、`#wdImage[alt]` = `work.alt`、喜欢/下载计数在弹层与卡片同步（EX-10、13、14）。
- **深链**：`device+category+color+sort=old` 直开即 6 张且高亮/状态条一致（EX-12）；URL 同步用 `replaceState` 不新增历史；非法参数归一化；`query` 别名归一为 `q`。
- **移动菜单**：`aria-expanded`/`aria-controls`；Esc 关闭且焦点回 `#menuToggle`；链接、搜索、投稿三个入口的关闭 + 后续动作均实测（EX-16，390 视口）。

---

## 2. 全量检查明细（最终轮，76/76 PASS）

> 以下 76 行直接由 `tests/artifacts/qa-results.json` 生成（`status=PASS`、`durationMs` 为该轮实测）；与 JSON 完全一致。

### 2.1 API 契约 · `api`（23/23 PASS，0 FAIL，0 SKIP）

> suite 标题：API 契约（第 3 节）：works/me/like/download/submissions/持久化

| ID | 结果 | 耗时 | 检查点 |
|---|---|---:|---|
| API-01 | PASS | 5ms | GET /api/health → 200 {ok:true,service:fuguang,version:v0.2,time:ISO} |
| API-02 | PASS | 11ms | GET /api/works 默认：36 条总数 / page=1 / limit=12 / 12 items / hasMore=true |
| API-03 | PASS | 4ms | 默认 sort=hot：likes 非递增；items 与种子数据排序一致；likes 为有效值 |
| API-04 | PASS | 8ms | device=phone → 20；device=desktop → 16；所有条目 device 命中 |
| API-05 | PASS | 11ms | category/color/style 单筛选：count 与数据一致（category=guofeng 8 / red 19 / style=guofeng 13 / gold 21） |
| API-06 | PASS | 2ms | 叠加 phone+guofeng+red → 6（精确 slug 集合与 likes 降序） |
| API-07 | PASS | 10ms | 更多叠加组合与数据一致（4 组：phone+guofeng、phone+guofeng+style、desktop+cg、landscape+photo） |
| API-08 | PASS | 26ms | 搜索 q：极光=1、玄猫=1、留白=4、天空列车=1、国风=14、CG 大小写不敏感=14、trim 生效、中文名可搜 |
| API-09 | PASS | 21ms | 分页：page=2/3 各 12 条且不重叠；page=4 空；36 条全量无重复；limit=1 边界正确 |
| API-10 | PASS | 6ms | sort=new 日期非递增；sort=old 日期非递减；首条来自正确日期集合 |
| API-11 | PASS | 26ms | 非法查询参数 → 400 INVALID_QUERY（device/category/color/style/sort/limit/page/q>60） |
| API-12 | PASS | 8ms | GET /api/works/[slug] → 200 {work,likes,downloads}；字段与种子数据一致 |
| API-13 | PASS | 2ms | GET /api/works/nope → 404 NOT_FOUND（JSON 错误结构） |
| API-14 | PASS | 14ms | /api/me 首次发 fg_vid cookie（HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000; 非 Secure）；counts 含 36 slug 且=种子 |
| API-15 | PASS | 32ms | 喜欢：POST like {like:true} → {slug,liked:true,likes=seed+1}；重复点击幂等；/api/me 与详情同步 |
| API-16 | PASS | 21ms | like 非法 body（缺 like / 字符串 / 非 JSON）→ 400 INVALID_BODY；未知 slug → 404 |
| API-17 | PASS | 53ms | 取消喜欢幂等回到种子；另一访客独立计数与隔离；取消不影响他人 |
| API-18 | PASS | 55ms | 下载：POST /api/works/[slug]/download → 200 {url==image,filename,width,height,downloads+1}；再次 +1；未知 404 |
| API-19 | PASS | 87ms | 投稿校验：name 空/41 字、email 非法、link 非 http、note 1001 字 → 400 且 error.fields 含逐字段中文提示，不落盘 |
| API-20 | PASS | 3ms | 蜜罐：website 非空 → 201 {ok:true,id:"discarded"} 且不落盘；响应不含投稿邮箱 |
| API-21 | PASS | 27ms | 投稿成功：合法 → 201 {ok:true,id}；落盘 submissions.json；响应不回显邮箱；无投稿列表泄露 |
| API-23 | PASS | 114ms | 投稿限流：同 IP 第 6 次/分钟 → 429 RATE_LIMITED + Retry-After；不落盘；换 IP 不受影响 |
| API-22 | PASS | 1.8s | 持久化：重启服务后 likes/downloads/submissions 仍在；限流计数也保持 |

### 2.2 星门入口 `/` · `gate`（15/15 PASS，0 FAIL，0 SKIP）

> suite 标题：星门入口 /：4 旋臂 / 36 items / 388·276 粒子 / 拖拽 / 缩放 3 档 / 重置 / 暂停 / 键盘 / 悬停·聚焦·点击星粒 / 双入口 / reduced-motion / 无 console 错误

| ID | 结果 | 耗时 | 检查点 |
|---|---|---:|---|
| GATE-01 | PASS | 1.6s | SSR：GET / 200，HTML 含 h1「浮光宇宙」与「浮光宇宙」「进入宇宙」两个 /explore 入口（不依赖 JS） |
| GATE-02 | PASS | 1.2s | 桌面 1440×900：ready=true，4 旋臂 4 泳道（arms=4, lanes=4, structure 自洽） |
| GATE-03 | PASS | 1.2s | 36 张作品全部入盘：itemCount=36、items.length=36、itemSlugs 唯一且与 data/fuguang/works.json 的 36 个 slug 完全一致 |
| GATE-04 | PASS | 2.8s | 桌面 1440×900 粒子总数 388：count/particles/particleCount/state.particles.length=388，#particleCount 文本一致 |
| GATE-05 | PASS | 1.6s | 手机 390×844：粒子 276（structure.rowsPerLane=14），4 臂 36 items，站名/进入按钮可见、无横向溢出 |
| GATE-06 | PASS | 4.7s | 拖拽旋转：暂停自转后，在 canvas 上拖拽 >7px → yaw 与 pitch 均改变，拖拽中 dragging=true、松开后=false |
| GATE-07 | PASS | 4.4s | 滚轮放大：依次经过 overview → roam → detail 三档（tier 1/2/3），zoom≥3、detail=true、#zoomMode 同步 |
| GATE-08 | PASS | 9.0s | 按钮：放大星盘可达 detail 第 3 档，缩小星盘使 zoom 下降，复位星盘视角回到 zoom≈1 与初始 yaw/pitch/mode |
| GATE-09 | PASS | 4.1s | 暂停/继续：点 #spinToggle → paused/spinning 状态与 aria-pressed/文案切换，暂停期间 yaw/pitch 静止 800ms，再点后恢复自转 |
| GATE-10 | PASS | 6.7s | 键盘：Tab 可聚焦 canvas（有 aria-label），聚焦显示 tooltip；方向键改变 yaw/pitch 且反向键回退；=/− 缩放、0 复位 |
| GATE-11 | PASS | 4.9s | 悬停星粒：移入 hitPoints[0] → hoveredSlug 命中、tooltip 可见且标题匹配、自转暂停；移出后 hover 清除、tooltip 隐藏 |
| GATE-12 | PASS | 3.8s | 点击星粒：hitTest(x,y)=slug，click 后 pickedSlug=该 slug、zoomTarget 放大（×1.5）、zoom 实际上升，URL 仍为 / |
| GATE-13 | PASS | 5.0s | 双入口：站名「浮光宇宙」与 CTA「进入宇宙」均 href=/explore，分别点击都到达 /explore 首页 |
| GATE-14 | PASS | 7.4s | 交互全程无 console error / pageerror / 失败请求 / 4xx-5xx 响应（含悬停、滚轮、拖拽、键盘、点击星粒） |
| GATE-15 | PASS | 4.0s | prefers-reduced-motion: reduce：reducedMotion=true、spinning=false、paused=true，900ms 内视角无变化，内容/入口可见，CTA 可直达 /explore |

### 2.3 首页 `/explore` · `explore`（17/17 PASS，0 FAIL，0 SKIP）

> suite 标题：首页 /explore：8 品类 / 36 作品 / 初始 12 / 手机 20 / 叠加 6 / 搜索 / 空态 / 排序 / 加载更多 / 详情 / 喜欢 / 下载 / 投稿 / 深链 / 移动菜单 / 无 console 错误

| ID | 结果 | 耗时 | 检查点 |
|---|---|---:|---|
| EX-01 | PASS | 856ms | SSR：GET /explore 200；HTML 直接含 h1、6 个分区、8 品类卡、初始 12 卡、弹层；禁用 JS 后仍可见 |
| EX-02 | PASS | 3.2s | 首屏结构：1 个 h1、6 分区、8 品类卡/8 分类条、7 色系、6 风格、3 排序、设备 3 标签含 36/20/16、3 精选、3 专题、导航锚点 |
| EX-03 | PASS | 3.0s | 初始画廊：命中 36 张、只渲染 12 张（hot 前 12）、状态条「显示 12 / 36 张」、加载更多可见、结束态隐藏、卡片信息完整 |
| EX-04 | PASS | 3.8s | 设备筛选：手机 · 9:16 → 20 张（仅 phone 卡、状态条 20、加载更多提示 8）；电脑 · 16:9 → 16 张；回全部 → 36 |
| EX-05 | PASS | 4.1s | 叠加筛选：手机 + 国风 + 红 = 6；再加风格「国风插画」仍 6；aria-pressed/URL 同步；清空筛选回 36/12 |
| EX-06 | PASS | 4.4s | 搜索：极光=1 / 玄猫=1 / 留白=4 / 天空列车=1 / 国风=14；空白分词 AND 搜索；搜索与筛选叠加；清空恢复 |
| EX-07 | PASS | 4.4s | 空态：无结果时显示 #galleryEmpty（含可操作「重置全部筛选」）、0 卡、隐藏加载更多/结束态、状态条 0；点重置回 36/12 且 URL 干净 |
| EX-08 | PASS | 3.9s | 排序：hot/new/old 前 12 顺序与模型一致；排序与筛选叠加保留；URL sort 参数；回 hot 省略 sort |
| EX-09 | PASS | 4.8s | 加载更多：12 → 24 → 36，追加不重复不丢序；全量后隐藏按钮/显示结束态；切筛选重置 12；刷新回 12；手机 20 张加载到底 |
| EX-10 | PASS | 6.2s | 详情弹层：卡片打开字段齐全（标题/副题/作者/角色/日期/描述/标签/设备/画幅/分辨率/题材/色系/风格/序号/图片 alt）；焦点进弹层且 Tab 不出圈、滚动锁定；下一张/上一张/方向键按 36 张循环；Esc/遮罩/#wdClose 关闭且焦点回触发元素、滚动位置不变；手机筛选下按完整 20 张序列循环（含未加载页） |
| EX-11 | PASS | 15.8s | 首页各入口：今日精选 3 个打开详情且序号=当前 hot 序列；人气榜 6 行随全部/手机/电脑切换；专题 3 个套用集合筛选（红 19 / 山河 9 / 赛博 9）；品类卡→category 筛选并滚到 #gallery；热门词/设备 CTA/页脚快捷→重置并只保留该项 |
| EX-12 | PASS | 6.2s | 深链与 URL 同步：带 device+category+color+sort=old 的 URL 直开即呈现 6 张/筛选高亮/状态条；改排序用 replaceState 不增历史；非法参数规范化回默认并回写 /explore；query 别名归一化为 q；q+device+sort 组合深链结果与模型一致 |
| EX-13 | PASS | 7.7s | 喜欢：卡片 ♥ aria-pressed+计数 +1 → /api/me 与 likes.json 记录访客 → 刷新后仍为已喜欢 → 弹层 #wdLike 取消（-1、label 变回「喜欢…」、卡片同步）→ 刷新仍取消且 likes.json 清空 → 卡片再点两次来回切换并持久化 |
| EX-14 | PASS | 4.4s | 下载：详情 #wdDownload 触发真实下载（suggestedFilename=<slug>.webp、文件非空）→ /api/works/[slug].downloads 与 downloads.json +1 → 按钮从「正在准备下载…」恢复为「下载此壁纸」→ 再下一次累计 +2 → 关闭重开计数保持 |
| EX-15 | PASS | 5.3s | 投稿：头部按钮打开→焦点 #submitName；空提交→「请先留下你的称呼。」+#submitName[aria-invalid=true]+焦点；缺邮箱→「请留下邮箱，方便我们回复你。」；非法邮箱→「邮箱看起来不太对，请检查一下。」；非法链接→ http(s) 提示；合法提交→201+「收到你的光。」+#submitDone 聚焦+submissions.json 新记录字段一致；关闭重开自动清空；蜜罐填写→仍显示成功但 201 id=discarded 且 submissions.json 不增 |
| EX-16 | PASS | 4.6s | 手机 390 视口：点 #menuToggle → aria-expanded=true、#mobileNav 可见且 aria-controls=mobileNav；Esc 关闭且焦点回 #menuToggle；重开点「#gallery」菜单关闭并滚到画廊；重开点「搜一搜壁纸」→菜单关+滚到画廊+#searchInput 聚焦；重开点「投稿你的壁纸」→菜单关+投稿弹层打开+焦点 #submitName |
| EX-17 | PASS | 1ms | 稳定性：全流程所有页面（常规页面加载、筛选、加载更多、搜索、弹层、喜欢、下载、投稿、移动菜单）无 console error、无 pageerror、无失败请求、无 ≥400 响应（favicon 除外） |

### 2.4 壁纸详情页 `/wallpaper/[id]` · `wallpaper`（5/5 PASS，0 FAIL，0 SKIP）

> suite 标题：/wallpaper/[id] 详情页（Server Component）：200 内容、规格、返回/分类/下载入口、未知 slug 404

| ID | 结果 | 耗时 | 检查点 |
|---|---|---:|---|
| WP-01 | PASS | 84ms | SSR：GET /wallpaper/tianque-xuanyu 200，HTML 含标题/作者/描述/alt/图片/规格/返回链接 |
| WP-02 | PASS | 3.0s | 浏览器 /wallpaper/tianque-xuanyu：h1=作品名、主图 alt/src 正确并加载、规格/作者/标签完整、无 console/pageerror |
| WP-03 | PASS | 2.3s | 浏览器 /wallpaper/xuanmao-wangyue（手机 9:16）：标题/1080×1920/竖幅信息与 alt 正确 |
| WP-04 | PASS | 2.7s | 未知 slug /wallpaper/nope → HTTP 404 + 中文未找到页（不泄露数据），有返回 /explore 的链接且无 pageerror |
| WP-05 | PASS | 4.0s | 详情页的返回 /explore 与分类入口可点击导航；下载链接 href 指向 /v2/gallery/<slug>.webp 且带 download |

### 2.5 三视口无横向溢出 · `responsive`（9/9 PASS，0 FAIL，0 SKIP）

> suite 标题：三视口无横向溢出（1440×900 / 768×1024 / 390×844 × 星门/首页/详情页）

| ID | 结果 | 耗时 | 检查点 |
|---|---|---:|---|
| RWD-1440-home | PASS | 3.7s | desktop 1440×900 星门 /：scrollWidth ≤ innerWidth，无横向滚动 |
| RWD-1440-explore | PASS | 3.6s | desktop 1440×900 首页 /explore：scrollWidth ≤ innerWidth，无横向滚动 |
| RWD-1440-wallpaper | PASS | 2.9s | desktop 1440×900 详情页 /wallpaper/tianque-xuanyu：scrollWidth ≤ innerWidth，无横向滚动 |
| RWD-768-home | PASS | 3.3s | tablet 768×1024 星门 /：scrollWidth ≤ innerWidth，无横向滚动 |
| RWD-768-explore | PASS | 3.5s | tablet 768×1024 首页 /explore：scrollWidth ≤ innerWidth，无横向滚动 |
| RWD-768-wallpaper | PASS | 2.6s | tablet 768×1024 详情页 /wallpaper/tianque-xuanyu：scrollWidth ≤ innerWidth，无横向滚动 |
| RWD-390-home | PASS | 3.1s | mobile 390×844 星门 /：scrollWidth ≤ innerWidth，无横向滚动 |
| RWD-390-explore | PASS | 3.0s | mobile 390×844 首页 /explore：scrollWidth ≤ innerWidth，无横向滚动 |
| RWD-390-wallpaper | PASS | 3.2s | mobile 390×844 详情页 /wallpaper/tianque-xuanyu：scrollWidth ≤ innerWidth，无横向滚动 |

### 2.6 可访问性 · `a11y`（7/7 PASS，0 FAIL，0 SKIP）

> suite 标题：可访问性：axe-core WCAG A/AA + 唯一 h1 / 图片 alt / 可访问名 / 重复 id / lang

| ID | 结果 | 耗时 | 检查点 |
|---|---|---:|---|
| A11Y-axe-gate | PASS | 2.9s | axe（WCAG 2 A/AA + 2.1 A/AA）@1440 星门 /：无 critical/serious 违规 |
| A11Y-axe-explore | PASS | 3.4s | axe（WCAG 2 A/AA + 2.1 A/AA）@1440 首页 /explore：无 critical/serious 违规 |
| A11Y-axe-wallpaper | PASS | 2.8s | axe（WCAG 2 A/AA + 2.1 A/AA）@1440 详情页 /wallpaper/tianque-xuanyu：无 critical/serious 违规 |
| A11Y-axe-explore-390 | PASS | 3.5s | axe @390×844 /explore：无 critical/serious 违规 |
| A11Y-struct-gate | PASS | 2.0s | 结构 @1440 星门 /：唯一可见 h1 / img 有 alt / button+link 有可访问名 / 无重复 id / lang=zh-CN |
| A11Y-struct-explore | PASS | 2.7s | 结构 @1440 首页 /explore：唯一可见 h1 / img 有 alt / button+link 有可访问名 / 无重复 id / lang=zh-CN |
| A11Y-struct-wallpaper | PASS | 2.2s | 结构 @1440 详情页 /wallpaper/tianque-xuanyu：唯一可见 h1 / img 有 alt / button+link 有可访问名 / 无重复 id / lang=zh-CN |

> 合计：76 项，76 PASS / 0 FAIL / 0 SKIP（`meta.generatedAt=2026-12-16T05:14:55.823Z`，`buildId=aiap1VkmSIjX9U6VmR6Un`，`base=http://127.0.0.1:3199`）。

---

## 3. 缺陷与问题记录

> 约定：`owner` 为实现负责人；`qa-engineer` 不修改 `app/components/lib/data`。以下「已修复并回归」均指在最终构建 `aiap1VkmSIjX9U6VmR6Un` 上复测 PASS。

### 3.1 真实缺陷（QA 发现 → owner 修复 → 回归通过）

#### QA-D01 · GATE-07 · `#zoomStatus` 缩放状态文本为空

| 字段 | 内容 |
|---|---|
| ID / 严重度 | QA-D01 · 中（状态反馈/可访问性） |
| owner | gate-engineer |
| 发现 | gate 首轮（dev 自测轮，GATE-07 FAIL） |
| 复现 | 1440×900 打开 `/` → 等 `__fuguangGate.ready` → 滚轮/按钮放大到 detail 档 → 读取 `#zoomStatus` 文本 |
| 期望 | `#zoomStatus` 有可读的缩放状态（档位/倍率），并随缩放更新 |
| 实际 | `#zoomStatus` 文本为空（`textContent` 为空串）；缩放/档位本身生效，但界面缺少可读的缩放状态文案（live region 无反馈） |
| 修复 | gate-engineer 在 `GateExperience` 中派生状态文案（如「当前缩放 x.x 倍，…」）并同步到 `#zoomStatus` / `#zoomMode`、`#zoomValue` |
| 回归 | GATE-07 PASS（见 §2 最终轮，4386ms）；GATE-08 重置后同步仍 PASS |
| 证据 | `tests/qa/gate.suite.mjs` GATE-07 段；`tests/artifacts/qa-results.json` 中 GATE-07；gate-engineer 修复消息（tooltip 命令式同步 + `#zoomStatus` 派生） |

#### QA-D02 · GATE-11 · 悬停离开后 tooltip 残留

| 字段 | 内容 |
|---|---|
| ID / 严重度 | QA-D02 · 中（浮层残留遮挡/错误信息） |
| owner | gate-engineer |
| 发现 | gate 首轮（GATE-11 FAIL） |
| 复现 | 1440×900 打开 `/` → 鼠标移到 `hitPoints[0]` 直到 `.particle-tip.is-visible` 出现 → 把指针移出星粒/画布 → 读取 tooltip 可见性、class、`aria-hidden` |
| 期望 | hover 清除后 tooltip 隐藏（`is-visible` 移除、不可见、`aria-hidden=true`），不得残留上一条星粒的标题 |
| 实际 | `hoveredSlug` 已清空，但 `.particle-tip` 仍可见并残留上次文案 |
| 修复 | gate-engineer 将 tooltip 改为由引擎 `onHover` 回调**命令式**同步 DOM（`is-visible` / `textContent` / `aria-hidden` / `transform`），不再等待 React 二次渲染 |
| 回归 | GATE-11 在之后各轮 PASS（见 §2 最终轮 4929ms；含「移出后 hover=null 且 tooltip hidden」断言） |
| 证据 | `tests/qa/gate.suite.mjs` GATE-11 段；`components/fuguang/gate/GateExperience.tsx`；gate-engineer 修复消息 |

#### QA-D03 · GATE-11（第二轮）· tooltip 显隐过渡延迟导致「已 is-visible 但 opacity 未到位」

| 字段 | 内容 |
|---|---|
| ID / 严重度 | QA-D03 · 中（同一断言的第二次失败；真实用户影响轻微，但自动化在负载下可复现） |
| owner | gate-engineer |
| 发现 | 12:48 全量轮（GATE-11 FAIL，14 PASS / 1 FAIL 的 gate） |
| 复现 | 1440×900 打开 `/` → 悬停 `hitPoints[0]` → 约 550ms 后断言：`hoveredSlug` 命中、`.particle-tip` 的 class 已是 `particle-tip is-visible`，但 `getComputedStyle(...).opacity < 0.3` |
| 期望 | 悬停命中后 tooltip 及时完全可见（不依赖一段动画完成）；移出后隐藏 |
| 实际 | 失败原文：`Error: ASSERT: 悬停后 tooltip 不可见: class=particle-tip is-visible`（`tests/qa/gate.suite.mjs:518`，前一行 `hoveredSlug===pt.slug` 已通过） |
| 根因 | `app/gate.css` 的 `.fg-gate .particle-tip` 带 `transition: opacity 0.16s ease`；高负载（多套件并行/机器忙）时 0.16s 过渡在采样点未完成，class 已切换但 opacity 未达阈值（gate-engineer 12:55 确认） |
| 修复 | gate-engineer 12:52:56 改 `app/gate.css`：删除 tooltip 的 opacity transition（`is-visible` 即时生效），随后在最终构建中生效（`app/gate.css` 22483B，sha256 `13335A96…`） |
| 回归 | GATE-11 在 12:57 全量（4611ms）、13:06 全量、13:11 最终轮（4929ms）均 PASS；GATE-10 聚焦 tooltip 仍 PASS |
| 证据 | `tests/qa/gate.suite.mjs:518` 附近断言；12:48 轮结果已被后续覆盖（当前 `qa-results.json` 为最终通过态）；`tests/artifacts/final-run-console.log`（12:57 轮 GATE-11 PASS）；gate-engineer 12:55 根因确认消息 |

### 3.2 构建/协作事件（非产品缺陷，已闭环；不计入缺陷）

1. **12:19 首次 `npm run build` 失败**：`./lib/fuguang/gate-engineer.ts:894:5 Type error: 'ctx' is possibly 'null'.`（`ctx.setTransform(...)`）→ 已报 gate-engineer + Lead；gate-engineer 补 null guard 后 `npx tsc --noEmit` 通过。QA 未改业务源码。
2. **12:21 `npm run build` 失败**：`./components/fuguang/explore/Featured.tsx:62:21 Type error: Property 'width' does not exist on type 'Work'.`（当时写成 `{work.width}×{work.height}`）→ 已报 explore-engineer + Lead；explore-engineer 改为直接渲染 `{work.res}` 后通过（最终 `Featured.tsx:61`）。证据：`tests/artifacts/run-api.log:23-40`。
3. **12:42、12:48 两轮被并发 `next build` 破坏**：页面 JS/CSS chunk 返回 500 或 `text/html`（`Refused to apply style … MIME type`、`Failed to load resource: 500`），`document` 样式丢失/交互失效，同时 `.next/BUILD_ID` 被换 → 两轮**作废**。之后 runner 增加：`freePort` 预检、`buildStamp`/`assertBuildUnchanged` guard、`verifyServedBuild`（12 个静态资源 200 且非 HTML）。此后全量轮稳定有效。
4. **12:54 / 12:57 前后 UX 的无样式截图**：同样是构建中 `.next` 被清空所致（`review-ux.md` 已注明，非产品缺陷）；最终构建稳定后已重拍。
5. **`/wallpaper/constructor` 等原型键 500**：由 security-reviewer 发现、explore-engineer 修复（12:53）；最终构建返回 404（安全复核）；不属 QA 76 项，未作为 QA 缺陷计数。

### 3.3 测试口径修正（非产品缺陷，防止误报）

测试先于最终实现编写，以下为对齐最终契约的**期望修正**（未放宽任何真实断言）：

- 状态条最终文案：无筛选 `显示 M / N 张`；有筛选 `筛选出 N 张 · 已显示 M 张`（提示「还有 X 张未显示」由 `#loadMore` 的 hint 承担）；空态 `没有找到匹配的壁纸`。
- `hasActiveFilter` 不含 `sort`：只改排序时状态条仍 `显示 12 / 36 张`、`#clearFilters` 保持隐藏（排序另有「回到默认」语义）；`clearFilters` 仅在筛选/搜索生效时出现。
- 页脚快捷品类入口为 6 个（按实现），EX-02/EX-11 按 6 对齐（8 个品类卡在 `#categories` 区，单独校验）。
- 搜索「国风」+ 手机 + 红：按模型为 **10 张**（首屏全部 10 张，非「≤6」）；断言改为与独立模型完全相等 + 状态条一致。
- 投稿成功 `#submitSuccess` 的 role 是 `status`（`#submitError` 是 `alert`）；EX-15 按实际 ARIA 契约校验。
- 专题卡标题在 `<h3>`（不在 `button` 内）：按 `data-collection` 与 `collections` 顺序对应标题，并额外断言标题文本存在。
- 卡片 `<img src>` 是 `work.thumb`（非 `work.image`），`alt` 仍为 `work.alt`；详情大图才是 `work.image`。
- 详情/投稿/移动菜单的若干标签按最终可访问名（如 `关闭壁纸详情`、`喜欢《…》`、`全部壁纸`）对齐；定位优先 `data-*`/id，不依赖纯样式类。

### 3.4 EX-11（12:57 全量唯一失败）· 测试驱动时序竞态 · 非产品缺陷 · 已加固

| 字段 | 内容 |
|---|---|
| ID | QA-T01（测试侧问题；非产品缺陷，不计入缺陷清单） |
| 发现 | 12:57 全量 `--build`：**75 / 76**，唯一 FAIL = EX-11 子步骤「页脚 电脑壁纸快捷 → 滚动到 #gallery」 |
| owner | qa-engineer（测试脚本）；产品行为经 Lead + 探针证实正常，**未改产品代码** |
| 失败原文 | `等待超时（5000ms）：页脚 电脑壁纸快捷 → 滚动到 #gallery；last={"top":-3373,"bottom":-1755,"vh":900}`（`tests/qa/explore.suite.mjs` 的 `waitGalleryInView` 调用处；`waitFilter` 已通过，URL 已 `?device=desktop`） |
| 期望 | 点击页脚「电脑壁纸」后，页面平滑滚到 `#gallery`（其 `getBoundingClientRect().top` 在视口内）、筛选 `device=desktop`、无 console error |
| 实际（失败轮） | 点击后 5s 内 `#gallery` 未进入视口；再观测 2s 也无任何 scroll 事件（`scrollY` 停在页脚底部） |
| 复现难度 | 探针 4 轮仅 1 轮复现；同 build 单跑 explore 立即 17/17；Lead 13:04 独立复测同一路径成功 |
| 根因 | **Playwright click 的自动滚动 × 页面 `scroll-behavior:smooth` 的竞态**：点击前 Playwright 把页脚滚入视口（因 CSS smooth 变成动画）——round1 轨迹 y=0→3114（0–434ms）→5704（481ms）→6583（488ms）；click 恰好落在自动滚动未完全落定的时刻，随后 `scrollToGallery()` 的 smooth `scrollIntoView` 没有启动（488ms 之后无 scroll 事件）。round2–4 的 click 落在自动滚动落定后，页面在 click 后 0.83–1.28s 内正常进视口。Lead 13:04 轨迹：7717→6482@100ms→4461@300ms→3242@700ms→3114@1500ms，最终 gallery top=96、`?device=desktop`、无 console error。 |
| 测试加固 | `tests/qa/explore.suite.mjs` 新增 `clickAfterScrollSettles(page, locator)`：`locator.scrollIntoViewIfNeeded()` → 轮询 `window.scrollY` 连续 3 次（间隔 80ms）不变 → `locator.click()`。仅用于 EX-11 六个「点击后应滚回 #gallery」入口（3 个专题、品类卡 guofeng、Hero 热门词、Hero 设备 CTA、页脚设备/品类快捷）；**所有断言与 5s 阈值不变**。 |
| 回归 | 加固后 probe 6/6：点击后 ~0.40–0.43s 全部进视口；13:02 单跑 explore **17/17**；13:06 全量 **76/76**；13:11 最终全量 **76/76**（EX-11 PASS，15817ms）。同一 build `aiap1…`。 |
| 证据 | `tests/artifacts/final-run-results-initial.json`（12:57 失败态，EX-11 error 原文）；`tests/artifacts/final-run-console.log`；`tests/artifacts/final-run-console-2.log`（13:06 通过轮）；`tests/artifacts/runner.log`（13:11 轮）；`tests/qa/explore.suite.mjs` 的 `clickAfterScrollSettles` / EX-11 段 |

> 结论：EX-11 的失败是**测试驱动时序 flake**，不是产品功能缺陷；真实用户点击时页面静止，滚动正常。加固后同一构建连续两轮全量 76/76，结论「76/76 PASS」。仍保留说明：该检查对 `scroll-behavior`/驱动时序敏感，若后续改动页面滚动机制需重跑 EX-11。

---

## 4. 测试资产与环境清单

### 4.1 代码资产（均 `tests/**`，新增、未跟踪；`git status --short -- tests` = `?? tests/`）

| 文件 | 说明 |
|---|---|
| `tests/qa/run-all.mjs`（9.1KB） | 全量编排：build 可选 → API/UI 隔离 server → 各 suite → `qa-results.json` + `runner.log`；含 build guard 与端口/构建校验 |
| `tests/qa/lib/harness.mjs`（17KB） | 轻量自研 runner：`Suite`、`assert/assertEqual`、`poll`、`launchBrowser`、`startServer`、`runBuild`、`buildStamp/assertBuildUnchanged`、`attachDiagnostics/meaningfulConsoleErrors`、`shot`、`settle` 等 |
| `tests/qa/api.suite.mjs`（31KB） | API-01 – API-23（HTTP + 真实重启） |
| `tests/qa/gate.suite.mjs`（39KB） | GATE-01 – GATE-15（Playwright + `__fuguangGate` 诊断） |
| `tests/qa/explore.suite.mjs`（117KB） | EX-01 – EX-17（首页全流程；含 `clickAfterScrollSettles` 加固） |
| `tests/qa/wallpaper.suite.mjs`（12KB） | WP-01 – WP-05 |
| `tests/qa/responsive.suite.mjs`（3.3KB） | RWD 9 项（三视口 × 三星门/首页/详情页） |
| `tests/qa/a11y.suite.mjs`（9.2KB） | axe-core 4 次 + 结构 3 项 |
| `tests/artifacts/.gitignore` | 证据目录不入库（`*` 除 `.gitignore`） |

> 自包含：只依赖仓库已有 `playwright-core@1.66.0`、`axe-core@4.10.3` 与系统 Chrome；不新增 npm 依赖、不依赖外部网络、不依赖 3100/4188。

### 4.2 证据（`tests/artifacts/`，已 gitignore）

- `qa-results.json` —— **最终** 76/76 结果（`meta.generatedAt 2026-12-16T05:14:55.823Z`，build `aiap1…`，base `http://127.0.0.1:3199`）；`runner.log` —— 对应轮（13:11:23Z 开始）运行日志。
- `final-run-results-initial.json` —— 12:57 首轮 75/76 失败态（含 EX-11 error）；`final-run-console.log` / `final-run-console-2.log` —— 12:57 / 13:06 两轮控制台输出；`explore-rerun.log` —— 13:02 单跑 explore 17/17；`build.log` —— 最终 build 日志。
- `screenshots/` 51 张 PNG（三视口、弹层、移动菜单、空态、投稿校验/成功、404、移动 390 等）；`axe/` 5 个 JSON（`axe-gate/explore/wallpaper/explore-390` 完整结果 + `axe-summary.json`）。
- `qa-data-api/`、`qa-data-ui/`、`qa-data-review/` —— 隔离数据目录（写入测试只发生在这里）；`server-api.log`、`server-ui.log`、`probe-server.log`。
- 其它：`precheck-1255-wallpaper-invalid.json`（早期 wallpaper 原型键 404 预检快照）；`run-api.log`（早期构建失败记录）。
- 说明：探针脚本（`.probe*.mjs`）与临时日志（`.last-explore.log`、`.err-smoke.log` 等）、我启动的 3197 review server 在交付前已清理/停止，不计为交付物。

### 4.3 进程与端口收尾

- QA 自起：`3199`（每轮 runner 自动起停，已停）、`3197`（UX 复核用临时服务，已停）。
- 未触碰：`3100`（Lead 的最终快照，同 build `aiap1…`，pid 保持运行）、`4188`（v0.2 旧 demo）、`main` 分支。
- 最终检查：`3197`、`3199` 无监听；`3100` 仍由 Lead 持有；未 push、未部署。
- 允许范围外未写：`git status` 所见 `tests/` 为新增未跟踪；`docs/v2-implementation/qa-report.md` 为本报告；`app/components/lib/data` 的变更均来自各实现 owner，非 QA。

---

## 5. 可复现步骤（关键路径摘录）

> 完整断言见 `tests/qa/*.suite.mjs`；以下为人工复核用最短步骤（服务用 3199/隔离数据目录，勿对 3100 写）。

1. **星门（gate）**：`/` → 等 `window.__fuguangGate.ready`；桌面 1440 时 `count/particles/particleCount = 388`，390 时 `276`；`items.length=36`、`arms=4`、`lanes=4`。暂停自转 → canvas 上拖拽 >7px → `yaw/pitch` 改变、`dragging` true→false；滚轮三次进入 tier 3 / `detail=true`；按钮放大/缩小/复位；`#spinToggle` 暂停 800ms `yaw/pitch` 不动；Tab 聚焦 canvas → 方向键、`=`/`−`、`0`；悬停 hitPoint → tooltip 可见 → 移出隐藏；点击星粒 → `pickedSlug` + `zoomTarget`；点站名与「进入宇宙」→ `/explore`；`prefers-reduced-motion: reduce` → `spinning=false, paused=true`、900ms 无变化。
2. **首页（explore）**：`/explore` → 初始 12 卡、状态 `显示 12 / 36 张`；手机 tab → 20；手机+国风+红 → 6；搜索 极光=1/玄猫=1/留白=4/天空列车=1/国风=14；空结果 → `#galleryEmpty` → 重置回 36/12；排序 hot/new/old 顺序与模型一致；连点加载更多 12→24→36 → 结束态；卡片/精选/榜单/专题/品类/热词/设备 CTA/页脚快捷入口（EX-11）；深链（EX-12）；喜欢/取消 + 刷新 + `likes.json`（EX-13）；下载事件 + 计数 + `downloads.json`（EX-14）；投稿校验/成功/蜜罐（EX-15）；390 菜单（EX-16）；全流程无 console error（EX-17）。
3. **wallpaper**：`/wallpaper/tianque-xuanyu` → h1、主图 `alt`/`src`、规格、作者、标签、返回 `/explore`、分类入口、下载链接 `/v2/gallery/xuanmao-wangyue.webp` 等；`/wallpaper/nope` → 404 中文页 + 返回链接、无 pageerror。
4. **API**：见 `tests/qa/api.suite.mjs`（23 项按 brief §3 逐条）；隔离数据目录内可直接 `node tests/qa/run-all.mjs --no-build --suites=api` 复跑。

---

## 6. 保留意见、已知非阻断项与测试局限

### 6.1 已知非阻断遗留（Lead 已裁定；非 QA 发现）

- **UX-S1（低）**：加载完全部 36 张后，键盘焦点回到 `<body>`（`review-ux.md` §3.1）。UX 审查提出；**Lead 13:05 裁定为「已知非阻断遗留」**，最终构建已冻结、不解冻微修。QA 的 EX-09 验证了加载更多/结束态/按钮隐藏，不把该焦点归属作为阻断项；不影响本次 PASS 结论。
- 其它 nice-to-have / 观察项见 `review-ux.md` §3.2（非阻断）。
- 安全审查的残余风险不属「UX 遗留」，见下一节。

### 6.2 安全边界（本地验收通过；**上线仍阻断**）

- `review-security.md` §14 的最新结论：**本地验收：通过**（以 3100 + build `aiap1…` 为准）；**上线：仍阻断**。
- 上线前必须（据 `review-security.md` §14.4/§14.5）：① 升级 Next（C-01：当前 14.2.35 存在已知 RCE；需 ≥15.5.24 或 ≥16.3.3 并复验）；② 部署架构确定为单实例持久磁盘 + 可信反向代理（或重做存储/分布式限流）；③ 可信代理覆盖/清洗 `X-Forwarded-For` 与 `X-Forwarded-Host/Proto`；④ HTTPS + `FUGUANG_COOKIE_SECURE=1` 并实测 Secure；⑤ 网关/边缘限流与 body 限制；⑥ CSP/HSTS 等 P2；⑦ 限流目前为单进程内存（重启清零、多实例不共享、有容量上限）；⑧ 其余残余风险（H-01-R/H-01-R2/H-02-R/M-02-R/M-03-R）详见该报告 §14.5。
- QA 的 API 套件验证的是**功能契约与常规校验/限流响应/持久化**（API-11/16/19/20/23/22 等），**不等同于安全渗透测试**；安全结论以 `review-security.md` 为准。
- 依赖审计（`npm audit`）不在 QA 范围；见安全报告 §10。

### 6.3 测试局限（如实声明）

1. **浏览器矩阵**：只用系统 Chrome 158（headless，Playwright-core 1.66.0）；未测 Firefox / Safari / 真实移动设备；390/768/1440 为视口模拟。
2. **可访问性**：axe-core 4.10.3 自动扫描（WCAG 2.0/2.1 A/AA，tag 见 `a11y.suite.mjs`）在 gate 1440、explore 1440、wallpaper 1440、explore 390 四个页面状态上 **`violations = []`（0 条，任何影响级别均为 0）**；结构检查 7 项通过；键盘/焦点/对话框行为在 GATE-10、EX-10、EX-16 实测。**未做屏幕阅读器人工走查**。
   - axe 的 `incomplete`（无法自动判定，**不是 violation**）仍有：explore 1440 → `color-contrast` 289 节点、`aria-prohibited-attr` 5 节点；explore 390 → `color-contrast` 278、`aria-prohibited-attr` 5；wallpaper 1440 → `color-contrast` 81；gate → 无。`color-contrast` 多为渐变/图片背景之上，axe 无法确定底色；`aria-prohibited-attr` 属需人工判读的 ARIA 语义。人工对比度/ARIA 观感与键盘审查见 `review-ux.md`。**本报告的 a11y PASS 不等于逐项人工 WCAG 全量认证。**
3. **响应式**：只断言 `scrollWidth ≤ innerWidth`（无横向溢出）+ 页面 200 + 无 console error；不做像素级视觉回归（视觉还原与截图为 `review-ux.md` / Lead 的职责）。
4. **数据/并发**：API 套件顺序执行（含一次真实重启持久化 API-22）；未做并发写、压力/浸泡、慢连接、断电、多实例等测试（部分已在 `review-security.md` 注明未覆盖/受限）。限流只验证「同 IP 第 6 次/分钟 → 429」与换 IP 不受影响（API-23）；`X-Forwarded-For` 可信端行为由安全审查专项复核，不在 QA 套件中作安全绕过测试。
5. **与 3100 的关系**：QA 的所有写操作（喜欢/下载/投稿/限流/重启）只在 3199 + `qa-data-*` 隔离目录；**未向 3100、4188 写入**。3100 是 Lead 的最终快照（同 BUILD_ID）；其数据目录里若有测试痕迹由 Lead 按 `review-security.md` §14 清理。QA 最终结果来自 3199 隔离实例，不读取 3100 数据。
6. **测试对时序敏感处**：EX-11 的滚动断言依赖驱动点击前页面静止（已用 `clickAfterScrollSettles` 加固；若改 `scroll-behavior` 或筛选后滚动逻辑需重跑）；GATE-11 tooltip 现为即时显隐（若重新加回 CSS transition 需重新评估采样窗口）。
7. **数据副作用**：仅在 `tests/artifacts/qa-data-api|qa-data-ui|qa-data-review`；投稿为虚构测试数据；不涉及真实个人信息。`preview-acceptance/.data` 非 QA 写入。
8. **`qa-results.json` 的最终态**：13:11 轮覆盖了 13:06 轮（两者均 76/76；13:06 轮日志仍保留在 `final-run-console-2.log`），12:57 的 75/76 失败态保存在 `final-run-results-initial.json`。

---

## 7. 签署

| 角色 | 结论 | 备注 |
|---|---|---|
| qa-engineer | **PASS** | 76/76（0 fail / 0 skip）；构建 `aiap1VkmSIjX9U6VmR6Un`；同 Lead 3100 快照 buildId；已知非阻断遗留 UX-S1 见 §6.1；上线阻断项见 §6.2 |
| 证据索引 | `tests/artifacts/qa-results.json`、`runner.log`、`final-run-results-initial.json`、`final-run-console[-2].log`、`screenshots/`（51）、`axe/`（5）、`build.log` | 产物目录 gitignore；可复跑命令见 §0.2 |

> 本报告为 QA 最终版（2026-12-16）；若最终 build 或 3100 快照发生变化（重建/换 buildId），请重新执行 `node tests/qa/run-all.mjs --no-build` 并更新本报告。
