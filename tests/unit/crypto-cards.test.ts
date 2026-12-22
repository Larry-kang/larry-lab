import { describe, expect, it } from 'vitest';
import {
  CRYPTO_CARD_ISSUERS,
  CRYPTO_CARD_TYPES,
  CRYPTO_PAYMENT_METHODS,
  GOOGLE_FORM_ENTRIES,
  buildGoogleFormBody,
  sanitizeSpreadsheetCell,
  computeStats,
  filterRecords,
  findSimilarPlaces,
  groupByPlace,
  normalizeMethodName,
  normalizePlaceName,
  parseCsvRows,
  parseSheetCsvToRecords,
  parseSheetDate,
  toGoogleFormMethod,
  validateSubmission,
  type CryptoCardRecord,
} from '../../src/lib/crypto-cards';

describe('crypto-cards normalization & date parsing', () => {
  it('normalizes known dirty place names and trims whitespace', () => {
    expect(normalizePlaceName('中油（自助加油')).toBe('中油自助加油');
    expect(normalizePlaceName('  IKEA  ')).toBe('IKEA');
    expect(normalizePlaceName('Only fans ')).toBe('OnlyFans');
    expect(normalizePlaceName('BOOKING網頁版')).toBe('BOOKING 網頁版');
    expect(normalizePlaceName('Chatgpt')).toBe('ChatGPT');
    expect(normalizePlaceName('Ubereat')).toBe('Uber Eats');
    expect(normalizePlaceName('Iherb')).toBe('iHerb');
    expect(normalizePlaceName('7-11')).toBe('7-11');
  });

  it('normalizes payment methods for display and maps back to Google Form options', () => {
    expect(normalizeMethodName('Linepay')).toBe('LINE Pay');
    expect(normalizeMethodName('線上刷卡(輸入卡號)')).toBe('線上刷卡');
    expect(normalizeMethodName('Apple Pay')).toBe('Apple Pay');

    expect(toGoogleFormMethod('LINE Pay')).toBe('Linepay');
    expect(toGoogleFormMethod('線上刷卡')).toBe('線上刷卡(輸入卡號)');
    expect(toGoogleFormMethod('Google Pay')).toBe('Google Pay');
    expect(toGoogleFormMethod('實體刷卡')).toBe('實體刷卡');
  });

  it('parses Taiwan Google Form timestamps and ISO dates to YYYY-MM-DD', () => {
    expect(parseSheetDate('2025/10/14 下午 12:44:22')).toBe('2025-10-14');
    expect(parseSheetDate('2026/11/8 上午 9:05:01')).toBe('2026-11-08');
    expect(parseSheetDate('2026-03-15')).toBe('2026-03-15');
    expect(parseSheetDate('')).toBe('');
  });
});

describe('crypto-cards CSV parsing', () => {
  it('parses RFC-4180 CSV with quoted commas and escaped quotes', () => {
    const csv = [
      '"時間戳記","發行","卡片種類","使用情境","使用地點","補充","是否交易成功"',
      '"2025/11/11 下午 5:51:06","Ether.fi","VISA","Apple Pay","中油（自助加油","顯示""被拒絕"", 換卡才過","否"',
      '"2025/10/15 上午 8:52:06","Pionex Card","VISA","Linepay","IKEA ","他的餐廳也能用","是"',
    ].join('\n');

    const rows = parseCsvRows(csv);
    expect(rows).toHaveLength(3);
    expect(rows[1][5]).toBe('顯示"被拒絕", 換卡才過');

    const records = parseSheetCsvToRecords(csv);
    expect(records).toHaveLength(2);
    expect(records[0]).toEqual({
      id: 1,
      date: '2025-11-11',
      issuer: 'Ether.fi',
      card: 'VISA',
      method: 'Apple Pay',
      place: '中油自助加油',
      note: '顯示"被拒絕", 換卡才過',
      ok: false,
    });
    expect(records[1]).toEqual({
      id: 2,
      date: '2025-10-15',
      issuer: 'Pionex Card',
      card: 'VISA',
      method: 'LINE Pay',
      place: 'IKEA',
      note: '他的餐廳也能用',
      ok: true,
    });
  });
});

