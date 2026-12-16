# 浮光宇宙 v2 · 独立 UX / 可访问性 / 视觉还原审查报告

- **审查角色**：`ux-reviewer`（独立审查，不参与实现；只写本报告与 `docs/v2-implementation/ux-screens/**`）
- **日期**：2026-12-16
- **审查对象**：`D:\BZTEST-网站项目\site`（分支 `redesign/v2`，local only），本地验收快照
- **最终验收 build**：`aiap1VkmSIjX9U6VmR6Un`（12:57:32，`http://127.0.0.1:3100`，稳定快照 `D:\BZTEST-网站项目\preview-acceptance`，干净验收数据）
- **视口**：1440×900 / 768×1024 / 390×844；Chrome + `playwright-core`（headless，DPR 1）+ axe-core（`wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22a, wcag22aa, best-practice`）
- **覆盖**：`/`、`/explore` 全部区块、详情弹层、投稿弹层（空/错/成功）、`/wallpaper/tianque-xuanyu`、`/wallpaper/xuanmao-wangyue`、404、移动菜单、空结果、加载更多、筛选/搜索/排序/专题跳转

> 本报告所有“最终 build 复验”数字均来自 `aiap1VkmSIjX9U6VmR6Un`（12:58:47–13:02）。此前快照只用于发现问题和留证；发现问题后的回归见 §2。

---

## 0. 结论（TL;DR）

**PASS —— 可进入本地验收。**

| 级别 | 数量 | 状态 |
|---|---|---|
| **Blocker** | **0** | 无 |
| Should-fix（已关闭） | 7 组 | 已修复，已在最终 build `aiap1…` 逐项复验通过（§2） |
| **Should-fix（仍开放，Lead 已裁定接受）** | **1 条（低）** | 加载完全部 36 张后键盘焦点回到 `<body>`；不阻断验收。**Lead 13:05 裁定：低严重度、非阻断，最终 build 已冻结、不解冻微修，按「已知非阻断遗留」写入 ACCEPTANCE**，见 UX-S1（§3.1） |
| Nice-to-have / 观察 | 4 条 | 不阻断，见 §3.2 |

结论依据：视觉气质与 v0.2 基线高度一致；36/20/16/8 与真实规格 1080×1920 / 1920×1080 全部一致；无文字重叠/截断/横向溢出；字体真实加载；axe 在 1440/768/390 的星门、探索页、详情页、弹层均为 **0 violation**；键盘/Esc/焦点回退、`prefers-reduced-motion` 通过；审查中发现的 sticky 失效、768 重叠、手机 like 触控区、弹层关闭键、焦点回退、千分位、landmark 均已修复并复验。

### 审查期间 build 时间线（用于核对证据归属）

| buildId | 时间 | 位置 | 用途 |
|---|---|---|---|
| `Wr07oWC0hcE_y0jvDvqQm` | 12:44:52 | 3100 旧快照 | 首轮完整视觉/功能/响应式/详情页走查（发现问题） |
| `KnIpC3cZaPjt3BDdVYcsX` | 12:51:50 | 3197 | 中途快照，未用于结论 |
| `9Y2Gwuuj-zONlGLKfx2in` | 12:55:01 | 3197 | 修复后首验：桌面复验通过；移动复验时遇 QA 重新 build（CSS 404、无样式），结果作废 |
| **`aiap1VkmSIjX9U6VmR6Un`** | **12:57:32** | **3100** | **最终验收快照 —— §2 复验全部基于此** |

> 12:54 一次 `3197` 无样式截图（旧 `shots-wallpaper` 输出）与 12:57 移动复验的无样式截图，均为 build 进行中 `.next` 被清空所致，**不是产品缺陷**，已重拍覆盖、未计入结论。

---

## 1. 审查范围与方法

- **静态走查**：`app/page.tsx`、`app/explore/page.tsx`、`app/wallpaper/[id]/page.tsx`、`components/fuguang/**`、`app/explore.css`、`app/gate.css`、`lib/fuguang/gate-*`、数据 `data/fuguang/*.json`；对照 `docs/v2-implementation/IMPLEMENTATION-BRIEF.md`、`D:\DeepSeek工作空间\BZYQ\fuguang-universe\docs\design-proposal.md`、`shots/final/`（v0.2，23 张）。
- **动态实测**：`docs/v2-implementation/ux-screens/_audit/` 下的 Playwright 脚本（`audit-gate` / `audit-explore` / `audit-responsive` / `audit-followups` / `audit-wallpaper` / `audit-reverify` / `final-probes` / `final-audit` / `gate-final-axe`），JSON + 截图留证。
- **不写应用/测试/配置**：本次只新增本报告与 `ux-screens/**`。
- **数据写入**：仅在**已被替换的旧 3100 数据**上做过 1 次投稿成功态测试（`ux-review-<ts>@example.com`，备注「UX 验收测试投稿（可忽略，来自独立审查员）」）与 1 次喜欢切换（已还原）；**最终干净验收快照未写入任何数据**（最终 build 的所有探测只读）。

---

## 2. 已关闭问题：发现 → 修复 → 最终 build 复验

> “旧实测”来自 `Wr07oW`（12:45 前后）或 `9Y2G` 首验；“最终复验”来自 `aiap1…`（12:58–13:02）。

