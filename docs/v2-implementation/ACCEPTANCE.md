# 浮光宇宙 V2 · 本地验收说明（含 v0.3 体验优化）

> 日期：2026-12-16　｜　最新验收构建：**`7ErINiBXkiNnW7CVzYTxh`（15:35:27 +08，含 v0.3）**
> v0.3 更新（老板 15:03 反馈）：Hero 双屏随机轮播 + 真实居中时钟 + 桌面图标、Ticker 点击跳转、手机 2K / 电脑 2K+4K 档位、星门标题+进入按钮+首页 H1 换站酷庆科黄油体。**全量 QA 84 / 84 PASS**；详见 [v0.3-optimizations.md](v0.3-optimizations.md)。下面的 v2 验收说明仍有效，涉及时效数字处以 v0.3 说明与本节为准。
> 结论：**团队验证全部通过，可进入老板本地最终验收。** 仅本地；未部署、未 push、`main` 仍是旧 V1.12。
> 老板验收通过前不进入上线流程。
>
> **上线后补记（2026-12-16 晚）**：老板已同意上线，生产站现为 **<https://fuguang.art/>**（`main` = `redesign/v2`）。本页保留为上线前的本地验收记录；文中的「仅本地 / 未部署 / 未 push / main 旧站」均为当时历史状态。上线改动、Vercel Blob、Next 16.5.2 升级、线上验证与后续事项见 [DEPLOYMENT-2026-12-16.md](DEPLOYMENT-2026-12-16.md)。

## 1. 打开验收站

- 验收地址：**<http://127.0.0.1:3100/>**（若验收时服务已停，在仓库 `D:\BZTEST-网站项目\site` 运行 `npm run start`，或双击根目录 `Start-Local.cmd`）。
- 推荐路径：从 `/` 的星门进入 `/explore`；直接看首页可打开 <http://127.0.0.1:3100/explore>；独立详情页示例：<http://127.0.0.1:3100/wallpaper/xinghuan-zhihai>。
- 运行期数据在验收快照目录的 `.data/fuguang`，交付前已重置为干净状态。要重来请**先停 3100 服务**，再在仓库根目录执行 `node scripts/reset-local-data.mjs`（只清运行期数据，不动 36 张种子作品）。
- 本地验收使用 Chrome/Edge；建议窗口 1440×900，另用 DevTools 设备模式看 390×844、768×1024。

## 2. 建议老板亲手走一遍

### A. 星门（`/`，第一眼）

1. 页面是一颗由壁纸图片粒子构成的四旋臂银河；桌面 388 枚、手机 276 枚，36 张作品全部入盘；古风题字「浮光宇宙」，下方是透明毛笔「进入宇宙」。**点标题或点「进入宇宙」都应进入 `/explore`。**
2. 拖拽旋转星盘；滚轮 / `+` `-` 缩放；放大到 3× 以上可近看每枚星粒里的图片细节；点星粒会放大并给出作品名提示。右下角有复位、暂停/继续。
3. 键盘可玩：方向键旋转、`+`/`-` 缩放、`0` 复位、空格暂停、`Tab` 聚焦星粒后 `Enter` 近观；开启「减少动态效果」后停自转、直接进入。
4. 768×1024 平板宽度下底部提示与控制条不重叠；1440 与 390 已逐屏对齐设计基线。

### B. 首页（`/explore`）

