# 浮光宇宙 V2 · 平台 / 后端实现报告

> 角色：Backend Engineer（API / persistence / validation）　·　对应任务：`task-3`
> 仓库：`D:\BZTEST-网站项目\site`（分支 `redesign/v2`，只做本地；未 push、未部署、未动 `main`，未碰 4188 旧 demo）
> 日期：2026-12-16（含安全评审后的加固：§4.2 / §5.6）　·　契约：`docs/v2-implementation/IMPLEMENTATION-BRIEF.md` 第 3 节（字段名与语义未改）

## 0. 结论

- 契约 7 个接口全部实现：`/api/health`、`/api/works`、`/api/works/[slug]`、`/api/me`、`/api/works/[slug]/like`、`/api/works/[slug]/download`、`/api/submissions`；**零新增 npm 依赖**，全部 Node runtime（`runtime = 'nodejs'`、`dynamic = 'force-dynamic'`），全部返回 JSON。
- 本地持久化落 `.data/fuguang`（可被 `FUGUANG_DATA_DIR` 覆盖；`/.data/` 已在 `.gitignore`）：同步临时文件 + `fsync` + `rename` 原子写；likes / downloads / submissions 三份 JSON + 投稿限流分桶目录 `rate-limit/`（每 IP 一个哈希桶文件，≤256 桶）；重启后保留。
- 访客 `fg_vid` cookie：`HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000`，本地 http 默认**不带** `Secure`（`FUGUANG_COOKIE_SECURE=1` 才带）。
- 未改 `lib/fuguang/types.ts`、`lib/fuguang/data.ts`、`data/fuguang/*.json`，未改他人文件；`app/layout.tsx`、`app/page.tsx`、`app/explore/**`、`app/gate/**`、`components/**` 均未触碰。
- 验证：`tsc --noEmit` 0 错（加固后 12:52 复跑仍 0 错）；自写冒烟 **32/32 PASS**（加固前）；QA 的 `runApiSuite` 在 **dev 23/23 PASS**、在 **production `next start` 23/23 PASS（含真实重启的 API-22 持久化检查）**；安全加固后：QA 在含改动的 build `KnIpC3cZaPjt3BDdVYcsX`（12:51:50）上 `--suites=api` **23/23 PASS** + 安全 probe 全过，隔离 dev 副本 `sec-test.mjs` **60/60 PASS**，reset 脚本自测通过；**最终全量 76/76 PASS**（build `aiap1VkmSIjX9U6VmR6Un`，`node tests/qa/run-all.mjs --no-build`，API 23/23；见 `docs/v2-implementation/qa-report.md`）。
- 安全评审后的加固（实现见 §4.2，验证见 §5.6）：XFF 只信最右一跳；like/download 加进程内同 IP 限速（90 / 60 次每分钟）；所有 POST 加 Origin 同源闸与 JSON Content-Type 闸；请求体改流式读取、超限即 cancel；投稿限流从整表单文件改为按 IP 哈希分桶（≤256 桶）；新增 403 `FORBIDDEN` / 415 `UNSUPPORTED_MEDIA_TYPE` 错误码；删除不适用于本项目部署形态的旧 `vercel.json`，在 `.env.example` 补充 `FUGUANG_COOKIE_SECURE` 说明。
- 验证边界：12:23 平台侧 `next build` 时 `app/explore`、`app/wallpaper` 页面尚未落盘（详见 §5.4）；最终统一构建 `aiap1VkmSIjX9U6VmR6Un` 的全量验收 **76/76 PASS**（`tests/artifacts/qa-results.json`、`docs/v2-implementation/qa-report.md`）。上线阻断项以安全评审 `review-security.md` §14 为准（本地验收通过、上线仍阻断）。

## 1. 交付文件

| 文件 | 行数 | 职责 |
| --- | ---: | --- |
| `app/api/health/route.ts` | 32 | `GET /api/health` |
| `app/api/works/route.ts` | 38 | `GET /api/works`（筛选 / 搜索 / 排序 / 分页） |
| `app/api/works/[slug]/route.ts` | 38 | `GET /api/works/[slug]`（详情 + 有效 likes / downloads） |
| `app/api/me/route.ts` | 38 | `GET /api/me`（访客 likedSlugs + 全量有效 counts，必要时签发 cookie） |
| `app/api/works/[slug]/like/route.ts` | 81 | `POST …/like`（幂等点赞 / 取消；403 / 415 / 429 闸门） |
| `app/api/works/[slug]/download/route.ts` | 77 | `POST …/download`（计数并返回下载元数据；403 / 415 / 429 闸门） |
| `app/api/submissions/route.ts` | 88 | `POST /api/submissions`（校验 / 蜜罐 / 分桶限流 / 只写落盘） |
| `app/api/_lib/http.ts` | 274 | 统一响应头、错误信封、`guard()`、流式 JSON body 读取与上限、Origin / Content-Type 闸门、405 / 429 / 413 / 403 / 415 工具 |
| `app/api/_lib/visitor.ts` | 115 | `fg_vid` 读取与签发、`clientIp()`（XFF 最右一跳）、`attachVisitorCookie()` |
| `app/api/_lib/rate-limit.ts` | 81 | **新增**：like / download 的进程内同 IP 滑动窗口限速（90/min、60/min，≤2048 键 LRU 淘汰） |
| `lib/fuguang/store.ts` | 714 | 全部服务端状态：读取种子、筛选排序、likes/downloads 合并、投稿落盘、分桶限流、原子写、重置 |
| `lib/fuguang/validation.ts` | 321 | 纯函数校验：查询参数、like body、投稿字段、蜜罐、http(s) 链接、`res` 解析 |
| `scripts/reset-local-data.mjs` | 159 | 本地数据重置 CLI（只删 store 管理的文件、`.tmp` 与 `rate-limit/` 桶；不碰其它文件） |
| `.env.example` | 9 | 补充 `FUGUANG_COOKIE_SECURE` 说明（另两行为本地数据目录 / 站点 URL 示例） |
| `docs/v2-implementation/platform-report.md` | — | 本报告 |

> Next.js 的 App Router 约定 `_lib` 为私有目录（不产生路由）；`app/api/**` 下除 `_lib` 外正好 7 个 `route.ts`。
> 另：删除仓库根旧的 `vercel.json`（tracked；是 v1 的 `generate-manifest` 构建 + 全局 `X-Frame-Options: DENY`，与 `next.config.js` 的 SAMEORIGIN 冲突，且不适配本地文件存储，见 §7）。

## 2. API 契约（实现结果）

### 2.1 通用约定

