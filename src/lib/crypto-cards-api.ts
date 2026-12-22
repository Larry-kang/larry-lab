import fallbackData from '../data/crypto-cards-fallback.json';
import {
  GOOGLE_FORM_RESPONSE_URL,
  GOOGLE_FORM_VIEW_URL,
  GOOGLE_SHEET_ID,
  GOOGLE_SHEET_TAB,
  buildGoogleFormBody,
  buildSheetCsvUrl,
  parseSheetCsvToRecords,
  validateSubmission,
  type CryptoCardRecord,
} from './crypto-cards';

/**
 * Environment variables for Cloudflare Pages Functions (/api/crypto-cards):
 * - TURNSTILE_SITE_KEY (or PUBLIC_TURNSTILE_SITE_KEY): Public Cloudflare Turnstile site key.
 * - TURNSTILE_SECRET_KEY: Secret Cloudflare Turnstile verification key (NEVER commit or expose).
 * - CRYPTO_CARDS_SHEET_ID (optional): Override Google Sheet ID.
 * - CRYPTO_CARDS_SHEET_TAB (optional): Override Google Sheet tab name.
 * - CRYPTO_CARDS_FORM_URL (optional): Override Google Form formResponse endpoint.
 */
export interface CryptoCardsApiEnv {
  TURNSTILE_SITE_KEY?: string;
  PUBLIC_TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  CRYPTO_CARDS_SHEET_ID?: string;
  CRYPTO_CARDS_SHEET_TAB?: string;
  CRYPTO_CARDS_FORM_URL?: string;
}

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
};

function getPublicSiteKey(env: CryptoCardsApiEnv): string | null {
  const key = (env.TURNSTILE_SITE_KEY || env.PUBLIC_TURNSTILE_SITE_KEY || '').trim();
  return key || null;
}

function getTodayTaipeiDate(): string {
  const now = new Date();
  const taipei = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return taipei.toISOString().slice(0, 10);
}

export async function handleCryptoCardsGet(opts: {
  env: CryptoCardsApiEnv;
  fetchFn?: typeof fetch;
}): Promise<Response> {
  const fetchFn = opts.fetchFn ?? fetch;
  const sheetId = (opts.env.CRYPTO_CARDS_SHEET_ID || GOOGLE_SHEET_ID).trim();
  const sheetTab = (opts.env.CRYPTO_CARDS_SHEET_TAB || GOOGLE_SHEET_TAB).trim();
  const csvUrl = buildSheetCsvUrl(sheetId, sheetTab);
  const turnstileSiteKey = getPublicSiteKey(opts.env);
  const turnstileEnabled = Boolean(turnstileSiteKey && (opts.env.TURNSTILE_SECRET_KEY || '').trim());

  let records: CryptoCardRecord[] = fallbackData as CryptoCardRecord[];
  let source: 'live' | 'fallback' = 'fallback';

  try {
    const upstream = await fetchFn(csvUrl, {
      headers: { Accept: 'text/csv, text/plain;q=0.9, */*;q=0.1' },
    });
    if (upstream.ok) {
      const csvText = await upstream.text();
      const parsed = parseSheetCsvToRecords(csvText);
      if (parsed.length > 0) {
        records = parsed;
        source = 'live';
      }
    }
  } catch {
    // Keep static fallback records on upstream error/timeout
  }

  return new Response(
    JSON.stringify({
      records,
      source,
      updatedAt: new Date().toISOString(),
      turnstileSiteKey,
      turnstileEnabled,
      formUrl: GOOGLE_FORM_VIEW_URL,
    }),
    {
      status: 200,
      headers: {
        ...JSON_HEADERS,
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
      },
    },
  );
}

