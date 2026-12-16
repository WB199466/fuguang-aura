# 浮光宇宙 v2 · 独立安全与代码审查报告

| 项目 | 内容 |
|---|---|
| 审查角色 | security-reviewer（独立审查，不是实现者；只写本文件） |
| 审查日期 | 2026-12-16（Asia/Shanghai） |
| 仓库 / 分支 | `D:\BZTEST-网站项目\site`，`redesign/v2`，全部改动 **local only**（未 push / 未 deploy） |
| 审查快照 | `git diff main...HEAD` 为空（HEAD 与 main 同 commit `d7eb7b0`）；实际变更是 working tree：12 个 tracked 文件修改 + 179 个 untracked 文件（`app/api/**`、`lib/fuguang/**`、`components/fuguang/**`、`tests/**`、`docs/**` 等）。静态审查按 12:38–12:50 的 working tree 快照。 |
| 动态证据 | ① **3100**：Lead 在 12:36 构建的生产实例，只读探测 + 只读恶意请求（未写其 `.data`）。② **3197**：我自启的隔离实例（`FUGUANG_DATA_DIR=%TEMP%\fg-sec-review-data`、独立端口、独立数据目录），所有写测试都在这里做；测完已停、临时数据已删。③ **3219**：explore-engineer 的修复后新构建，仅用于复核 M-01 修复（12:48）。 |
| 未触碰 | 未 build / 未 dev（不碰默认 `.next`）、未改应用/测试/配置/他人报告、未动 4188 旧 demo、未访问线上 fuguang.art、未尝试 RCE 利用 |
| 产出 | 仅本文件 `docs/v2-implementation/review-security.md` |

> **2026-12-16 13:05 复核更新**：H-01 / H-02 / M-02 / M-03 已由 platform-engineer 修复并在 3100 最终构建 `aiap1VkmSIjX9U6VmR6Un` 上复测；下文 §14 为最新结论。**本地验收：通过（可交付本地验收）**；**C-01（Next 14.2.35 Windows 未授权 RCE）仍为上线阻断**，Next 未升级（仍 14.2.35）。§0–§13 是 12:50 初版快照，保留作历史证据。

## 0. 结论摘要（给 Lead / 验收）

**Verdict（12:50 初版）：可交付本地验收（有保留）。上线：阻断（C-01）；H-01 / H-02 等上线前必须处理。**

- **本地验收**：在“只监听本机 / 可信内网、不公网暴露、不隧道映射”的定位下，**可交付**。本地验收范围内没有未关闭的阻断级缺陷；唯一的本地应修项 M-01（`/wallpaper/<原型键>` → 500）已由 explore-engineer 修复（`lib/fuguang/data.ts:39-43`），已在 3219 新构建复核为 404。**注意：3100 仍是修复前的旧构建，`/wallpaper/constructor` 等仍会 500（12:48 复测）；验收/演示必须切到包含修复的新构建后再复验这一条。**
- **上线阻断**：
  - **C-01 [Critical，P0 上线阻断]** `next@14.2.35` 在 **Windows** 主机上存在未授权 RCE（GHSA-p293-qw3h-jr36 / CVE-2026-75604，CVSS 9.0）。本仓为 App Router + Windows 文件系统 + `next start`，**直接适用**；无官方 workaround，需升级 Next。Lead 决定：本地验收通过后做上线阶段专项升级，本次不临时改。目标 ≥ 15.5.24（15.x）或 ≥ 16.3.3（16.x）；`npm audit` 建议 `next@16.5.2`。
  - **H-01 [High，P1 上线前必须]** `X-Forwarded-For` 最左跳可伪造 → 投稿限流完全绕过；且 `rate-limit.json` 桶数无上限、每请求整表读+剪枝+原子重写 → 可被单线程匿名请求做成 O(n²) 写放大与磁盘/CPU 消耗。
  - **H-02 [High，P1 上线前必须]** `readJsonBody` 先 `await request.text()` 全量入内存、后判 4KiB/16KiB 上限；`Transfer-Encoding: chunked`（无/伪造 Content-Length）可绕过。实测一个 48MB chunked 请求让 3197 进程 WorkingSet +47.5MB 才返回 413。
- **上线前还须处理（P1）**：M-02（like / download / submit 无 Origin 校验、无限速、接受 text/plain；`fg_vid` 可伪造；匿名可刷计数）、M-03（`FUGUANG_COOKIE_SECURE` 未写入 `.env.example`，HTTPS 上线容易漏 → cookie 无 Secure）、以及确保部署构建包含 M-01 修复。
- **本地演示可接受 / 上线前按 P2 加固**：L-01 CSP/HSTS 缺失；L-02 legacy `vercel.json` 与 `next.config.js` 头冲突、文件存储与 serverless 不兼容；L-03 投稿 PII 明文落盘且 `0o600` 在 Windows 无效；A-01 单进程 read-modify-write 无锁并发丢更新（platform-report 已披露）。详见第 6、7 节。
- **亮点（已验证）**：XSS 面极窄——v2 全仓无 `dangerouslySetInnerHTML` / `innerHTML` / `eval` / 第三方脚本，`/explore` 6 类 payload 全部转义、5000 字 `q` 被截断且无 raw script；查询参数白名单/重复参数/长度/类型校验完整（`q` 60 码点按 Unicode 计数、emoji 正确）；路径遍历、`.env/.data/.git/docs` 静态暴露、Host 头开放跳转均未命中；错误响应不泄露堆栈/路径；cookie 属性与 Vary 正确；种子数据不可经 API 修改、点赞增量合并正确；写入用 temp+fsync+rename 原子替换。

---

## 1. 范围与方法

**必读材料**（均已读）：`docs/v2-implementation/IMPLEMENTATION-BRIEF.md`、`docs/v2-implementation/platform-report.md`、`app/api/**`（6 个 route + `_lib/http.ts`、`_lib/visitor.ts`、以及引用到的 store/validation）、`lib/fuguang/store.ts`、`lib/fuguang/validation.ts`、`lib/fuguang/data.ts`、`lib/fuguang/client/**`（api / filter / ui 等）、`lib/fuguang/gate-diagnostics.ts` 与 gate 引擎相关文件、`app/explore/**`、`app/wallpaper/[id]/page.tsx`、`components/fuguang/**`（explore / gate）、`app/layout.tsx`、`next.config.js`、`package.json` / `package-lock.json`、`vercel.json`、`.env.example`、`.gitignore`、`scripts/reset-local-data.mjs`、`tests/**` 覆盖清单。

**方法**：
1. 静态：逐文件读源码 + 全仓 grep 危险 sink（`dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|document.write|eval\(|new Function|javascript:|window.open|document.cookie|target="_blank"|next/script|<script|"use server"`）；检查 next.config、环境变量、git 跟踪、`.gitignore`、legacy 残留；读 `tests/**` 了解 QA 覆盖与缺口。
2. 动态只读（3100）：路由/方法/错误契约、查询校验、XSS 回显、路径遍历/编码、Host 头跳转、静态敏感文件、响应头、Set-Cookie、CORS/OPTIONS。
3. 动态写测试（3197 隔离实例 + 全新临时 `FUGUANG_DATA_DIR`）：cookie 签发/复用、like 幂等/伪造 cookie、download、submission 落盘、原型污染 payload、蜜罐、XFF 限流、chunked/超大 body 与内存观察、`V8 heap` 之外进程 WorkingSet。测完删除临时数据目录并停止 3197（3100、4188 保持不动）。
4. 依赖：`npm audit --omit=dev --json` + OSV 公告详情（`api.osv.dev/v1/vulns/<id>`）；检查 `/_next/image` 是否可达、`unoptimized`、`next/image` 使用、`"use server"` 等攻击面开关。

**证据边界**：未做 RCE 利用、未做并发/压测、未审 OS/反代/ACL；动态结果只代表 3100（旧构建）与 3197/3219（当时构建）；`npm audit` 是 2026-12-16 的时点数据。评审不是渗透测试，不等同“无其他漏洞”的保证。

---

## 2. 发现总览

| ID | 级别 | 优先级 | 一句话 | 状态 |
|---|---|---|---|---|
| C-01 | Critical | **P0 上线阻断** | Next 14.2.35 on Windows 未授权 RCE（依赖） | OPEN；上线阶段专项升级（Lead 已定） |
| H-01 | High | **P1 上线前必须** | 可伪造 XFF 最左跳 → 投稿限流失效 + 限流表无界增长/整表重写 | OPEN；已通知 platform-engineer + lead |
| H-02 | High | **P1 上线前必须** | chunked / 无 Content-Length 全量缓冲后才判 4KiB/16KiB 上限 → 内存 DoS | OPEN；已通知 platform-engineer + lead |
| M-01 | Medium | P1 本地应修 | `/wallpaper/<constructor 等原型键>` → 500（`getWork` 原型链索引） | **FIXED**（working tree，3219 复核 404；3100 旧构建仍 500 待替换） |
| M-02 | Medium | **P1 上线前必须**（本地可接受） | like/download/submit 无 Origin 校验、无限速、接受 text/plain；`fg_vid` 可伪造 | OPEN；platform-report 已披露部分，本次复核并补充 |
| M-03 | Medium | **P1 上线前必须** | `FUGUANG_COOKIE_SECURE` 未在 `.env.example` 文档化 → HTTPS 漏配则 cookie 无 Secure | OPEN；已通知 platform-engineer |
| L-01 | Low | P2 上线前加固 | 无 CSP / HSTS / COOP / CORP（XFO 为 SAMEORIGIN） | OPEN |
| L-02 | Low | P2 上线前清理/决策 | legacy `vercel.json` 的 `X-Frame-Options: DENY` 与 next.config 的 SAMEORIGIN 冲突；文件存储不适合 serverless | OPEN |
| L-03 | Low | P2 上线前 | 投稿 PII 明文落盘、无保留期；`0o600` 在 Windows 无效 | OPEN（本地可接受） |
| L-04 | Low | P3 纵深防御 | `triggerAnchorDownload` 直接 `anchor.href = url`，无 scheme 白名单 | OPEN（当前无注入源） |
| L-05 | Low / Info | P3 | `window.__fuguangGate` 暴露 live `state`/`items` 引用（QA 诊断） | 接受（本地）；上线可关 |
| L-06 | Info | P3 | OPTIONS 自动 Allow 列全部方法；未知 `/api/*` 返回 HTML 404 | 仅记录，非缺陷 |

> 未发现 Critical/High 级的 XSS、SSRF、开放跳转、原型污染、路径遍历、错误栈泄露、种子数据篡改。C-01 是依赖/平台级 Critical，不是本站业务代码逻辑缺陷。

---

## 3. Critical

### C-01 [Critical / P0 上线阻断] Next.js 14.2.35 在 Windows 主机上的未授权 RCE

- **位置 / 版本**
  - `package.json:14` `"next": "^14.2.0"`；`package-lock.json` 锁到 **14.2.35**（`node_modules/next/package.json` 实测同）；React 18.3.1。
  - 运行方式：`package.json:8` `next start -p 3100`；部署路径 `D:\BZTEST-网站项目\site`（Windows 文件系统）。
  - App Router（`app/` 目录）；未启用 Cache Components；无 middleware、无 rewrites、无 Server Actions、未用 `next/image`。
