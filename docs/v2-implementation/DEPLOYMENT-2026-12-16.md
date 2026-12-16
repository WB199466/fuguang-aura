# 浮光宇宙 · 上线记录（2026-12-16）

> 状态：**已上线**。老板于 2026-12-16 同意上线后，生产站已切换到浮光宇宙 V2 / v0.3。
> 线上入口：<https://fuguang.art/>（`www.fuguang.art` 307 到主域）。本文记录这次上线的实际改动、基础设施与验证。
> 文首带「本地验收版 / 未部署 / 未 push」的旧文档是上线前的历史记录。

## 1. 上线结果

| 项目 | 状态 |
|---|---|
| 生产站点 | <https://fuguang.art/> ，Vercel 部署，`main` 自动部署 |
| 源码 | <https://github.com/WB199466/fuguang-aura> ，`main` = `redesign/v2` = `c582e56` |
| Vercel 项目 | `fuguang-aura`（Hobby，wangbin） |
| 动态数据 | Vercel **Blob（Private）** store `fuguang-aura-blob`，region `iad1`；`/api/health` 返回 `store: "blob"` |
| 运行态 | `/`、`/explore`、`/wallpaper/xinghuan-zhihai` 200；静态素材、4 档分辨率与字体 200 |
| 访客 cookie | 线上 `fg_vid` 已带 `Secure; HttpOnly; SameSite=Lax`（Vercel 环境自动启用；本地 http 不带） |

关键提交（由早到晚）：

1. `4715faf` — Next 升级到 16.5.2，适配异步 `params/searchParams`。
2. `5f069da` — likes / downloads / submissions 持久化到私有 Vercel Blob store。
3. `8922df5` — 给本地文件 store 的动态 fs 路径加 `/*turbopackIgnore: true*/`，阻止 Next 16 把整个项目 traced 进 serverless bundle（同时部署成功）。
4. `4f8f9b4` — 星门专用小缩略图 + 慢网提示不永久 fallback（见 §3）。
5. `c582e56` — Vercel 生产环境自动给访客 cookie 加 Secure（`process.env.VERCEL === '1'`），本地仍由 `FUGUANG_COOKIE_SECURE=1` 控制。

## 2. 架构与依赖变化

- **Next.js 16.5.2**（原 14.2.35）· React 18.3.1 · `@vercel/blob` 2.9.0 · sharp ^0.35.6；`npm audit --omit=dev` 当前 0 vulnerabilities。旧版 Next 14 在 Windows 上的 CVE-2026-75604 已通过升级消解（旧安全报告 C-01 针对旧版本）。
- `npm run start` 仍是 3100；本地、QA 和 3199 流程不变。Next 16 要求 Node ≥ 20.9（本机 v24.14.1）。
- Next 16 的异步路由参数已适配：`app/api/works/[slug]/*` 的 `context.params`、`/wallpaper/[id]` 与 `/explore` 的 `params/searchParams` 均先 await。
- `.env.example` / 本地数据说明继续有效：没有 `BLOB_READ_WRITE_TOKEN` 时自动回退本地 `.data/fuguang` 文件 store。
- **Vercel Blob 连接**：在 Vercel 项目 Storage 中创建 Private store `fuguang-aura-blob`（`store_b1RDLJf3d6YKA4EK`，iad1），勾选 read-write token；Vercel 已自动向 Production 与 Preview 注入 `BLOB_READ_WRITE_TOKEN`、`BLOB_STORE_ID`、`BLOB_WEBHOOK_PUBLIC_KEY` 等变量。
- `lib/fuguang/store-runtime.ts`：有 token → 整份动态状态写 `fuguang/state/<namespace>.json`（namespace = `FUGUANG_STATE_NAMESPACE` 或 `VERCEL_ENV`，如 production / preview，两者隔离）；写入用 ETag `ifMatch` 乐观锁 + 冲突重试（最多 8 次）。仅 likes / downloads / submissions / 投稿限流桶进动态状态；36 张种子作品仍是只读 JSON。
- 上线后生产数据：`likes` 已做过一次 like→unlike 真机往返（`xinghuan-zhihai` 2684→2685→2684），最终与种子一致。Preview 命名空间留有本次验证产生的 1 次下载计数和 1 条 `tester@example.com` 测试投稿（不影响生产）。
- 存储边界：线上是**单份 JSON 状态**，适合当前演示/小流量；高并发写时依赖乐观锁重试，达到重试上限会返回 503。还没有管理后台、数据导出 UI、自动备份、邮件通知与监控告警。

