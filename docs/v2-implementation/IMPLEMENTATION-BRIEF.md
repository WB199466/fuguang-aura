# 浮光宇宙 V2 正式网站实施契约（本地验收版）

> 分支：`redesign/v2`（本地，从 V1.12 `d7eb7b0` 切出）。**不 push、不部署、不改线上。**
> 设计基线：`D:\DeepSeek工作空间\BZYQ\fuguang-universe`（v0.2 Demo + 设计方案）。本文件只写工程契约，视觉与文案以 v0.2 Demo 为准。

## 1. 范围

把 v0.2 的设计语言落成 **Next.js 14 App Router 正式应用**，本地可构建、可运行、可验收：

- `/`：星门入口。全屏图片粒子四旋臂银河（Canvas 2D），题字用马善政毛笔楷书，「进入宇宙」为透明毛笔按钮；可旋转、缩放、点选看详情提示、暂停/继续、重置；站名与 CTA 都可进 `/explore`。
- `/explore`：全品类壁纸首页。今日精选、八大品类、全部壁纸（设备 × 题材 × 色系 × 风格 × 关键词 × 排序 + 加载更多）、人气榜、三个专题、关于、页脚。详情弹层（大图、规格、真实设备比例、下载、喜欢、上一张/下一张）、投稿弹层。
- `/wallpaper/[id]`：可分享的独立详情页（SSR，`id` 即 slug；查不到就 `notFound()`）。
- 真实后端（本地持久化）：作品列表、详情、访客喜欢（HttpOnly 访客 cookie + 幂等）、下载计数、投稿接收、健康检查。
- 响应式：桌面 1440、平板 768、手机 390 无横向溢出；可访问性、键盘与 `prefers-reduced-motion`。
- **仅本地**：不接支付/登录/对象存储/邮件/真实 CDN；不 push 不部署。

## 2. 目录、数据与类型

已由 Lead 建好的公共资产（**队友不要改**，有需要先找 Lead）：

- `public/v2/gallery/*.webp`：36 张（手机 1080×1920 ×20；电脑 1920×1080 ×16）
- `public/v2/thumbs/*.webp`：36 张小图
- `public/v2/fonts/*`：Ma Shan Zheng `.woff2` + Noto Serif/Sans SC 可变字体
- `data/fuguang/site.json` / `data/fuguang/works.json`（从 v0.2 `data.js` 生成）
- `lib/fuguang/types.ts` / `lib/fuguang/data.ts`（类型、数组、`getWork`、`getCategory`、`formatCount` 等）
- `app/layout.tsx`、`app/globals.css`（tokens + reset + @font-face）、`app/not-found.tsx`
- `app/gate.css`（Demo gate.css 原文副本，待 gate-engineer 改成 React 可用）
- `app/explore.css`（Demo home.css 原文副本，待 explore-engineer 改成 React 可用）

数据要点：`works` 共 36 条，字段 `slug,title,sub,category,device,ratio,res,likes,author,role,date,desc,tags,colors,styles,alt,image,thumb,legacy,featured`。
`categories` 8 个（顺序即展示顺序）：`guofeng 国风幻想`, `landscape 自然风景`, `city 城市建筑`, `anime 动漫插画`, `people 人物时尚`, `minimal 极简设计`, `scifi 科技太空`, `life 动物生活`。
`devices`: `phone`（手机壁纸，9:16，1080×1920，20 张）/ `desktop`（电脑壁纸，16:9，1920×1080，16 张）。`colors` 7 个、`styles` 6 个、`collections` 3 个；`site.featured`：`main=tianque-xuanyu`，`picks=[tianque-xuanyu, zhusha-zhuang, xuanmao-wangyue]`，`heroDesktop=tianque-xuanyu`，`heroPhone=xuanmao-wangyue`。
`likes` 是种子人气；实际显示 = 种子 + 本地访客追加值（以 API 返回的 `likes` 为准）。
不要改 `data/*.json` 的内容；如确需补字段，先与 Lead 说。

## 3. API 契约（platform-engineer 实现，explore 前端按此对接）

统一：JSON，UTF-8；错误形如 `{ "error": { "code": "INVALID_QUERY", "message": "中文提示", "fields"?: {...} } }`。所有路由 `export const runtime = 'nodejs'`，读取 store 的加 `dynamic = 'force-dynamic'`。store 根目录默认 `path.join(process.cwd(), '.data', 'fuguang')`，可用环境变量 `FUGUANG_DATA_DIR` 覆盖。写文件用同步原子写（临时文件 + rename）。访客 cookie 名 `fg_vid`（HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000；不要默认加 Secure，否则本地 http 验收/测试会丢 cookie；写明上线时开 Secure）。游客 ID 用 `crypto.randomUUID()`。