### UX-01 `should-fix → 已关闭` · 粘性 header 失效（sticky 被 `overflow-x:hidden` 破坏）
- **Owner**：explore-engineer（探索页 + 详情页共用样式）
- **期望**：滚动后 header 常驻顶部（`position:sticky; top:0`）；`/wallpaper/[slug]` 大图列在阅读文案时保持 `sticky top:96px`。
- **旧实际**：`/explore` scroll=800 → header top **-800**（class 已 `is-scrolled`，但不吸顶）；手机 scroll=600 → header top -600。`/wallpaper/tianque-xuanyu` scroll=700 → header top -700、媒体列 top -543（`position:sticky` 失效）。根因：`.fg-explore{overflow-x:hidden}` 建立滚动容器，使后代 sticky 相对它定位。对照基线 09–12：header 应始终可见。
- **修复**：`.fg-explore{overflow-x:clip}`；`html:has(.fg-explore){scroll-padding-top:0}`；`.section{scroll-margin-top:96px}`。
- **最终复验（通过）**：
  - `/explore` scroll 0 → header top 0 / bottom 77；scroll 800 → **top 0 / bottom 77**（`is-scrolled`）；
  - 点导航「全部壁纸」→ `galleryTop=96`（= 77 header + 19 间距），H2 顶 228–295；hash `#gallery`；
  - 手机滚到壁纸库：sticky header 可见（`reverify-explore-mobile-library.png`）；
  - `/wallpaper/tianque-xuanyu`：header 始终 top 0 / 77；scroll 150/300 → 媒体列 **top 96 / bottom 554**（钉住）；450/700 时贴到 article 底部（article.bottom=media.bottom=476/226）——正常 sticky 收敛；无横向溢出。
- **证据**：`reverify-explore-desktop-anchor.png`、`reverify-explore-desktop-scrolled.png`、`reverify-explore-mobile-library.png`、`wallpaper-desktop-sticky.png`；`audit-reverify.json`（`desktop.sticky`、`desktop.anchor`、`wallpaper`）、`final-probes.json`（`wallpaperSticky`）。

### UX-02 `should-fix → 已关闭` · 768×1024 星门：底部提示被控制条遮住 13px
- **Owner**：gate-engineer
- **期望**：平板上「拖动旋转星盘 / 滚轮放大星粒 / 点击星粒近观」完整可读，控制条/CTA/提示互不重叠。
- **旧实际（768×1024）**：hint `[236,971,532,988]`，controls `[519,920,736,990]` → 相交 **13px**，提示尾部被控制条盖住（`gate-tablet.png`）。
- **修复**：`@media (min-width:761px) and (max-width:840px){ .gate-controls{bottom:150px} }`，控制条移到 CTA 右上方。
- **最终复验（通过，全宽段 0 重叠）**：
  - 768：hint `[236,971,532,988]`、controls `[519,804,736,874]`、enter `[258,884,510,963]`；`hint∩ctl=0`、`enter∩ctl=0`；hint 高 17（单行）；scrollW=768。
  - 800 / 840：同样 0 重叠；841 / 1024：controls 回到底部（y920–990），与 hint/enter 的水平间隙 43px / 126px，0 重叠；全程 `scrollWidth==innerWidth`。
  - 390×844 布局未变：enter `[83,731,224,73]`、controls `[231,656,147,62]`、hint `[121,809,147,17]`；1440 未变。
- **证据**：`reverify-gate-tablet.png`、`gate-final-tablet.png`、`gate-final-mobile.png`、`gate-final-desktop.png`；`audit-reverify.json → gateTablet`、`gate-final-axe.json`。

### UX-03 `should-fix → 已关闭` · 手机端 like 按钮触控区 21.9px 高（axe `target-size` serious ×12）
- **Owner**：explore-engineer
- **期望**：移动端卡片喜欢按钮满足 WCAG 2.2 AA target-size（≥24×24，且与相邻目标不重叠）；尽量 ≥44×44。
- **旧实际（390）**：axe `wcag22aa target-size` **serious，12 nodes**（12 张卡片的 `button.like-btn`，50.9×21.9）；`likes` 图标与文字被压成一条窄胶囊。
- **修复**：`@media (max-width:900px) .like-btn{min-width:44px; min-height:44px}`。
- **最终复验（通过）**：390 下 12 个 like 全部 **50.9×44.0**；`likeMin {n:12,minW:50.9,minH:44,below44:0}`；手机探索页 axe（初始 + 加载更多后，含 best-practice）**[]**；桌面 1440 like 保持胶囊样式（未受 900 断点影响）。
- **证据**：`audit-reverify.json → mobile.likeRects/axeMobile/axeMobileGallery`、`final-audit.json → mobileExploreAxe`、`reverify-explore-mobile-library.png`。

