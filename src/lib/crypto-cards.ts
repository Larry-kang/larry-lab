export const CRYPTO_CARD_ISSUERS = [
  'Ether.fi',
  'Crypto.com',
  'Pionex Card',
  'RedotPay',
  'Bybit',
  'Bitget',
  'Ready',
] as const;

export const CRYPTO_CARD_TYPES = ['VISA', 'MASTER', 'JCB'] as const;

export const CRYPTO_PAYMENT_METHODS = [
  'Apple Pay',
  'Google Pay',
  'LINE Pay',
  '線上刷卡',
  '實體刷卡',
] as const;

export type CryptoCardIssuer = (typeof CRYPTO_CARD_ISSUERS)[number];
export type CryptoCardType = (typeof CRYPTO_CARD_TYPES)[number];
export type CryptoPaymentMethod = (typeof CRYPTO_PAYMENT_METHODS)[number];

export const GOOGLE_SHEET_ID = '1JnsS45QVy5AaBT2v2lVMcx1Hm6mfETEsTRZcBuMXUFs';
export const GOOGLE_SHEET_TAB = '表單回應 1';
export const GOOGLE_FORM_VIEW_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSf1up6hTpy5_wVAnA8IU-Uw7TbUrnOa-ySVKxTI2NhO8-RsSA/viewform';
export const GOOGLE_FORM_RESPONSE_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSf1up6hTpy5_wVAnA8IU-Uw7TbUrnOa-ySVKxTI2NhO8-RsSA/formResponse';

/**
 * Verified from live Google Form FB_PUBLIC_LOAD_DATA_ on 2026-12-22.
 */
export const GOOGLE_FORM_ENTRIES = {
  issuer: 'entry.2056135186',
  card: 'entry.549507644',
  method: 'entry.810049460',
  place: 'entry.854688458',
  success: 'entry.189646058',
  note: 'entry.528898208',
} as const;

export interface CryptoCardRecord {
  id: number;
  date: string;
  issuer: string;
  card: string;
  method: string;
  place: string;
  note: string;
  ok: boolean;
}

export interface PlaceGroup {
  place: string;
  reports: CryptoCardRecord[];
  okCount: number;
  failCount: number;
  status: 'ok' | 'partial' | 'fail';
  latestDate: string;
  methods: string[];
}

export interface FilterState {
  query: string;
  status: 'all' | 'ok' | 'fail';
  issuer: string;
  method: string;
}

export interface BreakdownRow {
  label: string;
  total: number;
  ok: number;
  fail: number;
}

export interface CommunityStats {
  total: number;
  placeCount: number;
  okCount: number;
  failCount: number;
  successRate: number;
  latestDate: string;
  byIssuer: BreakdownRow[];
  byMethod: BreakdownRow[];
}

export interface ValidSubmission {
  issuer: CryptoCardIssuer;
  card: CryptoCardType;
  method: CryptoPaymentMethod;
  place: string;
  ok: boolean;
  note: string;
  turnstileToken: string;
}

export type ValidationResult =
  | { ok: true; data: ValidSubmission }
  | { ok: false; error: string; field?: string };

const PLACE_ALIASES: Record<string, string> = {
  '中油（自助加油': '中油自助加油',
  '中油(自助加油': '中油自助加油',
  '中油（自助加油）': '中油自助加油',
  '中油(自助加油)': '中油自助加油',
  'only fans': 'OnlyFans',
  'booking網頁版': 'BOOKING 網頁版',
  'chatgpt': 'ChatGPT',
  'ubereat': 'Uber Eats',
  'ubereats': 'Uber Eats',
  'iherb': 'iHerb',
};

const METHOD_DISPLAY_ALIASES: Record<string, CryptoPaymentMethod> = {
  'linepay': 'LINE Pay',
  'line pay': 'LINE Pay',
  '線上刷卡(輸入卡號)': '線上刷卡',
  '線上刷卡（輸入卡號）': '線上刷卡',
  '線上刷卡': '線上刷卡',
  'apple pay': 'Apple Pay',
  'google pay': 'Google Pay',
  '實體刷卡': '實體刷卡',
};

const METHOD_TO_FORM_OPTION: Record<CryptoPaymentMethod, string> = {
  'Apple Pay': 'Apple Pay',
  'Google Pay': 'Google Pay',
  'LINE Pay': 'Linepay',
  '線上刷卡': '線上刷卡(輸入卡號)',
  '實體刷卡': '實體刷卡',
};