- **公告**
  - **GHSA-p293-qw3h-jr36 / CVE-2026-75604** — “Next.js: Unauthenticated Remote Code Execution on windows-hosted servers”，CVSS 3.1 **9.0**（AV:N/AC:H/PR:N/UI:N/S:C/C:H/I:H/A:H），发布 2026-09-08。
  - OSV 详情要点：影响使用 Pages 或 App Router 且未启用 Cache Component 的应用；**攻击前提是服务器运行在 Windows 文件系统**；无已知 workaround，官方要求 Windows 托管立即升级；受影响 `>=13.4.0 <15.5.24` 与 `>=16.0.0 <16.3.3`；修复版本 **15.5.24 / 16.3.3**。
  - 另两条 critical（同一 Next 版本）：**GHSA-2xp9-vwfh-vxw4**（AVIF image optimizer RCE，`>=10.0.0 <15.5.24`）与 **GHSA-2464-fhr4-w9xw**（SVG image optimizer RCE，`>=10.0.0 <=15.5.27`）。
- **审计证据（2026-12-16，`npm audit --omit=dev --json`）**
  - 汇总：`{"info":0,"low":0,"moderate":1,"high":4,"critical":1,"total":6}`。
  - `next` 节点聚合 **26 条公告：critical 3 / high 9 / moderate 12 / low 2**；fixAvailable → **`next@16.5.2`**（semver-major）。
  - 其他包：`next` 内嵌 `postcss`（high）、`sharp@0.33.5`（high，修 `>=0.35.6`）、`nanoid`（high，fix available）、`source-map-js`（high，fix available）、`semver`（moderate，fix available）。
  - 其他相关 Next 公告（高危/中危，均为 14.2.35 命中）：GHSA-q4gf-8mx6-v5v3（App Router Server Components DoS，<15.5.15）、GHSA-h25m-26qc-wcjf（RSC 反序列化 DoS，<15.0.8）、GHSA-8h8q-6873-q5fj（<15.5.16）等；多数依赖 Server Actions / image optimizer / rewrites / middleware / i18n / `next/script` 等本仓未用的特性，**未做逐条可达性验证**，升级统一消除。
- **适用性判断（关键）**
  - **直接命中**：Windows 文件系统 + App Router + `next start`，满足 Windows RCE 的条件；本机既是构建机也是预览/运行机（`D:\...`）。
  - **当前不可达（已实测）**：两条 image optimizer RCE 依赖 `/_next/image`。3100 实测 `/_next/image?url=...` 4 个变体（本地图片、`http://127.0.0.1:3100/api/health`、`https://example.com/`、`w=9999`）**全部 404 text/html**；`next.config.js:18` `unoptimized: true`，全仓未使用 `next/image`。**如果将来启用图片优化，这两条会立刻变成直接可达，必须与升级绑定。**
  - 其余 App Router 公告（RSC/路由 DoS 等）不依赖 image optimizer，存在理论风险；未做 PoC。
- **影响**：若 3100 所在 Windows 主机对不受信网络可达（公网、隧道、端口映射、共享内网），未授权攻击者可远程执行代码 → 完全失陷：读取 `.data/fuguang/submissions.json`（含投稿人邮箱/称呼/备注）、篡改静态产物、横向移动。**本地验收若只经 `127.0.0.1` 访问，风险限于本机；不得把当前 14.2.35 构建暴露到公网或不可信网络。**
- **修复建议（上线前专项，Lead 已定：本地验收通过后再做，本次未临时升）**
  1. 目标：`next >= 15.5.24`（15.x 最新补丁）或 `>= 16.3.3`（16.x）；`npm audit` 当时建议 `16.5.2`，以执行升级当日 `npm audit` 结果为准。
  2. 同步 `react` / `react-dom`（Next 15/16 通常要求 React 19；按所选 major 的 peerDependencies 对齐）、Node engines、`sharp >= 0.35.6`；清 lockfile 重装；`npm audit --omit=dev` 复验 critical/high 清零或记录残余。
  3. **Next 15+ 的 breaking change 必须一起处理**：`params` / `searchParams` 变为异步（Next 15 可过渡、Next 16 必须 `await`）。本仓 `app/wallpaper/[id]/page.tsx:53` 的 `generateMetadata`、`:77-79` 的页面组件、`app/explore/page.tsx` 的 `searchParams`、以及 `app/api/works/[slug]/**` 等动态 route 的 `context.params` 需要 `await params` 改造并回归；`cookies()` / `headers()` 同步 API 也需按新版本调整。
  4. 升级后按第 8 节《Next 升级复验清单》逐项复验，并跑 QA API-01..23 + 页面 E2E；不要只以 `npm audit` 清零为通过标准。
  5. 备选：若改为 Linux 托管，Windows RCE 不适用，但其余 Next 公告仍需修补，不能因此不升级。
  6. **不要尝试利用该 RCE 验证**；不要为此临时起公网隧道/端口映射。
- **状态**：OPEN（上线阻断）。已通知 platform-engineer + lead（2026-12-16 中期）；Lead 回复：升级等本地验收通过后上线阶段专项，记录目标版本与复验项。

---

## 4. High

### H-01 [High / P1 上线前必须] 可伪造的 X-Forwarded-For 最左跳 → 投稿限流失效 + `rate-limit.json` 无界增长/整表重写

- **位置**
  - `app/api/_lib/visitor.ts:61-74`：`clientIp(request)` 取 `x-forwarded-for` **最左**一个非空 `trim().slice(0,64)` 即返回；其次 `x-real-ip`、`request.ip`、`'local'`。注释自承“需要反向代理覆盖 XFF”。
  - `app/api/submissions/route.ts:35` `const ip = clientIp(request)`；`:38-43` 非法 JSON 也调用 `consumeSubmissionAttempt(ip)`（`http.ts` 校验失败计入配额，属于防刷设计，但放大了下面的问题）；`:46-48` 蜜罐不计；`:50-51` 真实校验通过前再扣一次。
  - `lib/fuguang/store.ts:541-543` `rateLimitKey = sha256('fuguang-submission:' + ip).slice(0, 32)`（确定性、无盐）；`:553-580` `consumeSubmissionAttempt`：**每次请求**遍历全部桶剪枝（`:557-566`）、对当前 IP 桶 append 后 **`writeJsonAtomic(RATE_LIMIT_FILE, 全部 attempts)`（`:579`）**；`:514-535` `normaliseRateLimit` 对桶（key）数量**没有上限**（只校验 key 为 32 位 hex、每桶最多 5 个时间戳）。
  - `lib/fuguang/store.ts:34-45`：`SUBMISSION_LIMIT = 5`、`SUBMISSION_WINDOW_MS = 60_000`。
