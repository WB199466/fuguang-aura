# 浮光宇宙 · Fuguang Universe V2（v0.3 本地验收版）

> 赛博国风全品类高清壁纸站 —— 在东方与星海之间，收集每一束光。

本仓库此前的 V1.12 主站（Next.js 14 老站）已在本分支重构为 **浮光宇宙 V2 本地验收版**：
星门银河入口 + 全品类壁纸首页 + 独立壁纸详情页 + 本地持久化 API。
**2026-12-16 v0.3 已在 v2 基础上并入老板验收反馈的四点体验优化**（Hero 双屏轮播/真实时钟/桌面图标、Ticker 点击跳转、手机 2K + 电脑 2K/4K 档位、星门+首页 H1 换站酷庆科黄油体），详见 [v0.3-optimizations.md](docs/v2-implementation/v0.3-optimizations.md)。
**当前只在本地验收，尚未部署、未推送远程。** 视觉基线、设计稿与静态 Demo 在
`D:\DeepSeek工作空间\BZYQ\fuguang-universe`（与仓库互相独立）。

- 分支：`redesign/v2`
- GitHub：<https://github.com/WB199466/fuguang-aura>（不改 `main`，不回写旧站）
- 本地访问：<http://127.0.0.1:3100/>（截至 2026-12-16 15:47 运行的验收快照为 v0.3）
- 技术栈：Next.js 14.2（App Router）· React 18.3 · TypeScript 5 · CSS 自定义属性 · 无 UI 框架 · sharp 仅用于素材处理

## 快速开始

环境：Node.js ≥ 18.17（实测 v24.14.1）、npm；Windows 本地验收使用 Chrome/Edge。

```powershell
cd D:\BZTEST-网站项目\site
npm install
npm run build
npm run start          # http://127.0.0.1:3100/
```

也可以双击仓库根目录的 `Start-Local.cmd`：首次自动安装依赖/构建，然后启动并打开
<http://127.0.0.1:3100/>。**当前已构建的本地验收服务可能仍在 3100 运行**；重启前先停掉旧进程。

### 本地数据

- 运行期数据默认写到 `.data/fuguang`（已 gitignore）：`likes.json`、`downloads.json`、
  `submissions.json`、`rate-limit/` 桶目录；写文件用临时文件 + rename 原子替换。
- 清空本地测试数据（先停服务）：`node scripts/reset-local-data.mjs`。只删运行期数据，
  不动 `data/fuguang/` 的 36 张种子作品。
- `FUGUANG_DATA_DIR` 可指定另一份数据目录；`NEXT_PUBLIC_SITE_URL` 控制 metadataBase；
  HTTPS 上线时须设 `FUGUANG_COOKIE_SECURE=1`。示例见 `.env.example`。

## 页面与功能

| 路径 | 内容 |
|---|---|
| `/` | **星门入口**：四旋臂、388 枚（手机 276 枚）图片粒子银河，36 张作品全部入盘；拖拽旋转、滚轮/双指缩放、点星粒放大看细节并给作品提示；`+` / `-` / `0` / 空格、方向键、`Enter` 可用；古风题字「浮光宇宙」与透明毛笔「进入宇宙」都可进 `/explore`；`prefers-reduced-motion` 停自转并直通。**v0.3：标题及进入按钮已换用 `Fuguang Display`（站酷庆科黄油体）。** |
| `/explore` | **壁纸首页**：Hero 搜索 + 手机/电脑双设备场景、01 今日精选、02 八大品类、03 全部壁纸（36 张）、04 人气榜、05 专题策展、06 关于/页脚。设备（手机 20 / 电脑 16）、题材 8 类、色系 7 类、风格 6 类、关键词、排序可叠加；支持 URL 深链、加载更多（初始 12 → 36）、空结果重置、详情弹层（上一张/下一张/喜欢/下载）、投稿弹层（前端校验 + 后端校验 + 蜜罐）、移动菜单、reduced-motion。**v0.3：双屏从对应设备池随机轮播（桌面 4.2–6.2s / 手机 3.3–5.4s）、手机屏真实本地时钟居中、桌面屏迷你图标+状态条+dock、轮播暂停按钮；底部 ticker 按分类/手机/电脑/全部点击跳转画廊；H1 用庆科黄油体。** |
| `/wallpaper/[id]` | **详情页**：服务端渲染取作品；唯一 h1、真实尺寸与比例、下载/喜欢/上一张下一张；不存在的 slug 返回 404（原型键如 `constructor` 也安全 404）。**v0.3：清晰度选择器（手机 1080P/2K，电脑 1080P/2K/4K），`ResolutionDownload` 切换后真实下载对应 WebP。** |
| API | `GET /api/health`、`GET /api/works`、`GET /api/works/[slug]`、`GET /api/me`、`POST /api/works/[slug]/like`、`POST /api/works/[slug]/download`、`POST /api/submissions`。**v0.3：download 增加 `?res=2k|4k`；带非法档位返回 400 INVALID_QUERY；无参仍默认 1080P 主图。** 详见 [实施契约](docs/v2-implementation/IMPLEMENTATION-BRIEF.md) 与 [平台实现报告](docs/v2-implementation/platform-report.md)。 |