### UX-04 `should-fix → 已关闭` · 手机详情弹层滚到底后关闭键滚出视口
- **Owner**：explore-engineer
- **期望**：弹层内容滚动时，关闭按钮应留在视口内可用（键盘 Esc 之外，触屏用户也要能关）。
- **旧实际（390）**：滚动容器为 `.wd-shell`；滚到底（scrollTop 273）后 `#wdClose` top **-237**、bottom -203、不可见；只能滚回顶部或在 10px 窄边遮罩上点空白关闭。
- **修复**：`#wdClose` 移出 `.wd-shell`，成为 `#workDialog` 直接子元素，固定在弹窗右上角（仍在 dialog 内，focus trap 不受影响）。
- **最终复验（通过）**：`closeParent=workDialog`、`closeInShell=false`；滚动前/后（scrollTop 273）close 均在 `top 36–70`、34×34、可见；滚到底时 `#wdDownload` 可见，点右上角 × **可关闭**，焦点回到原卡片 `xinghuan-zhihai`；弹层 axe []。
- **证据**：`reverify-explore-mobile-dialog-bottom.png`（可见右上角 × 与下载 CTA）；`audit-reverify.json → mobile.dialogBefore/dialogAfterScroll/dialogClosedFromBottom`。

### UX-05 `should-fix → 已关闭` · 按钮消失/菜单收起的焦点丢失
- **Owner**：explore-engineer
- **期望**：清空筛选 / 重置空态后焦点落到搜索框；移动菜单→投稿→Esc/× 后焦点回到 `#menuToggle`；详情关闭回到原触发元素。
- **旧实际**：空态「重置全部筛选」→ activeElement **BODY**；「清空筛选」→ **BODY**；手机从菜单打开投稿，Esc 或 × 关闭 → activeElement BODY（因为 opener 在已收起菜单里）。
- **修复**：`handleClear`/`handleResetEmpty` 在 rAF 里 focus `#searchInput`；投稿关闭 fallback focus `#menuToggle`；弹层关闭回原触发（原有逻辑保留）。
- **最终复验（通过）**：
  - 空态重置 → `searchInput`（total 36，galleryTop 96）；清空筛选 → `searchInput`（total 36，clear 隐藏）；
  - 手机菜单→投稿，Esc → `menuToggle`；× 关闭 → `menuToggle`；菜单 hidden=true；
  - 详情 Esc → 原卡片 `xinghuan-zhihai`；桌面投稿成功→收起 → 旧快照回 `submit-btn`。
- **证据**：`audit-reverify.json → desktop.emptyShown/afterEmptyReset/afterClear/mobile.submit*`。

### UX-06 `nice-to-have → 已关闭` · 人气榜点赞数缺千分位
- **Owner**：explore-engineer
- **期望**：与卡片、弹层、v0.2 基线（`10-home-ranking.png` 的 `2,684`）一致。
- **旧实际**：榜单显示 `2684`、aria-label「2684 人喜欢」；卡片/弹层为 `2,684`。
- **最终复验（通过）**：`2,684`、`2,436`、`2,268`；aria-label 同步为「人气第 1 名：星环之海，2,684 人喜欢」；榜单前 6 与基线一致：星环之海、云海晨曦、玄猫望月、朱砂妆、天阙悬舆、极光入梦。
- **证据**：`audit-reverify.json → desktop.ranking`。

### UX-07 `nice-to-have → 已关闭` · landmark / aria 细节
- **Owner**：gate-engineer（星门）、explore-engineer（editor-note）
- **旧实际**：星门 axe `region` moderate：`#space`、`#galaxyHelp`、`.gate-controls` 不在 landmark 内；探索页 axe `landmark-complementary-is-top-level` moderate（`aside.editor-note` 在 `main` 内）；`#spinToggle` 的可访问名随状态改名（「暂停…」↔「继续…」）。
- **修复**：星门增加 `section.gate-stage[aria-label=交互星盘]`、`section.gate-controls[aria-label=星盘控制]`、`#zoomStatus/#gateStatus` 入 `<main>`；`#spinToggle` 固定可访问名 `暂停/继续星盘自动旋转`，状态用 `aria-pressed` 表达；editor-note landmark 处理。
- **最终复验（通过）**：星门 1440/768/390 axe（含 best-practice）**全部 []**；landmarks = `SECTION[交互星盘] / HEADER / MAIN / ASIDE / SECTION[星盘控制]`；探索页 1440/390 axe **[]**；`#spinToggle` label 固定，`aria-pressed` false→true、可见文字 暂停→继续（reduced 时 pressed=true/spinning=false）。
- **证据**：`gate-final-axe.json`、`audit-reverify.json → desktop.axeInitial`、`final-audit.json → mobileExploreAxe`、`final-probes.json → gateToggle`。

---

## 3. 仍开放（均非 blocker）

### 3.1 Should-fix（低，1 条）

#### UX-S1 · 「加载更多壁纸」加载完全部后，键盘焦点丢到 `<body>`
- **Owner**：explore-engineer　**级别**：should-fix（低）　**阻断验收**：否
- **处置（Lead 13:05 裁定）**：低严重度、非阻断；当前最终 build 已冻结，**不解冻微修**；按「已知非阻断遗留」写入 ACCEPTANCE / backlog，源码保持不动。
- **复现（最终 build `aiap1…`，1440×900，鼠标或键盘 Enter 均可）**：滚到「加载更多壁纸」并触发：
  1. 第 1 次：12→24，`#loadMore` 仍在，activeElement = `#loadMore`，状态文案 `显示 24 / 36 张`；
  2. 第 2 次：24→36，`#loadMore` 隐藏、`#galleryEnd`（全部看完了 · 共 36 张）出现，**activeElement = BODY**。