- **复现（3197 隔离实例，临时数据目录）**
  ```powershell
  # 同一 XFF：第 6 次开始 429
  1..7 | % { curl.exe -s -o NUL -w "%{http_code} " -X POST http://127.0.0.1:3197/api/submissions `
      -H "Content-Type: application/json" -H "X-Forwarded-For: 203.0.113.77" --data "x" }
  # → 400 400 400 400 400 429 429（429 带 retry-after: 60）
  # 每次换一个 XFF：全部 400，从不 429
  1..30 | % { curl.exe -s -o NUL -w "%{http_code} " -X POST http://127.0.0.1:3197/api/submissions `
      -H "Content-Type: application/json" -H "X-Forwarded-For: 198.51.100.$_" --data "x" }
  # → 30 个 400
  ```
  实测：30 个唯一 XFF 非法请求 → **全部 400**，耗时 **324ms**，`rate-limit.json` 桶数 **2 → 32**，文件 **261B → 2331B**。再发 `X-Forwarded-For: 198.51.100.200, 203.0.113.77` → 按最左 `198.51.100.200` 新建桶（桶 33 / 2400B），真实后跳的既有桶未被命中。→ **限流键完全由客户端控制**。
- **影响**
  1. 仅需伪造 `X-Forwarded-For` 即可无限绕过投稿限流（5 次/60 秒/IP）；配合每请求 ≤16KiB 的合法投稿，可批量灌入 `submissions.json`，并叠加整文件重写造成磁盘写放大。
  2. 每个请求换一个 XFF 值 → 新桶；每请求都要 **O(全表) 读 + 剪枝 + 全表 JSON 序列化 + 原子写**（同步 I/O）。60 秒窗口内桶数不封顶 → 单请求写 O(n)，总写量 O(n²)；大量桶还会拖慢事件循环（其他请求连带延迟）。320 个不同 XFF/分钟就能产生 ~320 次全表重写；若持续攻击，`rate-limit.json` 体积和每请求写入量线性增长，且 `writeJsonAtomic` 是同步 API（`readFileSync`/`writeFileSync`/`fsyncSync`）。
  3. 若部署在反向代理后由代理“追加”而非“覆盖” XFF，最左跳恰恰是客户端可控值，等于没有限流。
- **修复建议（上线前必须）**
  - 不要信任客户端可设的最左 XFF：仅当请求来自可信反代时取**固定一跳**（如代理自己写入的 `x-real-ip` 或 XFF 最右一跳），并让反代**覆盖** `X-Forwarded-For`/`X-Real-IP`；对直连客户端用 socket 地址，不要把 XFF 当头等依据。可在 Next 前用反向代理统一限速（`limit_req` 等）作为外层护栏。
  - 给限流表设 **key 上限**（如 4096），达到上限时按最旧/最久未活动淘汰，或对未知 key 直接拒绝并告警；剪枝改为定时（如每 30s 一次）或每 N 次请求一次，移出每请求热路径；窗口结束后整桶删除。
  - 若预算允许，限流状态放内存 + 定期落盘，或使用带 TTL 的存储；`writeJsonAtomic` 频率随请求线性增长本身应消除。
  - 反代层同时限制请求体大小（辅助 H-02）与单 IP 速率。
- **状态**：OPEN；已发 platform-engineer + lead。

### H-02 [High / P1 上线前必须] 请求体上限只在读完整个 body 后判断：chunked / 无 Content-Length 可绕过 4KiB/16KiB 限制 → 内存 DoS

- **位置**：`app/api/_lib/http.ts:102-104`（`LIKE_BODY_MAX_BYTES = 4 * 1024`、`SUBMISSION_BODY_MAX_BYTES = 16 * 1024`）；`http.ts:111-132` `readJsonBody`：`:112-119` 仅当 `content-length` 是有限数字且大于上限才立刻 413；`:122` `text = await request.text()` **先把完整 body 读进内存**；`:130` 才 `Buffer.byteLength(text,'utf8') > maxBytes` 返回 413。调用方：`like/route.ts:34`、`submissions/route.ts:36`。
- **复现（3197 隔离实例）**
  - 对照组：`Content-Length: 17002` 的 17KB 投稿 → 立即 413 `PAYLOAD_TOO_LARGE`；`Content-Length: 5000` 的 like → 413。
  - chunked（无 Content-Length，Node `http.request` 不设 CL 即自动 chunked）：2.8KB body 中途 pause 900ms → 首字节响应在流结束后才到（总 917ms）→ 服务端确实是**读完整个 body** 才处理；20KB chunked 投稿 → 413；12KB chunked like → 413。
  - **48MB chunked POST `/api/submissions`**（body 为空格）：返回 413，总耗时 399ms；3197 进程 WorkingSet **95.7MB → 143.2MB（+47.5MB）**；响应仅在整包读完后发出。
  - 复现脚本（约）：
    ```js
    const http = require('http');
    const body = Buffer.alloc(48 * 1024 * 1024, 0x20); // 无 Content-Length → chunked
    const req = http.request({ host: '127.0.0.1', port: 3197, path: '/api/submissions', method: 'POST',
      headers: { 'content-type': 'application/json' } }, res => {
        let s = ''; res.on('data', d => s += d); res.on('end', () => console.log(res.statusCode, s.slice(0, 80)));
      });
    req.write(body); req.end();
    ```
- **影响**：4KiB/16KiB 上限只挡“诚实声明 Content-Length”的客户端。匿名请求方用 chunked 或 HTTP/2 发送任意大 body，Node 先整包进内存（`request.text()` 还会展开为字符串，实际峰值约 2× 字节数）；并发几个大请求即可把进程推到 OOM / 整站不可用。无需 cookie、无需通过校验、无需伪造 IP。
- **修复建议（上线前必须）**
  - 改为流式读取：`for await (const chunk of request.body)` 或 `getReader()`，累计 `chunk.byteLength`，**超过 `maxBytes` 立即 `cancel()` + 返回 413**，绝不调用 `request.text()`/`arrayBuffer()` 读全量；对 `content-length` 声明值保留快速拒绝；声明值与实际不符（声明小、实发大）仍由流式上限兜住。
  - 反向代理层加 `client_max_body_size 64k`（或等价）作为第二道护栏；如可，给 413 加 `Connection: close`。
  - 回归测试用 chunked 48MB / 10MB 验证：响应应在读取 ≤ maxBytes+1 时立即返回，进程内存不随 body 线性增长。
- **状态**：OPEN；已发 platform-engineer + lead。

---

## 5. Medium

### M-01 [Medium / P1 本地应修 — 已修复并复核] `/wallpaper/<原型键>` 返回 500

- **位置（修复前）**：`lib/fuguang/data.ts:29` `workMap = Object.fromEntries(works.map(w => [w.slug, w])) as Record<string, Work>`（普通对象）；`:39-41` `getWork(slug) { return workMap[slug] }`；`app/wallpaper/[id]/page.tsx:54-58` `generateMetadata` 用 `getWork(params.id)` + `categoryMap[work.category]`；`:77-79` 页面用 `getWork(params.id)`；`:84` `resSize(work.res)`；`:30-34` `resSize` 对 `res.match(...)`。当 `slug` 为 `constructor`/`__proto__`/`toString`/`valueOf`/`hasOwnProperty` 时 `workMap[slug]` 返回原型链上的函数/对象（truthy）→ `work` 非空 → `work.category` undefined / `work.res` undefined → `resSize(undefined)` 抛 `TypeError` → 未捕获 500。
- **复现（3100 旧构建，12:38–12:48 均复现）**
  ```
  GET /wallpaper/constructor      → 500  (body 4813B；不含堆栈，仅 digest)
  GET /wallpaper/__proto__        → 500
  GET /wallpaper/toString         → 500
  GET /wallpaper/valueOf          → 500
  GET /wallpaper/hasOwnProperty   → 500
  GET /wallpaper/CONSTRUCTOR      → 404
  GET /wallpaper/xinghuan-zhihai  → 200
  GET /api/works/__proto__ 等      → 404 JSON（API 走 findWork，未中招）
  ```
  500 响应体没有 `TypeError` / `Cannot read` / `resSize` / `workMap` / 文件路径 / stack 泄露；只有 `"digest":"..."` 的通用错误页（`http.ts:87-96` 的 guard 未覆盖页面渲染，这里由 Next 自己的错误边界兜底；无论如何无泄露）。
- **影响**：匿名 GET 即可稳定触发未捕获异常与 500 页面，产生服务端错误日志噪音、监控误报、爬虫/探针命中 500；不是数据泄露，也不会让进程崩溃/持久 DoS。属原型链索引导致类型混淆；同类的 `getCategory`/`getDevice`（`data.ts:31-37`）也直接索引普通对象，但当前**没有调用方**用请求输入调用它们。
- **修复（explore-engineer，2026-12-16 12:47）**：`lib/fuguang/data.ts:39-43` 已改为
  `return Object.prototype.hasOwnProperty.call(workMap, slug) ? workMap[slug] : undefined`
- **复核（12:48，3219 新构建）**：`/wallpaper/constructor`、`/wallpaper/__proto__`、`/wallpaper/toString`、`/wallpaper/valueOf`、`/wallpaper/hasOwnProperty`、`/wallpaper/does-not-exist` **全部 404**；`/wallpaper/xinghuan-zhihai` 200 且 title 正常；`/explore` 与 API 回归正常。
- **其它入口排查（已做，无第二处）**：`/api/works?category|color|style|device|sort=<constructor|__proto__|toString|valueOf>` **全部 400 INVALID_QUERY**（`validation.ts` 白名单）；`/explore?category|style|color|device|sort=constructor` 200 正常（客户端 `lib/fuguang/client/filter.ts:109-112` 用 `Set.has` 归一，未知值变 `all`；HTML 中的 “constructor” 只是 URL 回显，无报错）；`categoryMap/colorMap/styleMap/deviceMap` 的所有查表都用 seed 的 `work.category` / `work.colors` / `work.styles` / `work.device` 索引（静态可信数据，见 `filter.ts:173-194`、`Library.tsx:318,344`、`Ranking.tsx:75-76`、`WorkDialog.tsx:169-170`、`wallpaper/[id]/page.tsx:58,81-87`、`store.ts:413-415`）；`getWork` 仅 `page.tsx` 与 `WorkDialog.tsx:67` 调用（`openSlug` 来自点击 state，不走 URL）。
- **状态**：**FIXED（working tree，3219 验证通过）**。**3100 是旧构建，`/wallpaper/constructor` 仍 500（12:48 复测）**——需 Lead 用包含修复的新构建替换 3100 后复验再对外演示；报告据此把 M-01 记为已修、不列为上线阻断。

### M-02 [Medium / P1 上线前必须，本地演示可接受] like / download / submission 缺少来源与速率门禁；`fg_vid` 可伪造

- **位置**
  - `app/api/works/[slug]/like/route.ts:30-49`：无任何 Origin/Referer 校验；`readJsonBody` 不校验 `Content-Type`（`http.ts:111-149` 只做 JSON parse）；`resolveVisitor` 接受任意合法 UUID cookie；`setLike` 最多写 100,000 个 visitor id / 作品（`store.ts:45,197-225`）；每次新增点赞都整文件重写 `likes.json`（`store.ts:269-293`）。
  - `app/api/works/[slug]/download/route.ts:21-38`：POST 不需要 body、无 cookie 依赖、无 Origin/CT 校验、无限速；每次 +1 整文件重写 `downloads.json`（`store.ts:339-347`）。
  - `app/api/submissions/route.ts:33-61`：有 IP 限流但同样无 Origin 校验、接受 `text/plain`（H-01 下可绕过）。
  - 相关契约：`visitor.ts:12-15,27-36`（`fg_vid` 仅要求 UUID 形态；`resolveVisitor` 合法即复用，无签名）。
- **复现（3197 隔离实例，均为真实响应）**
  - 伪造 UUID `fg_vid=11111111-2222-4333-8444-555555555555` + `Origin: https://evil.example` + `Content-Type: text/plain` + body `{"like":true}` → **200** `{"slug":"xinghuan-zhihai","liked":true,"likes":2686}`；换第二个伪造 UUID → 2687。同 cookie 重复点赞 → 2685 不变（幂等，OK）。初始 seed 2684。
  - `POST .../download`，`Origin: https://evil.example`、`Content-Type: application/x-www-form-urlencoded`、无 cookie → **200** `{"url":"/v2/gallery/xinghuan-zhihai.webp","filename":"xinghuan-zhihai.webp","width":1920,"height":1080,"downloads":1}`；再 POST → 2。
  - `POST /api/submissions`，`Origin: https://evil.example`、`Content-Type: text/plain`、合法对象 → **201** `{"ok":true,"id":"<uuid>"}`。
  - 对照通过：`{"like":"true"}`、`{"like":[]}`、`{"__proto__":{"like":true}}`、`{"constructor":{"prototype":{"like":true}}}` → 400 INVALID_BODY；投稿含 `__proto__` / `constructor.prototype` → 201 但仅按具名字段落盘，之后 `/api/me` 正常（无原型污染）。download 无 body 即成功。
- **影响**
  1. **跨站写（非经典会话 CSRF）**：`fg_vid` 是 `SameSite=Lax`（`visitor.ts:45-46`），跨站 POST 不会带 cookie，因此不能改受害者本人的 `liked` 状态；但三个写接口都没有 Origin/Referer/Content-Type 门禁，任意网页可用 HTML form / `fetch(..., {mode:'no-cors'})` 发起跨站 POST，对服务器而言等同匿名用户：可以刷 `downloads`、创建新访客并给任意作品 +1。
  2. 匿名可无限刷计数（like 无速率限制；download 无速率限制），下载/点赞数完全不可信；`fg_vid` 无签名，攻击者可自造任意 UUID → 每个作品可被同一人刷到 100,000 上限（`store.ts:45,220`），种子 2684 的“人气”可被轻易操纵。
  3. 每次 +1 都整文件重写 `likes.json` / `downloads.json`（同步 I/O），可被用来做写放大/拖慢事件循环；`likes.json` 每作品至多 100k 个 UUID（约 4MB+），每次点赞重写全量。
- **修复建议（上线前）**
  - 三写接口加同源校验：`Origin`/`Referer` 必须是本站（或允许列表），缺失即 403；非浏览器客户端可要求自定义头。对 like/submission 强制 `Content-Type: application/json`（显式 415），拒绝 text/plain 表单式请求。
  - 速率限制覆盖 like/download（按 IP+访客），并与投稿共用限流/反代层；写路径串行化。
  - `fg_vid` 增加 HMAC 签名（新环境变量 `FUGUANG_COOKIE_SECRET`）：`<uuid>.<sig>`，服务端只接受自己签发的 ID，伪造 UUID 不再能当新访客；限流/计数才有意义。
  - 计数可改为合并写/定时落盘，或存数据库；单次点赞的整文件重写应消除。
- **备注**：platform-report 已披露 `fg_vid` 可伪造与 like/download 无速率限制（§6.2）、CSRF/Content-Type（§6.5）；本次独立复核成立，并补充了 Origin 模拟、text/plain 接受、伪造 UUID 刷赞与写放大的实测证据。**本地演示可接受（无真实用户/单机/低流量）；上线前必须处理。**

### M-03 [Medium / P1 上线前必须] `FUGUANG_COOKIE_SECURE` 未文档化：HTTPS 上线漏配 → cookie 无 `Secure`