- **整体**：Hero 搜索 + 手机/电脑双设备场景；随后是 01 今日精选（3 张）、02 八大品类、03 全部壁纸（36 张）、04 人气榜、05 三个专题、06 关于与页脚。数字口径：**36 张 = 20 张本季新作 + 16 张旧藏**；**手机 20 张（基准 1080×1920，9:16，最高 2K 1440×2560）/ 电脑 16 张（基准 1920×1080，16:9，最高 4K 3840×2160）**；8 个品类。
- **v0.3 Hero 双屏**：桌面/手机分别从 16:9 / 9:16 池随机换图且不连续重复；手机时钟为浏览器本地日期+`HH:mm`（居中、每分钟对齐）；电脑桌面有迷你图标（壁纸馆/星图/本期精选/回收站）与状态条；右上 `#heroAutoplay` 可暂停/继续轮播，`prefers-reduced-motion` 默认暂停。标题 H1 已换庆科黄油体。
- **v0.3 Ticker**：英雄区下方滚动条现在可点——分类→只留该类别并滚到画廊；手机/电脑→只留设备；36 张精选→全部。悬停/聚焦暂停滚动；重复视觉副本对读屏与 Tab 隐藏。
- **筛选**：在「全部壁纸」选 **手机 · 9:16 → 国风幻想 → 中国红**，应得到 **6 张**；再清空，搜「极光」应 1 张、「留白」4 张；URL 同步筛选条件，可复制深链（如 `/explore?device=phone&category=guofeng&color=red`）。
- **加载更多**：初始 12 张 → 24 → 36；全部加载后出现结束态。筛选条件改变会重置到首 12 张。
- **详情弹层**：点任意一张打开；查看标题、作者、简介、标签、设备、画幅、分辨率、题材、色系、风格；上一张/下一张（含方向键）按当前筛选的完整序列循环；`Esc`/遮罩/× 关闭后焦点回到触发卡片。
- **喜欢与下载**：在弹层点喜欢 → 计数 +1，刷新仍保留（按本地访客 cookie）；取消则复原。**v0.3 清晰度：**详情弹层与独立详情页均可在手机 `1080P / 2K`、电脑 `1080P / 2K / 4K` 间切换，默认最高档；点下载会下载所选档位的真实 WebP 文件（52 个变体，从 1080P 基准放大生成），下载数 +1。手机没有 4K 档位；旧 2:3 文案已消失。
- **投稿**：头部「投稿」打开表单；空提交、缺邮箱、非法邮箱、非法链接均有就地中文提示；合法提交后显示「收到你的光。」。只收集联系信息与作品链接，**不上传图片文件、不发邮件、无后台**；演示数据只写本机 `.data`。投稿的蜜罐字段被填写时服务端丢弃，不污染数据。
- **人气榜**：全部 / 手机 / 电脑三个 tab 只切换榜单，不改画廊筛选；榜单行可直接打开详情。
- **专题**：三张专题卡分别套用集合筛选（中国红 19 张 / 山河入屏 9 张 / 赛博夜色 9 张）并滚回画廊。
- **手机 390**：右上菜单可开合（`Esc` 关且焦点回菜单按钮）；「搜一搜壁纸」关菜单并聚焦搜索框；「投稿你的壁纸」打开投稿弹层；移动端详情弹层滚到底后 × 仍固定可见可关。
- **独立详情页**：`/wallpaper/[slug]` 服务端渲染；不存在或原型键 slug（如 `constructor`）返回 404；页面有下载、喜欢、上下张和返回首页入口。

### C. 两个可接受的小项（不影响验收）

- **UX-S1（低，已知遗留）**：加载完 36 张后「加载更多」按钮消失，键盘焦点回到页面根 `BODY`；功能无影响。最小修法（隐藏前 `focus('#galleryEnd')`）已写入 UX 报告 backlog；为保持验收 build 冻结，**Lead 已裁定不在本 build 修，列为已知非阻断遗留**。
- 其余 nice-to-have：星门在 `prefers-reduced-motion` 下停自转但环境闪烁仍在（brief 要求已满足）；少数次级移动触控目标小于 44px（axe WCAG AA 已通过）；skip-link 后下一 Tab 落到首个设备 tab。详见 [review-ux.md](review-ux.md) §3.2。

## 3. 团队验证证据

| 验证线 | 结论 | 关键证据 |
|---|---|---|
| QA 回归（独立） | **v0.3：84 / 84 PASS，0 fail**（v2 阶段历史：76 / 76） | v0.3：API 23、星门 15、首页 17、**v03 8**、独立详情 5、三视口响应式 9、可访问性 7；构建 `7ErINiBXkiNnW7CVzYTxh` 不变（`--no-build`），无 console/page error、无失败请求。见 [v0.3-optimizations.md](v0.3-optimizations.md)、`tests/artifacts/qa-results.json`、`tests/artifacts/v03-full-qa2.log`；v2 历史 QA 仍见 [qa-report.md](qa-report.md)。 |
| UX / 可访问性 / 视觉（独立） | **PASS，0 blocker** | 1440×900 / 768×1024 / 390×844；axe 在星门/首页/详情页全为 0 违规；已关闭项见下。见 [review-ux.md](review-ux.md) 与 `ux-screens/`。 |
| 安全审查（独立） | **本地验收通过；有上线阻断项** | H-01（XFF 绕过）、H-02（chunked 大包无界缓冲）、M-02（Origin/Content-Type/限速）、M-03（Secure cookie 文档）等本地修复已复核；H-01/H-02 实测有效（48 MB chunked 不再整包缓冲）。C-01 仍阻断上线。见 [review-security.md](review-security.md) §14。 |
| 工程检查 | `tsc --noEmit` 0 错；`next build` 成功 | 平台自测 60 / 60；UI 冒烟 150 / 150；UX 修复回归 69 / 69（详见各报告）。 |

