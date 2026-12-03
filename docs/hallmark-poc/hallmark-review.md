# Hallmark 安全與授權審查（Step 0）

- 來源：https://github.com/Nutlope/hallmark （於本機暫存目錄 clone 審閱）
- 審查 commit：`04977e15f3dfd6ee4b74c887dac3eb52665d6c92`（2026-11-11），package/skill 版本 2.0.0
- 審查方式：純讀檔＋grep，**未執行其任何腳本**、未 npm install、未 `npx skills add`。

## 授權
- 根目錄 `LICENSE` 與 `skills/hallmark/LICENSE`：**MIT**（Copyright (c) 2026 Hallmark contributors）。
- 允許使用／修改／散布；轉載需保留版權與授權聲明。
- 結論：可使用。本 POC 只把「設計原則」以人工方式套用，**不 vendoring 任何程式碼／素材／字型／圖片**，PR 內仍標示來源與授權。

## 內容結構
- 本體是一份 agent skill：`skills/hallmark/SKILL.md`（原則）＋ `references/*.md`（gates、layout、craft、themes 說明）＋ `scripts/*.mjs`（Node 工具）；另有 `site/`（官網靜態 demo）與 `eval/`（評測腳本，不屬 skill）。
- `package.json`：無 dependencies、無 `postinstall`／`preinstall`／`prepare` 腳本；唯一 script 是 `serve`（python http.server）。`AGENTS.md` 明言「Add no dependencies」。
- CI（`.github/workflows/verify.yml`）只跑 node 測試，無外傳。

## 逐項檢查
| 項目 | 結果 |
|---|---|
| 對外網路呼叫（腳本） | 僅兩處，皆為使用者主動觸發：① `scripts/imagegen.mjs` → `https://api.together.xyz/v1/images/generations`，**需 `TOGETHER_API_KEY` 才會執行**，未設定就退回 placeholder（opt-in 生圖）；② `scripts/theme.mjs photos --save` 只允許下載 `https://upload.wikimedia.org/`（程式內有 hostname 白名單）。`sloplint*.mjs`、`capture.mjs`、`picture.mjs`、`refcheck.mjs`、`install*.mjs`、`lint-hook.mjs` 皆無 fetch。 |
| 遙測／分析 | 無（grep gtag/analytics/plausible/posthog/mixpanel/sentry/sendBeacon 皆無命中）。 |
| install／postinstall | 無 npm 生命週期腳本。`install.mjs` 會把 skill 複製到 `~/.claude` 等 harness 目錄；`install-hook.mjs` 會改寫 `~/.claude/settings.json`（加 edit-time lint hook）。**這兩支有「改使用者設定」副作用，故不執行。** |
| child_process | `install.mjs`／`lint-hook.mjs`／`refcheck.mjs`／`picture.mjs`／`capture.mjs`／`sloplint-render.mjs` 使用 `execFileSync/spawnSync/execSync`，目標皆為其自身的 node 腳本或 `npm root -g`（找 puppeteer）；無 curl／wget／遠端下載後執行。 |
| 遠端 fetch 後 eval／動態執行 | 無 `eval(`、`new Function`。 |
| 混淆碼 | 無。唯一長字串為 `site/themes/terminal/art.js`（ASCII art 資料）與 `photos.json`（Wikimedia 圖庫索引）。 |
| 要求外傳資料的指示 | SKILL.md／references 無任何「把資料送到某處」的指示。唯一外部服務為上述 Together AI 生圖（需使用者自己設金鑰，opt-in；SKILL.md 標「Powered by Together AI」為品牌宣傳）。 |
| 對 agent 的提示注入 | SKILL.md 為設計規範；提到「Ask once」「subagent 審查」等流程，屬正常 skill 流程，未見試圖繞過使用者／索取憑證的內容。 |
| 外部連結（site/ 與 themes） | demo 主題範本含 Google Fonts／Fontshare `<link>`；**本 POC 不採用外部字型**（larry-lab 為隱私友善公開站，不引入第三方請求）。`site/themes/broadside` 內有一個 demo 表單 fetch，屬官網 demo，與 skill 無關。 |

## 判定
**通過（無可疑項目；MIT 可重用）**。限制與做法：
1. 僅當設計指引使用：讀 SKILL.md / craft / layout / gates / flow § App screens 後手工套用。
2. 不跑 `install.mjs`／`install-hook.mjs`／`imagegen.mjs`／`theme.mjs photos --save`；不設 `TOGETHER_API_KEY`。
3. 不引入其字型、圖片、主題 CSS、腳本。
4. 注意：Hallmark 自述「對既有設計預設不啟用，除非使用者點名」——本案使用者已點名要求套用，且 larry-lab 為「工具型」畫面，依其 `flow.md § App screens` 的規則（有節制的色彩、密度、四種狀態、不加 eyebrow/裝飾）。
