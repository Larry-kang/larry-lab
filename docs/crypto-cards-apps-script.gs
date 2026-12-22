/**
 * Google Apps Script Web App for Larry Lab crypto-cards submissions.
 *
 * 部署說明：
 * 1. 開啟目標試算表，點選「擴充功能 → Apps Script」，以建立綁定此試算表的容器綁定腳本，
 *    並貼上此程式碼（綁定腳本才能使用 getActiveSpreadsheet()）。
 * 2. 部署 → 新增部署 → 類型選「網頁應用程式」。
 * 3. 執行身分：「我」（你的 Google 帳號）。
 * 4. 存取權：「任何人」。
 * 5. 部署後取得網址（格式：https://script.google.com/macros/s/<SCRIPT_ID>/exec），
 *    設定到 Cloudflare Pages 環境變數 `CRYPTO_CARDS_GAS_URL`。
 * 6. 在指令碼屬性（專案設定 → 指令碼屬性）新增 `SHARED_SECRET`，
 *    其值設定為 Cloudflare Pages 環境變數 `CRYPTO_CARDS_GAS_SECRET` 相同的字串。
 * 7. 此腳本需綁定目標試算表（容器綁定腳本），或改用 `SpreadsheetApp.openById('<SHEET_ID>')`。
 *    分頁名稱必須為「表單回應 1」。
 * 8. 欄位順序對齊 src/lib/crypto-cards.ts parseSheetCsvToRecords：
 *    [時間戳記, 發行, 卡片種類, 使用情境, 使用地點, 補充, 是否交易成功]
 *    → appendRow 欄位順序：[new Date(), issuer, card, method, place, note, ok ? '是' : '否']
 *
 * 請求格式（POST application/json）：
 * {
 *   "secret": "<SHARED_SECRET>",
 *   "issuer": "Ether.fi",
 *   "card": "VISA",
 *   "method": "Linepay",
 *   "place": "7-11",
 *   "note": "實測成功",
 *   "ok": true
 * }
 *
 * 回應格式（application/json）：
 * 成功：{ "ok": true }
 * 失敗：{ "ok": false }
 */

/**
 * 正規化並防止試算表公式注入：
 * - 轉成字串並 trim，再截斷到 maxLen。
 * - 若開頭為 tab/CR 或 = + - @（含前導空白後），前面加上單引號 '，讓試算表視為純文字。
 *   後端若已加上 '，' 不符合條件，不會重複加上第二個 '。
 */
function sanitizeCell(value, maxLen) {
  var text = typeof value === 'string' ? value : String(value == null ? '' : value);
  var trimmed = text.trim();
  if (maxLen && trimmed.length > maxLen) {
    trimmed = trimmed.slice(0, maxLen);
  }
  if (/^[\t\r=+\-@]/.test(trimmed) || /^[=+\-@]/.test(trimmed.trimStart())) {
    return "'" + trimmed;
  }
  return trimmed;
}

function doPost(e) {
  try {
    // 解析請求內容
    const contents = e && e.postData && e.postData.contents;
    if (!contents) {
      return jsonResponse({ ok: false });
    }

    let payload;
    try {
      payload = JSON.parse(contents);
    } catch {
      return jsonResponse({ ok: false });
    }

    // 驗證共享密鑰
    const scriptProperties = PropertiesService.getScriptProperties();
    const expectedSecret = scriptProperties.getProperty('SHARED_SECRET');
    if (!payload || typeof payload !== 'object' || !expectedSecret || payload.secret !== expectedSecret) {
      return jsonResponse({ ok: false });
    }

    // 取得試算表與目標分頁（容器綁定腳本使用 getActiveSpreadsheet()）
    // 若為獨立腳本，請改用：
    // const ss = SpreadsheetApp.openById('<YOUR_SHEET_ID>');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName('表單回應 1');
    if (!sheet) {
      return jsonResponse({ ok: false });
    }

    // 必填欄位檢查（在加單引號之前以 trim 後的原值判斷）
    const issuerRaw = (typeof payload.issuer === 'string' ? payload.issuer : String(payload.issuer == null ? '' : payload.issuer)).trim();
    const placeRaw = (typeof payload.place === 'string' ? payload.place : String(payload.place == null ? '' : payload.place)).trim();
    if (!issuerRaw || !placeRaw) {
      return jsonResponse({ ok: false, error: 'missing required fields' });
    }

    // 正規化欄位並防止公式注入（長度上限：issuer/card/method 50、place 80、note 300）
    const issuer = sanitizeCell(payload.issuer, 50);
    const card = sanitizeCell(payload.card, 50);
    const method = sanitizeCell(payload.method, 50);
    const place = sanitizeCell(payload.place, 80);
    const note = sanitizeCell(payload.note, 300);

    // 依 parseSheetCsvToRecords 的欄位順序寫入：
    // cols[0] = 時間戳記, cols[1] = 發行, cols[2] = 卡片種類,
    // cols[3] = 使用情境, cols[4] = 使用地點, cols[5] = 補充, cols[6] = 是否交易成功
    const row = [
      new Date(),                    // 時間戳記
      issuer,                        // 發行
      card,                          // 卡片種類
      method,                        // 使用情境（已為 Google Form 選項值，如 "Linepay"）
      place,                         // 使用地點
      note,                          // 補充
      payload.ok === true ? '是' : '否'  // 是否交易成功
    ];

    sheet.appendRow(row);

    return jsonResponse({ ok: true });
  } catch (err) {
    // 任何例外都回傳失敗，不洩露錯誤細節
    return jsonResponse({ ok: false });
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