**QA 透明记录**：最终全量第一轮为 75 / 76，唯一失败 EX-11 的页脚「电脑壁纸」快捷滚动超时。Lead 与 QA 分别复测：Chrome 在 Playwright 自动滚动刚落定时点击，偶发吞掉 `scrollIntoView({behavior:'smooth'})`；属测试时序，不是功能缺陷。QA 新增 `clickAfterScrollSettles()` 等滚动稳定后点击（未放宽断言/阈值），6 / 6 轮探针通过，同一构建复跑全量 **76 / 76**。详见 [qa-report.md](qa-report.md)。

**已在最终 build 复验关闭的 UX 问题**：手机 header sticky 被 `overflow-x:hidden` 破坏 → 改 `overflow-x:clip`；768×1024 星门底部提示与控制条重叠 13px → 已修；手机 like 点击区 21.9px 高 → 改为 ≥44px；手机详情弹层关闭键滚出 → 改为固定可见；移动菜单/投稿/空态等焦点回退；人气榜千分位；landmark/aria 细节。UX 在最终快照复验通过。

## 4. 团队如何分工

| 角色 | 成员 | 负责 | 交付位置 |
|---|---|---|---|
| 总负责 / Lead | 小黄鱼（本会话） | 拆解与契约、数据与素材导入、字体/安全头/启动脚本、集成决策、最终验收文档与交付 | 根目录配置、`data/fuguang`、本文档 |
| 星门工程师 | gate-engineer | 星门 React 引擎、键盘/缩略/提示/reduced-motion | `app/page.tsx`、`app/gate.css`、`components/fuguang/gate/`、`lib/fuguang/gate-*.ts` |
| 首页全栈工程师 | explore-engineer | 首页全部区块、筛选/搜索/排序/深链、弹层、喜欢/下载/投稿对接、独立详情页 | `app/explore*`、`app/wallpaper/`、`components/fuguang/explore/`、`app/explore.css`、`lib/fuguang/client/` |
| 后端与数据平台 | platform-engineer | 7 条 API、本地 JSON 原子 store、校验、访客 cookie、限速/Origin/流式 body 上限 | `app/api/`、`lib/fuguang/store.ts`、`lib/fuguang/validation.ts`、`scripts/reset-local-data.mjs` |
| QA 工程师（独立） | qa-engineer | 6 套 E2E / API / 响应式 / a11y 断言、缺陷单、复跑与报告 | `tests/qa/`、`tests/artifacts/`、`qa-report.md` |
| 安全审查（独立） | security-reviewer | 依赖、输入、Origin/CSRF、限流、文件 store、攻击面与上线前阻断清单 | `review-security.md`（含 §14 Addendum） |
| UX 审查（独立） | ux-reviewer | 三视口逐屏视觉还原、键盘/焦点/对比度/axe、触控、动效还原 | `review-ux.md`、`ux-screens/` |

QA 与两位审查者**未写应用代码**；发现的问题分别派给对应 owner 修复并在同 build 复核。详细拆分见 [IMPLEMENTATION-BRIEF.md](IMPLEMENTATION-BRIEF.md)。

## 5. 交付物

