# 像素風 B「方格筆記本」（Notebook）設計說明

> 這是 Larry Lab 的**可選風格**「像素」，預設為「經典」；切換機制與整體架構見 [THEME_SWITCH.md](THEME_SWITCH.md)。以下只說明像素風格本身。

## 設計概念
Lab 是「把假設算清楚」的試算實驗室，所以視覺語彙取自實驗筆記：

- **方格紙底**：`body` 疊兩層 16px 的 `linear-gradient` 格線，僅裝飾，所有內容面板皆不透明。
- **首頁紙帶**：標題與搜尋在左，右側「精選試算工具」是一條紙帶，每列是「問句 ┈┈ 工具名」，引導線是 2px 點線（`.handbook-question::after`），對應關係是真實的（問句→工具）。
- **工作單輸入區**：≥560px 時，表單每列左邊是題目、右邊是輸入，列間 2px 虛線；房貸頁欄位較多，維持標籤在上。
- **答案貼紙**：計算機頁第一張核心卡（`.cards-core > .card-featured:first-child`）的 `.card-value` 是全頁唯一的螢光黃底；其餘次要指標變成同一個框內的紙帶列。
- 像素 B 共用結構：2px 硬邊框、兩段硬陰影、虛線分隔；**按鈕按下位移 2px，資料區 hover 不位移**；標題與站名用像素字型，數字用 Roboto（tabular-nums）。

## 檔案與載入順序
- `src/styles/pixel.css`：在 `BaseLayout.astro` 依序 `global → a11y → skin-switch → pixel` 匯入，純 CSS 疊層，不改頁面標記與計算邏輯。**每條規則都限定在 `html[data-skin="pixel"]`**（以 `:where()` 不增加權重），沒有該屬性（沒有 JS、或選了經典）時完全不生效。此檔由 `assemble-pixel-css.py`（來自設計稿 CSS）產生，不手改。
- `src/styles/a11y.css`：兩種風格共用的無障礙規則（見「焦點與錨點」）。
- `src/layouts/BaseLayout.astro`：匯入上述 CSS；淺色／深色各一個 `theme-color`（`#ffffff`／`#182826`，即 header 底色）；品牌名 `translate="no"`；`<head>` 同步載入 `/skin.js`。**沒有靜態字型 preload**：像素字型只在像素風格啟用時由 `/skin.js` 預載。
- `src/scripts/site.ts`：量測 sticky header 的實際高度，寫入 `--header-real-h`（見「焦點與錨點」）。
- `public/fonts/`：`mrw-pixel-heading.woff2`、`roboto-latin-400-normal.woff2`、`roboto-latin-700-normal.woff2`，以及 `OFL.txt`、`Roboto-LICENSE.txt`（授權須隨字型散布）。`public/_headers` 的 CSP 已是 `font-src 'self'`，字型皆同源。
- `scripts/pixel-heading-chars.txt`：標題字型子集的字元表；`tests/e2e/pixel-notebook.spec.ts` 會檢查所有靜態頁的 h1–h3 與站名字元都在表內。

## 色彩規則
- 背景色沿用 `global.css`：淺色 `#f4f7f3`、深色 `#101c1b`；`pixel.css` **不得**定義 `--bg`，`handbook-theme.spec.ts` 因此不需修改。
- 螢光黃 `#FFE066`（`--marker`）**只**用於答案數值，文字為墨色 `#17332f`；`pixel.css` 內 `var(--marker)` 只出現一次（單元測試檢查），e2e 檢查工具頁恰有一個元素使用該色、首頁沒有。
- 格線色 `--grid`：淺 `#d9e6dc`、深 `#1a2b28`；次要文字（`--muted`）壓在格線上的對比淺色 5.09:1、深色 7.55:1，皆 ≥ 4.5:1。

## 字型與子集化
- 標題字型 "MRW Pixel Heading" 是 **Cubic 11**（v1.451，SIL OFL 1.1）依 `scripts/pixel-heading-chars.txt` 子集化後的 woff2，內部名稱已改為 "MRW Pixel Heading"（OFL 的保留字型名規則）；Roboto 為 latin 子集（`@fontsource/roboto`，OFL 1.1），中文字退回系統 Noto Sans TC／PingFang TC／微軟正黑體。
- 儲存庫**不含**完整 Cubic 11 原檔。新增標題字元時：取得完整 Cubic 11 → 把新字元加進字元表 → 以 `pyftsubset <Cubic 11 原檔> --text-file=scripts/pixel-heading-chars.txt --flavor=woff2 --output-file=public/fonts/mrw-pixel-heading.woff2` 重新子集化 → 再把內部名稱改回 "MRW Pixel Heading"（fontTools `name` 表）。e2e 的字元覆蓋測試可在漏字時提醒。
- 像素字型只出現在 h1–h3 與站名；內文、表單、按鈕與所有數字不用像素字型。

## 焦點與錨點（無障礙）
- 以下規則在 `a11y.css`，**經典與像素都適用**：
- 觸控目標：導覽連結、分頁、`.btn.small`、`details > summary` 皆 ≥ 44px。
- sticky header 會因導覽列換行而變高（實測約 64–169px，視視窗寬度而定），而 `global.css` 的 `--header-h` 固定為 60px。因此 `site.ts` 以 `ResizeObserver` 量測 `.site-header` 後設定 `--header-real-h`，`a11y.css` 用 `calc(var(--header-real-h, var(--header-h)) + 16px)` 作為 `html` 的 `scroll-padding-top` 與 h1–h3 的 `scroll-margin-top`，鍵盤焦點與錨點不會被 header 蓋住。沒有 JS 時退回 `--header-h`。刻意不直接覆寫 `--header-h`，因為 `.header-inner` 以它當 `min-height`，會形成回饋迴圈。
- 焦點外框 3px：像素用 `--focus`（淺色 `#126151`、深色 `#89d6be`），經典退回 `--accent`；`.tool-card:hover:focus-visible` 保留外框。

## 已知限制
- 答案數字寬度隨卡片以 container query 縮放（`9.5cqi`），金額位數過多（例如 15 位以上）時仍可能被截斷或超出。
- 輸入欄位尚未加 `name`（該屬性由 `src/lib/ui/engine.ts` 與首頁產生，改動會牽動 SEO 審核與計算 UI，另案處理）。
- `theme-color` 依系統色彩偏好切換，不會跟隨網站內手動選的外觀。
- 深色底上的深色 logo（既有問題）未處理。