### 数据与素材

- 36 张 = **20 张本季新作 + 16 张旧藏**；手机壁纸 20 张（基准 1080×1920，9:16，最高 2K 1440×2560），电脑壁纸
  16 张（基准 1920×1080，16:9，最高 4K 3840×2160）。种子数据在 `data/fuguang/works.json` / `site.json`，
  类型在 `lib/fuguang/types.ts`，读取在 `lib/fuguang/data.ts`。
- 展示原图在 `public/v2/gallery/`（36 个 WebP），卡片缩略图在 `public/v2/thumbs/`
  （36 个 WebP）；**v0.3 分辨率变体在 `public/v2/resolutions/`：52 个 WebP（20 手机 2K + 16 电脑 2K + 16 电脑 4K，22.7 MB），从 1080P 基准 Lanczos 放大 + 轻锐化，不是原生重绘 4K。** 生成脚本 `scripts/generate-resolution-variants.mjs`，规格与测试校验在 `lib/fuguang/resolutions.ts`。
- 字体在 `public/v2/fonts/`：Noto Serif SC、Noto Sans SC、Ma Shan Zheng（印章）、**ZCOOL QingKe HuangYou = `Fuguang Display`（v0.3；均为 OFL，随附许可）**。内容与统计口径（36/20/16/8）对齐设计基线。
- **内容声明**：本季新作为本项目出图的设计演示样张；作者署名、日期、点赞、下载等
  均为演示数据。正式上线前须替换为经作者授权的真实作品与真实数据。

## 目录

```text
site/
├─ app/
│  ├─ page.tsx / gate.css                  # 星门（服务端壳 + React 交互）
│  ├─ explore/ page.tsx / explore.css      # 首页
│  ├─ wallpaper/[id]/page.tsx              # 作品详情（SSR）+ ResolutionDownload 清晰度选择
│  ├─ api/                                 # 7 条 API（nodejs runtime）
│  ├─ globals.css / layout.tsx / not-found.tsx
├─ components/fuguang/gate/                # 星门 React 客户端
├─ components/fuguang/explore/             # 首页、弹层、筛选、榜单、专题
├─ lib/fuguang/
│  ├─ data.ts / types.ts / resolutions.ts  # 种子读取、类型与清晰度档位规格
│  ├─ gate-engine.ts / gate-*.ts           # 银河 2D Canvas 引擎与诊断
│  ├─ store.ts / validation.ts             # 本地 JSON store、校验
│  └─ client/                              # fetch、筛选模型、焦点、UI 工具
├─ data/fuguang/{works,site}.json          # 36 作品 + 站点数据
├─ public/v2/{gallery,thumbs,resolutions,fonts}/  # 主图、缩略图、2K/4K 变体、开源字体
├─ scripts/                                # 导入/清数据/缩略图/分辨率变体/可选字体子集化
├─ tests/qa/                               # 团队 QA：8 套 E2E / API / a11y（含 v03.suite.mjs）
├─ docs/v2-implementation/                 # 契约、报告、验收与证据
├─ Start-Local.cmd / .env.example
└─ next.config.js                          # 安全响应头与静态资源缓存
```