- **期望**：按钮隐藏前把焦点移到就地结束提示 `#galleryEnd`（`tabIndex={-1}` + `.focus()`）或 `#galleryTitle`/最后新增卡片；与已修的「清空筛选→`#searchInput`」「移动投稿关闭→`#menuToggle`」保持同一模式。
- **实际**：焦点回 `BODY`；下一次 Tab 会从 skip-link 重新开始，键盘/读屏用户丢失当前位置。
- **证据**：`ux-screens/_audit/final-audit.json` → `loadMoreFocus.afterFirst / afterSecond`（脚本 `final-audit.cjs`）。
- **备注**：功能、计数、aria-live 文案均正确（`显示 36 / 36 张`、结束文案出现）；只影响键盘连续性。Lead 13:05 已裁定：不阻断本地验收，最终 build 冻结、不解冻微修，作为已知非阻断遗留记录；若后续解冻，最小修法为 `#loadMore` 隐藏前把焦点移到 `#galleryEnd`（`tabIndex={-1}` + `.focus({preventScroll:true})`）。

### 3.2 Nice-to-have / 观察（不阻断）

| ID | Owner | 观察 / 证据 | 期望 vs 实际 / 建议 |
|---|---|---|---|
| **UX-N1** | gate-engineer | **reduced-motion 下星门仅停自转，环境闪烁/尘埃仍在动**。最终 build：`prefers-reduced-motion` 命中，`spinning=false`，yaw 0.3→0.3（900ms，delta=0），`aria-pressed=true`、文字「继续」，点「进入宇宙」→ `/explore` 用时 **384ms**，无报错；但 `loopActive=true`，相隔 900ms 的两张截图不一致。`final-probes.json → reducedGate`、`gate-reduced-motion-final.png` | Brief 要求「停自转、即时进入」已满足，**通过**。若想对前庭敏感用户更友好，可让 reduced 模式暂停 rAF 或只保留静态星图（nice）。 |
| **UX-N2** | explore-engineer / gate-engineer | **44×44 触控目标（最佳实践，非 WCAG 2.2 AA 失败）**。最终 390 `/explore`：112 个可交互元素，**67** 个有一边 <44，**22** 个有一边 <24（axe `target-size` 0 —— 间距例外通过）。例：hero 热词 24×21.2、页脚文字链 50×21.9 / 37.5×21.9、回到顶部 350×16.1、chips 53×29.3、device-tab 103.3×32.1、select 90×36、menu-toggle 38×36。星门 390：3 个 `.ctrl-btn` 32×32。弹层关闭 34×34（手机）/36×36（桌面）。`final-audit.json → mobileExploreTapsInitial / mobileGateTaps` | AA 已过（axe 0），不要求修。若按 44px AAA/触控最佳实践，可只增大命中区（padding/伪元素）不改视觉。 |
| **UX-N3** | explore-engineer / lead | **与 v0.2 文档的措辞差异 / 与 demo 终稿一致（已核对）**：① 投稿成功回执：`design-proposal.md:322` 的 v0.2 提法为「请柬已收到。静候佳音。」，但演示终稿 `demo/home.html:484–485` 为「投稿成功 · RECEIVED / 收到你的光。」；最终实现（`SubmitDialog.tsx:362-364`，最终快照 chunk 已确认）与 **demo 终稿一致**（12:45 旧 build 曾为「收到你的光了。」）。② 投稿说明由 Demo 的「不会真的发送或保存」改为「欢迎投递原创壁纸、摄影或插画…会在合适的时候通过邮箱联系你」；详情弹层脚注由演示声明改为「壁纸为设计样张（含 AI 生成图）· 喜欢与下载为本机实时统计 · 作品版权归原作者所有」。③ 新增「查看独立详情页 ↗」、独立 `/wallpaper/[slug]` 与 404 页。 | ① 实现对齐 Lead 指定的设计基线 **demo 终稿**，属 baseline 文档（design-proposal）与 demo 终稿间的措辞不一致，**不是实现缺陷**；Brief 只写「文案可沿用 v0.2」（非强制）。②③ 是 v2 真实落盘/扩展所必需，合理。 |
| **UX-N4** | explore-engineer | **skip link 后焦点仍留在 body**：最终 build（旧快照行为一致）按 Tab 首个焦点是 `a.skip-link`「跳到壁纸库」（左上角 2px 金色描边），Enter 后 hash `#gallery`、scroll 3114、galleryTop 96；但 activeElement 仍是 `BODY`，下一次 Tab 落在第一个设备 tab「全部壁纸，共 36 张」（top 430 可见）。`audit-followups.json → skip`、`explore-desktop-skip-link.png` | 跳过导航可用、落点正确；可给 `#gallery`（或 h2）`tabIndex=-1` 并 focus，读屏更明确。非必需。 |

**其它观察（无问题，不单列）**：星门 canvas 交互区用 `role="img"` + `aria-label` + `aria-describedby` + `aria-live` 状态，键盘可达且 axe 0，可接受；`h1` 内的红色「星海」印章 `aria-hidden="true"`，可访问名不被污染。手机 `/wallpaper/xuanmao-wangyue` 首屏主要是 9:16 大图（约 574px 高），标题在首屏下方——9:16 壁纸页的自然结果，可接受。弹层关闭键 34×34 略小见 UX-N2。

---

## 4. 通过项与实测证据

### 4.1 视觉气质 / 与 v0.2 基线比对