- **位置**：`app/api/_lib/visitor.ts:1-8` 注释说明 HTTPS 要设 `FUGUANG_COOKIE_SECURE=1`；`:47-49` `secure: process.env.FUGUANG_COOKIE_SECURE === '1'`；`.env.example` 只有 `FUGUANG_DATA_DIR` 与 `NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3100`，**没有 `FUGUANG_COOKIE_SECURE`**。
- **证据**：3100 实际 `Set-Cookie: fg_vid=<uuid>; Path=/; Expires=Thu, 16 Dec 2027 04:42:38 GMT; Max-Age=31536000; HttpOnly; SameSite=lax`（本地 HTTP 不设 Secure 是正确的）；`/api/me` 无 cookie → 200 并签发；带合法 cookie → 200 且不再 `Set-Cookie`；非法值 `fg_vid=not-a-uuid` → 200 重新签发新 UUID；`/api/me` 带 `Vary: Cookie`。属性 `HttpOnly` + `SameSite=Lax` + `Path=/` + 1 年 Max-Age 均正确；无 `Domain`（host-only，好）。
- **影响**：上线到 HTTPS 时若沿用 `.env.example` / 部署文档漏设 `FUGUANG_COOKIE_SECURE=1`，访客 cookie 会缺 `Secure`，在明文 HTTP 请求/降级通道上可被携带泄漏；对本站 `fg_vid` 而言它只是可伪造的匿名标识（M-02），敏感度低，但属 HTTPS 基线缺陷；叠加无 HSTS（L-01）风险更高。
- **修复**：把 `FUGUANG_COOKIE_SECURE=1` 加入 `.env.example` 并写清部署文档；更稳妥：生产默认安全——`secure: process.env.NODE_ENV === 'production' && process.env.FUGUANG_COOKIE_SECURE !== '0'`（本地 `next start` 为 production 模式，需显式 `=0` 才能本地 HTTP 用；或引入 `FUGUANG_ORIGIN` 判断），并在上线验收中实际检查 `Set-Cookie` 含 `Secure`；HTTPS 前置层加 HSTS。
- **状态**：OPEN；已发 platform-engineer + lead。platform-report §6.4 已提及该环境变量，但仓库内 `.env.example` 未列，属可复现的配置文档缺口。

---

## 6. Low / Informational

### L-01 [Low / P2 上线前加固] 缺 CSP / HSTS / COOP / CORP

- **位置**：`next.config.js:23-52`。实测 3100 `/` 与 `/api/*`：`x-content-type-options: nosniff`、`referrer-policy: strict-origin-when-cross-origin`、`x-frame-options: SAMEORIGIN`、`permissions-policy: camera=(), microphone=(), geolocation=()`；`x-powered-by` 已关（`next.config.js:3`）；API `cache-control: no-store, no-cache, must-revalidate, max-age=0`（好）。**无** `content-security-policy`、`strict-transport-security`、`cross-origin-opener-policy`、`cross-origin-resource-policy`。
- **影响**：当前无 XSS sink，风险低；CSP 是兜底（`frame-ancestors`、`base-uri`、`form-action`、`object-src`）。`X-Frame-Options: SAMEORIGIN` 允许同源页面嵌框（正常）。上线后若引入用户内容/第三方脚本，缺 CSP 风险上升。
- **建议**：上线时（或反代层）加 CSP，先 Report-Only 观察：`default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' ...; frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'`（Next 内联脚本需 nonce/hash，按 Next 文档实现，注意别把 splash 的 `<style>` 误伤；先验证动画/字体/内联 JSON 不受影响）；HTTPS 后加 `Strict-Transport-Security: max-age=31536000; includeSubDomains`；视需要加 `Cross-Origin-Opener-Policy: same-origin`、`Cross-Origin-Resource-Policy: same-origin`。本地 HTTP 不加 HSTS。
- **优先级**：P2（上线前建议；不阻断本地验收）。

### L-02 [Low / P2 上线前清理与决策] legacy `vercel.json` 与 next.config 冲突；文件存储与 serverless 不兼容

- **位置**：`vercel.json`（v1 遗留，未改）：`:3` `buildCommand: "node scripts/generate-manifest.js && next build"`；`:5-11` `/images/(.*)` Cache-Control；`:12-18` `/(.*)` → `X-Content-Type-Options: nosniff` + **`X-Frame-Options: DENY`**（:16），与 `next.config.js:30` 的 `SAMEORIGIN` 对同一路径下发两个不同值（取决于托管合并策略，可能重复/取最严，行为不可控）；`/images/:path*` 的缓存头也与之重叠。`store.ts:72-79,134-167` 依赖 `cwd/.data/fuguang` 持久可写磁盘 + 单进程常驻（`next start`），写入 likes/downloads/submissions/rate-limit；serverless/只读文件系统会失败或实例间不一致。`vercel.json` 的 `regions: ["hkg1"]` 也暗含 Vercel 部署假设，与本地 Windows 文件存储不兼容。
- **影响**：当前 3100 本地运行不受影响；若上线照 `vercel.json` 部署会遇到头冲突与存储失效/数据丢失。属部署决策项。
- **建议**：上线前二选一并在部署文档写明：① 自托管（单一常驻 `next start` + 持久磁盘 + 反代），删除或重写 `vercel.json`；② 真 serverless：换 KV/数据库存储、按实例处理限流、去掉文件 FS 依赖。另：`scripts/generate-manifest.js` 是 v1 构建脚本，若保留构建流程需确认 v2 仍需要它；不要把它与 v2 的 `next build` 混用而未经验证。
- **优先级**：P2（上线前决策）。

### L-03 [Low / P2 上线前] 投稿 PII 明文落盘、无保留期；`0o600` 在 Windows 上无效

- **位置**：`lib/fuguang/store.ts:485-497` `createSubmission` 把 `name, email, createdAt, link?, note?` 原样 `writeJsonAtomic` 到 `submissions.json`；`:142` `openSync(tmp, 'wx', 0o600)`（POSIX mode，Windows 被忽略）；`submissions/route.ts:30-31` 注明本地文件；`.gitignore` 忽略 `/.data/`，`git ls-files` 确认无 `.data` 数据被跟踪；`app/api/submissions/route.ts:64-78` GET→405（只写，无读取 API）。
- **证据**：3197 落盘的 `submissions.json` 含明文 `"email":"sec-review@example.com"`、`"name":"Sec Review"`、`"link":"https://example.com/x"`、`"note":"..."`；`/.data/fuguang/likes.json` 从 3100 公网路径实测 404（未静态暴露）。
- **影响**：本地演示可接受。公网运行时 PII 明文存储、无保留期/删除流程，主机/备份被读即泄露；Windows 下 0o600 不生效，`.data` 目录 ACL 继承自创建者/临时目录，可能比预期宽（多用户主机/共享目录）。
- **建议**：上线前明确隐私告知与保留期、删除流程；`.data` 目录 ACL 限制到服务账户；备份加密；错误日志不要记录请求体（当前 `http.ts:87-96` 只 `console.error('[fuguang/api] unexpected error:', err)`，未记录 body，OK）；可考虑减少 `email` 保存期限或加密列。不是本地阻断项。

### L-04 [Low / P3 纵深防御] `triggerAnchorDownload` 直接赋 `anchor.href = url`，无 scheme 白名单

- **位置**：`lib/fuguang/client/ui.ts:76-86`：`const a = document.createElement('a'); a.href = url`（:79）、`a.download = filename`、`a.rel = 'noopener'`、body append、click、remove。`url` 来自 `POST /api/works/[slug]/download` 的 `work.image`（`app/api/works/[slug]/download/route.ts:30-36`；当前是静态 `/v2/gallery/<slug>.webp`）；前端 `api.ts` 只解析服务端 JSON。
- **影响**：当前无注入源（works 静态、download 只回静态路径），不可利用。若未来 `work.image` 可由后台/用户内容控制，`javascript:` 等 URL 进入 `href` 点击可能执行。属纵深防御。
- **建议**：在触发前 `const u = new URL(url, location.origin)`，仅允许 `u.protocol === 'http:' || 'https:'` 且同源（或服务端只返回站内相对路径并在此断言 `url.startsWith('/')`）。顺带避免开放数据 URL。

### L-05 [Low / Info] `window.__fuguangGate` / `window.__galaxy` 暴露 live 诊断对象

- **位置**：`components/fuguang/gate/GateExperience.tsx:162-165` 挂 `window.__fuguangGate = diag; window.__galaxy = diag`，`:198-200` 卸载时删除；`lib/fuguang/gate-diagnostics.ts:30-33`（闭包捕获 `gate.state`、`gate.items`、`gate.canvas`）、`:128-250`（getters `items`、`state` 等返回 live 引用）、`:1-5` 注释“E2E 只读诊断，不是产品接口”。
- **影响**：只有同页脚本能访问；不含秘密；`items` 是公开作品数据；同页脚本（如未来引入第三方脚本）可改 state 干扰动画。为 QA/Playwright 而设；本地演示可接受。若上线追求最小暴露：仅在 `NODE_ENV !== 'production'` 或 `?qa=1`/构建标志开启（注意 QA 的 E2E 可能依赖它，改前先确认 tests）。
- **建议**：无需本地处理；上线前与 QA 确认是否保留。属记录项。

### L-06 [Info] API 语义小项（非安全缺陷）

- `OPTIONS /api/works`、`/api/works/<slug>/like` → 204，`allow: DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT`（Next 自动生成的 OPTIONS 与实际显式实现的 405 `Allow` 不一致；仅文档性）。**无 CORS 放行**：带 `Origin: https://evil.example` 的 GET `/api/works` 响应无 `access-control-allow-origin`；OPTIONS 预检也不会授权跨域 JSON 读取。
- 未知 `/api/nope` → 404 `text/html`（Next 默认 404 页），而非 JSON 错误包；已知 API 的错误契约保持 JSON，无需修。
- 未发现 HSTS 之外的重定向问题：`/explore/`（带恶意 `Host`/`X-Forwarded-Host`）→ 308 且 `Location: /explore` 相对路径，不反射 host；`/api/works/` → 308 `/api/works`。

---

## 7. 已验证通过项（含证据）

### 7.1 XSS / HTML 注入 / 客户端危险 sink

- **静态**：v2 的 `app/`、`lib/fuguang/`、`components/fuguang/` 中全仓 grep 无 `dangerouslySetInnerHTML`、`innerHTML`、`outerHTML`、`insertAdjacentHTML`、`document.write`、`eval(`、`new Function`、`javascript:`、`window.open`、`document.cookie`、`target="_blank"`、`next/script`；`app/layout.tsx` 无第三方脚本/GTM/统计；`"use server"` 0 命中。legacy 模块（`lib/download-stats.ts`、`lib/guestbook-store.ts`、`components/GuestBook.tsx` 等）里还有 localStorage/旧组件，但 v2 路由不引用它们（仅旧文件自身）。
- **动态（3100）**：`/explore` 的 `q` 注入 6 类 payload：`<script>alert(1)</script>`、`"><img src=x onerror=alert(1)>`、`</title><svg onload=alert(1)>`、`'><iframe src=javascript:alert(1)>`、`<a href="javascript:alert(1)">x</a>`、`{{7*7}}${7*7}`（同放 q/sort/category）→ 全部 200，HTML 中 raw 标签全为 false；`q=5000×A + <script>` → 200，无 raw script（服务端截断后按纯文本渲染）。
- 其它：`/explore?q=<script>alert(1)</script>` 在 3219 亦 200 且无 raw；`/nope-not-here` 404 含 `noindex`；客户端 tooltip 使用 `textContent`（不拼 HTML）；错误消息均以 React 文本渲染；`api.ts` 只取 `error.message`/`fields` 字符串。
- 结论：当前无反射/存储/ DOM XSS 路径；`/wallpaper/[id]` 的 `notFound()` 路径与 500 错误页均无输入回显。

### 7.2 输入校验与重复参数（3100 实测）