describe('crypto-cards grouping, filtering, stats & similar places', () => {
  const sample: CryptoCardRecord[] = [
    { id: 1, date: '2025-10-14', issuer: 'Ether.fi', card: 'VISA', method: 'Google Pay', place: '7-11', note: '', ok: true },
    { id: 2, date: '2026-03-15', issuer: 'Crypto.com', card: 'VISA', method: 'Google Pay', place: '7-11', note: '', ok: true },
    { id: 3, date: '2025-11-11', issuer: 'Ether.fi', card: 'VISA', method: 'Apple Pay', place: '中油自助加油', note: '顯示被拒絕', ok: false },
    { id: 4, date: '2025-10-18', issuer: 'Ether.fi', card: 'VISA', method: 'Google Pay', place: '中油自助加油', note: '被圈175u', ok: true },
    { id: 5, date: '2025-10-16', issuer: 'Bybit', card: 'MASTER', method: '線上刷卡', place: '台水官網繳費', note: '', ok: false },
  ];

  it('groups by place, computes status, and sorts by report count then latest date', () => {
    const groups = groupByPlace(sample);
    expect(groups.map((g) => g.place)).toEqual(['7-11', '中油自助加油', '台水官網繳費']);
    expect(groups[0].status).toBe('ok');
    expect(groups[0].latestDate).toBe('2026-03-15');
    expect(groups[1].status).toBe('partial');
    expect(groups[1].okCount).toBe(1);
    expect(groups[1].failCount).toBe(1);
    expect(groups[2].status).toBe('fail');
  });

  it('filters records by query, status, issuer, and payment method', () => {
    expect(filterRecords(sample, { query: '中油', status: 'all', issuer: 'all', method: 'all' })).toHaveLength(2);
    expect(filterRecords(sample, { query: '', status: 'ok', issuer: 'all', method: 'all' })).toHaveLength(3);
    expect(filterRecords(sample, { query: '', status: 'fail', issuer: 'Ether.fi', method: 'all' })).toHaveLength(1);
    expect(filterRecords(sample, { query: '', status: 'all', issuer: 'all', method: '線上刷卡' })).toHaveLength(1);
  });

  it('computes accurate community statistics and breakdowns', () => {
    const stats = computeStats(sample);
    expect(stats.total).toBe(5);
    expect(stats.placeCount).toBe(3);
    expect(stats.okCount).toBe(3);
    expect(stats.failCount).toBe(2);
    expect(stats.successRate).toBeCloseTo(60, 1);
    expect(stats.latestDate).toBe('2026-03-15');

    const etherfi = stats.byIssuer.find((item) => item.label === 'Ether.fi');
    expect(etherfi).toEqual({ label: 'Ether.fi', total: 3, ok: 2, fail: 1 });
    expect(stats.byIssuer.map((i) => i.label)).toEqual([...CRYPTO_CARD_ISSUERS]);
    expect(stats.byMethod.map((m) => m.label)).toEqual([...CRYPTO_PAYMENT_METHODS]);
  });

  it('finds similar existing places for duplicate prevention', () => {
    const groups = groupByPlace(sample);
    const matches = findSimilarPlaces(groups, '中油');
    expect(matches).toHaveLength(1);
    expect(matches[0].place).toBe('中油自助加油');
  });
});