- 所有响应 `Content-Type: application/json; charset=utf-8`；`Cache-Control: no-store, no-cache, must-revalidate, max-age=0`；`X-Content-Type-Options: nosniff`（安全头另有 `next.config.js` 的全局配置）。
- 错误统一信封：
  ```json
  { "error": { "code": "INVALID_QUERY", "message": "查询参数不合法，请检查后重试", "fields": { "limit": "limit 必须是 1–48 的整数" } } }
  ```
  `fields` 仅在字段级错误时出现，键为字段名、值为中文提示。`code` 全集：`INVALID_QUERY`(400)、`INVALID_BODY`(400)、`VALIDATION_ERROR`(400)、`NOT_FOUND`(404)、`FORBIDDEN`(403，来源 / Origin 不被允许)、`UNSUPPORTED_MEDIA_TYPE`(415，Content-Type 不对)、`PAYLOAD_TOO_LARGE`(413)、`RATE_LIMITED`(429，带 `Retry-After` 秒数；投稿文案「投稿太频繁，请稍后再试」，like/download 文案「操作太频繁，请稍后再试」)、`METHOD_NOT_ALLOWED`(405，带 `Allow`)、`INTERNAL_ERROR`(500，仅通用文案)。
- 每个路由都显式导出 `GET/POST/PUT/PATCH/DELETE`，不支持的方法返回 **405** JSON + `Allow`（不会掉到 Next 默认 405 HTML）。唯一的例外是 `next start` 对不存在的 API 路径返回框架自带 404（非 JSON 信封，属于未定义路径）。
- `guard(fn)` 捕获 handler 内任何异常：只 `console.error` 错误对象本身，绝不打请求体；响应固定 `{error:{code:'INTERNAL_ERROR',message:'服务器开小差了，请稍后重试'}}`。
- **安全闸（所有 POST，先于业务逻辑与 body 读取）**：① `Origin` 头存在时必须与 `协议://Host` 同源，否则 **403 `FORBIDDEN`**（`Origin: null` / 非法 URL 也 403；缺失 `Origin` 放行，供 curl / 测试脚本）；期望源取 `X-Forwarded-Proto`（缺省 `http`）与 `X-Forwarded-Host`（缺省 `Host`）。② `Content-Type`：`like` / `submissions` 必须 `application/json`（允许 `; charset=utf-8` 参数），否则 **415 `UNSUPPORTED_MEDIA_TYPE`**；`download` 允许无 `Content-Type`（前端无 body 的 fetch POST 不带），显式给出则须为 `application/json`，否则 415。闸门失败不读 body、不占限流配额、不改数据。
- **限流**：like 同 IP 90 次/60 秒、download 同 IP 60 次/60 秒（进程内滑动窗口，重启清零、多实例不共享）；submissions 同 IP 5 次/60 秒（持久化分桶，见 §2.8 / §3.3）。被拒请求不记账、不改数据；`Retry-After` 为 1…60 秒。like / download 的限速在查 slug 之前，所以通过 Origin/CT 闸门的 404、400 尝试也占配额。
- **请求体（流式）**：`readJsonBody` 逐块读取 `request.body` 并累计字节；超过上限立即 `reader.cancel()` 停止读取并返回 **413 `PAYLOAD_TOO_LARGE`**（chunked 无 Content-Length 也以实际字节为准，不会把大包整段读进内存；`Content-Length` 只在声明值超限时用于快速拒绝，不作为可信依据）。空 body / 非法 JSON → **400 `INVALID_BODY`**。上限：like **4 KiB**、submissions **16 KiB**。

### 2.2 `GET /api/health`

- 200：`{ "ok": true, "service": "fuguang", "version": "v0.2", "time": "<ISO 8601>" }`。无参数、无 cookie、不读写 store。

### 2.3 `GET /api/works`

查询参数（全部可选）：

| 参数 | 规则 |
| --- | --- |
| `device` | `phone` \| `desktop` |
| `category` | `guofeng` `scifi` `landscape` `city` `minimal` `life` `anime` `people` |
| `color` | `red` `gold` `dark` `cyan` `green` `blue` `white`（命中作品 `colors[]` 之一） |
| `style` | `guofeng` `cg` `photo` `minimal` `anime` `portrait`（命中作品 `styles[]` 之一） |
| `sort` | `hot`（默认，**有效 likes** 降序） / `new`（date 新→旧） / `old`（date 旧→新）；同值保持 data 原始顺序（稳定排序） |
| `q` | `trim` 后空串视为未提供；按 Unicode **码点**计 ≤ 60 字；NFKC + 小写归一后，对 `title/sub/desc/tags/author` + 分类/色系/风格的中文名做包含匹配 |
| `page` | 默认 1；纯数字 `^\d{1,9}$` 且 1…999999999 |
| `limit` | 默认 12；纯数字且 1…48（`MAX_LIMIT = 48`） |

- 枚举参数 trim 后为空串 → 视为未提供；非空必须**精确**命中白名单（不做大小写/别名归一）。
- 同名参数重复出现（如 `?device=phone&device=desktop`）→ 400，防止参数污染；未知参数（如缓存破坏 `_=`）忽略。
- 200：`{ items: Work[], total, page, limit, hasMore }`。
  - `items[i]` 是种子 `Work` 的拷贝，**`likes` 被替换为有效值** ＝ 种子 `likes` + 本地访客新增的喜欢数（不写回种子数据）。
  - `total` 为筛选后的总数；`hasMore = (page-1)*limit + items.length < total`（等价于 `page*limit < total`）；越界页返回 `items: []`、`total` 仍为筛选总数。
- 400：`INVALID_QUERY` + `fields`（可同时报多个字段）。
- 仅 `GET`；`POST/PUT/PATCH/DELETE` → 405 `Allow: GET`。读接口不设 cookie、不写盘。

### 2.4 `GET /api/works/[slug]`

- 200：`{ work, likes, downloads }`；`work` 为种子 `Work` 且 `likes` 已合并为有效值；`likes` 同值；`downloads` 为本地累计数（无记录为 0）。
- 未知 slug（含 `__proto__`、`constructor` 这类原型键）→ 404 `NOT_FOUND`。slug 只按 `works` 静态数组精确匹配（`works.find`），不用对象索引查表。
- 仅 `GET`，其它 → 405 `Allow: GET`。

### 2.5 `GET /api/me`

- 200：`{ likedSlugs: string[], counts: Record<string, number> }`。
  - `likedSlugs`：该访客点过赞且当前仍喜欢的 slug 列表（只含 slug，不含其它访客信息）。
  - `counts`：**全部 36 个 slug** 的有效喜欢数（种子 + 本地新增），不是只含喜欢的；前端可直接 `counts[slug] ?? work.likes`。
- `fg_vid` 缺失或不是合法 UUID → 新签发 `crypto.randomUUID()` 并 `Set-Cookie`；已有合法 cookie 则**不再**下发 `Set-Cookie`。带 `Vary: Cookie`。
- 只读，不会因 `GET /api/me` 创建 `likes.json`。其它方法 → 405 `Allow: GET`。

### 2.6 `POST /api/works/[slug]/like`

