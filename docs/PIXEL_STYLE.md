# 像素風 B「方格筆記本」設計說明

## 設計概念
方格紙底、首頁問句紙帶、工作單式輸入區；2px 硬邊框、兩段硬陰影、虛線分隔；按鈕按下位移 2px，資料區 hover 不位移。標題與站名使用像素字型，數字使用 Roboto（tabular-nums）。

## 檔案
- `src/styles/pixel.css`：像素風樣式（疊在 `global.css` 之後，由 `BaseLayout.astro` 匯入）。
- `public/fonts/`：`mrw-pixel-heading.woff2`（Cubic 11 子集，SIL OFL 1.1，已改名 "MRW Pixel Heading"）、Roboto latin 400／700，以及 `OFL.txt`、`Roboto-LICENSE.txt`（授權須隨字型散布）。
- `scripts/pixel-heading-chars.txt`：標題字型子集字元表。

## 字型子集化方式
以 `scripts/pixel-heading-chars.txt` 的字元表，對 Cubic 11 原始字型做子集化（例如 `pyftsubset --text-file=... --flavor=woff2`），輸出並將字型內部名稱改為 "MRW Pixel Heading"（OFL 保留字型名規則）。更新字元表後須重新子集化。

## 背景色限制
背景色沿用 `global.css`：淺色 `#f4f7f3`、深色 `#101c1b`；`pixel.css` 不得定義 `--bg`，以維持 `handbook-theme.spec.ts` 通過。

## `#FFE066` 規則
黃色只用於「答案數值」：僅在 `--marker` 變數定義一次，`var(--marker)` 全檔只出現在第一張 featured 卡的 `.card-value`，文字為墨色。