export function normalizePlaceName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const direct = PLACE_ALIASES[cleaned] ?? PLACE_ALIASES[cleaned.toLowerCase()];
  return direct ?? cleaned;
}

export function normalizeMethodName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return METHOD_DISPLAY_ALIASES[cleaned] ?? METHOD_DISPLAY_ALIASES[cleaned.toLowerCase()] ?? cleaned;
}

export function toGoogleFormMethod(method: CryptoPaymentMethod): string {
  return METHOD_TO_FORM_OPTION[method];
}

export function parseSheetDate(raw: string): string {
  const text = raw.trim();
  if (!text) return '';
  const isoMatch = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const slashMatch = text.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (slashMatch) {
    return `${slashMatch[1]}-${slashMatch[2].padStart(2, '0')}-${slashMatch[3].padStart(2, '0')}`;
  }
  return '';
}

export function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csv[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      // ignore CR
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function parseSheetCsvToRecords(csv: string): CryptoCardRecord[] {
  const rows = parseCsvRows(csv);
  if (rows.length <= 1) return [];

  const records: CryptoCardRecord[] = [];
  let nextId = 1;

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    const issuer = (cols[1] ?? '').trim();
    const card = (cols[2] ?? '').trim();
    const method = normalizeMethodName(cols[3] ?? '');
    const place = normalizePlaceName(cols[4] ?? '');
    const note = (cols[5] ?? '').trim();
    const okRaw = (cols[6] ?? '').trim();
    const date = parseSheetDate(cols[0] ?? '');

    if (!issuer || !place) continue;

    records.push({
      id: nextId++,
      date,
      issuer,
      card,
      method,
      place,
      note,
      ok: okRaw === '是' || okRaw.toLowerCase() === 'true',
    });
  }

  return records;
}

export function groupByPlace(records: CryptoCardRecord[]): PlaceGroup[] {
  const map = new Map<string, CryptoCardRecord[]>();
  for (const r of records) {
    const list = map.get(r.place);
    if (list) {
      list.push(r);
    } else {
      map.set(r.place, [r]);
    }
  }

  const groups: PlaceGroup[] = [];
  for (const [place, reports] of map.entries()) {
    const sortedReports = [...reports].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    let okCount = 0;
    let failCount = 0;
    const methodSet = new Set<string>();
    for (const r of sortedReports) {
      if (r.ok) okCount++;
      else failCount++;
      if (r.method) methodSet.add(r.method);
    }
    const status: PlaceGroup['status'] =
      failCount === 0 ? 'ok' : okCount === 0 ? 'fail' : 'partial';
    const latestDate = sortedReports[0]?.date ?? '';
    groups.push({
      place,
      reports: sortedReports,
      okCount,
      failCount,
      status,
      latestDate,
      methods: [...methodSet],
    });
  }

  groups.sort(
    (a, b) =>
      b.reports.length - a.reports.length ||
      b.latestDate.localeCompare(a.latestDate) ||
      a.place.localeCompare(b.place, 'zh-Hant'),
  );
  return groups;
}