| 输入 | 结果 |
|---|---|
| 重复 `q` / 重复 `device` | 400 `INVALID_QUERY`，`fields` 指明「参数 q 只能出现一次」等 |
| `q` 60 个码点（含 60 个 emoji） | 200，接受；61 个 → 400「搜索词最多 60 个字」 |
| `limit` = `0` / `49` / `1e2` / `-1` / `+12` / `12.0` / 全角数字 | 全部 400「limit 必须是 1–48 的整数」 |
| `page` = `0` / `1000000000` | 400；`page=999999999` → 200 空 items、`total:36`、`hasMore:false`（无越界） |
| `device` 空串 | 等价未提供 → 200（未形成非法查询） |
| `device=__proto__`、`sort=constructor` | 400「取值不合法，可选值：…」 |
| 未知参数 `foo`、`__proto__`、重复未知参数 | 忽略 → 200 |
| `q=<script>` / `q=__proto__` / `q` 含 NUL | 200、`items:[]`、不回显 |
| `category/color/style/device/sort` 传原型键 | 全部 400 INVALID_QUERY（白名单） |

- `validation.ts:17,21-26` 常量：`MAX_QUERY_LENGTH=60`、`MAX_LIMIT=48`、`NAME_MAX_LENGTH=40`、`EMAIL_MAX_LENGTH=120`、`LINK_MAX_LENGTH=300`、`NOTE_MAX_LENGTH=1000`；字符计数用 `countChars`（`Array.from` 语义，emoji 按码点计）。
- like body：只接受 `{like: boolean}`；`{"like":"true"}`、数组、`{"__proto__":{...}}`、`{"constructor":{"prototype":...}}` → 400 INVALID_BODY。
- submit：`isHoneypotFilled`（`validation.ts:191-197`）把 `website` 显式非空（含对象/数字/布尔）视为蜜罐；`isValidHttpLink`（`:213-225`）拒绝控制字符/空白、仅接受 `http:`/`https:` 且要求 hostname；`validateSubmission` 校验 name/email/link/note 长度与格式（`validation.ts:228+`）。
- 错误包字段均为静态中文 + 字段名，未观察到把用户输入拼进 message。

### 7.3 路径遍历 / 编码绕过 / 原型污染

- `/api/works/..%2f..%2fpackage.json`、`/api/works/%2e%2e%2f...`、`/api/works/xinghuan-zhihai%00`、大写 slug、500 字符 slug → 全部 404 JSON；`/api/works/../../package.json` → 404 HTML（被规范化后无路由）；`/wallpaper/..%2f..%2fpackage.json`、`/wallpaper/xinghuan-zhihai/extra` → 404。
- `findWork` 是 `works.find(w => w.slug === slug)`（`store.ts:173-177`，且先检查长度 1–80），不经过文件系统/对象索引；`normaliseLikes` 用 `SLUG_KEY_RE` 过滤 key；`rateLimitKey` 是 sha256 前 32 hex；`UUID_RE` 限制 visitor id。
- 敏感静态文件：`/.env.example`、`/.data/fuguang/likes.json`、`/data/fuguang/works.json`、`/docs/v2-implementation/IMPLEMENTATION-BRIEF.md`、`/.git/config` 在 3100 全部 **404**（`.data` 与 docs 不被静态暴露）。
- 原型污染：like 原型 payload 400；submission 带 `__proto__`/`constructor.prototype` 仅接受具名字段（`createSubmission` 显式取名 name/email/link/note），无 mass assignment；之后 `/api/me` 正常、服务存活。唯一命中原型键的是 M-01，已修。

### 7.4 SSRF / 开放跳转

- 服务端 API 无出站请求：`app/api/**` 中无 `fetch(` / `http` / `child_process` 调用；`link` 字段仅校验后存入，无预览/抓取/跳转；`/api/works` 数据全部本地静态。
- 客户端 `lib/fuguang/client/api.ts:51-63` 只 `fetch` 同源相对路径（`credentials: 'same-origin', cache: 'no-store'`）；全仓无用户可控的 `location.href` / `window.open` / 重定向目标。
- Host 头注入：`/explore/` 配 `Host: evil.example` / `X-Forwarded-Host: evil2.example` → 308 `Location: /explore`（相对路径，不回显 host）→ 无开放跳转。
- 投稿 `link` 允许任意 http/https（含内网地址）——只存储、不访问；上线后若加“链接预览/后台点击”需另行 SSRF/钓鱼防护（记录为提醒，非当前缺陷）。
- `next.config.js:4-21` `images.remotePatterns` 仅 unsplash/picsum 且 `unoptimized: true`，未启用 `/_next/image`（见 C-01）。

### 7.5 Cookie 与 CSRF 边界

- `fg_vid`：`HttpOnly`、`SameSite=Lax`、`Path=/`、`Max-Age=31536000`（+Expires 1 年）、无 `Domain`（host-only）、本地 HTTP 不设 `Secure`（符合预期；上线由 M-03 处理）。仅缺失/非法时签发，合法 cookie 复用不再 `Set-Cookie`；非法值被替换为新 UUID。
- 读接口无 Set-Cookie；`Vary: Cookie` 出现在 `/api/me` 与 like（数据随 cookie 变化）；`/api/works` 列表无 `Vary: Cookie`（不依赖 cookie 个性化）——观测一致。`/api/works/[slug]` 是否 `Vary: Cookie` 未细查（仅读；不影响安全）。
- CSRF 边界：凭证 cookie `SameSite=Lax` → 跨站 POST 不携带；跨站请求只能以“新访客/匿名”身份产生副作用（写接口无 Origin 门禁的 M-02 问题另列）。所有 GET API 只读，不改变服务端状态；状态变化只在 POST like/download/submissions。**未发现可利用的“跨站改受害者本人状态”的经典 CSRF**；但跨站刷单/刷计数成立（M-02）。
- 无 CORS 放行：带 `Origin` 的 GET 没有 `Access-Control-Allow-Origin`，OPTIONS 也不回 CORS 头 → 浏览器不能跨源读 API 响应。

### 7.6 限流 / 蜜罐 / DoS（除 H-01、H-02）

- 投稿限流：同 IP 5 次/60s（`SUBMISSION_LIMIT=5`、`SUBMISSION_WINDOW_MS=60_000`）；第 6 次起 `429 RATE_LIMITED` + `retry-after: 60`；校验失败/空/非法 JSON 也占配额（防探测，设计如此）；蜜罐填写不计配额并返回伪成功 `201 {"ok":true,"id":"discarded"}`（`submissions/route.ts:46-48`），不写入、不暴露识别逻辑。→ 功能本身正确，但 IP 识别可伪造（H-01）。
- 请求体上限：正常 Content-Length 路径下 4KiB（like）/16KiB（submissions）生效（413 PAYLOAD_TOO_LARGE）；chunked 绕过见 H-02。
- 未发现其它易放大的同步操作（如针对全站大 JSON 的重复解析）超出已列项；`works` 仅 36 条，列表接口无分页放大。

### 7.7 错误信息与数据泄露

- `guard()`（`http.ts:87-96`）捕获异常 → 只 `console.error('[fuguang/api] unexpected error:', err)` → 返回 500 `{"error":{"code":"INTERNAL_ERROR","message":"服务暂时不可用，请稍后再试"}}`；无 stack/路径/SQL/文件路径。实测 `/wallpaper/*` 的 500 body 也不含堆栈、路径、`TypeError`，只有 digest（通用错误页）；3100 响应无 `x-powered-by`。
- 404 未知 API → Next 默认 HTML；已定义错误为 JSON 静态文案；`fields` 只回显字段名和固定提示，不回显输入值（q 等无回显）。
- `/api/works` 不返回 PII；`/api/me` 仅 `likedSlugs` + `counts`；提交记录只有 `POST` 写，任何方法都不能读（GET→405）；无“列出投稿”的管理端点；`/docs`、`/.data` 404。
- 500 响应头实测：`cache-control: private, no-cache, no-store, max-age=0, must-revalidate`（不会被缓存泄露）、`x-content-type-options: nosniff`、`x-frame-options: SAMEORIGIN`，无 `X-Powered-By`。

### 7.8 原子文件存储 / 数据一致性 / 种子不可改

- `writeJsonAtomic`（`store.ts:134-167`）：临时文件 `openSync(tmp,'wx',0o600)` → `writeFileSync` → `fsyncSync` → `closeSync` → `renameWithRetry`（EPERM/EACCES/EBUSY 重试 6 次）→ 失败清理 tmp 并抛出；防半写/撕裂读。读取对坏 JSON 抛 `STORE_CORRUPT`，不静默清空（`store.ts:89-105`）。
- **种子不可改**：`data/fuguang/*.json` 只读；写路径全在 `.data/fuguang/{likes,downloads,submissions,rate-limit}.json`（`store.ts:72-79` 等）；`git ls-files` 无 `.data`；`.gitignore` 已忽略。种子 `likes`（如 2684）通过 `getLikeCounts = work.likes + ids.length` 合并（`store.ts:236-244`），落盘只存增量 UUID 数组；实测 2684 种子 + 1 赞 → 2685，`likes.json` 只含增量。`getWorkDetail`（`:360-369`）合并计数；`/api/me` 合并 `likedSlugs`（`:247-257`）。无任何 API 写 `data/fuguang`。
- Like 幂等（同 cookie 重复 → 不变）；`setLike` 不越界；`normaliseLikes` 限 100k、长度 80、slug 形状；download 计数 `normaliseDownloads` 仅接受 slug 形状 key。
- 原子写只保证单文件不撕裂；**跨文件/读改写并发**：`likes.json` / `downloads.json` / `rate-limit.json` 都是 read→modify→write 无锁（`store.ts:269-293,339-347,553-580`），并发请求可丢更新（最后写者胜），多进程更明显；platform-report §6.1 已披露，本地单实例低并发可接受；上线前需串行化/单写者/DB（见 A-01）。
- `resetLocalData` 脚本：只清 4 个已知文件 + 已知 tmp，有目录包含断言；无 API 引用它，不可从网络触发。

### 7.9 响应头 / 缓存 / 配置（通过部分）

- `next.config.js:3` `poweredByHeader: false`（实测无 X-Powered-By）；`:24-32` `nosniff`、`strict-origin-when-cross-origin`、`SAMEORIGIN`、`Permissions-Policy: camera=(), microphone=(), geolocation=()` 均在 3100 生效；静态资源缓存规则 `/v2/*`、`/images/*` immutable（合理）；`/api/*` 不被静态缓存规则命中（实测 `no-store`）。
- `/` 响应 `cache-control: s-maxage=31536000, stale-while-revalidate`（公开缓存；首页数据非个性化，未发现 per-visitor 内容）；`/api/me` 等有 Cookie 依赖的响应 `Vary: Cookie` 且 no-store。未发现缓存泄漏他人 liked 状态。
- `.env.example` 只有 `FUGUANG_DATA_DIR`、`NEXT_PUBLIC_SITE_URL`（另见 M-03）；`.env.local` 不存在（未泄漏）；`.gitignore` 覆盖 `.data`、`.env*.local`、测试产物。`metadataBase` 回退 `https://fuguang.art`（`app/layout.tsx`），仅影响绝对 URL 生成，不影响本地安全。

### 7.10 其它

- `scripts/reset-local-data.mjs` 安全（上面 7.8）；无管理后台、无上传、无服务端渲染用户 HTML、无模板引擎、无 eval；`tests/**` 的 API-01..23 覆盖了 cookie 属性、蜜罐、限流、持久化、校验、幂等等（详见 QA 报告）。**QA 未见专门的**：Origin/CSRF、XFF 伪造、`/wallpaper` 原型键、chunked body、CSP/响应头断言 —— 建议作为回归补充（M-01/H-01/H-02/M-02 修复时加用例）。