- 请求体：`{ "like": true | false }`（必须为 JSON 对象且 `like` 严格 boolean，多余字段忽略）。
- 顺序（安全加固后）：Origin 同源闸（403 `FORBIDDEN`）→ `Content-Type: application/json` 闸（415 `UNSUPPORTED_MEDIA_TYPE`）→ 同 IP 限速（90 次/60 秒；超出 429 `RATE_LIMITED` + `Retry-After`，文案「操作太频繁，请稍后再试」）→ `findWork`（未知 404；限速在 404 之前，被限流时不再泄露 slug 是否存在）→ 流式读 body（≤4 KiB）→ `validateLikeBody`（失败 400 `INVALID_BODY`，`fields.like`）→ 解析/签发访客 → 幂等写入。
- 200：`{ slug, liked, likes }`；`liked` 为本次操作后该访客的状态；`likes` 为操作后的有效总数。
- 幂等：同一访客重复 `true`（或重复 `false`）不重复计数、不重复写盘；不同访客各自独立，取消自己的喜欢不影响他人。首次无有效 cookie 的访客被签发 `fg_vid`；响应带 `Vary: Cookie`。
- 状态码：400 `INVALID_BODY`；403 `FORBIDDEN`；404 `NOT_FOUND`；413 `PAYLOAD_TOO_LARGE`；415 `UNSUPPORTED_MEDIA_TYPE`；429 `RATE_LIMITED`。仅 `POST`，其它 → 405 `Allow: POST`。

### 2.7 `POST /api/works/[slug]/download`

- 无请求体（不解析 body；读不读 body 不影响结果）。
- 安全闸顺序（加固后）：Origin 同源闸（403）→ Content-Type（缺省或 `application/json` 放行，否则 415）→ 同 IP 限速（60 次/60 秒；第 61 次 429 `RATE_LIMITED`，文案「操作太频繁，请稍后再试」；同样在查 slug 之前）→ 查 slug（未知 404，不计数）→ 自增并返回。
- 200：`{ url, filename, width, height, downloads }`：
  - `url = work.image`（站内 `/v2/gallery/<slug>.webp`），`filename = "<slug>.webp"`；
  - `width` / `height` 由 `work.res`（如 `1080×1920`）解析，失败回退 `0`（当前 36 条均可解析）；
  - `downloads` 为**自增后**的累计数。
- 未知 slug → 404，不计数。仅做计数与元数据，不代理图片二进制（实际下载由前端用 `<a download>` / fetch Blob 完成）。
- 仅 `POST`，其它 → 405 `Allow: POST`。

### 2.8 `POST /api/submissions`

请求体：`{ name, email, link?, note?, website? }`（`website` 为蜜罐，见下）。处理顺序**固定**：

1. 安全闸：Origin 同源闸（非同源 → **403 `FORBIDDEN`**）→ `Content-Type: application/json` 闸（否则 **415 `UNSUPPORTED_MEDIA_TYPE`**）；不读 body、不占配额；
2. 取客户端 IP（`clientIp()`，XFF 最右一跳，见 §4.2）；
3. 流式读 body（≤16 KiB）。若解析失败（非 JSON / 空 body / 413）：先记一次限流尝试 → 已满则 **429**，否则返回原 400/413；
4. **蜜罐**：`website` 非空（trim 后非空字符串；任何非 string 显式值也算已填）→ **201 `{ ok: true, id: "discarded" }`**。不校验、不落盘、**不计限流**；
5. 记限流尝试（滑动窗口 60 秒内同一 IP 最多 5 次，持久化分桶）→ 第 6 次起 **429 `RATE_LIMITED`**，message `投稿太频繁，请稍后再试`，带 `Retry-After`（秒，1…60）；被拒请求不记账；
6. 字段校验失败 → **400 `VALIDATION_ERROR`**，`{ error: { code, message: '请检查填写内容后重试', fields } }`，`fields` 逐字段中文提示，不落盘；
7. 合法 → 落盘 `submissions.json`（只追加）→ **201 `{ ok: true, id: "<uuid>" }`**。

- 限流口径：**每次非蜜罐尝试**（含校验失败、非法 JSON、空 body、超大 body）各占 1 次配额；蜜罐不占；被 429 拒绝的不占；403/415 传输层闸门不读 body、不占配额。超限判断在字段校验之前（被限流时不返回字段级提示）。
- 成功 / 蜜罐 / 错误响应**都不回显** name/email/link/note；无任何读取接口——`GET/PUT/PATCH/DELETE /api/submissions` 一律 **405 `Allow: POST`**，不存在投稿列表 API，也不在其它响应或日志中出现投稿内容。
- 存储记录：`{ id, name, email, link?, note?, createdAt }`（`link`/`note` 为空则省略该键，`createdAt` 为 ISO 时间；`id` 为 `randomUUID()`）。

## 3. 本地持久化（`lib/fuguang/store.ts`）

### 3.1 数据目录

- 根目录：`process.env.FUGUANG_DATA_DIR?.trim()` → `path.resolve(dir)`（相对路径按进程 `cwd`）；未设置 / 空串 → `path.join(process.cwd(), '.data', 'fuguang')`。QA harness 通过 `FUGUANG_DATA_DIR` 指定根目录；`scripts/reset-local-data.mjs` 用同一优先级（`FUGUANG_DATA_DIR` → 按脚本所在目录定位的 `<repo>/.data/fuguang`，不依赖 cwd）。只要从仓库根启动服务，两者默认目录一致。
- 仓库默认 `.data/fuguang` 当前**不存在**（所有测试都指向临时目录），首次写入时 `mkdir recursive` 自动创建。`/.data/` 已在 `.gitignore`。
- 文件（UTF-8、2 空格缩进、末尾换行）：

| 文件 | 结构 | 说明 |
| --- | --- | --- |
| `likes.json` | `{ "version": 1, "bySlug": { "<slug>": ["<visitorUuid>", …] } }` | 只存访客追加部分；种子 `likes` 不动；空数组省略键 |
| `downloads.json` | `{ "version": 1, "counts": { "<slug>": <int> } }` | 只存新增下载数；无记录视为 0 |
| `submissions.json` | `{ "version": 1, "items": [SubmissionRecord, …] }` | 只追加；没有任何对外读取接口 |
| `rate-limit/<key>.json` | `{ "timestamps": [<epochMs>, …] }` | **加固后**：每个 IP 一个限流桶（≤5 个升序时间戳）；key = `sha256("fuguang-submission:" + ip).hex.slice(0, 32)`，不存明文 IP；桶总数 ≤256（超限淘汰见 §3.3）|

- 旧版单文件 `rate-limit.json` 已停用、**不再读取**（仅 reset 兼容清理）。数据目录形态：加固前 = 4 个 JSON；加固后 = `likes.json` + `downloads.json` + `submissions.json` + `rate-limit/` 目录（首次投稿写入时才创建）。
- 读取容错：文件不存在（ENOENT）/ 空文件 → 空态；容忍 UTF-8 BOM；顶层结构不符（如 `version` 非 1、字段类型不对）→ 归一化为空态或忽略非法项；**非法 JSON → `StoreError('STORE_CORRUPT')` → 500 `INTERNAL_ERROR`**（提示去修复或重置）。限流桶例外：单个桶损坏按空桶处理，不影响其它 IP、不抛 500。
- 不自动改写种子：所有「有效 likes」都是读取时 `种子 likes + 本地数组长度` 计算；`downloads` 是纯增量（种子没有 downloads 字段）。