## 验证与文档

```powershell
cd D:\BZTEST-网站项目\site
npx tsc --noEmit
npm run build
node tests/qa/run-all.mjs --build   # 会自行清理/重建 3199 服务，测试后停掉
```

**v0.3 最新一手验证（2026-12-16）**：`npm run typecheck` 0 错，`npm run build` 成功（构建 `7ErINiBXkiNnW7CVzYTxh`）；`node tests/qa/run-all.mjs --no-build` → **84 / 84 PASS，0 fail，0 skip**（api 23、gate 15、explore 17、v03 8、wallpaper 5、responsive 9、a11y 7）。结果 `tests/artifacts/qa-results.json`，日志 `tests/artifacts/v03-full-qa2.log`。v0.3 说明见 [v0.3-optimizations.md](docs/v2-implementation/v0.3-optimizations.md) 与 [ACCEPTANCE.md](docs/v2-implementation/ACCEPTANCE.md)。

> QA runner 会构建 `.next` 并在 3199 启独立服务。**跑测试时不要同时手工 build 或重启别的
> 同目录服务**。已有 3100 服务不会被 kill，但 build 会替换 `.next`，旧 3100 进程需重启才能
> 加载新构建。

文档（`docs/v2-implementation/`）：

- [IMPLEMENTATION-BRIEF.md](docs/v2-implementation/IMPLEMENTATION-BRIEF.md) — 范围、数据/API 契约、分工与验收口径
- [ACCEPTANCE.md](docs/v2-implementation/ACCEPTANCE.md) — **本地验收说明**（从这里开始）
- [platform-report.md](docs/v2-implementation/platform-report.md) — 数据层/API、store 与测试
- [qa-report.md](docs/v2-implementation/qa-report.md) — QA 最终回归报告与证据
- [review-ux.md](docs/v2-implementation/review-ux.md) — 独立 UX/可访问性/视觉验收
- [review-security.md](docs/v2-implementation/review-security.md) — 独立安全审查与上线前清单
- [v0.3-optimizations.md](docs/v2-implementation/v0.3-optimizations.md) — **v0.3 四点验收优化、档位契约与验证**

## 已知边界（必须先看）

1. **本地验收版，不可直接公网暴露。** 安全审查 `review-security.md` 的 C-01：`next@14.2.35`
   在 Windows 主机上存在未授权 RCE（GHSA-p293-qw3h-jr36 / CVE-2026-75604，CVSS 9.0）。
   上线前必须升级 Next（≥15.5.24 或 ≥16.3.3；audit 建议 16.5.2，并评估 Next 15+ 异步
   `params/searchParams` 改造）后复验；H-01/H-02 等已在本地修复，上线前仍须做 HTTPS/
   反向代理/Secure cookie/持久盘/备份/监控，详见安全报告 §9–§10。
2. 数据存储为**单机文件 store**：面向本地验收与单进程 `next start`；不支持多实例共享、
   真实账号体系、数据库事务与对象存储。`likes`/`downloads`/`submissions` 仅本机。
3. 喜欢按访客 cookie（`fg_vid`，HttpOnly、SameSite=Lax、本地 http 不带 Secure）；清除
   cookie / 换浏览器即视为新访客。没有登录/管理后台；投稿只落本地，不发邮件。
4. 未部署、未 push；`main` 分支旧 V1.12 未改。上线部署、域名/DNS、监控与升级另行排期。
5. `scripts/subset-fonts.py` 是后续可选的字体子集化优化（把当前约 51MB 完整字体缩到
   页面实际用字）；默认**未执行**，不影响验收。执行前先备份 `public/v2/fonts`，执行后
   须重建并回归（脚本与说明以文件头注释为准）。
