# 浮光宇宙 · 字体子集化（2026-12-17）

> 起点：[上线记录](DEPLOYMENT-2026-12-16.md) §3 的「首载慢」——慢链路 `document.fonts.ready` ≈53 秒，
> 主因之一是 4 套完整字体合计 **51.4 MiB**。
> **状态：本地已 commit（`2497daf`）并验证；未 push，线上仍是 2026-12-16 的 v0.3。**

## 1. 改动一览

| 文件 | 改动 |
|---|---|
| `scripts/subset-fonts.py` | 补上 `Fuguang Display`（zcool 庆科黄油体）；完整源字体改从 `assets/fonts-src/` 读，子集仍写 `public/v2/fonts/` |
| `public/v2/fonts/*.woff2` | 4 套字体按全站实际用字子集化（1362 个字符 + 基本拉丁/标点） |
| `app/globals.css` | 4 个 `@font-face` 全部指向 `.woff2`（原 Serif / Sans / Display 指 ttf） |
| `app/layout.tsx` | `<head>` preload `NotoSerifSC-VF.woff2` + `NotoSansSC-VF.woff2`（每页都用）；只在星门用的 Ancient / Display 不 preload，避免 unused-preload 警告 |
| `assets/fonts-src/` | 新增：4 套完整源字体（`git mv` 出来的 TTF + 从 git HEAD 取回的完整 `ma-shan-zheng.woff2`）。不在 `public/`，不再对外服务 |
| `tests/qa/lib/harness.mjs` | Mac 适配（与字体无关）：Chrome 默认路径、`lsof` + `process.kill` 取代 netstat/taskkill、`/bin/sh` 跑 build、`next start` 子进程 SIGTERM→SIGKILL |
| `tests/qa/explore.suite.mjs` | EX-10 滚动锁断言改为 poll 等锁释放（见 §4） |

- 字体许可（`*-OFL.txt`）仍留在 `public/v2/fonts/`。
- `public/v2/fonts/` 里不再有 3 个完整 TTF；完整源在 `assets/fonts-src/`，重跑子集脚本时用。
- **`/v2/*` 是 `Cache-Control: immutable`（1 年）**：这一次 Noto 的 woff2 是全新 URL，没有旧缓存；
  `ma-shan-zheng.woff2` URL 没变但内容从完整版变成子集（旧访客缓存里的完整版字形一样、无影响）。
  **以后改可见文案再跑子集脚本时，记得换文件名或加版本参数**，否则老访客的 immutable 缓存会继续用旧子集（缺新字）。

## 2. 体积

| 字体 | 改前 | 改后 |
|---|---:|---:|
| `NotoSerifSC-VF` | 25,129,160 B | 556,036 B |
| `NotoSansSC-VF` | 17,773,244 B | 418,812 B |
| `zcool-qingke-huangyou`（Fuguang Display） | 8,328,684 B | 198,452 B |
| `ma-shan-zheng` | 2,708,796 B | 541,660 B |
| **合计** | **53,939,884 B（51.44 MiB）** | **1,714,960 B（1.64 MiB）** |

**−96.8%**（少约 52.2 MB）。子集脚本报告 4 套字体 CJK missing=0。

按页面实际加载（Playwright 本地统计的字体响应）：

| 页面 | 字体 | 字节 |
|---|---|---:|
| `/` | 4 套全用 | 1,714,960 B |
| `/explore` | Serif + Sans + Display | 1,172,296 B |
| `/wallpaper/xinghuan-zhihai` | Serif + Sans | 974,848 B |

## 3. 验证

- `npm run typecheck`：0 错误；`npm run build`：成功，BUILD_ID `wdTLSRX28fvKQ_u7xFTNW`。
- 本机 headless Chrome / Playwright：三页 `document.fonts.ready` 分别约 65 / 115 / 54 ms
  （同机子集后、加 preload 前的测值 158 / 144 / 66 ms；本机没有复现线上 53 秒的跨境慢链路，只作参考）。
  字体请求均为 200 且只有 `.woff2`；console error / warning 0。
  `document.fonts.check` 对当页用到的字体为 true。
- **全量 QA：84 / 84 PASS，0 fail，0 skip**（`tests/artifacts/qa-results.json`，`tests/artifacts/runner.log`）。
  - 第一次跑：83 PASS / 1 FAIL（EX-10 滚动锁，见 §4），存档 `tests/artifacts/qa-results-20261217-font-run1.json`。
  - 第二次（修完断言等待后）：84 / 84 PASS。

## 4. 复跑时遇到的两件 Mac 环境事（与字体无关）

1. **QA harness 原本只有 Windows 路径**：默认 Chrome 路径写死 `C:/...`、用 `netstat`/`taskkill`、
   `cmd.exe` 跑 build。本轮在 `tests/qa/lib/harness.mjs` 加了平台分支（`lsof -ti tcp:<port> -sTCP:LISTEN`
   + `process.kill`；`/bin/sh -c 'npm run build'`；`child.kill('SIGTERM')` 3 秒后 `SIGKILL`）。
2. **EX-10 的滚动锁断言有时序窗口**：按 Esc 后原生 `close` 事件是排队派发的，
   `dialog.open` 变成 false 的瞬间 `html.fg-scroll-locked` 还在，约 2ms 后 `handleNativeClose`
   才同步移除。用 MutationObserver 连续实测到
   `open=false / locked=true` → ~2ms → `locked=false` → close event。
   原测试在 `dialog.open === false` 的第一帧就断言「无锁」，属于测试时序敏感（Windows 之前是碰巧过）。
   产品行为没问题，测试改成 poll 等锁真正移除；打开时加锁也改成 poll（同理由：React effect 在下一拍）。
   - 首次运行的失败详情在 `tests/artifacts/qa-results-20261217-font-run1.json`（EX-10）。

## 5. 以后改文案怎么办

```bash
pip3 install --user fonttools brotli          # 本次装了 fonttools 4.60.2 / brotli 1.2.1
python3 scripts/subset-fonts.py --check       # 只看缺字
python3 scripts/subset-fonts.py               # 用 assets/fonts-src 的完整源重做 woff2
npm run typecheck && npm run build
node tests/qa/run-all.mjs --no-build          # 全量 QA
```

改了可见文案后必须重跑（字集是编译期收集的）；同时按 §1 的提醒换字体 URL 版本，
否则 immutable 缓存会拦住老访客的新字。

## 6. 未做 / 待办

- 已本地 commit `2497daf`；**未 push、未部署**。push 到 `main` 会触发 Vercel 生产部署，等老板点头。
- 上线后要复测线上首载（上次慢链路的 53 秒 fonts.ready 预期大幅下降；但跨境 TTFB 仍是变量）。
- 上线记录 §6 的其它遗留（CSP/HSTS、监控告警、备份、高并发写 503、演示数据）不在本轮范围。