### 3.2 原子写

`writeJsonAtomic(filename, data)`（同步；内部转调 `writeJsonAtomicAt(dir, filename, data)`，限流桶用后者直接写到 `rate-limit/` 目录）：

1. `mkdirSync(dir, { recursive: true })`；
2. 同目录临时文件 `.<filename>.<pid>.<6字节随机hex>.tmp`，`openSync(tmp, 'wx', 0o600)`（排他创建，不覆盖别人的 tmp）；
3. `writeFileSync(fd, payload, 'utf8')` → `fsyncSync(fd)`（文件系统不支持时尽力而为不中断）→ `closeSync`；
4. `renameSync(tmp, target)` 覆盖目标。Windows 上被杀软/索引器短暂占用可能报 `EPERM/EACCES/EBUSY`：最多 6 次小步同步重试（`Atomics.wait` 10/20/30…ms）；
5. 任一步失败：关闭 fd（若仍开）、`unlink` 临时文件、抛原错。目标文件永远不会是半截 JSON。

限流桶同样走 `writeJsonAtomicAt(rateLimitBucketDir(), '<key>.json', { timestamps })`，所以桶文件也不会是半截 JSON；写桶残留的 `.*.tmp` 会在剪枝时顺手清掉。

所有 store 读写都是**同步**的（`readFileSync` / `writeJsonAtomic`），在单个 Node 进程的事件循环里天然串行：一次「读-改-写」不会被同进程的另一个请求插入。**没有跨进程/跨实例文件锁**——仅适用于单实例本地/演示部署（见 §6）。每次操作现场读盘，不做进程内缓存，因此外部脚本改文件或重启后立刻生效。

### 3.3 业务写操作

- `setLike(slug, visitorId, like)`：读 likes → 数组增删（`true` 且未在 → 追加；`false` 且已在 → 移除；同态不写盘）→ 返回 `{ slug, liked, likes: 种子 + 数组长度 }`；slug 不在数据里返回 `undefined`。
- `recordDownload(slug)`：读 downloads → `counts[slug] = (counts[slug] ?? 0) + 1` → 原子写 → 返回新值；未知 slug 返回 `undefined`（不写）。
- `createSubmission(payload)`：读 submissions → 追加 `{ id: randomUUID(), name, email, link?, note?, createdAt: new Date().toISOString() }` → 原子写 → 返回记录。
- `consumeSubmissionAttempt(ip, now = Date.now())`（**加固后：按 IP 哈希分桶，不再整表重写**）：
  - 读 `rate-limit/<key>.json`（ENOENT → 空桶；损坏 → 空桶）→ 过滤出 `(now-60000, now]` 内的时间戳；窗口内已有 ≥5 条 → `{ allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((最早一条 + 60000 - now)/1000)) }`，**不写盘、不记账**（不延长封禁）；
  - 否则把 `now` 追加进当前桶 → 原子写该桶 → 剪枝 → `{ allowed: true }`。每次允许的尝试只读写「自己那一个桶」，O(1) 小文件写，不再每请求重写全表（安全评审写放大项）。
  - 剪枝 `pruneRateLimitBuckets(dir, now, currentKey)`：先清桶目录里的 `.*.tmp` 残留；桶数 ≤ `MAX_RATE_LIMIT_BUCKETS`（**256**）直接返回；超限时先删 `mtime < now-60000` 的过期桶（当前桶除外），仍超则按 `mtime` 最旧淘汰（**绝不淘汰当前请求的桶**）。仅存 IP 哈希与时间戳，不存明文 IP。
- `resetLocalData()`：删除 3 份 JSON（及遗留 `rate-limit.json`）、顶层 `.*.tmp`、`rate-limit/` 内 `<32hex>.json` 与 `*.tmp`，再尝试删空桶目录与空数据目录；返回已删文件名列表。见 §5.5。

## 4. 校验 / 安全 / 隐私

### 4.1 投稿字段规则（`lib/fuguang/validation.ts`）

| 字段 | 规则 | 失败提示示例 |
| --- | --- | --- |
| `name` | 必填 string；trim 后 1…40 字（码点）；禁换行/C0 控制字符 | `请填写称呼（1–40 字）` / `称呼最多 40 个字` |
| `email` | 必填 string；trim；≤120 字符；HTML5 风格邮箱正则（需带点域名与后缀，禁空白/连续点/首尾点） | `请填写邮箱地址` / `请输入有效的邮箱地址，例如 name@example.com` |
| `link` | 可选；`undefined`/`null`/trim 后空串 → 省略；≤300 字；必须是 `http:` / `https:` URL（`new URL` 可解析、有 hostname、无空白/控制字符） | `请输入有效的 http:// 或 https:// 链接` / `链接最多 300 个字符` |
| `note` | 可选；`undefined`/`null` → 省略；`\r\n`→`\n` 后 trim；≤1000 字 | `备注最多 1000 个字` |
| `website` | **蜜罐**：不参与校验；`undefined`/`null`/空串/纯空白 → 视为未填；其它任何值 → 伪成功丢弃 | — |

- `name`/`email` 的 trim 在长度判断前进行；`link` 对非 string 值报错（不是忽略）；`note` 对非 string 值报错。`form` 字段用于「body 不是 JSON 对象」（如数组/字符串/数字）。错误响应可同时带多个字段提示。
- 校验为纯函数、无 I/O；`countChars` 用 `Array.from` 按 Unicode 码点计数（中文 / emoji 各算 1）。

### 4.2 安全与隐私要点

