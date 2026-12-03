# Hallmark 設計原則 POC（首頁＋信貸試算頁）

分支：`feat/hallmark-poc`。範圍：只改視覺／版面，**不改任何計算邏輯、資料、文案或行為**。

## 1. 來源與授權

- 來源：[Nutlope/hallmark](https://github.com/Nutlope/hallmark)（審查 commit `04977e1`，v2.0.0），授權 **MIT**（Copyright (c) 2026 Hallmark contributors）。
- 使用方式：僅當「設計指引」，讀其 `SKILL.md`、`references/craft.md`、`layout.md`、`gates.md`、`flow.md § App screens` 後以人工套用。**未安裝、未執行其任何腳本，未複製其程式碼、字型、圖片或主題 CSS。** 因此本 PR 不含需另行標示的第三方檔案；來源與授權仍在此與 `hallmark-poc.css` 檔頭註明。
- 安全審查摘要（完整版：[`docs/hallmark-poc/hallmark-review.md`](hallmark-poc/hallmark-review.md)）：
  - 無 `postinstall`／生命週期腳本、無相依套件；無遙測／分析；無混淆碼；無 `eval`／動態遠端執行。
  - 對外連線僅兩處且皆為使用者主動、opt-in：`imagegen.mjs`（需自設 `TOGETHER_API_KEY`，呼叫 api.together.xyz）與 `theme.mjs photos --save`（程式內白名單僅 upload.wikimedia.org）。
  - `install.mjs`／`install-hook.mjs` 會寫入使用者 `~/.claude` 等設定（改設定的副作用）→ 本 POC 不執行。
  - 官網 demo 主題含 Google Fonts／Fontshare 連結 → 本 POC 不採用任何外部字型，維持零第三方請求。
  - 結論：**通過，MIT 可重用，無可疑項目。**

## 2. 套用的 Hallmark 原則與頁面

| 原則（出處） | 首頁 | 信貸試算頁 |
| --- | --- | --- |
| 顏色／字級／間距走 token，樣式區不出現色碼（Floor 1） | ✅ `--hm-*` | ✅ |
| 不用 `transition: all`、不動畫 width／height／top／left；`prefers-reduced-motion` 後備（Floor 2、7） | ✅ | ✅ |
| 標籤用內文字體小一級、不加粗強調色、不大寫（Floor 9，樣式層面） | ✅ eyebrow 弱化 | ✅ 卡片標籤、表頭 |
| 一頁一個主要動作／招牌（Signature） | ✅ 房貸 30／40 年範例成為唯一實心主按鈕 | ✅ 每月還款金額為最大主數字 |
| 容器單一配方、不做卡中卡（Page invariants、Floor 11） | ✅ 區塊改細線分隔 | ✅ 表單／圖表／表格同一圓角層級 |
| 首屏標題＋一句＋主要動作可見（Floor 12）、行寬受限（Floor 14） | ✅ 1280×800 內可見 | ✅ lead ≤62ch |
| App 畫面：密度為設計、控制 ≥44px 命中、狀態齊備、tabular 數字（flow § App screens） | — | ✅ hover／focus／invalid／disabled／active |
| 控制元件邊框對比 ≥3:1 | ✅ 搜尋框 | ✅ 輸入框（`#9eb0af` 2.26:1 → `#7d9291` 3.29:1） |

- 首頁（`/`）：Hero 放大、去框；區塊改細線；房貸範例為招牌；工具卡平面化、6 欄格線（3＋2，無孤兒卡）；步驟加細線與 tabular 數字。
- 信貸試算頁（`/tools/personal-loan/`）：選它的理由：涵蓋表單、核心／次要結果卡、圖表、逐期表、方案比較，是全站共用元件最完整的代表；比房貸單純、e2e 風險低。主數字最大、次要資訊用第二中性色平面；桌機表單欄黏頂（高度不足時表單自身可捲動）。

### 實作方式（可一鍵還原）
- `BaseLayout.astro` 僅 +5 行、改 1 行：依 `Astro.url.pathname` 為 `/` 與 `/tools/personal-loan/` 加 `<body data-design="hallmark">`，並 import `src/styles/hallmark-poc.css`。
- `hallmark-poc.css` 的所有選擇器都以 `[data-design='hallmark']` 為前綴；其他頁面（含其他 4 個工具、文章、指南）不受影響（以檢查腳本驗證建置後 7 個代表頁面的 `data-design` 屬性：只有兩頁為 `hallmark`）。
- 沒有修改 `src/lib/**`、`src/scripts/**`、`src/content/**`、任何 `.astro` 頁面或元件的文案／DOM。
- 未改文案層級的 Hallmark 發現（需另案決定）：eyebrow「教學指南 · 從零開始」的中點串接、連結文字黏著的 `→`、「我想知道…」入口晚於房貸與指南區塊（需調整 DOM 順序）。

## 3. 前後截圖

`docs/hallmark-poc/`：`before-*.png`／`after-*.png`，共 8 張（首頁、信貸試算頁 × 桌機 1440 × 手機 390，整頁）。以 Playwright（Chromium）擷取，`reducedMotion: reduce`；四張 after 與 before 皆無水平捲動（scrollWidth＝clientWidth）。

## 4. Impeccable（偵測／critique／polish）

沿用本專案的 `.agents/skills/impeccable`（v0.1.18，telemetry 關閉：`IMPECCABLE_TELEMETRY=off`＋`.impeccable/config.json`），指令：`./.agents/skills/impeccable/scripts/impeccable detect --json http://localhost:4322/<path>`，對象為 `npm run build` 後 `serve-dist` 的靜態產物。

### Detect：before → after

| 目標 | Before | After |
| --- | --- | --- |
| `/` | 0 findings | 0 findings |
| `/tools/personal-loan/` | 1 warning：`first-viewport-column-overflow`（`div.tool-workspace`：結果欄高度 173% 視窗，表單欄僅 88%，首屏留白） | **0 findings**（表單欄黏頂，消除留白） |
| `src/styles/hallmark-poc.css`（靜態） | — | 0 findings |

### Critique（⚠️ DEGRADED: single-context（本次執行環境沒有可用的 sub-agent 工具，Assessment A／B 依序在同一情境執行；與 PR #21 做法一致））

Assessment A（設計審視，先於 detector 輸出）：
1. 首頁原本 6 個等重白卡堆疊，沒有主從；→ 改為房貸範例單一招牌＋細線節奏。✅
2. 工具卡 5 張在 3 欄格線出現 2 張孤兒；→ 6 欄 3＋2。✅
3. 結果卡三張等重，主數字（每月還款）不突出；→ 第一張整列放大。✅
4. 輸入框邊框對比 2.26:1 低於非文字元件 3:1；→ 3.29:1。✅
5. 未處理（文案／DOM 層級，超出本 POC）：eyebrow 中點、`→`、入口問句順序。⏭
6. 正面：skip link、麵包屑、註記與免責、揭露全部保留；DOM／tab 順序未改。

Assessment B（量測／偵測）：
- 水平溢位：320／390／768／1280／1440 寬兩頁皆 `scrollWidth == clientWidth`。
- 首頁 1280×800：標題、副標、搜尋框（底部 y=298）皆在首屏。
- 對比：`--muted` 於 `--hm-surface-2` 6.09:1、墨色於第二中性色 14.16:1、`--accent-strong` 於白 9.04:1。
- 頁內 <24px 的連結皆為句中行內連結（既有樣式，WCAG 2.5.8 行內例外）；獨立按鈕／輸入框維持既有 ≥44px，核取方塊以 `label`（min-height 44px）擴大命中。

### Polish（一輪）
- 發現：桌機黏頂的表單在視窗高度不足（例 1440×700）時，底部「重新試算」會被截掉無法觸及。→ 加 `max-height: calc(100vh - header - 24px)` 與 `overflow-y: auto`（同右側推薦欄做法），並限制 `min-height: 640px` 才啟用。以 Playwright 驗證：700px 高時表單可自行捲動；900px 時完整顯示。重跑 detect 仍為 0 findings。

## 5. 驗證（指令、結果、基準 `main@9a33301`）

| 指令 | Before（main） | After（本分支） |
| --- | --- | --- |
| `node scripts/check-seo-changes.mjs` | PASS | PASS |
| `npm run check`（astro check） | 0 errors／0 warnings | 0 errors／0 warnings |
| `npm run lint` | PASS | PASS |
| `npm test`（vitest） | 16 檔／**159** 通過 | 16 檔／**159** 通過 |
| `npm run build`（含 SEO 產物檢查） | PASS | PASS |
| `npm run test:e2e`（Playwright，桌機＋手機） | **158** 通過 | **158** 通過 |
| `git diff origin/main...HEAD -- src/lib src/scripts src/content` | — | 空（未動邏輯、資料、文案） |

e2e 的 `capture-screenshots.spec.ts` 會覆寫已追蹤的 `artifacts/screenshots/**`，每次跑完皆 `git checkout -- artifacts`，本 PR 不含這些檔案變動。