**星门 `/`（`gate-desktop.png` vs 基线 `01-gate-desktop.png`；`gate-mobile.png` vs `05-gate-mobile.png`）**
- 四旋臂星盘 + 古风毛笔题字 + 红印「星海」+ 透明毛笔墨迹「进入宇宙 →」（无按钮框）= 与基线观感一致；标题「浮光宇宙」、副题「以东方为坐标，向星海借光」、角标「ORIENTAL CYBER AESTHETICS · 星图卷首」、左上「浮光星盘 FUGUANG OBSERVATORY · 001」、右上「星历 2026.12.16 / 卷首 / PROLOGUE」、左下「GALAXY 001 · 4 ARMS · 388 枚图片粒子」、右下 zoom「1.00× · 全景观测」+ 控制条、底部操作提示，均在位。
- 粒子/结构（`window.__fuguangGate`，12:41 快照，最终布局复验见 §2）：桌面 1440 与平板 768 均 **count 388**（core 8 + inner 10 + middle 18 + arms 336 + tips 16，4 arms / 4 lanes / 21 rows），手机 390 **276**（4∥4∥14，arms 224）；**itemCount 36 / distinctItems 36**，36 张全部入盘。
- 字体真实加载（`audit-gate.json → fonts`）：`document.fonts.status=loaded`；Fuguang Serif 200–900、Fuguang Sans 100–900、Fuguang Ancient 400 三个 face 均 `loaded`；标题为 1 个 `h1`。
- 交互（12:41 快照 `audit-gate.json`）：拖拽改 yaw/pitch；悬停/聚焦出 tooltip；方向键旋转（yaw 0.362→0.482）、`+/-` 缩放；点星粒放大并进入「星系漫游」(zoom 1.5)；`#spinToggle` 切换 暂停↔继续；键盘焦点环 2px 金色；星门无 console/pageerror；1440/768/390 无横向溢出（scrollW==innerW，scrollH==innerH）。
- 768×1024 的布局修复见 UX-02；最终截图为 `reverify-gate-tablet.png` / `gate-final-tablet.png`。

**探索页 `/explore`（`explore-desktop-hero/featured/categories/library/ranking/collections/about/full.png` vs 基线 06–12；手机 `explore-mobile-*` vs 17/19/20，平板 `explore-tablet-*`）**
- 首屏：左标题「每一屏，都值得一眼惊艳。」（Fuguang Serif 79.2px 实测；Fuguang Serif/Sans 两个变量字体均 `loaded`）+ 导语 + 搜索框 + 热词 + 两张设备快入口（手机壁纸 9:16 · 1080×1920 · 20 张 / 电脑壁纸 16:9 · 1920×1080 · 16 张）+ 右侧「天阙悬舆」桌面样机与「玄猫望月」手机样机 + 数据条 **36 / 8 / 2 / 16**；与基线 06 逐项对应。
- 区块与样式：01 今日精选（3 张：天阙悬舆 / 朱砂妆 / 玄猫望月，编辑章、题材/设备角标、quote）、02 八大品类（8 卡，各 `进入分类 →` 与 N 张）、03 全部壁纸（筛选面板 + 4 列瀑布流卡片：NO.、喜欢数、设备胶囊、渐变色点、标题/副题/题材·作者·设备）、04 人气榜（01–06 排名 + 缩略图 + 心数 + 设备 tab + 全部/手机/电脑）、05 专题策展（3 张专题卡：一抹中国红 19 / 山河入屏 9 / 赛博夜色 9）、06 关于（4 条主张）、页脚（分类链接 + 回到顶部）；与基线 06–12 版式、字号层级、留白、配色高度一致（`explore-desktop-full.png` 全页）。
- header 吸顶后新增「当前区块」下划线（今日精选/全部壁纸），属正向增强。
- 详情弹层（`explore-desktop-dialog.png` vs 基线 14；手机 `explore-mobile-dialog-top/bottom.png` / `reverify-explore-mobile-dialog-bottom.png` vs 21）：居中双栏（桌面 1180×714，x130 y93）、左图右文、字段齐全、红色下载主按钮 + 喜欢胶囊 + 上/下一张 + `01 / 36`；键盘切换、循环、Esc、遮罩、焦点均通过（详见 §4.3）。
- 投稿弹层（`explore-desktop-submit*.png`、`explore-mobile-submit-*.png`、`explore-tablet-submit.png` vs 基线 22）：标题、字段、必填标记、字数计数、错误行、红色提交、隐私说明、成功态；最终版成功回执 `收到你的光。`（UX-N3）。
- 独立详情页 `/wallpaper/tianque-xuanyu`（`wallpaper-desktop-top.png`、`wallpaper-desktop-sticky.png`、`wallpaper-desktop-full.png`、`wallpaper-mobile-top.png`、`wallpaper-mobile-full.png`、`wallpaper-tablet-top.png`）：桌面左右分栏（左 632px 原图 + 说明/比例声明，右标题-作者-描述-标签-规格-下载/返回-继续探索-3 张同类），滚动时左图 sticky（96）；手机单列（图 328×185 或 324×574），无溢出、无截断；整体气质、字体、描边、红色主按钮与探索页统一。`/wallpaper/xuanmao-wangyue` 手机竖图实测 natural 1080×1920、显示 324×574（≈0.564，即 9:16），512 等旧规格不存在。
- 404 `/wallpaper/constructor`：HTTP 404，`这一页，飘到星海之外了`，`404 · LOST IN THE STARS`，单一「回到壁纸库 →」，暗红辉光居中，风格一致（`wallpaper-404-desktop.png`）。