- **投稿只写**：不存在任何读取 / 列表 API；不泄露「已有多少条」「投稿人」；成功与蜜罐响应都只回 `{ ok: true, id }`；服务端日志不打印 body；错误信息不包含请求内容。
- **蜜罐**：`website` 被填（含隐藏字段被自动化脚本误填）→ 201 `{ ok:true, id:"discarded" }`，无任何落盘 / 计数副作用，对机器人表现为成功。
- **投稿限流（持久化分桶）**：同 IP 5 次 / 60 秒滑动窗口，跨请求、跨重启；`rate-limit/<key>.json` 每 IP 一桶，只读写自己的小桶（不再整表重写），key = `sha256("fuguang-submission:" + ip)` 前 32 hex，不存明文 IP；≤256 桶（超限先删过期、再按 mtime 淘汰最旧、不淘汰当前桶）；429 带 `Retry-After`（1…60 秒）。
- **like / download 限流（进程内）**：同 IP 60 秒内 like ≤90 次、download ≤60 次；`app/api/_lib/rate-limit.ts` 滑动窗口，最多跟踪 2048 个 `(动作, IP)` 键（超限先清过期、再按 LRU 淘汰最旧）；拒绝不记账；429 `RATE_LIMITED` + `Retry-After`，文案「操作太频繁，请稍后再试」；在查 slug 之前计数（404/400 尝试也占配额）。**重启清零、多实例不共享**（上线需网关 / WAF / Redis 级限流）。
- **访客 cookie**：`fg_vid` 为随机 UUID v4；`HttpOnly`（JS 不可读）、`SameSite=Lax`、`Path=/`、`Max-Age=31536000`（1 年）；默认不带 `Secure`（本地 http 要求）；`FUGUANG_COOKIE_SECURE=1` 时才带 `Secure`（HTTPS 部署时设置）。非法 cookie 值直接作废重签，不抛错。`/api/me` 与 `/like` 带 `Vary: Cookie`。
- **CSRF / 跨站写闸**：在 `SameSite=Lax` 之外，所有 POST 先过 `crossOriginResponse`：带 `Origin` 且与 `协议://Host` 不同源 → 403 `FORBIDDEN`（`Origin: null` / 非法值也拒；无 Origin 放行，兼容 curl / 测试脚本）；期望源取 `X-Forwarded-Proto`（缺省 `http`）与 `X-Forwarded-Host`（缺省 `Host`）。带 JSON body 的 like / submissions 强制 `Content-Type: application/json`（否则 415），download 允许缺省、显式非 JSON 也 415；闸门先于读 body / 限流 / 业务，不占配额、不改数据。无 CORS 头仍保留（跨源带 `application/json` 会先触发预检而被浏览器拦截）。
- **客户端 IP（XFF 只信最右一跳）**：`clientIp()` 取 `X-Forwarded-For` 最后一个逗号后的值并规范化（IPv4 各段 ≤255、去前导零；IPv6 小写、`::ffff:a.b.c.d`→IPv4；去 `[..]:port` / `:port` / `%zone`；非法值忽略）→ 退 `X-Real-IP` → `NextRequest.ip` → `'local'`。**不再取最左**（最左由客户端任意填写，可换值绕过限流）。Next.js 14 在无 XFF 时会用 socket.remoteAddress 补 `x-forwarded-for`，本地直连拿到的是真实回环地址。前提：源站只接受可信反代且反代清洗 / 覆盖 XFF（见 §6）。
- **请求体 DoS**：`readJsonBody` 流式读取并累计实际字节，超限立即 `reader.cancel()` 停止并 413；`Content-Length` 仅用于声明值超限时快速拒绝，仍以实际读取字节为准（防 chunked / 假 CL）；读失败 / 超限不落盘、不计入投稿。对 like（4 KiB）与 submissions（16 KiB）同样生效。
- **注入 / 原型污染**：slug 只与静态 `works` 精确比较；localStorage 无关；无动态 `eval`；`bySlug` / `counts` 读取时对 `slug` 使用 `hasOwnProperty` 判断并以有效 slug 为准，`__proto__` 等键被忽略。
- **输入边界**：所有枚举白名单；query 数值范围；q/name/email/link/note 长度；like 4 KiB、submission 16 KiB（流式硬上限）；重复 query 参数拒绝。
- **错误不泄露内部信息**：500 仅通用文案；`StoreError` 的详细文案只进服务器日志。

## 5. 验证记录

> 所有测试均使用**临时数据目录**（`%TEMP%\fg-platform-smoke\…`），不污染仓库 `.data`；自写的 smoke / persist / runner 脚本都在 `%TEMP%\fg-platform-smoke\`，未入库、非交付物。QA 的正式套件在 `tests/qa/`（由 QA 维护）。

### 5.1 静态检查与构建

| 命令 | 结果 |
| --- | --- |
| `npx tsc --noEmit`（仓库根） | exit 0，0 错（12:23 首轮；12:49–12:51 安全加固改完源码后 **12:52 复跑仍 exit 0**） |
| `npm run build`（`next build`） | 12:23 平台侧构建成功（`BUILD_ID = VFAkxm7NyObCYqvfQs6Ya`；7 个 API 路由全部 `ƒ (Dynamic)` Node runtime；当时页面路由未齐，见 §5.4）。**12:51:50 QA 重新统一构建 `KnIpC3cZaPjt3BDdVYcsX`（含安全加固的 API 源码），其 API 套件 23/23 与安全 probe 通过**。最终统一构建 **`BUILD_ID = aiap1VkmSIjX9U6VmR6Un`**（`.next/BUILD_ID`，写入 12:57:32；QA 最终轮 `--no-build`）：全量 **76/76 PASS**，API 23/23 |
> 加固后仓库 `.next` 由 QA 统一管理（平台未再跑 `next build`，避免与 QA 的 3199 全量验证冲突）；安全回归在独立临时副本上跑（§5.6）。

### 5.2 自写冒烟（`%TEMP%\fg-platform-smoke\smoke.mjs`，32 项，**32/32 PASS**）

> 本节 32 项是**安全加固前**的冒烟结果（覆盖原始契约的全字段/全接口）。加固后新增的 403 / 415、like/download 限速、分桶限流、流式 413 等由 §5.3 的 QA 复核与 §5.6 的 60 项安全回归覆盖。

dev server：`next dev -p 3198 -H 127.0.0.1`，`FUGUANG_DATA_DIR=<temp>\data`；`node smoke.mjs`（BASE=`http://127.0.0.1:3198`）。覆盖：

- **H**：health 200 结构；未知参数忽略。
- **W**：默认 36 条 / page=1 / limit=12；hot 排序（与种子按 likes 降序一致）；`device` 20/16；`category=guofeng`=8、`color=red`=19、`style=guofeng`=13、`color=gold`=21；叠加 `phone+guofeng+red`=6 且精确 slug 集合；4 组叠加组合与数据一致；`q=极光/玄猫/留白/天空列车/国风/CG`（含大小写不敏感、trim、中文名搜索）；分页 page=2/3/4、limit=1、36 条全量无重复；`sort=new/old` 日期方向；非法参数 400 `INVALID_QUERY`（device/category/color/style/sort/limit/page/q>60）；重复参数 400。
- **D**：详情 200 结构/字段一致；未知 slug 404；`__proto__` / `constructor` → 404。
- **M**：`/api/me` 首访发 cookie（HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000; 无 Secure）；counts 36 slug 全部等于种子；再访不发 Set-Cookie；`Vary: Cookie`。
- **L**：like `true` → 200 `{slug, liked:true, likes: seed+1}`；重复点赞幂等；`/api/me` 与详情同步；非法 body（缺 like / like 为字符串 / 非 JSON / 空 body）→400 `INVALID_BODY`；未知 slug 404（即使 body 非法也 404）；取消喜欢幂等回到种子；另一访客 cookie 独立计数与隔离；取消不影响他人。
- **DL**：download 200 `{url==image, filename, width, height, downloads}`；再次 +1；未知 404；GET → 405 `Allow: POST`。
- **S**：投稿校验 400 + `fields`（name 空/41 字、email 非法、link 非 http、note 1001 字）、不落盘；蜜罐 201 `discarded` 不落盘不占配额；合法 201 + 落盘 submissions.json（trim 后字段 + ISO createdAt）；响应不回显邮箱；`GET /api/submissions` → 405；限流第 6 次 429 + `Retry-After`、不落盘、换 IP 不受影响；`/api/works` 中 `__proto__` 等不会出现。
- **F**：405 + `Allow`（works POST、like GET、me POST、submissions GET、download GET 等）；错误信封结构；所有 API 响应带 `Cache-Control: no-store…` 与 `X-Content-Type-Options: nosniff`。