export function filterRecords(records: CryptoCardRecord[], filter: FilterState): CryptoCardRecord[] {
  const q = filter.query.trim().toLowerCase();
  return records.filter((r) => {
    if (filter.status === 'ok' && !r.ok) return false;
    if (filter.status === 'fail' && r.ok) return false;
    if (filter.issuer !== 'all' && r.issuer !== filter.issuer) return false;
    if (filter.method !== 'all' && r.method !== filter.method) return false;
    if (q) {
      const hay = `${r.place} ${r.issuer} ${r.method} ${r.note}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeStats(records: CryptoCardRecord[]): CommunityStats {
  const places = new Set<string>();
  let okCount = 0;
  let failCount = 0;
  let latestDate = '';

  const issuerMap = new Map<string, BreakdownRow>();
  for (const label of CRYPTO_CARD_ISSUERS) {
    issuerMap.set(label, { label, total: 0, ok: 0, fail: 0 });
  }

  const methodMap = new Map<string, BreakdownRow>();
  for (const label of CRYPTO_PAYMENT_METHODS) {
    methodMap.set(label, { label, total: 0, ok: 0, fail: 0 });
  }

  for (const r of records) {
    places.add(r.place);
    if (r.ok) okCount++;
    else failCount++;
    if (r.date && r.date > latestDate) latestDate = r.date;

    const iRow = issuerMap.get(r.issuer) ?? { label: r.issuer, total: 0, ok: 0, fail: 0 };
    iRow.total++;
    if (r.ok) iRow.ok++;
    else iRow.fail++;
    issuerMap.set(r.issuer, iRow);

    const mRow = methodMap.get(r.method) ?? { label: r.method, total: 0, ok: 0, fail: 0 };
    mRow.total++;
    if (r.ok) mRow.ok++;
    else mRow.fail++;
    methodMap.set(r.method, mRow);
  }

  const total = records.length;
  const successRate = total > 0 ? Math.round((okCount / total) * 1000) / 10 : 0;

  return {
    total,
    placeCount: places.size,
    okCount,
    failCount,
    successRate,
    latestDate,
    byIssuer: [...issuerMap.values()],
    byMethod: [...methodMap.values()],
  };
}

export function findSimilarPlaces(groups: PlaceGroup[], query: string, limit = 5): PlaceGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return groups
    .filter((g) => g.place.toLowerCase().includes(q))
    .slice(0, limit);
}

export function validateSubmission(input: unknown): ValidationResult {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: '請提供有效的回報資料。' };
  }

  const raw = input as Record<string, unknown>;

  // Honeypot check
  if (typeof raw.website === 'string' && raw.website.trim().length > 0) {
    return { ok: false, error: '提交驗證未通過，請重新嘗試。' };
  }

  const issuer = typeof raw.issuer === 'string' ? raw.issuer.trim() : '';
  if (!CRYPTO_CARD_ISSUERS.includes(issuer as CryptoCardIssuer)) {
    return { ok: false, error: '請選擇有效的卡片發行商。', field: 'issuer' };
  }

  const card = typeof raw.card === 'string' ? raw.card.trim().toUpperCase() : '';
  if (!CRYPTO_CARD_TYPES.includes(card as CryptoCardType)) {
    return { ok: false, error: '請選擇有效的卡片種類（VISA / MASTER / JCB）。', field: 'card' };
  }

  const methodNormalized = typeof raw.method === 'string' ? normalizeMethodName(raw.method) : '';
  if (!CRYPTO_PAYMENT_METHODS.includes(methodNormalized as CryptoPaymentMethod)) {
    return { ok: false, error: '請選擇有效的付款方式。', field: 'method' };
  }

  const placeRaw = typeof raw.place === 'string' ? normalizePlaceName(raw.place) : '';
  if (placeRaw.length < 1 || placeRaw.length > 80) {
    return { ok: false, error: '請填寫使用地點（1～80 字）。', field: 'place' };
  }

  if (typeof raw.ok !== 'boolean') {
    return { ok: false, error: '請選擇交易成功或失敗。', field: 'ok' };
  }

  const note = typeof raw.note === 'string' ? raw.note.trim() : '';
  if (note.length > 300) {
    return { ok: false, error: '備註請勿超過 300 字。', field: 'note' };
  }

  const turnstileToken = typeof raw.turnstileToken === 'string' ? raw.turnstileToken.trim() : '';

  return {
    ok: true,
    data: {
      issuer: issuer as CryptoCardIssuer,
      card: card as CryptoCardType,
      method: methodNormalized as CryptoPaymentMethod,
      place: placeRaw,
      ok: raw.ok,
      note,
      turnstileToken,
    },
  };
}

/**
 * Neutralize spreadsheet formula injection: prefix a single quote when the value
 * starts with a formula trigger (= + - @) or a leading tab/CR, including after leading spaces.
 */
export function sanitizeSpreadsheetCell(value: string): string {
  if (value.length === 0) return '';
  if (/^[\t\r=+\-@]/.test(value) || /^[=+\-@]/.test(value.trimStart())) {
    return `'${value}`;
  }
  return value;
}

export function buildGoogleFormBody(valid: ValidSubmission): URLSearchParams {
  const params = new URLSearchParams();
  params.set(GOOGLE_FORM_ENTRIES.issuer, valid.issuer);
  params.set(GOOGLE_FORM_ENTRIES.card, valid.card);
  params.set(GOOGLE_FORM_ENTRIES.method, toGoogleFormMethod(valid.method));
  params.set(GOOGLE_FORM_ENTRIES.place, sanitizeSpreadsheetCell(valid.place));
  params.set(GOOGLE_FORM_ENTRIES.success, valid.ok ? '是' : '否');
  params.set(GOOGLE_FORM_ENTRIES.note, sanitizeSpreadsheetCell(valid.note));
  params.set('fvv', '1');
  params.set('pageHistory', '0');
  return params;
}

export function buildSheetCsvUrl(sheetId = GOOGLE_SHEET_ID, tab = GOOGLE_SHEET_TAB): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tab)}`;
}