### 4.2 数字 / 规格 / 文案一致性

| 校验 | 实测 |
|---|---|
| 总量与规格 | 36 = 手机 20（9:16，1080×1920）+ 电脑 16（16:9，1920×1080）；hero 数据条 36 张 / 8 分类 / 2 规格 / 16 张旧藏回归；设备 tab **全部 36 / 手机·9:16 20 / 电脑·16:9 16**；页面 8 分类计数 `08/09/03/04/04/02/03/03` 合计 36（`audit-explore.json → initial.deviceTabs/stats`；`audit-followups.json → categoryCards`） |
| 真实分辨率 | UI 中只出现 `1080×1920`、`1920×1080`；规格区、卡角标、详情页、下载文案四处一致；旧文案 `4K / 2K / 8K / 2:3 / 4:3 / 3:2 / 2160 / 3840` 在 `app/ components/ lib/ data/fuguang/` grep **0 命中**；比例声明 `16 : 9` / `9 : 16` 与图片实际渲染比 1.775 / 0.564 一致 |
| 筛选/叠加 | 手机 → 20；手机+国风幻想+中国红 → **6**（赤阙巡星、机关醒狮、朱雀曜世、赤霞引、星汉飞天、霓虹江南），状态「筛选出 6 张 · 已显示 6 张」，URL `?category=guofeng&device=phone&color=red`；题材 国风幻想 8；深链 `?device=phone&category=guofeng&color=red` 冷启动即 6 张；清空 → 36 |
| 搜索 | 极光 → 1 极光入梦；玄猫 → 1 玄猫望月；天空列车 → 1 天空列车；不存在 → 0 + 空态；`/` 聚焦搜索（scrollY 2932）、Ctrl/⌘+K 同效 |
| 空态/重置 | `空` 字水印 + 「这一格，暂时没有壁纸。」+「换个关键词，或者放宽一个筛选条件试试。」+「重置全部筛选」；状态「没有找到匹配的壁纸」；空态时 grid / loadMore / end 全部隐藏；重置 → 36 张、清空 URL 参数、焦点 `#searchInput` |
| 加载更多 | 12 → 24（按钮提示「还有 12 张」）→ 36（按钮隐藏，`全部看完了 · 共 36 张`，`显示 36 / 36 张`） |
| 排序 | 人气优先 → 最新优先（`sort=new` 生效，总数 36） |
| 专题 | 一抹中国红 → 19，山河入屏 → 9，赛博夜色 → 9（点击后切到壁纸库并滚动，计数与基线一致） |
| 榜单 | 前 6 星环之海 2,684 / 云海晨曦 2,436 / 玄猫望月 2,268 / 朱砂妆 2,182 / 天阙悬舆 2,096 / 极光入梦 1,986，与基线 10 一致；桌面 tab → 6 条（星环之海、云海晨曦、天阙悬舆、山城夜航、天空列车、深空来信）；千分位修复见 UX-06 |
| 详情字段 | 标题/副题/作者/角色/日期/describe/4 个 tags/设备/画幅/分辨率/题材/色系/风格/编号 `01 / 36`/上一张/下一张/下载/喜欢 全有；下载 `href=/v2/gallery/xinghuan-zhihai.webp`、`download` 文件名正确、`aria-label=下载《星环之海》`；详情页 `download=tianque-xuanyu-16x9.webp`、`aria-label=下载《天阙悬舆》原图（1920×1080）`；`爱 2,684` 点击 → 2,685 / `aria-pressed=true` / `aria-label` 变「取消喜欢…」，取消恢复 |
| 弹层切换 | 首张 星环之海 01/36；→ 云海晨曦 02/36；← 回 星环之海；← 从 01 回绕 风与白茅 36/36；25 次 Tab 不逃出 dialog；焦点环始终可见；Esc 关、遮罩点关（(30,450)）、关闭后焦点回触发卡（`data-open-work="xinghuan-zhihai"`）；精选卡打开 → 天阙悬舆 05/36 |
| 投稿 | 空提交 →「请先留下你的称呼。」`role=alert`、`aria-invalid=true`、`aria-describedby=submitError`、焦点 `submitName`；错误邮箱 →「邮箱看起来不太对，请检查一下。」焦点 `submitEmail`；输入后错误消失；字数 `0/1000` 实时（22 字时 `22 / 1000`）；合法提交 → 成功态（见 UX-N3），焦点 `#submitDone`；关闭 → 解锁 body、焦点回 header 投稿按钮；蜜罐字段 `tabIndex=-1 aria-hidden=true`；再次打开表单重置（源码/QA） |

> 上表中带交互的细项（多选叠加、搜索、空态、加载更多、详情切换、投稿校验）在 12:45 的 `Wr07oW` 快照完整实测；这些逻辑在 12:53 的修复中未被改动（改动只涉及 sticky/like/close/focus/formatCount/landmark），并在最终 build 对受影响路径与几何逐项复验（§2）。最终 build 上直接复验了：吸顶、锚点、空态重置、清空筛选、榜单千分位、桌面弹层 Esc/关闭/焦点、手机 like/axe、手机弹层滚底关闭、手机投稿 Esc/× 焦点、gate 768 布局与 axe、详情页 sticky/axe/404/竖图。