## 3. 星门慢网修复（上线后发现的问题）

首次上线（`8922df5`）用 headless Chrome 从本机验收时，星门 388 个星粒只显示朱红 fallback 圆点、没有照片。排查发现：

- 36 张 `/v2/thumbs` 缩略图请求均 200、字节正确，但当时到 Vercel 的链路很慢（Resource Timing 中约 26–49 秒）；`gate-engine` 的图片加载 5 秒超时后把 `sprites` 设成 fallback，且迟到加载被忽略；加载壳最长 4.5 秒后也隐藏，所以用户会一直看到纯色星粒。

修复（`4f8f9b4`）：

- 新 `scripts/generate-gate-thumbs.mjs`：从 480px 缩略图生成 256px 的 `public/v2/gate-thumbs/<slug>.webp`，36 张合计 **550.5 KB**（原 thumbs 约 1.5 MB），仅供星门用；其它卡片/详情继续用 480px thumbs。
- `lib/fuguang/gate-items.ts` 的 `thumb` 改为 `/v2/gate-thumbs/<slug>.webp`。
- `gate-engine.ts`：星粒先即时用 `makeFallbackSprite()` 占位（可互动），`loadImage` 超时放宽到 9 秒，并支持 `onLate` — 图片在超时后到达仍会升级成真实缩略图；`.then` 不再用 fallback 覆盖晚到图。

修复后实测（本机 PowerShell→Vercel 链路慢）：新部署生效后 `data-ready` 约 7.85 秒，36 张 gate-thumbs 的 Resource Timing 仍约 49 秒、`document.fonts.ready` 约 53 秒；但 **49 秒时截图已显示完整彩色星图**（`shots/prod-gate-fixed-20261216.png`），errors 为空。也就是说不会再永久停留在纯色星粒；**但首载在慢链路仍然拖很久**，主要来自约 51 MB 字体与跨洋资源（iad1）。后续优化建议：字体子集化/WOFF2 预载、进一步压缩图片、考虑更近 region 或 CDN 规则；当前不阻塞上线。

## 4. 上线验证清单（实际执行）

本地：

- `npm run typecheck` 0 错；Next 16.5.2 升级后 `npm run build` 成功；Next16 上完整 QA **84 / 84 PASS**（API 23、gate 15、explore 17、v03 8、wallpaper 5、responsive 9、a11y 7），`npm audit --omit=dev` 0。
- 星门缩略图修复后 `npm run typecheck`/`npm run build` 通过；最终构建 `_SAMxb-05Pk8UnGOJXNuQ`。最终修改（gate-thumbs + cookie Secure）之后的本地 QA 复跑记录见 §7 更新。

线上（2026-12-16 17:26–17:39 +08）：