> 冒烟过程中修过 2 次：① `scripts/reset-local-data.mjs` 的路径校验 bug（见 §5.5），导致首轮在脏数据上出现假失败；② 测试断言本身（`Vary` 在 dev 下会被 Next 追加 `RSC, Next-Router-State-Tree, Next-Router-Prefetch`；`downloads.json` 计数键为 `tianque-xuanyu` 等完整 slug；取消赞后 `likes.json` 为 `{version:1,bySlug:{}}` 而非不存在）。修后 32/32。

### 5.3 QA API 套件（`tests/qa/api.suite.mjs`，23 项）——dev 与 production 双跑

- **dev 模式**：临时 runner 用 `next dev -p 3198 -H 127.0.0.1` + 全新 `qa-data` 起服务，调用 `runApiSuite({ base, dataDir, restart, root })`；`restart` 通过 `taskkill /PID <pid> /T /F` 杀死整棵进程树后重新 `spawn` 同一命令实现真实重启。结果：**`{pass:23, fail:0, skip:0}`，restarts=1，exit 0**（API-01 … API-23 全 PASS，含 API-16/17 幂等与隔离、API-19/20/21 校验/蜜罐/成功、API-23 第 6 次 429 与换 IP 不受影响）。
- **production 模式**：`node node_modules/next/dist/bin/next start -p 3198 -H 127.0.0.1`（同一 production build）+ 全新 `qa-data-prod`，跑同一套件：**`{pass:23, fail:0, skip:0}`，restarts=1，exit 0**；其中 API-22「重启服务后 likes/downloads/submissions 仍在；限流计数也保持」耗时 2197 ms 并 PASS。两次运行后 3198 均已释放；4188 旧 demo 未触碰（pid 仍在）。
- **安全加固后的复核（QA，12:53 告知）**：在含 API 改动的 build `KnIpC3cZaPjt3BDdVYcsX`（12:51:50）上 `node tests/qa/run-all.mjs --suites=api` → **23/23 PASS**；QA 另用临时 probe 验证：`text/plain` 的 like → 415、跨源 Origin → 403、同源 Origin → 200、无 Origin → 200、download 无 Content-Type → 200、`X-Forwarded-For` 左端轮换 + 右端固定 → 201×5 后第 6 次 429、`rate-limit/` 1 个桶、数据目录 = 3 JSON + `rate-limit/`。
- **最终全量（QA，13:17 告知）**：build `aiap1VkmSIjX9U6VmR6Un`，`node tests/qa/run-all.mjs --no-build`，13:11:23–13:14:55 → **76/76 PASS**（API 23/23 · gate 15/15 · explore 17/17 · wallpaper 5/5 · responsive 9/9 · a11y 7/7），0 FAIL / 0 SKIP。报告 `docs/v2-implementation/qa-report.md`（396 行）、结果 `tests/artifacts/qa-results.json`；`task-4` 已 complete。**安全上线阻断项以 `docs/v2-implementation/review-security.md` §14 为准**（本地验收通过、上线仍阻断）。
- 套件与平台的契约口径核对：`FUGUANG_DATA_DIR` **直接就是 store 根**（文件为 `<dataDir>/likes.json` 等），QA 已把 `api.suite.mjs:55` 改为 `path.join(dataDir, name)`；`API-05` 原预期 `category=guofeng → 14` 有误（与种子数据不符），平台实测 8 并与 `data.ts` 核对（`q=国风` 的 14 是搜索命中），已通知 QA；QA 已把该断言改为 8（`tests/qa/api.suite.mjs:126`）。

### 5.4 构建与页面路由的交接说明

- 12:21 QA 首次 `--build` 失败于 `components/fuguang/explore/Featured.tsx:62:21 — Property 'width' does not exist on type 'Work'`（explore 文件，非平台代码）。
- 12:23 平台侧 `tsc --noEmit` 通过后 `npm run build` 成功。该次构建的路由表只有 `/`、`/_not-found` + 7 个 API 路由：当时 `app/explore/` 与 `app/wallpaper/` 的页面文件尚未落盘（explore-engineer 仍在写 `components/fuguang/explore/**`）。因此这份 `.next` 的 UI 页面不完整，**不能**当作最终 UI 产物；已告知 QA：`node tests/qa/run-all.mjs --build` 会在 app 页面落盘后重新 build（新 BUILD_ID 以 QA 那次为准），不要复用我的 `.next`。API 侧结论来自 dev/prod 两轮完整套件，不依赖页面路由。
- 12:51:50 QA 在页面落盘并把安全加固改动纳入后重新构建：`BUILD_ID = KnIpC3cZaPjt3BDdVYcsX`，随后 `--suites=api` 23/23 PASS（见 §5.3）。之后 QA 的统一构建为 `BUILD_ID = aiap1VkmSIjX9U6VmR6Un`（12:57:32 写入；13:11:23–13:14:55 `node tests/qa/run-all.mjs --no-build`）：**全量 76/76 PASS**（API 23/23、gate 15/15、explore 17/17、wallpaper 5/5、responsive 9/9、a11y 7/7；`qa-report.md`）；平台侧此后未再改源码或 `next build`。

### 5.5 重启持久化与重置脚本（单独验证）

- **重启持久化**（`persist.mjs`，加固前，真实杀进程重启 dev server）：A 访客 like `xinghuan-zhihai`（→ seed+1 = 2685）、download `tianque-xuanyu`（→3）、IP `198.51.100.77` 连投 5 次均 201→第 6 次 429；杀进程 → 重启后 phase B **3/3 PASS**：`/api/me` 的 `likedSlugs`/`counts` 保留且不再发 Set-Cookie；详情 likes/downloads 保留；第 6 次仍 429 且 `Retry-After` ∈ [1,60]、submissions 条数不变；`likes.json` 的 `bySlug[slug]` 等于 `[visitorId]` 数组、downloads / submissions 内容符合预期。**加固后（分桶限流）的跨重启保持**由 QA `API-22` 在 build `KnIpC3cZaPjt3BDdVYcsX` 上 PASS 复核（见 §5.3）。
- **重置脚本** `node scripts/reset-local-data.mjs`（`scripts/reset-local-data.mjs`；数据目录 = `FUGUANG_DATA_DIR`（非空时）否则 `<repo>/.data/fuguang`；无额外 CLI 参数）：
  - **加固后**只删：3 份 store JSON、旧版遗留 `rate-limit.json`、顶层 `.*.tmp`、`rate-limit/` 目录内 `<32 位 hex>.json` 桶与 `*.tmp`；**其它任何文件 / 子目录不碰**（`keep.txt`、`stray.txt`、`subdir\likes.json`、`rate-limit/keep.txt` 均保留）；删空桶目录与空数据目录；目录不存在 → 「数据目录不存在，无需清理」，exit 0。
  - 实测（加固后，`%TEMP%\fg-platform-reset-test`）：混合 fixture → 输出「已删除 8 个文件：.likes.json.4321.abcdef.tmp, downloads.json, likes.json, rate-limit.json, submissions.json, rate-limit/.cdef.json.99.abc.tmp, rate-limit/aaaaaaaa…json, rate-limit/bbbb…json」「未触碰以下无关条目：keep.txt, stray.txt, subdir, rate-limit/keep.txt」，exit 0；删掉无关文件、只留 `likes.json` + 1 个桶后再跑 → 删 2 个并「数据目录已清空并移除」；目录不存在 → exit 0。**真实 sec-test 数据目录**（3 JSON + 256 个桶）→ 删 259 个文件并移除目录，exit 0。
  - 加固前另验证过：4 份已知 JSON + tmp 的清理，随后 phase C **2/2 PASS**（`/api/me` counts 回种子、`likedSlugs=[]`、downloads=0、同一 IP 重置后可再投 201）。
  - 修过的 bug：初版 `assertInsideDir` 用 `dirname` 比较，恒不成立，导致已存在的 4 个 store 文件全被当成「无关条目」跳过；已改为 `path.relative` 判定（同目录且非 `..`），复测通过。默认仓库目录 `.data/fuguang` 自始至终不存在，未被脚本/测试触碰。