### 4.3 可访问性（axe + 键盘 + 语义）

- **axe-core（WCAG 2.0/2.1/2.2 A+AA + best-practice）**：
  - `/explore`：最终 build 1440 初始 **[]**；390 初始 **[]**，加载全部 gallery 后 **[]**。
  - `/`：最终 build 1440 / 768 / 390 **全部 []**（landmark fix 后；landmarks 见 UX-07）。
  - `/wallpaper/tianque-xuanyu`：最终 build 1440 **[]**、390 **[]**（12:52 快照 axe 亦 []）。
  - 详情弹层：最终 build 桌面/手机 **[]**；投稿弹层（12:45 快照）**[]**。
  - 其它：旧快照发现项（`target-size`、`region`、`landmark-complementary-is-top-level`）均已清零（§2）。
- **标题/alt/图片**：每页唯一 `h1`（explore「每一屏，都值得 一眼惊艳。」；星门 h1 含 aria-hidden 印章；详情页 `天阙悬舆`、404 一个 h1）；explore 标题层级 H1→H2→H3；40 张 `<img>` 全部有非空 alt（0 missing / 0 empty），滚动后 40/40 加载完成（naturalWidth>0），无破图；产品图 alt 同为 `work.alt`（如 `云海之上的中国风未来宫城，金色浑天仪与星环高悬`）。
- **键盘**：Tab 顺序 skip-link → 品牌 → 5 个区块导航 → 搜索 → 星门入口 → 投稿 → 手风琴内容；全站 `:focus-visible` 2px 金色实线可见（审计逐元素 `outlineStyle=solid, 2px`）；`/` 聚焦搜索、`Ctrl/⌘+K` 同效；星门 canvas 可聚焦，方向键旋转、`+/-` 缩放、悬停与聚焦 tooltip 均可用；`#space` 有说明文本与 aria-live 状态；移动菜单 `aria-expanded/aria-controls`、Esc 关闭回 `#menuToggle`；弹层 focus trap / Esc / 遮罩 / 焦点归还均通过。
- **语义/状态**：筛选 chips/设备 tab `aria-pressed` + 计数 `aria-label`；`role=status/aria-live=polite` 的计数与 `01 / 36` 播报；表单 label 关联、`aria-invalid`、`role=alert`、成功 `role=status`；两个 dialog 用原生 `<dialog>` + `aria-modal` + `aria-labelledby`；表单字段均有可访问名。
- **对比度**：axe `color-contrast` 在以上全部页面/弹层 0 violation；正文 15–16px、辅助标签 10–11px 与基线一致（`smallFonts <8.5px = 0`，最终 build 复测）。
- **reduced-motion**：explore 最终 build：`.ticker-track` animation `none`、orbits none、`document.getAnimations()` running=0、`scrollBehavior=auto`（锚点/搜索即时跳转）；星门最终 build：停自转（yawDelta 0）、`spinning=false`、即时进入 384ms（UX-N1：ambient 仍动）；详情页（旧快照，CSS 未变）：animations 0、scrollBehavior auto、download/related 过渡 0s。
- **触控**：手机 like 修复后 axe AA 通过；其余 <44px 目标见 UX-N2（不阻断）。

### 4.4 响应式 / 溢出 / 截断

| 视口 | 实测 |
|---|---|
| 1440×900 | explore scrollW 1440==innerW（scrollH 8239）；星门 innerW=innerH=1440/900、无溢出；详情页 scrollW 1440，无横向溢出/文本截断/越界；弹层 1180×714 居中、无内部滚动；投稿 560×704 |
| 768×1024 | explore 无溢出；featured 2 列、gallery 3 列、菜单折叠为汉堡；星门 hint/控件/CTA 0 重叠（§2 UX-02）；详情页单列 704 宽；弹层 722×771、投稿 560×682；无重叠 |
| 390×844 | 所有页面 scrollW==390；explore scrollH≈9776（旧测）；详情页 scrollW 390；弹层 370×793（`.wd-shell` 内部滚动，高 1066/793）、投稿 363×692、错误出现后仍完整可见（scrollH 720 / clientH 720，错误行 top 625 在视口内）；无水平溢出、无文字截断；菜单 350 宽一列 |
| 溢出候选 | 仅装饰性 `.hero-orbit`、`.ticker-track` 超出并被子容器 `overflow:hidden/clip` 裁掉；文档级 `scrollWidth==innerWidth` 全视口成立，header 恢复 sticky 后亦然 |

---

## 5. 局限

- 本报告是 **UX / 可访问性 / 视觉还原** 独立审查，不替代 QA 的功能回归（QA 最终 `--build` 全量与本审查并行）；未审后台/管理/安全。
- 无真人读屏测试：可访问性依据 axe + 键盘路径 + 可访问名/状态 DOM 检查。
- 未触发真实文件「另存」对话框与服务端 5xx 投稿失败路径；下载链接/`download` 属性、按钮状态已核对，下载计数与失败路径由 QA/接口测试覆盖。
- 旧快照发现期的交互细项已在 12:45 完整走查；最终 build 对 12:53 修复涉及的路径逐项复验（§2/§4.2 末尾说明），未在最终 build 重跑全部 40+ 旧细项。