---

## 8. platform-report 已披露项：独立复核与优先级

| platform-report 项 | 复核结论 | 本次定级 / 上线前要求 |
|---|---|---|
| §6.1 单进程 + 文件存储、无锁并发（丢更新/多实例不一致） | **成立**。writeJsonAtomic 只保单文件原子；read→modify→write 无锁。当前单实例、低并发本地可接受。 | **A-01（P2 上线前）**：上线前串行化（队列/单写者）或换 DB；多实例不可用文件 store；至少压测并接受风险。 |
| §6.2 `fg_vid` 可伪造；like/download 无限流 | **成立**，并新增：Origin 不校验、接受 text/plain、跨站刷计数、写放大、100k/作品上限可被单 UUID 伪造刷满。 | **M-02（P1 上线前必须）**：见 §5。本地演示可接受。 |
| §6.3 XFF 信任 | **成立且影响更大**：不仅绕过 5/60s，还造成限流桶无上限（内存/文件）+ 每请求整表重写。 | **H-01（P1 上线前必须）**：见 §4。 |
| §6.4 HTTPS 时 `FUGUANG_COOKIE_SECURE=1` | **成立**；补充：`.env.example` 未列该变量，易漏配。 | **M-03（P1 上线前必须）**：补文档 + 生产默认安全 + 复验 Set-Cookie。 |
| §6.5 CSRF / Content-Type | **部分成立**：SameSite=Lax 使经典“改受害者本人状态”CSRF 不可行（跨站 POST 不带 cookie）；但写接口无 Origin/CT 门禁 → 匿名跨站刷计数（M-02）。 | 并入 **M-02**；上线前加 Origin 校验 + 强制 JSON。 |
| 其它（部署/vercel/浏览器兼容等） | `vercel.json` 冲突与 serverless 不兼容未在 platform-report 中充分展开（本次 L-02）；`next` 依赖风险未列入（本次 C-01）。 | C-01、L-02。 |

> 结论：platform-report 对自认风险的披露基本诚实、与实测一致；但**未把 Next 14.2.35 Windows RCE 纳入上线阻断**、未识别 chunked body 绕过与限流表无界增长、未识别 `/wallpaper` 原型键 500（已修）。本报告已分别通知对应 owner 与 Lead。

---

## 9. 上线前必须处理 / 本地演示可接受风险

### 9.1 上线前必须处理（按顺序）

1. **C-01（P0）**：升级 Next 到 ≥15.5.24 或 ≥16.3.3（audit 建议 16.5.2）+ React/Node/sharp 对齐 + 处理 Next 15+ 异步 `params`；`npm audit --omit=dev` 复验；按 §10 清单回归。**在升级完成前，不得把 14.2.35 的 Windows 构建暴露到公网/不可信网络。**
2. **H-01（P1）**：可信代理下取固定 hop IP/覆盖 XFF；限流表 key 上限 + 淘汰；剪枝移出热路径；反代限速。加回归用例（同 XFF 5 次后 429、不同 XFF 仍受限）。
3. **H-02（P1）**：流式 body 上限（chunked 下立即 413），反代 `client_max_body_size`；加 chunked 大 body 回归。
4. **M-02（P1）**：三写接口 Origin/Referer 同源校验；like/submission 强制 JSON Content-Type（415）；like/download 限速；`fg_vid` 加 HMAC 签名；写放大合并/DB。加 CSRF/伪造 cookie 回归。
5. **M-03（P1）**：`.env.example`/部署文档加 `FUGUANG_COOKIE_SECURE=1`，HTTPS 上默认 Secure；上线验收检查 `Set-Cookie` 含 Secure（叠加 HSTS）。
6. **确认部署构建包含 M-01 修复**（工作区已修，3219 已验；3100 旧构建仍 500，需替换后复验）。
7. **上线决策/加固（P2）**：L-01 CSP/HSTS/COOP/CORP；L-02 清理 vercel.json、确定自托管/DB 拓扑；L-03 PII 保留期/权限/备份；A-01 并发串行化；补 QA 用例缺口（Origin/XFF/原型键/chunked/headers）。

### 9.2 本地演示可接受（有明确边界）

- 只在 `127.0.0.1` / 可信本机访问；**不做**公网隧道、端口映射、对外分享 3100/3219/4188。
- 接受：C-01 暂不修（本地无外部攻击者；但这是“接受风险”不是“无风险”）；H-01/H-02/M-02/M-03 等上线前处理；A-01 单进程无锁并发（单人/少量演示）；L-01/L-03 无 CSP/PII 明文（演示数据非真实用户）；L-05 诊断对象。
- 不接受为本地上线遗留：M-01 在演示构建上出现 500（切到新构建即可）；若演示需写入真实个人信息，先告知或使用化名/测试邮箱。
- 3100 仍为旧构建：演示前请 Lead 重建/重启 3100 或切 3219 并确认 `/wallpaper/constructor` → 404。

---

## 10. Next 升级专项（上线阶段，本次未执行）

> Lead 决策：Next 升级不临时做，等本地验收通过后作为上线阶段专项；本节记录目标版本与复验项，供该项任务直接使用。

**目标**
- `next` ≥ **15.5.24**（15.x 线最新补丁）或 ≥ **16.3.3**（16.x 线；`npm audit` 2026-12-16 建议 `16.5.2`）。升级当日以 `npm audit --omit=dev` 的 `fixAvailable` 及 OSV 最新公告为准。
- `sharp` ≥ **0.35.6**；`npm audit fix` 处理 `nanoid` / `source-map-js` / `semver` 等可自动修项；`postcss` 随 Next 升级。
- React / ReactDOM 与所选 Next 的 peerDependencies 对齐（Next 15/16 需 React 19 系，以官方 upgrade guide 为准）；Node 版本按所选 Next 的 `engines` 调整；重生成 lockfile。

**代码适配（预计）**
- Next 15+：`params` / `searchParams` 异步化 —— `app/wallpaper/[id]/page.tsx:53,77-79`、`app/explore/page.tsx`、`app/api/works/[slug]/route.ts`、`.../like/route.ts`、`.../download/route.ts` 的 `context.params` 需 `await`；`cookies()`/`headers()` 若有使用改 async；检查 `generateMetadata` 类型。
- 检查 `next.config.js` 配置项在新 major 的更名/弃用；`images.unoptimized` 行为；`headers()` 规则仍生效。
- 升级后不要启用 `/_next/image`（保持 `unoptimized: true`）；若未来启用必须单独评估两条 image optimizer RCE 是否已在目标版本修复并做恶意图测试。
- 可能需要的兼容：ESLint/TS 版本、`next lint` 变化、`output`/`serverExternalPackages`（sharp）等；以 build 报错为准。

**复验清单（升级 PR 必须附结果）**
1. `node -p "require('next/package.json').version"`；`npm ls next react react-dom sharp`。
2. 干净安装 + `npm run build` + `npm run typecheck`；记录 build 产物与 `.next` 时间。
3. `npm audit --omit=dev` → critical/high 为 0（或列出残余并说明不可达性）；确认 GHSA-p293-qw3h-jr36、2xp9、2464 不再命中。
4. QA `API-01..23` + 页面 E2E（gate/explore/wallpaper/submit/dialog）全绿；重点检查 Next 升级导致的 params 异步 500。
5. 安全回归（建议新增成自动化）：`/wallpaper/{constructor,__proto__,toString,valueOf,hasOwnProperty}` → 404（需含 M-01 修复）；`/explore` XSS 6 payload 无 raw；`/api/works` 校验矩阵；`/api/works/..%2f..` 404；`/_next/image` 仍 404/未启用。
6. 响应头：`nosniff`、`Referrer-Policy`、`X-Frame-Options`、`Permissions-Policy` 仍存在；无 `x-powered-by`；若新增 CSP/HSTS 则验证动画/字体正常且无控制台 CSP 报错。
7. Cookie：无 cookie `/api/me` → 签发属性；带 cookie 复用；设 `FUGUANG_COOKIE_SECURE=1` 后 `Set-Cookie` 含 `Secure`（本地 HTTP 不设，生产 HTTPS 设）。
8. 保留本报告的修复/回归：H-01/H-02/M-02 若已在升级前修复，升级后重跑；未修复则升级不替代它们。
9. 升级差分审查（`git diff --stat`、lockfile），确认未引入无关功能；`npm audit` 结果与命令留档。

---

## 11. 复现附录（只读 / 隔离实例；勿对 3100 或正式数据执行写测试）

**隔离实例启动（写测试用）**
```powershell
cd 'D:\BZTEST-网站项目\site'
$env:FUGUANG_DATA_DIR = Join-Path $env:TEMP 'fg-sec-review-data'   # 必须全新/临时
node node_modules\next\dist\bin\next start -p 3197 -H 127.0.0.1
# …测试…；结束后停止该进程（仅 3197），并删除上面临时目录
```

**A. 版本与审计**
```powershell
node -p "require('next/package.json').version"      # 14.2.35
npm audit --omit=dev --json > $env:TEMP\fg-audit-prod.json
# 汇总：{"info":0,"low":0,"moderate":1,"high":4,"critical":1,"total":6}
# next via 26 条：critical 3 / high 9 / moderate 12 / low 2；fix → next@16.5.2
```
公告：<https://github.com/advisories/GHSA-p293-qw3h-jr36>（CVE-2026-75604）、<https://github.com/advisories/GHSA-2xp9-vwfh-vxw4>、<https://github.com/advisories/GHSA-2464-fhr4-w9xw>；OSV：`https://api.osv.dev/v1/vulns/GHSA-p293-qw3h-jr36`。

**B. 原型键 500（3100 旧构建）与修复复核（3219）**
```powershell
'constructor','__proto__','toString','valueOf','hasOwnProperty','xinghuan-zhihai' | % {
  curl.exe -s -o NUL -w "/wallpaper/$_ %{http_code}`n" "http://127.0.0.1:3100/wallpaper/$_"
}
# 旧 3100：前 5 个 500，最后 1 个 200；3219（含修复）：前 5 个 404，最后 1 个 200
```

**C. XFF 限流绕过（3197；会用临时数据）**
```powershell
1..7 | % { curl.exe -s -o NUL -w "%{http_code} " -X POST http://127.0.0.1:3197/api/submissions `
  -H "Content-Type: application/json" -H "X-Forwarded-For: 203.0.113.77" --data "x" }   # 400×5, 429×2
1..30 | % { curl.exe -s -o NUL -w "%{http_code} " -X POST http://127.0.0.1:3197/api/submissions `
  -H "Content-Type: application/json" -H "X-Forwarded-For: 198.51.100.$_" --data "x" }  # 30×400；桶 2→32，文件 261→2331B
```
（临时目录 `rate-limit.json` 可看到 `attempts` 桶数增长；不要对 3100 跑。）

**D. chunked 全量缓冲（3197）**：见 H-02 的 Node 片段；用 `Buffer.alloc(48*1024*1024, 0x20)`、不设 `Content-Length`，同时观察 `(Get-Process -Id <pid>).WorkingSet64`：95.7MB → 143.2MB，届时返回 413。

**E. CSRF 式写（3197；会写数据）**
```powershell
curl.exe -s -i -X POST "http://127.0.0.1:3197/api/works/xinghuan-zhihai/like" `
  -H "Origin: https://evil.example" -H "Content-Type: text/plain" `
  -H "Cookie: fg_vid=11111111-2222-4333-8444-555555555555" --data '{"like":true}'
