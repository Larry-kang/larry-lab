# Larry Lab

公開的個人財金試算與工具網站：把假設算清楚，再做決定。

正式網站：<https://lab.larrykang.com/>

## 教學指南與 Agent 閱讀（2026-11-17）

新增 `/guides/` 與九篇 ether.fi 新手系列，從基礎概念到支付、收益、質押、借貸、代幣化股票與退出。內容是官方文件整理，不是帳戶操作實測。

文章資料集中在 `src/content/guides.json`，HTML、Markdown、公開目錄、Article 結構化資料、sitemap 與 llms.txt 同源生成；設定 `draft: true` 不產生公開文章路由。更新內容時須重新閱讀來源，實質查核後才調整 `checkedAt`，不可改成建置日期。`npm run build` 會核對正文及資料出口同步。

閱讀方式保留於 `docs/AGENT_READING.md`，`/content-index.json` 提供文章、Markdown 與方法論入口。目前沒有公開 MCP 或遠端計算 API；後續可行架構、成本、安全與驗收見 [公開 MCP 研究](docs/PUBLIC_MCP_RESEARCH.md)。

2026-10-21 操作體驗更新已正式發布：金額千分位、精確年月切換、模式摘要與方案鍵盤操作。版本、測試及部署限制見 [本輪驗收紀錄](docs/TOOL_UX_VALIDATION.md)。

Larry Lab 為台灣使用者提供房貸、信貸、股票質押、退休及投資組合五大財金試算器，並整理數位銀行、證券開戶與加密資產服務推薦資訊。所有試算皆在瀏覽器本機執行，不設伺服器端個人資料庫，亦不載入第三方追蹤腳本。

---

## 五大財金試算器

1. **房貸試算器 (`/tools/mortgage/`)**
   支援房價頭期款、貸款成數或直接本金模式，涵蓋本息與本金均攤、固定與多段利率、寬限期、開辦手續費、每月所得負擔比（DTI）、多方案並排比較與每月攤還表 CSV 下載。
2. **信貸試算器 (`/tools/personal-loan/`)**
   計算每月還款金額、總利息支出、扣除開辦費後的期初實拿金額與估算有效年化成本（IRR），支援多方案比較與攤還明細 CSV 下載。
3. **股票質押試算器 (`/tools/stock-pledge/`)**
   計算擔保品市值、借款金額與綜合維持率，推算觸及追繳（如 130%）與回補目標（如 166%）之跌幅門檻，並同時列出「現金還款」與「追加合格擔保品」兩種改善方案。
4. **退休試算器 (`/tools/retirement/`)**
   依今日物價與預估通膨率，推算目標退休所需本金、每月應存金額與最早可退休年齡，支援工作期／退休期不同報酬率、其他退休月收入折抵，以及「今天購買力／未來名目金額」切換。
5. **投資組合試算器 (`/tools/portfolio/`)**
   - **配置與壓力測試模式**：檢視各類資產權重、負債槓桿與自訂市場漲跌情境下的淨值變動。
   - **長期資產累積模式**：推估定期定額投入與每年定期再平衡之長期資產走勢（目標權重總和須嚴格等於 100%）。

---

## 產品設計特色

- **極簡科技實驗室品牌視覺**：採用「Geometric L」幾何實驗室標誌與青綠中性配色，提供清晰易讀的等寬數值排版（`tabular-nums`）。
- **目的導引與同義詞搜尋**：首頁與工具大全提供直覺問句入口與關鍵字同義詞篩選（如「購屋／頭期款」、「FIRE／財務自由」、「維持率／追繳」、「再平衡／配置」）。
- **基本與進階設定分流**：常用參數直接呈現於基本設定，分段利率、寬限期、手續費與通膨率收折於進階設定，保持畫面清爽且折疊不遺失數值。
- **多方案並排比較與條件同步**：支援複製方案、動態利率／報酬徽章、基準條件差異提醒與一鍵同步基本條件。
- **本機儲存與匯出備份**：支援 CSV 試算明細下載、JSON 設定檔匯出／匯入，以及選用的瀏覽器 LocalStorage 本機記憶功能（附 8 秒復原重設機制）。
- **常用金融與加密服務推薦**：集中整理 18 項數位銀行、證券開戶、台灣交易所、國際交易所與其他加密服務之官方推薦連結與邀請碼，附官方品牌圖示與單鍵複製功能。

---

## 本機開發與驗證指令

環境需求：Node.js `>= 22.12.0`

```bash
# 安裝依賴套件
npm ci

# 啟動本機開發伺服器
npm run dev

# 執行 Astro 型別與模板檢查
npm run check

# 執行 ESLint 程式碼規範檢查
npm run lint

# 執行單元測試
npm test

# 建置靜態網站（輸出至 dist/）
npm run build

# 執行 Playwright 端對端瀏覽器測試
npm run test:e2e
```

---

## Impeccable（設計偵測／技能實驗）

本專案以 project scope 安裝 [Impeccable](https://impeccable.style)（Cursor + Codex providers），供 AI 編輯器使用 `/impeccable` 指令與 UI anti-pattern 偵測。

```bash
# 非互動安裝（已完成於實驗 PR；新機可重跑）
npx impeccable install -y --providers=cursor,codex --scope=project

# 關閉匿名 telemetry（專案設定見 .impeccable/config.json）
npx impeccable telemetry off

# 掃描原始碼或線上頁面
npx impeccable detect src/
npx impeccable detect https://lab.larrykang.com/tools/mortgage/
```

`.gitignore` 已加入 `# impeccable-ignore-start` … `# impeccable-ignore-end` 區塊，略過 ephemeral 路徑與平台 engine binary；共享的 `.impeccable/config.json` 會納入版控。

---

## 加密貨幣信用卡台灣可使用地點（`/crypto-cards/`）與 Cloudflare Pages 環境變數

`/crypto-cards/` 透過 Cloudflare Pages Function（`functions/api/crypto-cards.ts`，路由 `/api/crypto-cards`）讀取公開 Google Sheet 並提供表單回報。

於 Cloudflare Pages 專案設定（Settings → Environment variables）需補設以下變數：

| 變數名稱 | 必要性 | 說明 |
| --- | --- | --- |
| `TURNSTILE_SITE_KEY` | **必填**（啟用站內回報） | Cloudflare Turnstile 公開 Site Key（前端渲染人機驗證用；亦可設為 `PUBLIC_TURNSTILE_SITE_KEY`） |
| `TURNSTILE_SECRET_KEY` | **必填**（啟用站內回報） | Cloudflare Turnstile 密鑰（僅供 Pages Function 後端驗證，**絕不可**寫入 repo 或回傳前端） |
| `CRYPTO_CARDS_SHEET_ID` | 選填 | 覆寫預設 Google Sheet ID（預設 `1JnsS45QVy5AaBT2v2lVMcx1Hm6mfETEsTRZcBuMXUFs`） |
| `CRYPTO_CARDS_SHEET_TAB` | 選填 | 覆寫預設分頁名稱（預設 `表單回應 1`） |
| `CRYPTO_CARDS_FORM_URL` | 選填 | 覆寫預設 Google Form `formResponse` 端點 |

**未設定時的安全行為（Fail Closed）**：若尚未設定 `TURNSTILE_SECRET_KEY`，`GET /api/crypto-cards` 仍可正常讀取與快取地點列表，但 `POST /api/crypto-cards` 會直接回傳 `503`（`TURNSTILE_NOT_CONFIGURED`）拒絕未經人機驗證的寫入，並於前端顯示原 Google 表單備援連結，絕不會靜默略過防濫用驗證。