---

## 6. 证据索引

### 6.1 最终 build `aiap1VkmSIjX9U6VmR6Un`（12:58–13:02）
- 截图：`ux-screens/reverify-explore-desktop-anchor.png`（sticky header + 全部壁纸 active + gallery 顶 96）、`reverify-explore-desktop-scrolled.png`（scroll 800 header 仍 top 0）、`reverify-explore-mobile-library.png`（手机 sticky header + 44px like）、`reverify-explore-mobile-dialog-bottom.png`（滚到底 × 仍在右上角 + 下载 CTA）、`reverify-gate-tablet.png`（768 修复后）、`gate-final-desktop.png` / `gate-final-tablet.png` / `gate-final-mobile.png`、`gate-reduced-motion-final.png`、`wallpaper-desktop-top.png` / `wallpaper-desktop-sticky.png` / `wallpaper-mobile-top.png` / `wallpaper-tablet-top.png`
- 数据：`ux-screens/_audit/audit-reverify.json`（+ `.log`，12:59 最终复验）、`final-probes.json`、`final-audit.json`、`gate-final-axe.json`
- 脚本：`_audit/audit-reverify.cjs`、`final-probes.cjs`、`final-audit.cjs`、`gate-final-axe.cjs`（均可 `UX_BASE=http://127.0.0.1:3100 node …` 复跑；需 `site/node_modules/playwright-core`、`axe-core` 与本机 Chrome）

### 6.2 发现期快照（`Wr07oW` / 12:41–12:53；问题与修复对照用）
- 星门：`gate-desktop.png`、`gate-mobile.png`、`gate-tablet.png`（旧重叠）、`gate-hover-tooltip.png`、`gate-keyboard-focus.png`、`gate-keyboard-zoom.png`、`gate-star-clicked.png`、`gate-canvas-focus.png`、`gate-reduced-motion.png`；`_audit/audit-gate.json`（388/276 粒子、字体、交互、旧 axe）
- 探索页：`explore-desktop-{hero,featured,categories,library,ranking,collections,about,full,anchor-gallery,scrolled-header,skip-link,phone-filter,filter-active,search-train,hero-search-result,empty,all-loaded,dialog,dialog-liked,submit,submit-error,submit-success,ranking-desktop}.png`；`explore-mobile-{hero,full,library,filter-active,empty,menu,anchor-gallery,dialog-top,dialog-bottom,submit-top,submit-bottom,submit-error,quick-keyword}.png`；`explore-tablet-{hero,library,menu,dialog,submit}.png`；`_audit/audit-explore.json`、`audit-responsive.json`、`audit-followups.json`
- 详情页/404：`wallpaper-desktop-full.png`、`wallpaper-tablet-full.png`、`wallpaper-mobile-full.png`、`wallpaper-mobile-phone-top.png`、`wallpaper-mobile-phone-full.png`、`wallpaper-404-desktop.png`、`wallpaper-desktop-skip-focus.png`；`_audit/audit-wallpaper.json`
- 无效并已作废：12:54 `shots-wallpaper.json` 的无样式截图（已由 13:00 的干净版本覆盖）；`_audit/audit-reverify.json` 在 12:57 的 9Y2G 移动段错误（已由 12:59 最终 build 重跑覆盖）。另：12:44 第一次探测时旧 3100 快照的 HTML 引用了已被重建的 chunk，出现无样式/卡片叠字（`audit-explore-partial.json`）；12:45 对重启后的稳定快照重跑，正常截图已覆盖同名文件，**不是产品缺陷**。

### 6.3 关键复现命令（只读）

```powershell
cd D:\BZTEST-网站项目\site
$env:UX_BASE='http://127.0.0.1:3100'
node docs/v2-implementation/ux-screens/_audit/audit-reverify.cjs   # sticky/anchor/axe/ranking/empty焦点/dialog/mobile like/close/submit focus/gate tablet/wallpaper
node docs/v2-implementation/ux-screens/_audit/final-probes.cjs      # reduced gate / spinToggle 名称语义 / wallpaper sticky 轨迹 / 404 / 竖图
node docs/v2-implementation/ux-screens/_audit/final-audit.cjs       # 触控目标统计 / 手机 axe / reduced explore / loadMore 焦点 / 标题结构
node docs/v2-implementation/ux-screens/_audit/gate-final-axe.cjs    # 星门 1440/768/390 axe + 几何 + landmarks
```

---

## 7. 验收意见

- **结论：PASS，可进入本地验收**；以最终 build **`aiap1VkmSIjX9U6VmR6Un`** 为准，**0 个未关闭 blocker**。
- **已知非阻断遗留（Lead 13:05 裁定接受，不在本冻结 build 修复）**：UX-S1 加载完全部 36 张后键盘焦点回 `<body>`；建议进入后续 backlog（`#loadMore` 隐藏前 `#galleryEnd` focus，约数行）。其余 nice-to-have 同样进 backlog，不阻断验收。
- 感谢实现团队对 sticky / 768 / like / 关闭键 / 焦点 / 千分位 / landmark 的快速修复；这些项已在最终 build 一一复验通过。

— ux-reviewer，2026-12-16