# 200 {"liked":true,...}（伪造 UUID 被接受；同 cookie 重复幂等）
curl.exe -s -i -X POST "http://127.0.0.1:3197/api/works/xinghuan-zhihai/download" `
  -H "Origin: https://evil.example" -H "Content-Type: application/x-www-form-urlencoded"
# 200 {"url":"/v2/gallery/xinghuan-zhihai.webp", ..., "downloads":1}
```

**F. 响应头 / Cookie（3100，只读）**
```powershell
curl.exe -s -D - -o NUL http://127.0.0.1:3100/api/me       # 看 Set-Cookie / Vary / Cache-Control
curl.exe -s -D - -o NUL http://127.0.0.1:3100/            # 看安全头
```

---

## 12. 审查限制与未覆盖

- 未对 3100 或 3197 做并发/压力/内存耗尽压测（48MB 单请求仅证“整包缓冲”；未压到 OOM，避免影响他人服务）；未对 C-01 做利用验证（合规考虑）；未审计宿主 Windows 补丁、防火墙、ACL、反向代理（目前不存在）。
- 未做真实浏览器自动化复核（QA 负责 E2E）；跨站行为用 `Origin` 头模拟（curl/Node fetch，非浏览器）。SameSite 行为依据 cookie 标准与实测抓取。
- 动态证据基于 3100（12:36 构建，M-01 修复前）以及 3197/3219（修复后）；报告定稿后代码若继续变化需复测。`npm audit` / OSV 为 2026-12-16 时点，Next 公告后续可能新增或修改修补版本。
- 未审旧站 legacy 代码（仅确认 v2 路由不引用）；未审 CI/部署流水线（无）；未检查 `.next` 静态产物是否含 source map/内部路径（构建产物不在本次代码审查范围）；未对 `tests/**` 做完整独立执行（QA 并行负责，我仅读覆盖清单并做安全探测）。
- 本报告不是渗透测试或“无漏洞”担保；未覆盖的 0-day、浏览器/OS 层问题不在结论内。

---

## 13. 审查记录 / 变更

- 2026-12-16 12:38–12:46：静态走查 + 3100 只读探测 + 3197 写测试 + npm audit / OSV；向 explore-engineer（M-01）、platform-engineer（C-01/H-01/H-02/M-02/M-03/L-02）、lead（中期摘要）发消息。
- 12:46：Lead 指示把中期结论落盘，Next 升级为上线阻断、原型键 500 为本地应修、platform 项分 priority/上线前；Next 升级不临时做。
- 12:47：explore-engineer 修复 M-01（`data.ts` hasOwnProperty；另 `<aside class="editor-note">` 改 `<div role="note">`，属 a11y/语义，不影响安全）。
- 12:48：我在 3219 新构建复核 M-01 通过（原型键全部 404、合法页 200），并排查 `/explore`/API 的 category/color/style/device/sort 原型键入口无第二处；同日复测 3100 仍为旧构建（M-01 仍 500）。
- 12:50：本报告定稿写入 `docs/v2-implementation/review-security.md`；仅此文件被写。之后向 lead 发最终摘要并 complete task-5。
- 12:58–13:05：Lead 追加短复核任务（修复复核 Addendum）；对 3100 最终构建重测 H-01 / H-02 / M-02 / M-03，并快验 M-01。仅追加本节与顶部更新提示；未改源码/测试/配置/他人报告。

---

## 14. 修复复核 Addendum（2026-12-16 13:05，3100 稳定快照）

| 项目 | 内容 |
|---|---|
| 复核触发 | Lead 12:58 指示（10 分钟短复核）：platform-engineer 已落盘本地安全修复，要求只对 3100 复测 4 项并更新结论 |
| 复核对象 | `http://127.0.0.1:3100`；构建 `aiap1VkmSIjX9U6VmR6Un`（`site/.next/BUILD_ID` 与 `preview-acceptance/.next/BUILD_ID` 一致；Next 仍 **14.2.35**）；数据目录 `D:\BZTEST-网站项目\preview-acceptance\.data\fuguang` |
| 时间 | 源码走查 12:59–13:02；动态实测 13:02:39–13:04:51（Asia/Shanghai）；结束复查 `/api/health` 200 |
| 写范围 | 仅本文件（本节 + 顶部一条指向本节的更新提示）。未改应用/测试/配置/他人报告；未重启/替换 3100；未动 4188/线上 fuguang.art |
| 数据副作用 | 写入的是 3100 的 `preview-acceptance/.data`（不是 `site/.data`）：`legacy-yexing` downloads 0→2；likes 净零（最终 1402，`likes.json` 35 B）；`rate-limit/` 256 个哈希桶（含 198.18.x 等测试 IP）；未生成 `submissions.json`（测试投稿全部为无效 body）。由 Lead 最终清 `.data`。QA 最终 UI 套件的 `qa-data-ui` 数据与本轮写入无关 |
| 脚本（临时） | `%TEMP%\fg-sec-recheck.mjs` + `fg-sec-recheck-result.json`、`%TEMP%\fg-sec-h02mem.mjs`、`%TEMP%\fg-sec-bucketcap.mjs`（未入仓） |

### 14.1 修复实现（静态走查，site 当前 working tree）

| 项 | 落盘实现（精确位置） | 判断 |
|---|---|---|
| H-01 | `app/api/_lib/visitor.ts:102-115`：`clientIp()` 取 `X-Forwarded-For` 的**最右一跳**（`parts[parts.length-1]`），失败回退 `X-Real-IP` → `NextRequest.ip` → `'local'`；`normaliseIp` 仅接受合法 IPv4/IPv6。`:88-101` 注释明确披露残余：直连公网/不可信代理下右跳仍可伪造，上线必须只接受可信代理并由代理覆盖/清洗 XFF。`lib/fuguang/store.ts:625-627`：`rateLimitKey = sha256('fuguang-submission:' + ip).hex.slice(0,32)`；`:637-653` 只读写 `rate-limit/<32hex>.json` 单桶；`:549-564` 坏桶按空；`:566-622` `pruneRateLimitBuckets`：清 `.tmp`、仅统计 32hex 桶，>256 时先删过期桶、再按 mtime 升序删最旧且跳过当前桶；`:40-49` 旧 `rate-limit.json` 停用。`app/api/submissions/route.ts:45-61`：413/400 等 `!body.ok` 也计数；429 返回 `Retry-After`；honeypot 不计数。仍为单进程无锁写（旧 A-01 不变） | 符合 Lead 描述的修复；残余见 14.5 |
| H-02 | `app/api/_lib/http.ts:194-274` `readJsonBody`：Content-Length 声明 > max 立即 413（`:195-202`，不读 body）；`request.body.getReader()` 循环，`total > maxBytes` → `await reader.cancel()` + break → 413（`:213-234`、`:254-255`）；≤max 才 `Buffer.concat` + `JSON.parse`；不再先 `await request.text()` 全量入内存 | 符合；残余见 14.5 |
| M-02 | `http.ts:134-161` `crossOriginResponse`：无 Origin 放行；`Origin: null`/空/不可解析/非同源 → 403；同源比较 = `Origin` vs `${X-Forwarded-Proto \| http}://${X-Forwarded-Host \| Host}` 的 origin。`:169-172` 严格 `application/json`（允许 `;charset`）；`:178-182` 「缺省或 application/json」用于 download。`like/route.ts:38-49`：Origin→403 → CT→415 → `consumeMemoryRateLimit('like:'+clientIp, LIKE_RATE_LIMIT)`→429 → 解析/校验/写；`download/route.ts:38-49`：Origin→403 → CT(可缺省)→415 → `consumeMemoryRateLimit('download:'+clientIp, DOWNLOAD_RATE_LIMIT)`→429 → `findWork`。`rate-limit.ts:22-26`：like 90/60s、download 60/60s、`MAX_TRACKED_KEYS=2048`；`:53-81` 进程内存 `Map<string, number[]>` 滑窗（过期清理、拒时不记账、超 2048 逐出最旧）；`:10-18` 注释声明单进程/重启清零/上线需分布式限流 | 符合；残余见 14.5 |
| M-03 / L-02 | `.env.example` 已补 `# FUGUANG_COOKIE_SECURE=1` 及说明；`vercel.json` 已从 `site` 与 `preview-acceptance` 删除 | 符合 |

### 14.2 3100 实测结果

#### H-01 — 最左 XFF 伪造不再绕过（PASS）

- 同一右跳 `203.0.113.51`，左跳逐次换 `10.0.0.1..6`，连续 6 次 `POST /api/submissions`（非法 JSON body `x`，Origin 正确、CT `application/json`）→ 状态 **[400, 400, 400, 400, 400, 429]**；第 7 次把左跳换成 `10.9.9.9` 仍 **429**（`RATE_LIMITED`，`Retry-After: 60`，消息「投稿太频繁，请稍后再试」）。→ 旧实现下左跳不同会全部 400；**最左伪造失效**。
- 桶文件 `rate-limit/7e76a82941d5f20ffb2071c9d81eca94.json` = `fuguang-submission:203.0.113.51` 的 sha256 前 32 hex；内容 5 个时间戳；第 6 次被拒不写。旧 `rate-limit.json` 未生成。
- 新右跳 `.52` 带左跳 → 400（未被封）；右跳 `.53`、`.54` → 各自 400 并生成各自桶 → 限流身份 = 最右跳（设计如此，依赖可信代理）。
- 坏右跳 `not-an-ip` + `X-Real-IP` `.55` / `.56` → 均 400、各自桶 → 回退 `X-Real-IP` 生效。
- **256 桶上限**：before=11 桶；循环 270 个右跳 `198.18.0.1..270`（非法 body、Origin/CT 正确）→ `{400: 260, 429: 10}`；**after = 256 桶**、tmp=0、最大桶 120 B、总耗时 2.83 s。429 的 10 个来自 `.256-.270`（非法 IPv4）→ 回退到 socket IP（`127.0.0.1` 桶已满）→ 连续 429；即非法右跳不会当成独立 IP。**桶数封顶生效**；轮换右跳仍有每 60 s ≤256 桶的有界 churn（已由 O(n²) 降为有界；256 桶上限与「当前桶不删」在 270 请求实测下成立）。

#### H-02 — chunked 超限不再整包缓冲（PASS）

| 请求（`POST /api/submissions`，XFF `203.0.113.63`） | 结果 |
|---|---|
| 声明 `Content-Length: 50000000`，不发送 body | **11 ms → 413** `PAYLOAD_TOO_LARGE`；预检生效，未读 body |
| 无 Content-Length，`Transfer-Encoding: chunked`，实际 48 MB | 首响应 **+19 ms** → 413；客户端发出 **393,216 B（~384 KiB）** 时已收到响应，随后连接被服务端取消（ECONNRESET）。对 3100 进程（PID 53532）25 ms 采样 33 次：WS 基线 120.4 MB、峰值 120.4 MB、**Δ 0.0 MB**。对照旧实现：399 ms、WS 95.7→143.2 MB（**+47.5 MB**）才 413 |
| 同上 48 MB（第一轮，无采样） | 首响应 +12 ms、413；客户端发出 393,216 B 即得响应 |
| chunked 20 KB | 413、+14 ms；客户端入 socket 65,536 B |
| chunked 33 B 小 body（`{"ok":"nope"}` 形态） | **400 `VALIDATION_ERROR`**（120 ms）——未超限的 chunked 请求仍正常走解析/校验，不是无脑 413 |
| 测后 `/api/health` | 200（进程稳定） |