- 仓库根：`D:\BZTEST-网站项目\site`，分支 `redesign/v2`，基线 `d7eb7b0`（V1.12）。本轮改动的 working tree 尚未 commit/push。
- 文档（与本文件同目录）：[IMPLEMENTATION-BRIEF.md](IMPLEMENTATION-BRIEF.md)（范围/契约）、[platform-report.md](platform-report.md)（平台实现与 API）、[qa-report.md](qa-report.md)（最终回归）、[review-ux.md](review-ux.md)（独立 UX）、[review-security.md](review-security.md)（独立安全与上线清单）。
- v0.3 新文档：[v0.3-optimizations.md](v0.3-optimizations.md) — 四点反馈的落地、清晰度档位表、字体与新增测试。
- 启动：仓库根 `Start-Local.cmd` 或 `npm run start`（Next 默认 3100；旧静态 Demo 的 4188 是另一个进程/目录，互不影响）。
- 视觉基线 / 静态方案：`D:\DeepSeek工作空间\BZYQ\fuguang-universe`（设计文档 `docs/design-proposal.md`、23 张 v2 截图在 `shots/final/`、旧静态 Demo 在 `demo/`）。基线里的 `/` 是四旋臂星门，`/explore` 是首页；不要再把 `home.html` 当正式地址。
- 数据与素材：`data/fuguang/works.json` 36 条 + `site.json`；`public/v2/gallery`、`thumbs` 各 36 个 WebP；**`public/v2/resolutions` 52 个 2K/4K WebP（22.7 MB，脚本可重生成）**；`public/v2/fonts` 含 Noto Serif/Sans SC、Ma Shan Zheng 与 **ZCOOL QingKe HuangYou（`Fuguang Display`）**（均 OFL）。一键导入脚本 `scripts/import-v2-content.cjs`。
- 字体子集化（`scripts/subset-fonts.py`）为可选优化，默认**未执行**；当前字体体积约 40 MB，本地加载正常。

## 6. 已知边界（先看，不影响本地验收）

1. **仅本地验收，不可直接公网暴露。** 安全 C-01：`next@14.2.35` 在 Windows 主机存在未授权 RCE（GHSA-p293-qw3h-jr36 / CVE-2026-75604，CVSS 9.0）。上线前必须升级 Next 与相关依赖（≥15.5.24 / ≥16.3.3，audit 建议 16.5.2，并评估 Next 15+ 异步 params 改造）后复验。详见 [review-security.md](review-security.md) C-01。
2. 单机文件 store：面向本地单进程；不支持多实例、账号体系、数据库事务、对象存储；限速为进程内存（重启清零、不跨实例）。公网需真实数据库/对象存储/分布式限流/备份/监控，详见安全报告。
3. 访客喜欢用本地 `fg_vid` cookie 标识，可清除/伪造；没有真实登录。公网部署需可信反向代理清洗/覆盖 `X-Forwarded-For`、`X-Forwarded-Host/Proto`，并启用 HTTPS + `FUGUANG_COOKIE_SECURE=1`；上线时复验 Secure cookie。当前未设 CSP/HSTS，不建议直接面向公网。
4. 内容与统计说明：20 张本季新作是本次项目用生成模型做的设计演示样张；作者署名、日期、点赞、下载量为演示数据。上线前须替换为经授权真实作品与真实数据；投稿只保存联系信息与链接，不存图片、不发邮件、无管理后台。
5. 仓库改动尚未 commit/push；`main` 旧 V1.12 未改。**在老板完成本地最终验收并明确同意之前，不部署、不推送远程。**
6. 验证范围：自动化在 Windows + Chrome 158 桌面/设备模拟下完成；未跑 Firefox/Safari 与真机，触屏手势用模拟事件测试。axe 4 次 `violations=[]`，但仍有 color-contrast 的 `incomplete` 项待人工判断（见 qa-report §6），因此不宣称完整 WCAG 合规；UX 报告另有手工对比度/键盘/焦点核验。

## 7. 验收之后的路线

1. 老板本地验收（本页即入口）→ 反馈问题/确认接受。
2. 上线评估另开阶段：先做依赖安全升级、单实例/反代/备份/监控方案、真实数据与版权、账号与投稿后台；不在本轮直接上线。
3. 生产前必须关闭 C-01 及安全报告 §14.5 的残余风险；之后才谈域名、DNS、监控与上线窗口。

---

*v2 的团队验证与独立审查针对构建 `aiap1VkmSIjX9U6VmR6Un`；v0.3 增补验证针对构建 `7ErINiBXkiNnW7CVzYTxh`（源工作树及 `D:\BZTEST-网站项目\preview-acceptance` 验收快照），最新 3100 已切到 v0.3 并重置运行期数据。*
