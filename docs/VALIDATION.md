# Larry Lab 本輪缺陷收尾與驗收補強驗證紀錄（VALIDATION REPORT）

## 2026-12-12｜PWA 安裝支援

- 基礎版本：`6f882cb306fd80c0bb46e0f1fa0210263946aa1e`。範圍只包含 Larry Lab 的安裝資訊、圖示與斷線提示，不調整工具、版面、主題或發布平台。
- 通過：`npm ci`、`npm run check`（0 錯誤、1 項既有提示）、`npm run lint`、`npm test`（181 項）、`npm run build`（含 SEO／指南產物檢查）。
- 通過：`playwright test tests/e2e/pwa.spec.ts`（本機 Chromium 替代執行檔，桌機與 Pixel 5 模擬共 4 項）。涵蓋首頁／工具頁 manifest、四個 PNG、service worker 接管、斷線提示、同路徑重新載入與空的 Cache Storage。另核對 maskable 的 40% 半徑安全區。
- 待驗證：正式 Cloudflare 站點的安裝與 Android 實機主畫面。Larry Lab 需要連線載入，不提供離線試算；瀏覽器的既有本機儲存行為沒有改動。

## 2026-12-07｜時代人生遊玩網址修正

- 變更提交 `a4acc2d`：關於頁的遊玩入口改用 `play.larrykang.com`，原始碼入口與主選單不變。
- 本機通過 `npm ci`、`npm run check`（0 錯誤、1 項既有提示）、`npm run lint`、`npm test`（159 項）、`npm run build`、SEO 差異審核與 `npx playwright test tests/e2e/about-projects.spec.ts`（桌機、手機共 4 項）。遊玩網址回應 HTTP 200。
- 本紀錄寫入時尚未發布正式站；CI 與部署狀態見 [PR #40](https://github.com/Larry-kang/larry-lab/pull/40)。

## 2026-12-06：關於頁增加《時代人生》

- 基礎版本：`f4de186`；程式及測試提交：`61c7fd9`。新增「其他作品」於作者簡介之後，只連至公開遊戲及該獨立儲存庫，不加入首頁、主選單或試算工具。
- 本機執行 `npm ci`、`npm run check`（0 錯誤、既有 1 項提示）、`npm run lint`、`npm test`（159 項）、`npm run build`（31 頁及 SEO 產物）及 `SEO_BASE_SHA=f4de186 node scripts/check-seo-changes.mjs`，均通過。
- 完整瀏覽器測試：185 項通過，1 項既有的手機滑鼠懸停測試按設計跳過。新測試涵蓋 1440 px 桌機與 360 px 手機、雙主題、鍵盤聚焦、正確網址和首頁／工具列表不出現遊戲。因下載端不可達，使用未提交的本機設定，改用 Chromium 158 執行。
- 兩個外部目的地各自回應 HTTP 200。編寫本紀錄時只驗證本機，正式環境未驗證。

## 2026-12-05：全站 UI／UX 健檢與第一批修復

基礎 `70f5ab5`（正式站 PR #31）；本紀錄所在提交為修復版。使用 Impeccable 的 critique／audit 方法做唯讀檢查；本次單一上下文，未做雙代理盲評。以正式站 24 條 sitemap 路由、贊助頁、既有頁尾文章索引與 404 為範圍，搭配 Chromium 桌機／手機截圖、主流程操作、axe 與 Impeccable 靜態及已渲染樣本檢查。性能現地數據與實機螢幕閱讀器未測，不宣稱 WCAG 全面合規。

| 驗收 | 重現與修復 |
| --- | --- |
| UX01：首頁搜尋 | 原 390×844 下搜尋 FIRE 僅顯示命中數，退休卡片位於 y≈1118。將現有工具清單移到搜尋欄下方；鍵盤、空結果與清除沿用。 |
| UX02：工具結果 | 房貸輸入改為一千萬元後，結果仍附「虛構範例」。改為「依目前輸入估算」，保留預設方案名、計算及數值；新增鍵盤可達、會移焦的結果捷徑。 |
| UX03：無障礙 | 確認跳到主要內容在聚焦且懸停時比對度約 1.7:1，修復為白字。推薦與支持的複製按鈕讓無障礙名稱包含可見文字；支持按鈕可直接辨認幣種和網路。 |
| UX04：內容入口 | 頁尾改連公開教學而非舊草稿索引，不刪內容、不改已知網址。推薦總覽保留完整清單，只移除共用重複面板；支持頁也移除推薦面板，Ethereum 主網收在備用選項。 |
| UX05：回歸 | 27 條路由共 86 次視口檢查（360／390／1440 與選定 768），404 回應符合預期，未發現全頁溢出或 JS 例外；16 個代表頁面的 axe WCAG 規則檢查未回報違規。 |

本機驗證：型別 0 錯誤、lint 通過、159 項單元、31 頁建置；桌機／手機端對端 169 項通過，1 項手機的滑鼠懸停驗證按設計跳過（桌機已通過）。使用暫用的 Chromium 158 路徑，未提交本機設定或測試生成的圖檔。

保留後續方向：在試算工具的表單與摘要增加更清楚的主次配置，讓桌機高度不對稱的工作區更容易掃讀；文章與方法頁維持現有資料可信度，不為增添視覺效果引入外部追蹤、字型或框架。


## 2026-12-05：支持 Larry Lab

範圍：本紀錄所在提交，基礎 `9a33301`，分支 `feat/support-page`。不調整試算、推薦或部署設定。

| 驗收 | 結果 |
| --- | --- |
| S01：頁尾入口 | 通過：首頁、房貸頁保留原本導覽並連到 `/support/`，收款地址只放支持頁與其 QR 資產。 |
| S02：幣種、網路與地址 | 通過：Base／原生 USDC、TRON／USDT、Ethereum 主網／USDC（備用）分開標示；校驗兩組地址、解碼兩張 QR Code，與頁面一致。 |
| S03：桌機、手機與隱私 | 通過：1440px／360px 截圖檢視；複製、鍵盤、失敗時手動複製、圖片載入、無整頁橫向溢出，且支持頁載入與複製期間未出現跨站請求。支持頁為 noindex，不加入 sitemap／llms.txt／公開內容目錄。 |
| S04：交付界線 | 工作分支只供 PR 審查；提交訊息使用 Cloudflare Pages 略過標記，不合併、不手動部署。真實轉帳未執行。 |

本機驗證（Node.js 24.22.3）：`npm ci`、`npm run check`（0 錯誤、既有 1 項提示）、`npm run lint`、`npm test`（159 項）、`npm run build`（31 頁，SEO 與指南產物皆通過）、`npm run test:e2e -- --config=playwright.local.config.ts --workers=2`（162 項）。因 Playwright 瀏覽器下載端無法存取，端對端測試以未提交的本機設定改用 Chromium 158，未修改儲存庫測試設定。


> 2026-11-17 教學指南與 Agent 閱讀整合版：九篇 ether.fi 指南、隱藏技術入口、保留主線四篇文章草稿與介面修正；159 單元、156 E2E、型別、lint、建置及 SEO 審核通過。版本與邊界見 [本輪驗收](CONTENT_AGENT_VALIDATION.md)，實際 GitHub／Cloudflare 發布追蹤見 [PR #27](https://github.com/Larry-kang/larry-lab/pull/27)。下方為歷史紀錄，不代表本輪狀態。

> 2026-10-29 文章區 MVP + ether.fi 新手系列（分支 `feat/articles-etherfi-mvp`，驗證 commit 為本筆紀錄所在提交）：content collection `articles`、文章頁／系列頁（目錄、適合對象、前置知識、上下篇）、推薦區塊由 `recommendations.json` 讀取、推薦總覽 ether.fi 卡片「閱讀介紹」、sitemap／llms／JSON-LD 由內容產生；三篇文章為草稿（status draft），作者經驗與截圖為 `TODO(作者後補)`。`npm run check`（0 錯誤）、`npm run lint`（0 錯誤）、`npm test`（15 檔 155 項通過）、`npm run build`（16 頁，SEO 產物 15 條 sitemap PASS）、`SEO_BASE_SHA=645efc0 node scripts/check-seo-changes.mjs`（PASS）、`npx playwright test`（150 項通過）。未 push、未開 PR、未部署（NOT RUN）。

> 2026-10-23 Firstrade 推薦整合：推薦總覽、側欄與手機面板同步 18 項；型別／lint、149 單元、建置／SEO、140 E2E 通過。來源、人工版面核對、審查與發布追蹤見 [FIRSTRADE_REFERRAL.md](FIRSTRADE_REFERRAL.md)。

> 2026-10-22 部署診斷更正：Cloudflare 後續收到四筆 `github:push`，先前不是完全未觸發，而是事件延遲及一筆初始化環境逾時。證據、復原計畫及自動部署驗收見 [DEPLOYMENT_TRIGGER_DIAGNOSIS.md](DEPLOYMENT_TRIGGER_DIAGNOSIS.md)。本輪只修正發布紀錄及驗證程序，不修改網站程式、計算、權限或付費設定。

> 2026-10-21 工具操作體驗改善：148 項單元測試、140 項 E2E、型別檢查、lint、建置與 SEO 產物檢查通過。九項需求、審查及側邊瀏覽器證據見 [TOOL_UX_VALIDATION.md](TOOL_UX_VALIDATION.md)。

> PR #12 已合併為 `4a35c124a8443aef4cf2ee58ff4f979e7572248e`，Cloudflare deployment `806708c8-9e0e-4693-80ef-e13bf32e4349` 於 2026-10-21 23:25:56（台北時間）成功。五工具側邊瀏覽器操作、11 路由 HTTP 200、安全標頭、404 及 17 項推薦資料查核通過；正式 JS／CSS SHA256 與已測產物一致。本次 Git 自動事件未建立部署，改以既有 Pages Git 建置 API 觸發同一 main；自動事件原因 UNKNOWN，不能據此宣稱後續每次合併必定自動發布。

> 2026-10-20 樂天與將來銀行新增開戶連結，保留推薦碼；139 項單元測試、106 項 E2E 與建置通過。驗證 commit 為本筆紀錄所在提交，詳細結果見 [BANK_REFERRAL_LINKS.md](BANK_REFERRAL_LINKS.md)。

> SEO／GEO 第一階段新增集中工具說明、靜態問答、JSON-LD、llms.txt 與 sitemap 日期的自動同步。版本與檢查證據見 [SEO_VALIDATION.md](SEO_VALIDATION.md)，後續更新規則見 [SEO_MAINTENANCE.md](SEO_MAINTENANCE.md)。此項不改試算公式，也不宣稱已被搜尋引擎索引或 AI 引用。

> 2026-10-17 品牌識別、17 項官方推薦 Logo、高密度側欄與正式產品文案整理更新：PR #7（`e870d1570b88c558f19410b6cccadb1a5ac436b1`）與 PR #8（合併至 `main` 為 `038e939a003a280a5e9dc68fb085a2cf1f34c0be`，Cloudflare Pages 正式部署 `bf84e301-2351-4a47-98b4-39e2ca5d1be2`）已依序完成 17 項推薦資料整合與 `bankee`／`bybit` 新版連結啟用。後續分支 `feat/brand-logos-and-product-polish`（驗證 commit `1bbac6bdd87623ab1b1030dd79a9540362773f35`）進一步整合 Larry Lab「Geometric L」品牌素材（Header SVG 標誌、Favicon、Apple Touch Icon 與 `1200x630` Open Graph 預覽圖 `/og-image.png`）、補齊全部 17 項推薦平台之本機官方品牌圖示（`/logos/<id>.png`）、將 `HOYA BIT` 歸入「台灣交易所」（五大分類筆數為 6／1／3／5／2）、將桌機側欄與手機可折疊面板升級為依分類完整呈現全部 17 項之高密度單行列表（且按鈕維持 `>= 44px` 觸控高度），並移除關於頁與公開卡片中之內部開發技術架構與 AI 協作說明段落（於關於頁作者簡介保留精簡規格與 AI 協作分工單句）。於本分支重新執行 `npm run check`（64 檔 0 錯誤）、`npm run lint`（0 錯誤）、`npm test`（11 檔 133 項單元測試通過）、`npm run build`（12 頁靜態輸出）、`npm run test:e2e`（102 項 E2E 測試通過）。詳細連結查核結果見 `docs/REFERRAL_INTEGRATION_PLAN.md`，正式部署與線上驗證見 `docs/DEPLOYMENT.md`。
>
> 2026-10-17 首次部署更新：使用者已授權合併及免費部署；PR #5 → #4 → #3 已依序合併，各層最新 CI 通過。正式網站為 <https://larry-lab.pages.dev/>，首次部署 `08fc5ec`，網址收尾部署 `f992e3a`（PR #6）。以下 2026-10-16「未授權／尚未部署／UNKNOWN」為當時的歷史紀錄，現況以 `docs/DEPLOYMENT.md` 為準。

日期：2026-10-16
分支：`feat/mortgage-ux-accuracy`
基礎 Commit：`64865a0852af2e77b33b9a04c04178993098ac46`（含本輪交付整理修改）
環境：Node.js v24.11.1 / Windows PowerShell / Astro 7.3.8 / Playwright 1.64.1 / Vitest 5.0.4

---

## 1. 驗證總結 (Executive Summary)

狀態維度判定：
- **已實作 (Implemented)**：全數完成（A01–A14, V11-01–V11-14, M12-01–M12-11 程式碼已完整實作）
- **已驗證 (Verified)**：工程與自動化驗收全數通過（62 檔型別檢查、代碼風格檢查、133 項單元測試、12 頁靜態建置、94 項端對端測試全數 PASS）
- **可合併 (Merge-Ready)**：**判定為可合併候選 (MERGE-READY CANDIDATE)**，所有缺陷與回歸已關閉，測試與文件齊備，無阻擋性問題
- **已部署 (Deployed)**：**尚未部署 (NOT_DEPLOYED)**，未獲正式部署授權，未串接 Cloudflare Pages

執行結果：
- **Astro 型別與模板檢查 (`npm run check`)**：通過 (62 files, 0 errors, 0 warnings, 1 hint)
- **ESLint 代碼規範檢查 (`npm run lint`)**：通過 (0 errors, 0 warnings)
- **Vitest 單元與合約測試 (`npm test`)**：通過 (11 檔 133/133 tests pass, 100% 成功，包含房貸等值利率、投資組合累積獨立手算/正報酬推導、退休零報酬逐月現金流核算)
- **Astro 靜態建置 (`npm run build`)**：通過 (12 條靜態路由全數生成於 `dist/`，包含 `dist/_headers`)
- **Playwright 端對端測試 (`npm run test:e2e`)**：通過 (94/94 tests pass，涵蓋 Desktop 1440x900 與 Mobile 360x740，實測五工具真實 CSV 下載與解析比對)
- **畫面與首屏截圖歸檔**：通過 (產出桌機 1440x900 初始未捲動首屏截圖 `tool-mortgage-initial-fold.png` 及全頁截圖存於 `artifacts/screenshots/`)
- **真人易用性探索測試**：誠實標記為 **未執行 (NOT RUN)**，不假冒或捏造受測者數據。
- **真實 200% 原生瀏覽器縮放**：誠實標記為 **未執行 (NOT RUN)**。
- **外部官方網站交叉比對**：標記為 **外部未知 (UNKNOWN)**。

---

## 2. 靜態型別與模板檢查 (Type Check)

執行指令：
```bash
npm run check
```

實際輸出：
```
> larry-lab@1.0.0 check
> astro check

19:18:51 [types] Generated 95ms
19:18:51 [check] Getting diagnostics for Astro files in [repo-root]...
Result (62 files):
- 0 errors
- 0 warnings
- 0 hints
```

---

## 3. 代碼風格與語法檢查 (Lint)

執行指令：
```bash
npm run lint
```

實際輸出：
```
> larry-lab@1.0.0 lint
> eslint .

(Exit code: 0, 無任何錯誤或警告)
```

---

## 4. 計算核心與獨立數學推導單元測試 (Unit Tests)

執行指令：
```bash
npm test
```

實際輸出：
```
> larry-lab@1.0.0 test
> vitest run

 ✓ tests/unit/portfolio.test.ts (13 tests)
 ✓ tests/unit/retirement.test.ts (18 tests)
 ✓ tests/unit/pledge.test.ts (12 tests)
 ✓ tests/unit/v11-independent-math.test.ts (12 tests)
 ✓ tests/unit/loan.test.ts (9 tests)
 ✓ tests/unit/tools-meta.test.ts (5 tests)
 ✓ tests/unit/mortgage.test.ts (24 tests)
 ✓ tests/unit/lib.test.ts (21 tests)
 ✓ tests/unit/mortgage-p0.test.ts (1 test)
 ✓ tests/unit/reproduce-defects.test.ts (8 tests)
 ✓ tests/unit/m12-mortgage-acceptance.test.ts (10 tests)

 Test Files  11 passed (11)
      Tests  133 passed (133)
   Duration  605ms
```

### 關鍵獨立數值推導驗證摘要 (`v11-independent-math.test.ts` & `reproduce-defects.test.ts`)
1. **房貸 (V11-04 & M12)**：
   - P=120,000, 12期, 0%, 費用0：月付金 = 10,000，總利息 = 0，期末餘額 = 0，各期償還本金加總誤差 <= 0.01 元。
   - 3期寬限：前 3 期月付 = 0，後 9 期月付 = 13,333.333333 元，總本金加總 = 120,000 元。
   - P0 首期修復：120,000/12期/12% 本金均攤首期為 NT$11,200（非中段 10,600）。
   - 雙向利率同步：fixedRate 與 segments[0].annualRate 同步連動，頁籤徽章與比較表即時反映 5%。
   - 真正首期對齊：預設方案 2 寬限期首期嚴格顯示 NT$16,000，寬限後首期 NT$37,337，最高月付 NT$39,203。
   - 等值利率判等：`fixedRate="2.20"` 與 `segments[0].annualRate="2.2"`、`0` 與 `0.0` 依嚴格數字解析規則成功匯入；`2.2` 與 `5` 判定衝突拒絕；非法字串（`2.2abc`、`NaN`、`Infinity`）及超出範圍（`-1`、`101`）嚴格拒絕。
2. **信貸 (V11-05)**：
   - P=100,000, 12期, 6%, 費用0：月付 = 8,606.642970708 元，總利息 = 3,279.715648499 元，有效年化成本 = (1.005)^12 - 1。
   - 費用提高時：可用金額減少且有效年化成本上升。
3. **股票質押 (V11-06)**：
   - V=1,000,000, L=600,000, 警示130%, 目標166%：門檻市值 = 780,000 元，可跌 22%；下跌 30% 後市值 700,000 元，現金還款 178,313.253012 元或追加合格證券 296,000 元均能精確回復至 166% 維持率。
   - 借款為 0 時呈現無負債安全邊界，維持率與跌幅門檻為 N/A，不發生除以零。
4. **退休試算 (V11-07 & 計算契約第 134 行)**：
   - 59歲、60歲退休、終止61歲、資產 60,000 元（非 600,000 元）、月投 5,000 元、月支 10,000 元、利率與通膨 0%：今天退休本金 240,000 元，目標年齡退休本金 120,000 元，預估資產 120,000 元，每月應存 5,000 元，最早可退休年齡 60 歲。
   - 逐月現金流與資產獨立核算：0月 (60,000 元) -> 6月 (90,000 元) -> 12月 (120,000 元) -> 13月 (110,000 元) -> 18月 (60,000 元) -> 24月 (0 元)，手算與模型數值完全閉合。
5. **投資組合 (V11-09 & 計算契約第 175 行)**：
   - 配置模式：資產60,000跌20%、40,000跌10%、負債30,000：壓力後總資產 84,000 元，淨值 54,000 元。
   - 累積模式權重：目標權重相加 60% + 30% = 90%：系統拒絕計算並顯示 `目標權重總和須等於 100%`，絕不進行擅自修改權重的自動正規化。
   - 累積模式零報酬手算：期初 120,000 元（W=120k，非 10 萬元）、每月投入 1,000 元（C=1k，非 1 萬元）、期間 2 年 (Y=2)、兩資產各 50% 且報酬率 0%：第 0 年 120,000 元 / 第 1 年 132,000 元 / 第 2 年 144,000 元，累計收益均為 0 元。
   - 累積模式正報酬契約獨立推導：期初 100,000 元 (W=100k)、每月投入 0 元 (C=0)、期間 2 年 (Y=2)、單一資產年化 12% (r=12%)：第 1 年期末 112,000 元 (收益 12,000 元)，第 2 年期末 125,440 元 (收益 25,440 元)，年化複利終值精確吻合。

---

## 5. 靜態建置輸出與安全標頭 (Build & Headers)

執行指令：
```bash
npm run build
```

實際輸出：
```
> larry-lab@1.0.0 build
> astro build

22:24:20 [build] output: "static"
22:24:20 [build] directory: ./dist/
22:24:20 [build] Building static routes...
22:24:20   ├─ /404.html
22:24:20   ├─ /about/index.html
22:24:20   ├─ /methodology/index.html
22:24:20   ├─ /privacy/index.html
22:24:20   ├─ /recommendations/index.html
22:24:20   ├─ /tools/mortgage/index.html
22:24:20   ├─ /tools/personal-loan/index.html
22:24:20   ├─ /tools/portfolio/index.html
22:24:20   ├─ /tools/retirement/index.html
22:24:20   ├─ /tools/stock-pledge/index.html
22:24:20   ├─ /tools/index.html
22:24:20   ├─ /index.html
22:24:20 ✓ Completed in 88ms.
22:24:20 12 page(s) built in 528ms
22:24:20 Complete!
```

### 安全標頭檔案查核
- 原始設定檔：`public/_headers`
- 建置產物：`dist/_headers`
- 規則內容：
  ```
  /*
    X-Content-Type-Options: nosniff
    X-Frame-Options: DENY
    Referrer-Policy: strict-origin-when-cross-origin
    Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none';
  ```
- 本機預覽測試透過 `scripts/serve-dist.mjs` 解析此規則套用標頭，與 Cloudflare Pages 部署行為一致。

---

## 6. 端對端與無障礙測試 (E2E Tests)

執行指令：
```bash
npm run test:e2e
```

實際輸出：
```
Running 94 tests using 1 worker
  94 passed (1.0m)
```

測試涵蓋情境與驗證證據：
1. **桌機初始首屏物理視口可見 (`FOLD-CORE-VERIFY`)**：
   - 1440x900 解析度下，在任何點擊、聚焦或捲動之前，嚴格驗證 `scrollY === 0`。
   - 表單採用雙欄響應式網格 (`.tool-workspace`)，基本輸入（本金計算模式 select）與三項核心結果卡片 (`.card-featured`) 及其標籤、數值物理位於視口內 (`toBeInViewport()`)。
   - 手機 360x800 解析度下維持單欄堆疊，未捲動前首個基本輸入物理位於視口內。
2. **「查看結果」按鈕獨立捲動驗證 (`CALC-BUTTON-SCROLL-VERIFY`)**：
   - 在堆疊版型下點擊「查看試算結果 ↓」，驗證頁面產生實質捲動 (`scrollY > 0`) 且 `#results-heading` 獲得焦點並進入視口。
3. **五大工具 CSV 深度數值驗收 (`CSV-DEEP-ALL5`)**：
   - 嚴格遵循 RFC 4180 解析雙引號、逗號與換行，且正確處理防公式注入之轉義單引號。
   - **房貸 CSV**：361 列，本金加總 9,600,000 元、利息加總 3,522,461 元、末期剩餘本金嚴格為 0。
   - **信貸 CSV**：61 列，本金加總 500,000 元、末期剩餘本金嚴格為 0。
   - **質押 CSV**：6 列，核對 5 種情境（-10%, -20%, -30%, -50%, 自訂 -40%）之維持率（1.5, 1.3333, 1.1667, 0.8333, 1.0）、市值、淨值與追加擔保品金額。
   - **投資組合 CSV（配置模式）**：4 列，股票 600k 權重 0.6 衝擊後 480k；債券 300k 權重 0.3 衝擊後 285k；現金 100k 權重 0.1 衝擊後 100k。
   - **投資組合 CSV（累積模式預設）**：22 列，第 0 年 500,000 至第 20 年 5,300,000 投入與複利終值獨立核對。
   - **投資組合 CSV（累積模式零報酬手算補強）**：4 列，期初 120,000 元、每月投入 1,000 元、期間 2 年、報酬 0%：第 0 年 120,000 元 / 第 1 年 132,000 元 / 第 2 年 144,000 元，累計收益均為 0 元，真實下載檔案與手算值完全一致。
   - **投資組合 CSV（累積模式正報酬契約推導補強）**：4 列，期初 100,000 元、每月投入 0 元、期間 2 年、年化 12%：Year 0 100,000 元 / Year 1 112,000 元（收益 12,000 元）/ Year 2 125,440 元（收益 25,440 元），真實下載檔案與複利終值推導完全一致。
   - **退休 CSV（預設情境）**：662 列，完整驗證第 0 個月至第 660 個月模擬點之年齡、階段與資產數值。
   - **退休 CSV（既有零報酬案例補強）**：26 列，契約第 134 行案例 (A=59, R=60, H=61, 資產 60,000 元, 月投 5,000 元, 月支 10,000 元, r=0, p=0)：關鍵月份與資產值（0月 60,000 元、6月 90,000 元、12月 120,000 元、13月 110,000 元、18月 60,000 元、24月 0 元，非 600,000 元），真實下載檔案與手算現金流完全一致。
4. **退休工具多方案條件揭露 (`RETIREMENT-COMPARE-01`)**：
   - 方案比較表完整呈現終止年齡、通膨率、年金收入等條件，修改後精確標記「不同」diff tag。
5. **窄視口無橫向溢位檢核 (`ZOOM-VIEWPORT-VERIFY` & `M12-10`)**：
   - 360x800, 390x844, 768x1024, 1440x900 與 640px 視窗寬度檢核，驗證全頁無水平捲軸溢出 (`scrollWidth <= innerWidth`)。
   - 真實 200% 原生 UI 縮放維持標記為 NOT RUN。

---

## 7. 畫面截圖歸檔 (Visual Artifacts)

測試腳本執行於 Desktop (1440x900) 與 Mobile (360x740 / 360x800) 環境，截圖保存於 `artifacts/screenshots/`：
- **未捲動首屏截圖**：`desktop/tool-mortgage-initial-fold.png` (1440x900 初始雙欄首屏)、`mobile/tool-mortgage-initial-fold.png` (360x800 初始手機首屏)。
- **缺陷修正證據截圖**：`m12-fix-01-rate-sync.png` (利率雙向同步)、`m12-fix-02-compare-keys.png` (方案2首期 16,000 獨立呈現)、`retirement-compare-disclosure.png` (退休條件揭露)。
- **各解析度首屏與全頁截圖**：`mortgage-desktop-1440x900-fold.png`、`mortgage-desktop-1440x900-full.png`、`mortgage-mobile-360x800-fold.png`、`mortgage-mobile-360x800-full.png`、`mortgage-tablet-768x1024-fold.png`、`mortgage-tablet-768x1024-full.png`。

---

## 8. 未驗證項目與外部待完成事項

1. **真人易用性測試 (Usability Testing)**：
   - 狀態：**未執行 (NOT RUN)**。
   - 原因：本機執行環境無法取得真實外部受測者。嚴格禁止 agent 假冒受測者或捏造易用性結論，維持標記為 NOT RUN，交付候選版本供專案擁有者親自測試。
2. **真實 200% 原生瀏覽器縮放**：
   - 狀態：**未執行 (NOT RUN)**。
   - 原因：Playwright 自動化無原生 UI 介面縮放 (Ctrl + '+') API；本輪已完成 640px 窄視口無溢位自動化測試，真實 200% 縮放誠實維持標記為 NOT RUN，更正測試名稱避免與報告矛盾。
3. **外部官方網站交叉比對**：
   - 狀態：**外部未知 (UNKNOWN)**。
   - 原因：內政部不動產資訊平台等外部網站阻擋連線或具備 alert 限制，以本機獨立推導公式完成所有數值與合約驗證。
4. **正式線上 Cloudflare Pages 標頭**：
   - 狀態：**尚未部署 (NOT_DEPLOYED)**。
   - 原因：本次未獲授權合併 `main` 或部署 Cloudflare Pages。建置產物 `dist/_headers` 已符合 Cloudflare Pages 規格。
5. **正式推薦碼與商業合作連結**：
   - 狀態：**停用空狀態中 (DISABLED_EMPTY_STATE)**。
   - 原因：作者已提供 17 項推薦資訊，尚未整合與查核；網站全站維持完整空狀態「推薦資訊整理中」與利益揭露說明，本輪不整合推薦碼，不讓這項後續功能阻擋修復交付。
6. **Cloudflare 自動部署影響查核**：
   - 狀態：**未知 (UNKNOWN，無法完全排除外部 GitHub App 串接)**。
   - 事實依據：
     - 本機已登入之 Cloudflare 帳號 經 `wrangler pages project list` 查核，目前 Pages 專案清單為空 (`[]`)，尚未建立 `larry-lab` Pages 專案。
     - 儲存庫無 `wrangler.toml`，`.github/workflows/ci.yml` 僅有測試與建置檢查（`permissions: contents: read`），無部署步驟與部署密鑰。
     - GitHub Deployments / Environments / Webhooks 均為 0 筆，所有歷史 commit check runs 僅有 GitHub Actions。
   - 限制宣告：
     - 因目前 gh token 權限無法讀取使用者的 GitHub App 安裝列表（HTTP 403），且無法排除擁有者是否在其他 Cloudflare 帳號或組織層級安裝了 Cloudflare Pages GitHub App 並啟用預覽建置。
     - 正式撤回先前「絕不觸發部署」之宣稱。在未向擁有者確認 Cloudflare 外部串接狀態前，維持 UNKNOWN，且不向遠端執行非必要之推送。


## 2026-10-29 ether.fi 文章插圖

驗證版本：基於 `6b13eec` 的未提交工作樹。計畫、位置與驗收追蹤見 [ARTICLE_SCREENSHOTS.md](ARTICLE_SCREENSHOTS.md)。

- 僅轉換指定 clean 圖片 image、image2–image10，輸出 10 張 WebP，最大寬度 1200 px、品質 80，總計 286,964 bytes；未使用 raw、preview、contact-sheet 或額外官方素材。
- 每張圖片提供台灣繁體中文 alt、figcaption、固有寬高、延遲載入與等比例縮放。image5 標示「圖片來源：ether.fi」。保留心得及未提供的交易所、KYC 素材待補。
- 環境：Node 22.23.4。預設 Node 20 無法執行 Astro；原套件目錄為唯讀連結，故以暫存套件副本執行，不變更依賴或鎖定檔。

| 指令／查核 | 結果 |
| --- | --- |
| `npm run check` | 通過（PASS）：83 個檔案，0 errors、0 warnings、1 個既有 hint |
| `npm run lint` | 通過（PASS） |
| `npm test` | 通過（PASS）：15 個測試檔、156 項測試 |
| `npm run build` | 通過（PASS）：16 個頁面與 SEO 靜態產物檢查 |
| 建置後 HTML 與影像檔案查核 | 通過（PASS）：三篇依序 3／3／4 張圖，10 張圖皆有 alt、尺寸與圖說，資產存在且寬度不超過 1200；官方行銷圖來源完整 |
| `git diff --check`、變更範圍查核 | 通過（PASS）：保留三篇 draft 及 noindex，未修改 sitemap／llms 或路由邏輯 |
| `npx playwright test`（審查輪補跑） | 通過（PASS）：152 passed；另以 360px／1280px 確認三篇 10 張圖皆載入、無水平溢位 |

插圖提交 `01e18ca`；審查輪（隱私逐張檢視、Impeccable、figure 樣式）另行提交並推送至 PR #21。

## 2026-12-06｜台灣財務工具手冊第一階段

分支 `feat/handbook-theme-phase1`，承接 PR #32 的 `80bd5ef`。執行計畫與驗收項目見 [HANDBOOK_PHASE1.md](HANDBOOK_PHASE1.md)。

- 本機 `npm run check`：0 errors、0 warnings、1 項既有提示；`npm run lint` 通過；`npm test`：159 項通過；`npm run build`：31 頁及 SEO 靜態產物通過。
- Chromium 1440、768、390 px，首頁、五個工具、借貸指南、支持頁、推薦頁共 54 個視口／頁面／外觀組合：確認雙主題、無整頁水平溢出、無 JavaScript 例外，CSP 保留同源腳本。36 次代表頁面 axe 檢查未回報採用規則的違規，不等同無障礙認證。
- 房貸／搜尋首屏與焦點等回歸測試共 10 項通過；完整 CI 同時包含全頁面雙主題，以及無 JavaScript、儲存受限、跨分頁與清除偏好測試。
- 實體手機、螢幕閱讀器及真正 200% 瀏覽器縮放：未執行（NOT RUN）。不變更試算公式、預設方案或支援頁收款資訊。
- 正式上線前後的補充檢查發現瀏覽器原生搜尋提示在深色下預設為灰色、對比不足；雙主題提示改用同一套可讀文字色，加入 4.5:1 瀏覽器回歸測試。

## 2026-12-06｜台灣市場週報站外入口

基準 `6cfd0d7`；變更見 [雙向入口計畫](MARKET_WEEKLY_LINK_PLAN.md)。
- 本機 `npm run check` 0 錯誤、0 警告、1 既有提示；`npm run lint` 通過；`npm test` 159 項通過。
- `npm run build` 通過，31 個靜態頁與 SEO 檢查通過。Edge 1280／390px 驗證首頁與工具大全皆有有效站外入口，工具數量維持 5 項，無整頁水平溢出。
- 本機未執行完整 Playwright 測試；由 CI 執行。正式站需於合併後核對。

### 2026-12-06 | Cloudflare Web Analytics 安全標頭相容性

- 基準：main `bf76b85`。正式頁面既有的 Cloudflare beacon 被 CSP 阻擋；只放行腳本時，瀏覽器實際嘗試送到官方跨網域 `/cdn-cgi/rum`，仍被阻擋。
- 修正：保留原有安全標頭，只在 `script-src`、`connect-src` 追加該腳本和該回報的完整 HTTPS 路徑。[Cloudflare 官方 CSP 說明](https://developers.cloudflare.com/web-analytics/faq/#what-do-i-need-to-add-to-my-content-security-policy-csp)。
- 隔離瀏覽器測試（僅替換測試回應標頭，非正式發布）：首頁及隱私頁腳本 GET 200、回報 POST 204。正式站部署與回讀以合併後實測為準。
- 本機 `npm run check`（0 errors／0 warnings、既有 1 hint）、`npm run lint`、`npm test`（159 項）、`npm run build`（31 頁、24 sitemap）通過；新增 Playwright 斷言檢查只允許兩個指定路徑並保留 `frame-ancestors 'none'`。

## 2026-12-07｜市場觀測站入口更名

- 首頁與工具總覽的共用入口同步更名；網址、工具清單和計算邏輯不變。
- 更新 Playwright 測試的區域與按鈕名稱，仍檢查原網址與五個工具。
- 本機驗證：型別、lint、159 個單元測試、SEO 建置，以及桌機與手機的 4 個入口測試通過。

## 2026-12-08｜像素風 B「方格筆記本」（`agent/grok-bot/pixel-notebook`）

基準 main `891bd3c`；設計與維護說明見 [PIXEL_STYLE.md](PIXEL_STYLE.md)。只新增 CSS 疊層、字型、BaseLayout 的 `theme-color`／字型 preload／品牌名 `translate="no"`，以及 `site.ts` 量測 sticky header 高度；不改計算邏輯、不改 `handbook-theme.spec.ts`（背景色維持 `#f4f7f3`／`#101c1b`）。
- 紅→綠：先新增 `tests/unit/pixel-assets.test.ts`（對 main 6 失敗／1 通過）與 `tests/e2e/pixel-notebook.spec.ts`（對 main 35 失敗／43 通過，其餘為回歸防護）；實作後轉綠。review 階段再以失敗測試先行修正：sticky header 在手機換行高達約 102–169px 而 `--header-h` 固定 60px（新增 `scroll-padding` 隨寬度更新測試）、工具卡片 hover 時蓋掉焦點外框（新增鍵盤聚焦＋hover 測試）。
- 本機 `npm run check`：0 errors、0 warnings、1 項既有提示；`npm run lint`：exit 0；`npx vitest run`：167 項通過（原 159 + 新增 8）；`npm run build`：31 頁，SEO／指南產物檢查 PASS。
- 本機完整 Playwright（系統 Chrome，desktop 1440×900 與 mobile 360×740 兩個 project）：271 通過、0 失敗、1 略過（原 189 通過、1 略過 + 新增 82）；`handbook-theme.spec.ts` 未修改且全數通過。
- 對比：淺色／深色共 76 組樣本（after）最低 5.82:1（大字門檻 3:1、內文 4.5:1 全過）；muted 文字壓在方格線上，淺色 5.09:1、深色 7.55:1。資料區 hover（24 項）無位移；按鈕按下位移 `matrix(1,0,0,1,2,2)`。390px 無橫向溢出。觸控目標（導覽、按鈕、分頁、摘要、表單）皆 ≥44px。
- Impeccable：`detect` 5 頁、critique（單一脈絡降級執行）與 polish 結果見 PR 說明；`first-viewport-column-overflow` 2 筆 main 即存在。
- 未執行（NOT RUN）：實體手機、螢幕閱讀器、Safari／Firefox；Cloudflare 預覽部署（CI 與合併後由作者確認）。

## 2026-12-09｜介面風格切換（經典／像素，同一分支 `agent/grok-bot/pixel-notebook`）

像素風改為**可選風格**：預設「經典」（等同 main 外觀），標頭可切換為「像素」。架構見 [THEME_SWITCH.md](THEME_SWITCH.md)，像素風本身見 [PIXEL_STYLE.md](PIXEL_STYLE.md)。

- 紅→綠：先提交 `tests/unit/skins.test.ts`、`tests/e2e/skin-switch.spec.ts`、`tests/e2e/skin-a11y.spec.ts`（無障礙規則兩種風格各跑一次）並改寫 `pixel-assets.test.ts`／`pixel-notebook.spec.ts`；實作前新增的 e2e 39 項失敗、單元測試 1 個檔案載入失敗（找不到註冊表）。
- 本機：`npx vitest run` 18 檔 181 項通過；`astro check` 0 errors、0 warnings（1 項既有提示）；`npm run lint` exit 0；`npm run build` 31 頁，SEO／指南產物 PASS，`dist/skin.js` 產生；完整 Playwright（系統 Chrome，desktop＋mobile）362 通過、8 略過（1 項既有、7 項為僅像素有的檢查在經典跳過）、0 失敗，`handbook-theme.spec.ts` 未修改。
- 切換控制項：4 種組合（經典／像素 × 淺／深）按鈕文字對比 7.36–13.83:1，皆 ≥44×44px；沒有 JS 時控制項隱藏且為經典；`data-skin` 在 `<body>` 出現前設定；經典不請求任何 woff2、不含字型 preload。
- 經典與 main 的逐像素比對（桌機 1440、手機 360，淺／深，5 頁）：首頁、教學指南、隱私頁桌機只有標頭區域不同（多了切換控制項）；工具頁多出的高度來自兩種風格共用的無障礙修正（FAQ 摘要 26→44px、`.btn.small`／分頁 ≥44px）；手機標頭多 2px，品牌在 ≤460px 只留 logo 以便切換控制項與外觀選單同列。
- 未執行（NOT RUN）：實體手機、螢幕閱讀器、Safari／Firefox。

## 2026-12-27｜Issue #50 AI 風險健檢（Phase 3，尚未啟用）

- 基準 main `bddbb6617d4c10f5afbcfc341739f38733130930`；契約基準 Gateway `fb16cf7`；分支 `feat/issue-50-ai-risk-check`。本段隨實作提交，最終提交 SHA 及完整重跑／CI 結果見對應 PR。
- 房貸、股票質押僅傳送已驗證的必要數值；DTI 取現有最高月付含其他月債務／收入，已達質押警示時剩餘跌幅為 0。房貸無收入、非整年或分段利率、股票質押無借款與超出 API 範圍時，不補猜或四捨五入、不送出資料。核心計算、匯入／匯出、儲存行為均不變。
- 預設旗標關閉且未點擊不載入 Turnstile／不呼叫 Gateway；僅虛構情境逐次同意，數值可檢視，編輯方案撤銷同意並阻止未送出的請求。三點提示與免責文字皆為純文字。CSP 只在兩個工具放行指定來源。
- 紅→綠：先寫契約測試，實作前因缺少模組失敗；完成後 14 條新單元測試通過。另新增 11 條 CSP 限定路徑測試。
- 本機 `npm run check`：0 errors、0 warnings、1 項既有 hint；`npm run lint`：PASS；`npm test`：22 檔、257 項 PASS；`npm run build`：32 頁、SEO／指南產物 PASS。生成 mock 目錄後亦重跑型別／lint／單元檢查通過。
- `npm run test:e2e:ai-mock`：16 項 PASS（桌機 1280 × 800、手機 390 × 844）。攔截所有 Turnstile 與 Gateway 請求；成功三卡、XSS 字面字串、拒絕同意、遲到 callback 撤銷、HTTP 429／503／403、驗證失敗、缺收入及無水平溢位。虛構 mock 回傳不是正式 AI 輸出驗證。
- `npm run test:e2e`：首輪 394 PASS、8 既有略過、2 FAIL（隱私頁新增標題的 3 個字不在既有像素標題字型子集）。修正為「選用 AI 服務」後，重建通過、桌機與手機該兩個失敗測試重新執行均 PASS。完整重跑於 PR 驗收追蹤。
- 首屏量測：同一 5700G Chromium headless、各頁各尺寸五次新瀏覽器 context，封鎖外站請求，量測工具 DOM ready 時間與已載入 JS 解碼大小中位數（`node scripts/measure-ai-first-load.mjs`；非正式網路 SLA）：

| 頁面／寬度 | main ready | 預設關閉 ready | mock 啟用 ready | main JS | 預設關閉 JS | mock 啟用 JS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 房貸 1280 | 479 ms | 438 ms | 403 ms | 69,863 B | 69,919 B | 74,350 B |
| 房貸 390 | 447 ms | 384 ms | 375 ms | 69,863 B | 69,919 B | 74,350 B |
| 質押 1280 | 379 ms | 315 ms | 330 ms | 58,875 B | 58,931 B | 63,357 B |
| 質押 390 | 300 ms | 267 ms | 299 ms | 58,875 B | 58,931 B | 63,357 B |

預設關閉的 JS 請求數與 main 相同（房貸 10、質押 9），各增 56 B，未發現本機首屏時間退步；啟用 mock 多一個約 2 KB 本機數值模組與同意介面，未點擊前仍無外站健檢或驗證請求。AI 模組與 Turnstile 待點擊才載入。

- 虛構情境與 mock 文字之實際截圖：[房貸桌機](../artifacts/screenshots/issue50-ai-mock-mortgage-1280.png)、[股票質押手機](../artifacts/screenshots/issue50-ai-mock-stock-pledge-390.png)。
- 未執行（NOT RUN）：真實 Turnstile、AI Gateway、極端數值的正式 AI 文案品質、正式 CORS/hostname/限流、正式部署及實體手機。Phase 0 尚未開放；保留前端及後端關閉，不代合併。