### 5.6 安全加固回归（隔离副本 `sec-test.mjs`，60 项，**60/60 PASS**）

- **环境**：把仓库源码复制到 `%TEMP%\fg-platform-sec\site`（`node_modules` 目录联接；**不触碰仓库 `.next`**，当时 QA 正在用 `.next` 做统一构建），`FUGUANG_DATA_DIR=%TEMP%\fg-platform-sec\data`，`next dev -p 3198 -H 127.0.0.1`；`node sec-test.mjs` → **60 PASS / 0 FAIL，exit 0**。数据目录/仓库 `.data` 均未被测试污染；跑完 3198 已释放。
- **覆盖**（`sec-test.mjs` 的 8 个 section）：
  - 0 基线：health 200、works 36 条、未知 slug 404。
  - 1 Content-Type：`like` text/plain → 415 `UNSUPPORTED_MEDIA_TYPE`；submissions 的 text/plain、x-www-form-urlencoded、无 Content-Type → 415；download 显式 text/plain → 415；download 缺省 Content-Type → 200 且计数 +1；传输层 415 不占投稿配额。
  - 2 Origin：evil Origin 的 like / submissions / download → 403 `FORBIDDEN` 且不改点赞、不落投稿、不建桶；`Origin: null` → 403；同源 Origin 的 like → 200 并生效、取消恢复；`X-Forwarded-Host` 与 Origin 不一致 → 403，可信代理 XFH/XFP 与 Origin 一致 → 201；非法 `X-Forwarded-Proto` → 403。
  - 3 X-Forwarded-For：左侧轮换 + 右端固定 → 第 6 次仍 429；桶文件 5 个升序时间戳、不含明文 IP；`IPv4:port` 归一（203.0.113.79）、IPv6（2001:db8::1）、非法 XFF 回退 `x-real-ip`（203.0.113.78）、右侧空白归一（203.0.113.80）。
  - 4 限流桶：>256 个 IP 后桶数封顶 **256**（过期 / 最旧淘汰）。
  - 5 like 限速：前 90 次 200、第 91 次 429 + `Retry-After` + 专属文案「操作太频繁，请稍后再试」，第 91 次未生效；换 IP 同一访客 → 200。
  - 6 download 限速：前 60 次 200、第 61 次 429 + `Retry-After`、未计数；换 IP → 200。
  - 7 chunked 洪泛：48MB 无 Content-Length 投稿 → 413 `PAYLOAD_TOO_LARGE`，**服务端在客户端写完前就拒绝（written 232.0KiB / 53ms）**，不落投稿、按原口径占 1 次限流配额；正常大小 chunked JSON → 201（流式兼容）；`Content-Length > 16KiB` → 413 快速路径，不落投稿、占 1 次配额。
  - 8 数据形态 / 隐私：数据目录 = `likes.json` + `downloads.json` + `submissions.json` + `rate-limit/`（无旧 `rate-limit.json`）；submissions 累计正确（无洪水 / evil Origin 落盘）、落盘无 IP 字段；like 计数回基线。
- **过程记录**：前两轮失败均为测试脚本自身断言问题（① 误把 400 校验失败当成「不计配额」——实现口径一直是「每次非蜜罐尝试都占 1 次」，与原契约一致未改；② 大 Content-Length 基线计数写法），修测试后通过；第三轮曾出现 500 是隔离副本自己的 `.next` 被多次起停损坏（非产品缺陷），删副本 `.next` 重启后 **60/60**。全程原仓库文件未被测试触碰。

## 6. 已知限制与风险（交接 / 上线前注意）