| 方法 | 路径 | 行为 |
|---|---|---|
| GET | `/api/health` | `200 {ok:true, service:'fuguang', version:'v0.2', time: ISO}` |
| GET | `/api/works` | 查询参数：`device, category, color, style, q, sort, page, limit`。`device/category/color/style` 可选，白名单不合法 → 400 `INVALID_QUERY`；`q` 可选，trim 后 ≤60 字，≥61 → 400；`sort` ∈ `hot`(默认,likes 高→低) / `new`(date 新→旧) / `old`(旧→新)；`page`≥1 默认 1；`limit` 1..48 默认 12。筛选：q 对 title/sub/desc/tags/author 以及对应中文分类名、色系名、风格名做大小写不敏感包含匹配；其余字段精确命中（作品可同时属于多色、多风格）。返回 `200 {items: Work[], total, page, limit, hasMore}`；`items[].likes` 为合并后的有效值。 |
| GET | `/api/works/[slug]` | `200 {work, likes, downloads}`（`work` 为含有效 likes 的对象）；未知 slug → 404 `NOT_FOUND`。 |
| GET | `/api/me` | 缺失则发访客 cookie。`200 {likedSlugs: string[], counts: Record<string, number>}`，`counts` 含全部 36 个 slug 的有效喜欢数。 |
| POST | `/api/works/[slug]/like` | body `{like: boolean}`（必须是 boolean）。按访客 ID 幂等增删；`200 {slug, liked, likes}`；未知 slug 404；body/类型不合法 400 `INVALID_BODY`；写 store `.data/fuguang/likes.json`。 |
| POST | `/api/works/[slug]/download` | 无 body。计数 +1（`.data/fuguang/downloads.json`）；`200 {url, filename, width, height, downloads}`；`url` 即作品 `image`（本地样张 WebP，非 4K）；未知 slug 404。 |
| POST | `/api/submissions` | body `{name, email, link?, note?, website?}`。name 1..40；email 合法且 ≤120；link 可选 ≤300 且 http/https；note 可选 ≤1000；`website` 为蜜罐（非空 → 返回 201 `{ok:true, id:'discarded'}` 且不落盘）。字段不合法 → 400，`error.fields` 给逐字段中文提示。成功落盘 `.data/fuguang/submissions.json` 并返回 `201 {ok:true, id}`。同 IP 5 次/分钟 → 429。不得返回已存投稿列表或他人邮箱。 |

`platform-engineer` 额外：`lib/fuguang/store.ts`、`lib/fuguang/validation.ts`、`app/api/**`、`docs/v2-implementation/platform-report.md`、`scripts/reset-local-data.mjs`（清空 `.data/fuguang` 仅测试用）。不得改其它人的文件；如必须改接口类型/契约，先报 Lead。

## 4. 前端工作分派

### gate-engineer

能改：`app/page.tsx`、`app/gate.css`、`components/fuguang/gate/**`、`lib/fuguang/gate-*.ts`（新文件）。

- 用 React + TypeScript 重写 v0.2 的星门（`demo/js/galaxy.js` 44KB + `gate.js` 7KB 是算法参考；可移植其核心算法，保持四旋臂、4 条泳道、388/276 粒子、36 张图都入盘、横铺满幅、古风题字、透明毛笔按钮的视觉效果）。
- `/` 的 SSR HTML 必须已有品牌标题、副题、`<a href="/explore">进入宇宙</a>`（无 JS 也能点）；Canvas 在客户端挂载后启动。支持 `prefers-reduced-motion`（停自转、即时进入），`requestAnimationFrame` 页面不可见时暂停，释放监听/取消 rAF。
- 交互：拖拽旋转、滚轮/双指缩放、点击星粒放大并命中、+/-/重置/暂停-继续按钮、悬停/聚焦 tooltip；键盘焦点在画布上时方向键旋转、`+/-` 缩放（或等效可达方式）；给足 aria-label；按钮与链接不拦截 Canvas 的拖动。
- 生成静态底图/首帧不必新做；如果 Canvas 初始化前出现闪烁可以加暗色占位。不要依赖 demo 文件或 public 下的旧 gate 脚本（要搬到 Next 组件里）。不把 `window.__galaxy` 当作产品接口，但为 E2E 可暴露 `window.__fuguangGate`（只读诊断）。
- 完成标准：`npm run typecheck` 通过；gate 在 1440×900 与 390×844 无横向溢出、标题与按钮不被粒子遮到读不清、进入按钮和站名都到 `/explore`。