结论：流式边读边拒生效；服务端不再把 48 MB 整包读入内存。残余：socket/读缓冲（实测客户端 384–393 KiB 即被拒）+ 反向代理自身缓冲，见 14.5。

#### M-02 — Origin / Content-Type / 限速（PASS，带残余）

| 用例 | 结果 |
|---|---|
| like：`Origin: https://evil.example` / `Origin: null` / `http://127.0.0.1:3101`（错端口） | **403 `FORBIDDEN`**；无 `Set-Cookie` |
| like：evil Origin + `text/plain` | 403（Origin 先于 CT 判定） |
| like：正确 Origin + `text/plain` / 无 Content-Type / `application/x-www-form-urlencoded` | **415 `UNSUPPORTED_MEDIA_TYPE`** |
| like：正确 Origin + `application/json; charset=utf-8` + `{}` | 400 `INVALID_BODY`（已通过 Origin/CT 闸门） |
| like：正确 Origin + 合法 `{like:true/false}`；无 Origin + 合法 JSON | 均 200；无 Origin 属非浏览器客户端，设计放行 |
| 无 Origin like true/false（带 cookie） | likes 1402→1403→1402；`/api/me` 的 `likedSlugs` 同步；响应带 `Vary: Cookie` |
| 新访客（无 cookie、正确 Origin）like | 200 + `Set-Cookie: fg_vid=…; Path=/; Expires=Thu, 16 Dec 2027 05:02:43 GMT; Max-Age=31536000; HttpOnly; SameSite=lax`（本地 http 无 Secure，符合预期）；再 unlike 回到 1402 |
| download：evil Origin / `Origin: null` | 403 |
| download：`text/plain` / form | 415 |
| download：`application/json; charset=utf-8` 无 body；无 Origin 无 CT | 均 200；downloads 0→2 |
| like 限速：专用 IP `203.0.113.73` 连续 90 次非法 body `{}`（Origin 正确） | 前 90 次均 400；**第 91 次 429 `RATE_LIMITED`**、`Retry-After: 60`、消息「操作太频繁，请稍后再试」；第 92 次 429；换 `203.0.113.74` 首请求 → 400（隔离） |
| download 限速：专用 IP `203.0.113.75` 对不存在 slug 请求 60 次 | 60 次均 404（配额在 `findWork` 前扣）；**第 61 次 429**、`Retry-After: 60`；换 `203.0.113.76` → 404 |
| 403 / 415 响应是否带 Set-Cookie | 否 |
| 最终基线 | likes=1402（净零）、downloads=2 |

#### M-03 / L-02 / M-01 快验

- `FUGUANG_COOKIE_SECURE` 已出现在 `.env.example`；`vercel.json` 在 site 与 preview-acceptance 均不存在；build ID 两处一致，`next` 仍 14.2.35。
- 3100 新构建：`/wallpaper/constructor`、`/wallpaper/__proto__`、`/wallpaper/toString` 均 **404**；`/wallpaper/xinghuan-zhihai` 200。→ M-01 在 3100 最终构建上已修复（初版「3100 旧构建仍 500」的保留消除）。

### 14.3 Finding 状态变化

| 编号 | 12:50 初版 | 13:05 复核后 | 依据 / 剩余风险 |
|---|---|---|---|
| C-01 | Critical / P0 上线阻断 | **不变：Critical / 上线阻断** | Next 仍 **14.2.35**（`node_modules/next/package.json`、`package-lock.json`、3100 启动版本）；Lead 决定上线阶段专项升级。本地验收不阻断；上线前必须升级并复验 §10。 |
| H-01 | High / 上线前必须 | **Fixed（本地 3100 已验证）；上线部署残余** | 最左伪造实测失效、桶数实测封顶 256。残余为「最右跳信任」：直连公网/不可信代理仍可伪造 → 见 14.5 H-01-R。故降级为**依赖部署条件的残余（上线前关闭）**。 |
| H-02 | High / 上线前必须 | **Fixed（本地 3100 已验证）** | 48 MB chunked：+19 ms、ΔWS 0.0 MB、客户端仅入 socket ~384 KiB 即被拒；Content-Length 预检 11 ms。残余为 socket 读缓冲与代理层缓冲（14.5）。 |
| M-02 | Medium / 上线前必须 | **本地修复已验证；残余转入上线阶段** | Origin 403 / CT 415 / 内存滑窗限速实测生效（90/60s、60/60s）；残余：单进程内存限流不共享、重启清零；`fg_vid` 仍可伪造（但限额按 IP）；90/min/IP 仍偏宽。 |
| M-03 | Medium / 上线前必须 | **Fixed（文档）**；Secure 运行期未测 | `.env.example` 已补；本地 http 不设 Secure 正确；HTTPS 上线设 `FUGUANG_COOKIE_SECURE=1` 后必须实测 `Set-Cookie …; Secure`。 |
| L-02 | Low | **Closed（vercel.json 已删）** | 两处均无该文件，与 `next.config.js` 头冲突项消失；若将来改用 Vercel serverless，文件存储仍不适用（原注保留）。 |
| M-01 | 已修（待新构建） | **已修并在 3100 复核** | 原型键全 404、合法页 200（见 14.2）。 |
| L-01 / L-03 / A-01 等 | 见 §6/§7 | **不变** | 本轮未重测；CSP/HSTS 缺失、PII 明文落盘、单进程无锁写入仍按上线/后续加固项。 |

### 14.4 更新后的结论（verdict）

- **本地验收：通过（可交付本地验收）**。以 3100 最终构建 `aiap1VkmSIjX9U6VmR6Un` + 稳定快照（clean data）为准。边界：仅本机/可信内网、不公网暴露；演示前 Lead 清空 `preview-acceptance/.data` 的测试痕迹（见上表数据副作用）；生产演示必须用此构建或包含同等修复的更新构建（12:50 的「3100 是旧构建」保留已消除）。
- **上线：仍阻断**。必须依次：① 升级 Next（C-01，目标 ≥15.5.24 或 ≥16.3.3，复验 §10）；② 部署架构确定（单实例持久磁盘 Node + 可信反向代理，或重做存储/分布式限流；文件存储 + 多实例/serverless 不成立）；③ 可信代理覆盖/清洗 XFF 与 `X-Forwarded-Host/Proto`（H-01-R / M-02-R）；④ HTTPS + `FUGUANG_COOKIE_SECURE=1` 并实测 Secure（M-03-R）；⑤ 网关/边缘层限流与 body 限制（H-01-R2 / H-02-R / M-02-R）；⑥ L-01 CSP/HSTS 等 P2。
- 与初版差异：H-01、H-02 已 fixed（本地证据），M-02/M-03 本地关闭；本地验收不再带保留，但 C-01 的上线阻断不变。

### 14.5 残余风险（不阻塞本地验收，上线前必须关闭）

1. **H-01-R（可信代理依赖，最高优先）**：`clientIp` 取 XFF 最右。若源站直连公网（Next 不会剥离入站 XFF），或代理只 append 不清洗，攻击者仍可伪造右跳换桶 → 等同旧绕过。上线必须：源站只监听内网/只允许代理访问；代理**覆盖** `X-Forwarded-For`（如 nginx `proxy_set_header X-Forwarded-For $remote_addr`）或严格保证「最右=唯一可信跳」并清 `X-Real-IP`；`X-Forwarded-Host/Proto` 也由代理设置。3100 当前绑定 `127.0.0.1`，本地可接受。
2. **H-01-R2（有界 churn 仍在）**：右跳可轮换 → 每 60 s 最多 256 桶 × ≤6 次整桶原子写（270 请求 2.8 s 即建满 256 桶）；由旧 O(n²) 降为有界，但仍有磁盘/CPU 消耗。建议网关 IP 信誉/更严限额；上线若多实例仍需分布式桶。
3. **H-02-R**：流式拒后仍有 socket/内核读缓冲（实测客户端 384–393 KiB 入 socket、服务端按块取消并可能 RST 已读部分）；反向代理（nginx 等）可能先缓冲请求体 → 上线在代理层设 `client_max_body_size` 与 buffering 策略。慢速 loris 占用连接属服务器/代理超时范畴，本轮未测。
4. **M-02-R**：`rate-limit.ts:10-18` 自述为进程内存：重启清零、多实例不共享、易被多 IP/代理池绕过；`MAX_TRACKED_KEYS=2048` 满了会逐出最旧键（大量轮换 IP 时旧键限额提前失效）。90 likes/min/IP 仍偏宽（每 IP 每分钟可给同一作品 +90）。`fg_vid` 仍是无签名 UUID，可伪造；但限额按 IP，换 cookie 不再绕过配额（只放大到配额上限）。Origin 闸门依赖可信 `Host`/`X-Forwarded-*`；**无 Origin 放行**是给非浏览器客户端的设计选择，不是身份认证，不能替代网关限流。上线建议：边缘/Redis 分布式限流 + 账号/验证码/审计，或把点赞/下载计数改为只读种子 + 后台审核。
5. **M-03-R**：`FUGUANG_COOKIE_SECURE=1` 的 Secure 输出本轮未在运行时验证（本地 http 不应启用）。HTTPS 上线后必须 `curl -sI`/浏览器 DevTools 复核 `Set-Cookie` 含 `Secure`，并确认 `SameSite=Lax`、`HttpOnly`、`Path=/`、`Max-Age` 不变。
6. **C-01 未变**：本轮仅确认 Next 仍 14.2.35，未升级；升级后按 §10 复验（`/api/works`、`/api/me`、like/download/submission、`/wallpaper`、`/explore`、headers、`npm audit`，并核对 Node 版本要求）。
7. **范围**：本轮未重跑完整 QA/axe/全量 API 套件（QA runner 同期在 3100 跑，结束时结果 75 pass / 1 fail EX-11 explore 超时，属 QA 记录）；未做并发/断电/多实例写测试（旧 A-01 不变）；未重测 L-01/L-03；结论限于该构建该时点。测试期间写的是 `preview-acceptance/.data`，验收前由 Lead 清空。

### 14.6 复核证据索引（临时，未入仓）

- 4 项汇总：`%TEMP%\fg-sec-recheck-result.json`（由 `fg-sec-recheck.mjs` 生成：health / M03 / XFF / Origin-CT / 限速 / 桶读取）。
- H-02 内存采样：`%TEMP%\fg-sec-h02mem.mjs` 输出（48MB chunked 两轮；25ms 采样 33 次；WS 120.4MB 恒定）。
- 桶上限：`%TEMP%\fg-sec-bucketcap.mjs` 输出（before 11 → 270 请求 → after 256；400×260 / 429×10；2.83 s）。
- 3100 数据目录抽查：`preview-acceptance/.data/fuguang/{likes.json,downloads.json,rate-limit/*.json}`；无 `rate-limit.json`、无 `submissions.json`。
- 复核时 `/api/health` 200；`/wallpaper` 快验 4 条；`node -p` 版本检查输出 `14.2.35` ×2（node_modules 与 lock）。