1. **单进程本地文件存储（未变）**：无跨进程锁；若同一数据目录同时跑多个 Node 实例 / 多副本，`read-modify-write` 会互相覆盖（丢赞、丢下载计数；限流桶与剪枝也有竞态）。当前定位是单实例本地演示；正式上线应换数据库（或对象存储 + 事务 / 原子自增）。同步 FS 写入低流量下很快（实测 API 延迟大多 < 40 ms），高并发写不是强项。
2. **部署形态（硬约束，安全评审后明确）**：旧 `vercel.json` 已删除——它是 v1 的 `generate-manifest` 构建 + 全局 `X-Frame-Options: DENY`（与 `next.config.js` 的 SAMEORIGIN 冲突），且 Vercel Serverless 无本地持久盘、实例间不共享内存限流，与本数据层不兼容。当前只验证了本地 dev 与 `next start` 单实例（QA production 模式 23/23）；**不可部署为无状态多副本 / Serverless**。自托管上线须：单一常驻 Node（`npm run build` 后 `next start`，或单副本容器）+ 持久卷挂 `FUGUANG_DATA_DIR`；HTTPS 由反代终止；反代正确传 `Host`/`X-Forwarded-Host`/`X-Forwarded-Proto`、**清洗或覆盖** `X-Forwarded-For` 并屏蔽客户端自带值、源站端口不直接暴露公网、在反代 / WAF 层加限速。
3. **访客身份不是鉴权**：`fg_vid` 是客户端可伪造 / 可清除的 UUID；清 cookie 即换新访客（原喜欢仍计入总数但本机失去「已赞」状态）；伪造 cookie 可重复刷赞（同 UUID 内无重复计数，但可造很多 UUID）。like / download 现有**进程内**同 IP 限速（90 / 60 次每分钟），只抬高低成本脚本门槛：**重启清零、多实例不共享**，换 IP（或反代未清洗时伪造可信 XFF）仍可刷量。likes / downloads 是展示用计数，不是防刷审计数据。
4. **XFF 信任边界**：`clientIp()` 现在只信 `X-Forwarded-For` **最右一跳**（规范化后），其次 `X-Real-IP` → `NextRequest.ip` → `'local'`。安全前提是**反代已清洗 / 覆盖 XFF**。Next.js 14 对请求自带的 XFF 原样保留（不追加 socket 地址），所以若源站可被公网直连，客户端仍可自带 XFF 伪造右跳——必须网络层只允许可信反代访问。`X-Real-IP` 也默认信任，同样需反代覆盖。取不到 IP 时所有请求落 `local` 共享限额。投稿键为 `sha256("fuguang-submission:" + ip)` 前 32 hex。
5. **`Secure` cookie**：默认不带（本地 http 需求）；HTTPS 部署务必设 `FUGUANG_COOKIE_SECURE=1`（或由部署层统一加 Secure）。当前 cookie 名不带 `__Host-` 前缀。
6. **CSRF / 跨站写（已加闸，仍有边界）**：所有 POST 现有 Origin 同源校验（403）+ JSON Content-Type 闸（415）+ `SameSite=Lax`；`Origin: null` 已拒。但**无 Origin 的请求仍放行**（curl / 脚本本来就能直接构造请求，这不是鉴权），未实现 CSRF token。Origin 校验依赖 `Host` / `X-Forwarded-Host` / `X-Forwarded-Proto` 正确：反代必须传对并禁止直连源站，否则同源判断可被影响。公网建议再加 token / WAF 规则。
7. **数据损坏与备份**：store 文件被手工改坏（非法 JSON）→ 对应接口 500 通用错误，需修复或 `node scripts/reset-local-data.mjs` 重置；没有自动备份 / 迁移。限流桶单桶损坏按空桶处理（只影响该 IP 的窗口，不抛 500）；`rate-limit/` 是限流缓存，删掉等价于重置窗口。`submissions.json` 是唯一投稿副本，请按隐私要求保管（本地文件、已 gitignore；新建文件 0600，目录权限遵循系统默认）。
8. **桶上限与内存键上限**：投稿限流桶 ≤256；活跃 IP 超过 256/分钟时按 mtime 淘汰最旧的活跃桶（恶意轮换大量 IP 可能把正常用户的活跃桶挤掉，但该用户仍受新一轮限制；要抗分布式刷量需网关 / WAF）。like / download 内存限速最多跟踪 2048 个键（LRU 淘汰）、重启清零、多实例各算各的；被 429 拒绝的请求不记账。
9. **契约细节的既定选择**（前端已按此实现，如需改请走契约变更）：未知 query 参数忽略；重复同名参数 400；枚举空串视为未提供；`limit` 最大 48；`q` 以码点计 60；`counts` 含全部 36 slug；`hasMore` 以 `(page-1)*limit + items.length < total` 计算；下载接口不返回二进制；`/api/me` 新访客才下发 cookie。
   - **安全加固新增的契约点**（只加码、未改字段名 / 成功语义）：错误码新增 `FORBIDDEN`(403)、`UNSUPPORTED_MEDIA_TYPE`(415)；like / submissions 必须 `Content-Type: application/json`，download 缺省允许、显式非 JSON → 415；带 `Origin` 且非同源 → 403；like 同 IP 90 次/60 秒、download 60 次/60 秒（超限 429 `RATE_LIMITED` + `Retry-After`，文案「操作太频繁，请稍后再试」；投稿仍是 5 次/60 秒、文案「投稿太频繁，请稍后再试」）；like/download 限速在查 slug 之前（404 / 400 尝试也占配额）；403 / 415 / 429 不读 body（前两者）、不落盘、不改计数。前端现有调用（带 `application/json` 的 like、无 body 的 download、同源提交）不受影响。
10. **非 API 路径**：`/api/` 下未匹配路由、非 API 页面不存在时由 Next 自己返回 404（可能为 HTML），不属本契约范围。

## 7. 环境变量与常用命令

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `FUGUANG_DATA_DIR` | `<cwd>/.data/fuguang`（服务）；reset 脚本默认 `<repo>/.data/fuguang` | store 根目录；相对路径按进程 cwd 解析；服务与 reset 脚本都优先读它 |
| `FUGUANG_COOKIE_SECURE` | 未设置（=不带 Secure） | 设为 `1` 时 `fg_vid` 带 `Secure`；仅 HTTPS 部署使用 |

```powershell
# 仓库根：D:\BZTEST-网站项目\site
npx tsc --noEmit
npm run build
npx next dev -p 3198 -H 127.0.0.1           # 本地联调（默认数据目录 .data\fuguang）
node scripts/reset-local-data.mjs           # 清空 store 数据（3 JSON + .tmp + rate-limit/ 桶；不动其它文件）；数据目录由 FUGUANG_DATA_DIR 或默认 <repo>/.data/fuguang 决定
$env:FUGUANG_DATA_DIR='D:\tmp\fg-data'; node scripts/reset-local-data.mjs  # 指定数据目录
```

**部署清单（自托管单实例；本仓库未部署、未 push）**

- 只起**一个**常驻 Node 进程：`npm run build` → `npx next start -p 3100 -H 127.0.0.1`（或等价容器单副本）；`FUGUANG_DATA_DIR` 指向**持久卷**（不要放临时层）；单副本，不可 Serverless / 多副本。
- 前置 HTTPS 反向代理：终止 TLS；传 `Host` / `X-Forwarded-Host` / `X-Forwarded-Proto`；**清洗并覆盖** `X-Forwarded-For`（最右为客户端真实 IP，丢弃客户端自带值）；在反代 / WAF 层做每 IP 限速（应用层限速只是兜底）；源站 Node 端口只对反代开放，禁止公网直连。
- 设 `FUGUANG_COOKIE_SECURE=1`；保留 `next.config.js` 的安全响应头（旧 `vercel.json` 已删除）。
- 控制 `FUGUANG_DATA_DIR` 权限（投稿含 PII）：`submissions.json` 与桶文件为 0600；建议目录只让服务账号可读，并备份 `submissions.json`。`rate-limit/` 可随时清空（等价重置限流窗口）。
- 需要多副本 / 高可用 / 抗分布式刷量时：先替换文件 store 与进程内限流（数据库 / Redis / 网关），当前实现不具备这些能力。

- 交接状态（定稿）：平台侧 7 个 API + store + 校验 + reset 脚本 + 安全加固 + 本报告已完成并自测通过（`tsc` 0；自写冒烟 32/32；QA API 套件 dev / production 各 23/23；加固后 QA 在 build `KnIpC3cZaPjt3BDdVYcsX` 上 23/23 + probe、隔离副本安全回归 60/60；reset 自测通过）。平台源码已冻结、不再改动；3198 已释放、无我启动的后台进程。**QA 最终全量验收已通过：build `aiap1VkmSIjX9U6VmR6Un`，76/76 PASS（API 23/23；`docs/v2-implementation/qa-report.md`、`tests/artifacts/qa-results.json`）**。上线阻断项与部署前提见 §6 与 `docs/v2-implementation/review-security.md` §14 —— **本地验收通过，不代表可直接公网上线**。