### explore-engineer

能改：`app/explore/page.tsx`、`app/explore/**`、`app/wallpaper/**`、`components/fuguang/explore/**`、`app/explore.css`、`lib/fuguang/client/**`。

- 用 React + TSX 重做 `/explore`（结构/视觉/DOM 语义参考 demo `home.html`、`home.css`、`home.js`；class 名可保留，便于对照）。**不要直接 dangerouslySetInnerHTML 或用 iframe 塞 demo**；要真实 React 组件与状态。
- SSR 输出完整首屏 + 12 张初始画廊；支持由 `/explore?category=guofeng&device=phone&color=red&style=guofeng&q=...&sort=hot` 初始化筛选；筛选变化可 `history.replaceState` 同步 URL（不整页刷新、不滚动跳走）。
- 搜索：Hero 搜索框提交 → 设置 q 并滚动到 `#gallery`；画廊搜索框、Enter、搜索按钮、清空筛选；设备 tabs(全部/手机 9:16 20/电脑 16:9 16)；题材/色系/风格 chips 单选取值；排序 hot/new/old；每页 12 张、加载更多每次 +12；空结果与重置；状态显示。
- 今日精选：main 卡 + 2 张 tall（`site.featured`），点击打开详情；品类 8 卡（`categories`，封面取 `site.collections` 或 data 的 cover slug，从 works 找封面），点击设置 category 筛选并滚到 `#gallery`；人气榜按 likes 降序取前 6，全部/手机/电脑切换；3 个专题卡片（按 `collections[].filter` 填入筛选，19/9/9 张），点击设置筛选并滚到 `#gallery`。
- 详情弹层：从卡片/精选/榜单打开；字段正确（title、sub、作者、角色、日期、describe、tags、设备、画幅、分辨率、题材、色系、风格、下载、喜欢、编号/总数）；上一张/下一张在当前筛选列表循环；Esc 关闭，点遮罩关闭，打开锁定 body 滚动，焦点进入弹层、关闭回原触发元素（如可实现）。图片 alt 用 `work.alt`。
- 喜欢：首屏从 `/api/me` 取 `likedSlugs` 与 `counts`，以 API 值为有效计数，未取到前用种子 likes；点击乐观更新 + `POST /api/works/[slug]/like`，失败回滚 + 显示 toast；刷新后保持（cookie 持久）。按钮 aria-pressed、可见数字。
- 下载：详情里点「下载此壁纸」→ `POST /api/works/[slug]/download`，成功触发下载（临时 `<a download>` click），不打开新标签。失败提示。
- 投稿弹层：name/email 必填、link/note 可选、website 蜜罐隐藏；客户端校验提示；提交 `POST /api/submissions`；成功显示成功态（不再发请求）；失败显示服务端错误；关闭可重开。
- 首页头部：品牌回家 `/explore`，导航锚点到 `#featured,#categories,#gallery,#ranking,#collections`；星门 `/`、投稿打开 modal、搜索按钮聚焦/滚动到搜索框或打开搜索；移动端汉堡菜单 `aria-expanded`、Esc 关闭、点链接关闭、锁定？至少不挡后续操作。
- `/wallpaper/[id]`：Server Component，用 `getWork(id)`（不存在 `notFound`）；显示壁纸大图、标题/作者/描述/规格/标签、返回 `/explore` 链接、`<a href={image} download>` 下载、以及 `/explore?category=...` 入口；与 explore 同一视觉语言（可加少量样式到 explore.css）。
- 可用无依赖的轻量客户端请求封装；不要新增 npm 依赖。

### qa-engineer

能改：`tests/**`、`docs/v2-implementation/qa-report.md`。不改 app/components/lib/data（发现问题把复现和定位写进任务/报告，严重缺陷直接发给 owner 和 Lead）。可用 `D:\DeepSeek工作空间\BZYQ\_tools\node_modules\playwright-core`（Chrome: `C:/Program Files/Google/Chrome/Application/chrome.exe`）或让 Lead 装依赖。先搭建 E2E 脚本，能跑时覆盖：