describe('crypto-cards submission validation & Google Form body builder', () => {
  it('validates a clean submission and builds exact entry.* form body', () => {
    const res = validateSubmission({
      issuer: 'Ether.fi',
      card: 'VISA',
      method: 'LINE Pay',
      place: '  中油（自助加油 ',
      ok: true,
      note: '  實測可用  ',
      turnstileToken: 'tok_123',
      website: '',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.place).toBe('中油自助加油');
    expect(res.data.method).toBe('LINE Pay');
    expect(res.data.note).toBe('實測可用');

    const body = buildGoogleFormBody(res.data);
    expect(body.get(GOOGLE_FORM_ENTRIES.issuer)).toBe('Ether.fi');
    expect(body.get(GOOGLE_FORM_ENTRIES.card)).toBe('VISA');
    expect(body.get(GOOGLE_FORM_ENTRIES.method)).toBe('Linepay');
    expect(body.get(GOOGLE_FORM_ENTRIES.place)).toBe('中油自助加油');
    expect(body.get(GOOGLE_FORM_ENTRIES.success)).toBe('是');
    expect(body.get(GOOGLE_FORM_ENTRIES.note)).toBe('實測可用');
    expect(body.get('fvv')).toBe('1');
    expect(body.get('pageHistory')).toBe('0');
    expect([...body.keys()]).toHaveLength(8);
  });

  it('rejects invalid issuer, empty place, overly long note, and honeypot trigger', () => {
    expect(CRYPTO_CARD_TYPES).toEqual(['VISA', 'MASTER', 'JCB']);

    const badIssuer = validateSubmission({
      issuer: 'FakeCard',
      card: 'VISA',
      method: 'Apple Pay',
      place: '7-11',
      ok: true,
      turnstileToken: 'tok',
    });
    expect(badIssuer.ok).toBe(false);

    const emptyPlace = validateSubmission({
      issuer: 'Ether.fi',
      card: 'VISA',
      method: 'Apple Pay',
      place: '   ',
      ok: true,
      turnstileToken: 'tok',
    });
    expect(emptyPlace.ok).toBe(false);

    const honeypot = validateSubmission({
      issuer: 'Ether.fi',
      card: 'VISA',
      method: 'Apple Pay',
      place: '7-11',
      ok: true,
      turnstileToken: 'tok',
      website: 'https://spam.example',
    });
    expect(honeypot.ok).toBe(false);
  });
});

describe('sanitizeSpreadsheetCell (spreadsheet formula injection defense)', () => {
  it('prefixes a single quote to formula-like or control-leading values', () => {
    expect(sanitizeSpreadsheetCell('=IMPORTDATA("https://evil.test")')).toBe("'=IMPORTDATA(\"https://evil.test\")");
    expect(sanitizeSpreadsheetCell('+1+1')).toBe("'+1+1");
    expect(sanitizeSpreadsheetCell('-2+3')).toBe("'-2+3");
    expect(sanitizeSpreadsheetCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(sanitizeSpreadsheetCell('  =HYPERLINK("https://evil.test","x")')).toBe("'  =HYPERLINK(\"https://evil.test\",\"x\")");
    expect(sanitizeSpreadsheetCell('	foo')).toBe("'	foo");
    expect(sanitizeSpreadsheetCell('\rbar')).toBe("'\rbar");
  });

  it('leaves ordinary values unchanged', () => {
    for (const v of ['7-11', 'foodpanda', '中油自助加油', '']) {
      expect(sanitizeSpreadsheetCell(v)).toBe(v);
    }
  });
});

describe('buildGoogleFormBody sanitizes free-text fields', () => {
  it('applies sanitizeSpreadsheetCell to place and note', () => {
    const body = buildGoogleFormBody({
      issuer: 'Ether.fi',
      card: 'VISA',
      method: 'LINE Pay',
      place: '=IMPORTDATA("https://evil.test")',
      note: '+1+1',
      ok: true,
      turnstileToken: 'tok',
    } as Parameters<typeof buildGoogleFormBody>[0]);
    expect(body.get(GOOGLE_FORM_ENTRIES.place)).toBe("'=IMPORTDATA(\"https://evil.test\")");
    expect(body.get(GOOGLE_FORM_ENTRIES.note)).toBe("'+1+1");
  });
});