- `GET /api/health` → `{"ok":true,"service":"fuguang","version":"v0.2","store":"blob"}`。
- `GET /` 200（星门入口）；`/explore` 200；`/wallpaper/xinghuan-zhihai` 200；`/api/works?limit=1` 200。
- 字体 `GET /v2/fonts/zcool-qingke-huangyou.ttf` 200，8,328,684 B，`font/ttf`，immutable。
- `www.fuguang.art` → 307 到 `https://fuguang.art/`。
- 生产 like 真机往返（cookie 保持，watch 返回值）：`before=2684 → like {"liked":true,"likes":2685} → GET work likes=2685 → unlike {"liked":false,"likes":2684} → GET work=2684`。
- Preview 验证过真实写入：like→2685、download?res=2k 返回 2560×1440 与 `downloads:1`、POST submissions 返回 201 并生成 UUID；随后已 unlike 还原。
- 生产截图：`D:\DeepSeek工作空间\BZYQ\fuguang-universe\shots\prod-explore-20261216.png`（首页）、`prod-gate-fixed-20261216.png`（星门，修复后）。线上页面 logs=[]、overflow=0、H1 使用 Fuguang Display。
- Cookie 实测：`Set-Cookie: fg_vid=…; Path=/; Max-Age=31536000; HttpOnly; SameSite=lax; Secure`（`c582e56` 部署完成后）。

## 5. 常用运维

- 发布：在仓库 `D:\BZTEST-网站项目\site` 完成并验证后，`git push origin redesign/v2:main`（或先在本地把 main 快进到 redesign/v2 后 push）；Vercel 自动构建生产，通常 40–60 秒。预览分支 push 会创建 Preview 部署（受 Vercel Deployment Protection 保护，本机 Chrome 已登录 Vercel 时可访问）。
- 回滚：Vercel 项目 → Deployments → 选旧的生产部署（如 `d7eb7b0` 的 V1.12）→ Instant Rollback；或用 Git revert 后重新 push main。回滚到 V1.12 不会动 Blob 中的新状态文件。
- Vercel 自动化登录：浏览器里已通过 GitHub 登录 Vercel 账号（wangbin / Hobby）；CLI 仍处于 logged-out，若要用 CLI 需在此 Chrome 会话下重新 `npx vercel login`。本次部署由 GitHub push 触发，没有用 CLI。
- 账号安全：Vercel 曾提示开启 2FA，本次选择 Skip Setup；建议后续由老板在 Vercel 账号里补开 2FA。
- Vercel 项目设置：Production Branch = `main`；如果后续在别的分支开发，合并到 main 才会更新生产。
- 环境变量：Blob 相关由 Storage 连接自动写入；`FUGUANG_COOKIE_SECURE=1` 不再必需（Vercel 上 `VERCEL=1` 已自动 Secure）；`NEXT_PUBLIC_SITE_URL` 未设时默认 `https://fuguang.art`。

## 6. 仍需注意 / 后续

1. **首载慢**（见 §3）：约 51 MB 完整字体和 iad1 跨洋资源；可做子集化/WOFF2/图片格式与 region 优化。
2. **演示数据**：20 张本季新作是 AI 生成的设计演示样张，作者名、日期、likes/downloads 初始值都是演示数据；投稿只落联系信息/链接，不发通知，没有审核后台。正式商用前需替换授权内容与统计。
3. **无监控告警/备份**：Vercel 自带日志/分析可看；未接 Uptime/Sentry 等。Blob 状态无自动备份。
4. **写并发**：乐观锁重试上限 8 次；目前公开站点基本够用，高频写入需升级到数据库。
5. **安全**：旧 C-01 已随 Next 16.5.2 升级消解；Vercel 的转发头/HTTPS 由平台接管。仍建议补 CSP/HSTS 及 2FA（未在本次改动中完成）。完整上线前报告见 `review-security.md` §14 及后续备注。

## 7. 最终复验

- 上线后改动：`4f8f9b4`（gate-thumbs + late load）、`c582e56`（Secure cookie）。`npm run typecheck` 通过；生产 `/api/health`、SSR 200 与 Secure cookie 已复核。
- 本地最终 QA（在 `c582e56` 上、`--no-build`，2026-12-16 17:45 左右完成）→ **84 / 84 PASS，0 fail，0 skip**：
  api 23、gate 15、explore 17、v03 8、wallpaper 5、responsive 9、a11y 7。日志
  `tests/artifacts/v03-postdeploy-qa.log`，结构化结果 `tests/artifacts/qa-results.json`（最后运行结果）。