- 路由 200/404：`/`、`/explore`、`/wallpaper/tianque-xuanyu`、`/wallpaper/nope`；SSR HTML 有关键内容/链接（curl 或 page.content）。
- 星门：4 旋臂、36 items、桌面 388/手机 276（`window.__fuguangGate` 诊断）、拖拽改变 yaw/pitch、滚轮/按钮放大且 >=3 档进入细节、重置、暂停/继续、键盘可旋转缩放、点击星粒、悬停/聚焦 tooltip、站名与按钮双入口能到 `/explore`、无 console/pageerror、reduced-motion 不转且有内容。
- 首页：8 品类；36 张总数；初始 12 张；手机 tab → 20 张；加题材/色系/风格叠加后数字与卡片一致（如 手机+国风幻想+中国红 → 6 张）；搜索（极光、玄猫、留白、天空列车等）；空结果与重置；排序变化；加载更多到 36；详情打开/上一个/下一个/Esc/遮罩/焦点；喜欢：点击后 +1，刷新仍保持；再点取消；下载：点击触发下载 + 服务端 download 计数 +1；投稿：非法邮箱报错、合法提交成功、蜜罐不落盘、成功态；移动菜单；外链/锚点；390/768/1440 无水平溢出；dev console 无报错（可忽略 Next dev 提示）。
- 可访问性基础：唯一 h1、按钮有可访问名、图片 alt、对话框 role/aria-modal/焦点、颜色对比（如用 axe-core 失败则自动检查名称/alt/duplicate-id 等）。Lighthouse 可选。
- 对每个缺陷给：ID、owner、复现步骤、期望/实际、证据路径。修复后回归并更新报告结论。最终给 PASS/FAIL 表。

### security-reviewer / ux-reviewer（审查岗，只写 docs/v2-implementation/review-*.md，不改应用代码）

- security-reviewer：读最终 diff（`git diff main...HEAD`）与代码，重点：API 输入校验白名单、路径/URL 注入、XSS（React 转义、危险 HTML）、cookie/CSRF 边界、蜜罐与限流、文件存储并发/路径、信息泄露、错误处理、依赖/构建配置、恶意请求手工验证（如 curl 注入）。给出 findings（按严重级别）+ 已验证项 + 不阻塞上线的后续建议。可以运行只读命令/发请求测试。
- ux-reviewer：在 1440×900 / 390×844 实际看界面与交互，按 v0.2 Demo 与设计稿比对视觉/信息架构/文案/响应式/可访问性/空态错误态/键盘，必要时写脚本截图到 `docs/v2-implementation/ux-screens/`；报告 blocking vs non-blocking 问题，给 owner。最终确认「可进入本地验收」。

## 5. 协作规则

1. **先看本契约与设计基线**；共享任务板领取自己的任务（`team_task_list` → `team_task_get` → `team_task_update claim`）。
2. 各自写自己 scope 内的文件；发现需要修改别人文件 → 发消息给 owner + Lead，不越界改。测试/审查岗不改应用代码。
3. 命令：`npx tsc --noEmit`；`npm run build`；`npm run dev` / `npm run start`；本地验收端口 **3100**（当前 4188 是 v0.2 静态 Demo，不要杀它）。不要 push、不要部署、不要修改 `main` 分支、不要动 `D:\DeepSeek工作空间\BZYQ\fuguang-universe` 里的已交付 v0.2 Demo。
4. 提交/汇报：做完一个里程碑发消息给 Lead（做了什么、文件、确认结果、未决/阻塞）。不要只写「完成了」，要有可复核的命令或路径。全队完成后由 Lead 统一构建、验收与交付。
5. 文案可沿用 v0.2；如需要加载/错误/空态文案须中文、与整体调性一致，但不牺牲可读性（正文对比度 ≥ AA）。
6. 日期显示用 2026.12.15 等真实字符串；不要新增假的数据或伪造下载量。36 = 20 新作 +16 旧藏；标签等以 data 为准。
7. 禁止在最终用户文档外泄露任何 key；本任务不需要密钥。
8. **不要用 demo 的 CSS 文件直接当生产 CSS 交付**：Demo 的 gate.css / explore.css 用了 `body.gate` / `body.home`、本地相对字体等，要适配为 Next 全局 CSS（例如在用到的页面根节点或 body class；确保不会和另一页的样式互相污染）。`app/globals.css` 由 Lead 维护，队友如需 tokens 改动请报 Lead。

## 6. 本地验收口令（最终 Lead 交付用）

- 构建：`cd D:\BZTEST-网站项目\site; npm run build`
- 启动：`npm run start`（http://127.0.0.1:3100）
- 清空本地测试数据：`node scripts/reset-local-data.mjs`（先停服务再清；不要清生产数据）
- 截图/测试证据放 `tests/artifacts/`（gitignore）
- 验收说明：`docs/v2-implementation/ACCEPTANCE.md`（Lead 最终写）

