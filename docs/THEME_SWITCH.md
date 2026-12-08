# 介面風格切換（經典／像素）架構說明

Larry Lab 有兩種介面風格，可在標頭用「經典｜像素」切換；預設是**經典**（等同原本的外觀）。風格與「淺色／深色／跟隨系統」是兩個獨立的設定，組合成 2×2。

## 行為
- 屬性：`<html data-skin="classic|pixel">`。不用 `data-theme`，因為 `data-theme` 已被淺色／深色機制（`public/theme.js`）使用。
- 儲存：`localStorage['lab-theme']`，值為風格 id；沒有值、值無效、儲存被阻擋時一律回到經典。
- 沒有 JavaScript：沒有 `data-skin`、切換控制項維持 `hidden`，頁面就是經典。
- 無閃爍：`<head>` 內同步載入同源的 `/skin.js`（CSP 的 `script-src` 不允許內嵌腳本），在第一幀繪製前設定 `data-skin`。
- 字型：像素字型只在像素風格啟用時才下載。`@font-face` 只被 `html[data-skin="pixel"]` 範圍內的規則引用，所以經典不會請求；`/skin.js` 只在像素啟用時才加入 `<link rel="preload" as="font">`。
- 同步：另一個分頁切換時透過 `storage` 事件同步；「一鍵清除本站所有本機儲存設定」會把風格還原為經典。

## 檔案
| 檔案 | 用途 |
|---|---|
| `src/config/skins.ts` | **風格註冊表**（唯一真相來源）：id、中文標籤、啟用時要預載的字型。 |
| `src/lib/skin-script.ts` | 由註冊表產生 `/skin.js` 的內容（ES5 IIFE）。 |
| `src/pages/skin.js.ts` | 靜態輸出 `dist/skin.js` 的 endpoint。 |
| `src/styles/a11y.css` | 兩種風格共用的無障礙規則：44px 觸控目標、焦點環（含 `.tool-card:hover:focus-visible`）、`--header-real-h` 的 scroll-padding／scroll-margin、reduced-motion、手機首屏補償。 |
| `src/styles/skin-switch.css` | 標頭切換控制項（兩種風格共用），含手機版版面。 |
| `src/styles/pixel.css` | 像素風格；**每條規則都限定在 `html[data-skin="pixel"]`**（用 `:where()` 不增加權重）。由 `assemble-pixel-css.py` 產生，勿手改。 |
| `src/layouts/BaseLayout.astro` | 載入順序 `global → a11y → skin-switch → pixel`；`<head>` 載入 `/skin.js`；標頭由註冊表產生切換按鈕。 |

## 新增第三種風格（例如 `ink`）
1. 在 `src/config/skins.ts` 的 `skins` 加一筆 `{ id: 'ink', label: '墨水', fonts: [] }`。
2. 新增 `src/styles/ink.css`，所有規則寫在 `html[data-skin="ink"] { …變數… }` 或 `:where(html[data-skin="ink"]) .selector { … }`。
3. 在 `BaseLayout.astro` 加一行 `import '../styles/ink.css';`。
不需要改 JavaScript、不需要改標頭標記。

## 與淺色／深色的關係
風格只覆寫自己的 token（`--px-*`、`--btn-*`、`--hd-*`、`--grid`、`--marker`…）與外形（邊框、陰影、圓角、字型），**不重新定義 `--bg`**，淺色／深色背景（`#f4f7f3`／`#101c1b`）由 `global.css` 的 `light-dark()` 決定。

## 手機標頭的取捨
手機（≤640px）標頭原本是 2 列（品牌＋外觀選單／導覽列）。再加一列會讓標頭增高約 50px，超出既有 e2e 的首屏預算（360×800 第一個基本輸入必須在視口內，只剩約 5px 餘裕），所以切換控制項與「網站外觀」選單並排在第 1 列；≤460px 放不下完整字樣，品牌只留 logo（連結仍有 `aria-label="Larry Lab 首頁"`）。