export async function handleCryptoCardsPost(opts: {
  request: Request;
  env: CryptoCardsApiEnv;
  fetchFn?: typeof fetch;
}): Promise<Response> {
  const fetchFn = opts.fetchFn ?? fetch;
  const secretKey = (opts.env.TURNSTILE_SECRET_KEY || '').trim();

  // Fail closed when Turnstile is not yet configured in Cloudflare Pages env vars.
  if (!secretKey) {
    return new Response(
      JSON.stringify({
        ok: false,
        code: 'TURNSTILE_NOT_CONFIGURED',
        error: '站內直接回報尚未啟用人機驗證（Turnstile 尚未完成設定），請先透過原 Google 表單回報。',
        formUrl: GOOGLE_FORM_VIEW_URL,
      }),
      { status: 503, headers: { ...JSON_HEADERS, 'Cache-Control': 'no-store' } },
    );
  }

  let body: unknown;
  try {
    body = await opts.request.json();
  } catch {
    return new Response(
      JSON.stringify({ ok: false, code: 'INVALID_JSON', error: '請求格式錯誤，請重新提交。' }),
      { status: 400, headers: { ...JSON_HEADERS, 'Cache-Control': 'no-store' } },
    );
  }

  const validation = validateSubmission(body);
  if (!validation.ok) {
    return new Response(
      JSON.stringify({
        ok: false,
        code: 'VALIDATION_ERROR',
        error: validation.error,
        field: validation.field,
      }),
      { status: 400, headers: { ...JSON_HEADERS, 'Cache-Control': 'no-store' } },
    );
  }

  if (!validation.data.turnstileToken) {
    return new Response(
      JSON.stringify({
        ok: false,
        code: 'TURNSTILE_REQUIRED',
        error: '請先完成 Cloudflare Turnstile 人機驗證再送出。',
      }),
      { status: 400, headers: { ...JSON_HEADERS, 'Cache-Control': 'no-store' } },
    );
  }

  // Verify Cloudflare Turnstile token
  const verifyParams = new URLSearchParams();
  verifyParams.set('secret', secretKey);
  verifyParams.set('response', validation.data.turnstileToken);
  const clientIp = opts.request.headers.get('CF-Connecting-IP');
  if (clientIp) verifyParams.set('remoteip', clientIp);

  try {
    const verifyRes = await fetchFn(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: verifyParams.toString(),
    });
    const verifyJson = (await verifyRes.json()) as { success?: boolean };
    if (!verifyRes.ok || !verifyJson.success) {
      return new Response(
        JSON.stringify({
          ok: false,
          code: 'TURNSTILE_FAILED',
          error: '人機驗證未通過或已過期，請重新勾選驗證後再送出。',
        }),
        { status: 403, headers: { ...JSON_HEADERS, 'Cache-Control': 'no-store' } },
      );
    }
  } catch {
    return new Response(
      JSON.stringify({
        ok: false,
        code: 'TURNSTILE_ERROR',
        error: '無法連線至人機驗證服務，請稍後再試。',
      }),
      { status: 502, headers: { ...JSON_HEADERS, 'Cache-Control': 'no-store' } },
    );
  }

  // Submit to Google Form formResponse endpoint
  const formUrl = (opts.env.CRYPTO_CARDS_FORM_URL || GOOGLE_FORM_RESPONSE_URL).trim();
  const formBody = buildGoogleFormBody(validation.data);

  try {
    const formRes = await fetchFn(formUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
      },
      body: formBody.toString(),
      redirect: 'manual',
    });

    if (formRes.status !== 200) {
      return new Response(
        JSON.stringify({
          ok: false,
          code: 'UPSTREAM_FAILED',
          error: '寫入 Google 表單時發生錯誤，請稍後再試或改用原表單回報。',
          formUrl: GOOGLE_FORM_VIEW_URL,
        }),
        { status: 502, headers: { ...JSON_HEADERS, 'Cache-Control': 'no-store' } },
      );
    }

    const formText = await formRes.text();
    const confirmationMarkers = [
      '我們已經收到你回覆的表單',
      'freebirdFormviewerViewResponseConfirmationMessage',
      'data-response',
    ];
    const hasConfirmation = confirmationMarkers.some((m) => formText.includes(m));
    if (!hasConfirmation) {
      return new Response(
        JSON.stringify({
          ok: false,
          code: 'UPSTREAM_FAILED',
          error: 'Google 表單未確認收到回覆，請稍後再試或改用原表單回報。',
          formUrl: GOOGLE_FORM_VIEW_URL,
        }),
        { status: 502, headers: { ...JSON_HEADERS, 'Cache-Control': 'no-store' } },
      );
    }
  } catch {
    return new Response(
      JSON.stringify({
        ok: false,
        code: 'UPSTREAM_FAILED',
        error: '連線至 Google 表單失敗，請稍後再試或改用原表單回報。',
        formUrl: GOOGLE_FORM_VIEW_URL,
      }),
      { status: 502, headers: { ...JSON_HEADERS, 'Cache-Control': 'no-store' } },
    );
  }

  const created: CryptoCardRecord = {
    id: Date.now(),
    date: getTodayTaipeiDate(),
    issuer: validation.data.issuer,
    card: validation.data.card,
    method: validation.data.method,
    place: validation.data.place,
    note: validation.data.note,
    ok: validation.data.ok,
  };

  return new Response(
    JSON.stringify({
      ok: true,
      record: created,
    }),
    { status: 201, headers: { ...JSON_HEADERS, 'Cache-Control': 'no-store' } },
  );
}
