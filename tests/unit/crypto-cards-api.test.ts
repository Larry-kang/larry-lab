import { describe, expect, it, vi } from 'vitest';
import {
  handleCryptoCardsGet,
  handleCryptoCardsPost,
  type CryptoCardsApiEnv,
} from '../../src/lib/crypto-cards-api';
import { GOOGLE_FORM_ENTRIES, GOOGLE_FORM_VIEW_URL, toGoogleFormMethod } from '../../src/lib/crypto-cards';

const SAMPLE_CSV = [
  '"時間戳記","發行","卡片種類","使用情境","使用地點","補充","是否交易成功"',
  '"2026/03/15 下午 2:00:00","Crypto.com","VISA","Google Pay","7-11","","是"',
  '"2025/11/11 下午 5:51:06","Ether.fi","VISA","Apple Pay","中油（自助加油","顯示被拒絕","否"',
].join('\n');

describe('GET /api/crypto-cards', () => {
  it('fetches live sheet CSV, normalizes records, sets cache header, and exposes public Turnstile site key only', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(SAMPLE_CSV, { status: 200 }));
    const env: CryptoCardsApiEnv = {
      TURNSTILE_SITE_KEY: '0x4AAAAAA_PUBLIC_KEY',
      TURNSTILE_SECRET_KEY: '0x4AAAAAA_SECRET_DO_NOT_EXPOSE',
    };

    const res = await handleCryptoCardsGet({ env, fetchFn: fetchMock });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=300');

    const body = await res.json();
    expect(body.source).toBe('live');
    expect(body.records).toHaveLength(2);
    expect(body.records[1].place).toBe('中油自助加油');
    expect(body.turnstileSiteKey).toBe('0x4AAAAAA_PUBLIC_KEY');
    expect(body.turnstileEnabled).toBe(true);
    expect(JSON.stringify(body)).not.toContain('SECRET_DO_NOT_EXPOSE');
  });

  it('falls back to bundled static records when Google Sheet fetch fails', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('network timeout'));
    const res = await handleCryptoCardsGet({ env: {}, fetchFn: fetchMock });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.source).toBe('fallback');
    expect(body.records.length).toBeGreaterThanOrEqual(69);
    expect(body.turnstileSiteKey).toBeNull();
    expect(body.turnstileEnabled).toBe(false);
    expect(body.formUrl).toBe(GOOGLE_FORM_VIEW_URL);
  });
});

describe('POST /api/crypto-cards', () => {
  const validPayload = {
    issuer: 'Ether.fi',
    card: 'VISA',
    method: 'LINE Pay',
    place: '全家',
    ok: true,
    note: '實測成功',
    turnstileToken: 'valid-turnstile-token',
    website: '',
  };

  it('fails closed with 503 when TURNSTILE_SECRET_KEY is not configured', async () => {
    const fetchMock = vi.fn();
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env: {}, fetchFn: fetchMock });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.code).toBe('TURNSTILE_NOT_CONFIGURED');
    expect(body.formUrl).toBe(GOOGLE_FORM_VIEW_URL);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns 400 on invalid payload or honeypot', async () => {
    const fetchMock = vi.fn();
    const env: CryptoCardsApiEnv = { TURNSTILE_SECRET_KEY: 'secret-key' };

    const badReq = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validPayload, place: '' }),
    });
    const badRes = await handleCryptoCardsPost({ request: badReq, env, fetchFn: fetchMock });
    expect(badRes.status).toBe(400);

    const botReq = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validPayload, website: 'http://spam.bot' }),
    });
    const botRes = await handleCryptoCardsPost({ request: botReq, env, fetchFn: fetchMock });
    expect(botRes.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns 403 when Turnstile verification fails', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, 'error-codes': ['invalid-input-response'] }), { status: 200 }),
    );
    const env: CryptoCardsApiEnv = { TURNSTILE_SECRET_KEY: 'secret-key' };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe('TURNSTILE_FAILED');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('verifies Turnstile, submits exact entry.* payload to Google Form, and returns 201 with normalized record', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response('我們已經收到你回覆的表單', { status: 200 }));

    const env: CryptoCardsApiEnv = { TURNSTILE_SECRET_KEY: 'secret-key' };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4' },
      body: JSON.stringify({ ...validPayload, place: ' 中油（自助加油 ' }),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.record.place).toBe('中油自助加油');
    expect(body.record.method).toBe('LINE Pay');
    expect(body.record.issuer).toBe('Ether.fi');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [formUrl, formInit] = fetchMock.mock.calls[1];
    expect(String(formUrl)).toContain('/formResponse');
    const submitted = new URLSearchParams(String(formInit.body));
    expect(submitted.get(GOOGLE_FORM_ENTRIES.issuer)).toBe('Ether.fi');
    expect(submitted.get(GOOGLE_FORM_ENTRIES.method)).toBe('Linepay');
    expect(submitted.get(GOOGLE_FORM_ENTRIES.place)).toBe('中油自助加油');
    expect(submitted.get(GOOGLE_FORM_ENTRIES.success)).toBe('是');
    expect(submitted.get('fvv')).toBe('1');
    expect(submitted.get('pageHistory')).toBe('0');
    expect(formInit.headers).toEqual(
      expect.objectContaining({
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Content-Type': 'application/x-www-form-urlencoded',
      })
    );
  });

  // --- GAS Web App path tests ---

  it('when CRYPTO_CARDS_GAS_URL is set, POSTs JSON to GAS URL with correct headers and body, returns 201 on { ok: true }', async () => {
    const gasUrl = 'https://script.google.com/macros/s/AKfycbx_test/exec';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 })) // Turnstile verify
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } })); // GAS response

    const env: CryptoCardsApiEnv = {
      TURNSTILE_SECRET_KEY: 'secret-key',
      CRYPTO_CARDS_GAS_URL: gasUrl,
      CRYPTO_CARDS_GAS_SECRET: 'gas-shared-secret',
    };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.ok).toBe(true);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [gasCallUrl, gasInit] = fetchMock.mock.calls[1];
    expect(String(gasCallUrl)).toBe(gasUrl);
    expect(gasInit.method).toBe('POST');
    expect(gasInit.headers).toEqual(
      expect.objectContaining({
        'Content-Type': 'application/json; charset=utf-8',
        Accept: 'application/json',
      })
    );
    expect(gasInit.redirect).toBe('manual');
    const gasBody = JSON.parse(String(gasInit.body));
    expect(gasBody.secret).toBe('gas-shared-secret');
    expect(gasBody.issuer).toBe('Ether.fi');
    expect(gasBody.card).toBe('VISA');
    expect(gasBody.method).toBe(toGoogleFormMethod('LINE Pay'));
    expect(gasBody.place).toBe('全家');
    expect(gasBody.note).toBe('實測成功');
    expect(gasBody.ok).toBe(true);
  });

  function gasPostRequest() {
    return new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });
  }

  it('GAS: POST 302 to script.googleusercontent.com is followed with GET and returns 201 on { ok: true }', async () => {
    const gasUrl = 'https://script.google.com/macros/s/AKfycbx_test/exec';
    const echoUrl = 'https://script.googleusercontent.com/macros/echo?user_content_key=abc';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { Location: echoUrl } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    const env: CryptoCardsApiEnv = {
      TURNSTILE_SECRET_KEY: 'secret-key',
      CRYPTO_CARDS_GAS_URL: gasUrl,
      CRYPTO_CARDS_GAS_SECRET: 'gas-shared-secret',
    };

    const res = await handleCryptoCardsPost({ request: gasPostRequest(), env, fetchFn: fetchMock });
    expect(res.status).toBe(201);
    expect((await res.json()).ok).toBe(true);

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [, postInit] = fetchMock.mock.calls[1];
    expect(postInit.method).toBe('POST');
    expect(postInit.redirect).toBe('manual');
    expect(postInit.headers).toEqual(
      expect.objectContaining({
        'Content-Type': 'application/json; charset=utf-8',
        Accept: 'application/json',
      }),
    );
    const [getUrl, getInit] = fetchMock.mock.calls[2];
    expect(String(getUrl)).toBe(echoUrl);
    expect(getInit.method ?? 'GET').toBe('GET');
    expect(getInit.redirect).toBe('follow');
    expect(getInit.headers).toEqual(expect.objectContaining({ Accept: 'application/json' }));
    expect(getInit.body).toBeUndefined();
  });

  it('GAS: POST 302 to a disallowed Location returns 503 without following it', async () => {
    const gasUrl = 'https://script.google.com/macros/s/AKfycbx_test/exec';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { Location: 'https://evil.example/steal' } }));

    const env: CryptoCardsApiEnv = {
      TURNSTILE_SECRET_KEY: 'secret-key',
      CRYPTO_CARDS_GAS_URL: gasUrl,
      CRYPTO_CARDS_GAS_SECRET: 'gas-shared-secret',
    };

    const res = await handleCryptoCardsPost({ request: gasPostRequest(), env, fetchFn: fetchMock });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe('UPSTREAM_FAILED');
    expect(body.formUrl).toBe(GOOGLE_FORM_VIEW_URL);
    // Turnstile verify + initial GAS POST only
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('GAS: failure log line never contains the secret or full redirect URL', async () => {
    const gasUrl = 'https://script.google.com/macros/s/AKfycbx_test/exec';
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
        .mockResolvedValueOnce(
          new Response(null, {
            status: 302,
            headers: { Location: 'https://evil.example/steal?token=leak-me' },
          }),
        );
      const env: CryptoCardsApiEnv = {
        TURNSTILE_SECRET_KEY: 'secret-key',
        CRYPTO_CARDS_GAS_URL: gasUrl,
        CRYPTO_CARDS_GAS_SECRET: 'super-secret-gas-value',
      };
      const res = await handleCryptoCardsPost({ request: gasPostRequest(), env, fetchFn: fetchMock });
      expect(res.status).toBe(503);
      expect(errSpy).toHaveBeenCalledTimes(1);
      const logged = JSON.stringify(errSpy.mock.calls[0]);
      expect(logged).toContain('[crypto-cards] gas upstream failed');
      expect(logged).not.toContain('super-secret-gas-value');
      expect(logged).not.toContain('leak-me');
      expect(errSpy.mock.calls[0][1]).toEqual(
        expect.objectContaining({ locationHost: 'evil.example', hasSecret: true }),
      );
    } finally {
      errSpy.mockRestore();
    }
  });

  it('when CRYPTO_CARDS_GAS_URL is set but secret is not set, sends empty string secret', async () => {
    const gasUrl = 'https://script.google.com/macros/s/AKfycbx_test/exec';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const env: CryptoCardsApiEnv = {
      TURNSTILE_SECRET_KEY: 'secret-key',
      CRYPTO_CARDS_GAS_URL: gasUrl,
      // CRYPTO_CARDS_GAS_SECRET not set
    };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(201);

    const [, gasInit] = fetchMock.mock.calls[1];
    const gasBody = JSON.parse(String(gasInit.body));
    expect(gasBody.secret).toBe('');
  });

  it('when CRYPTO_CARDS_GAS_URL is set and GAS returns HTTP error, returns 503 UPSTREAM_FAILED with formUrl', async () => {
    const gasUrl = 'https://script.google.com/macros/s/AKfycbx_test/exec';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response('Internal Server Error', { status: 500 }));

    const env: CryptoCardsApiEnv = {
      TURNSTILE_SECRET_KEY: 'secret-key',
      CRYPTO_CARDS_GAS_URL: gasUrl,
      CRYPTO_CARDS_GAS_SECRET: 'gas-shared-secret',
    };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.code).toBe('UPSTREAM_FAILED');
    expect(body.error).toBe('寫入回報資料時發生錯誤，請稍後再試或改用原表單回報。');
    expect(body.formUrl).toBe(GOOGLE_FORM_VIEW_URL);
  });

  it('when CRYPTO_CARDS_GAS_URL is set and GAS returns invalid JSON, returns 503 UPSTREAM_FAILED', async () => {
    const gasUrl = 'https://script.google.com/macros/s/AKfycbx_test/exec';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response('not json', { status: 200 }));

    const env: CryptoCardsApiEnv = {
      TURNSTILE_SECRET_KEY: 'secret-key',
      CRYPTO_CARDS_GAS_URL: gasUrl,
      CRYPTO_CARDS_GAS_SECRET: 'gas-shared-secret',
    };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe('UPSTREAM_FAILED');
    expect(body.error).toBe('寫入回報資料時發生錯誤，請稍後再試或改用原表單回報。');
    expect(body.formUrl).toBe(GOOGLE_FORM_VIEW_URL);
  });

  it('when CRYPTO_CARDS_GAS_URL is set and GAS returns { ok: false }, returns 503 UPSTREAM_FAILED', async () => {
    const gasUrl = 'https://script.google.com/macros/s/AKfycbx_test/exec';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: false, error: 'bad secret' }), { status: 200 }));

    const env: CryptoCardsApiEnv = {
      TURNSTILE_SECRET_KEY: 'secret-key',
      CRYPTO_CARDS_GAS_URL: gasUrl,
      CRYPTO_CARDS_GAS_SECRET: 'gas-shared-secret',
    };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe('UPSTREAM_FAILED');
    expect(body.error).toBe('寫入回報資料時發生錯誤，請稍後再試或改用原表單回報。');
    expect(body.formUrl).toBe(GOOGLE_FORM_VIEW_URL);
  });

  it('when CRYPTO_CARDS_GAS_URL is set and network error on GAS call, returns 503 UPSTREAM_FAILED', async () => {
    const gasUrl = 'https://script.google.com/macros/s/AKfycbx_test/exec';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockRejectedValueOnce(new Error('network error'));

    const env: CryptoCardsApiEnv = {
      TURNSTILE_SECRET_KEY: 'secret-key',
      CRYPTO_CARDS_GAS_URL: gasUrl,
      CRYPTO_CARDS_GAS_SECRET: 'gas-shared-secret',
    };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe('UPSTREAM_FAILED');
    expect(body.error).toBe('寫入回報資料時發生錯誤，請稍後再試或改用原表單回報。');
    expect(body.formUrl).toBe(GOOGLE_FORM_VIEW_URL);
  });

  // --- Google Forms path (no GAS URL) tests with updated confirmation logic ---

  // Simulates Cloudflare Workers' native fetch, which throws when called with a non-global `this`.
  function makeStrictFetch(responses: Array<Response | Error>) {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    async function strictFetch(this: unknown, input: RequestInfo | URL, init?: RequestInit) {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError('Illegal invocation');
      }
      calls.push({ url: String(input), init });
      const next = responses.shift();
      if (!next) throw new Error('unexpected fetch call');
      if (next instanceof Error) throw next;
      return next;
    }
    return { strictFetch: strictFetch as unknown as typeof fetch, calls };
  }

  it('Workers strict fetch: GAS POST 302 -> GET echo -> { ok: true } returns 201', async () => {
    const gasUrl = 'https://script.google.com/macros/s/AKfycbx_test/exec';
    const { strictFetch, calls } = makeStrictFetch([
      new Response(JSON.stringify({ success: true }), { status: 200 }),
      new Response(null, {
        status: 302,
        headers: { Location: 'https://script.googleusercontent.com/macros/echo?user_content_key=abc' },
      }),
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    ]);
    const env: CryptoCardsApiEnv = {
      TURNSTILE_SECRET_KEY: 'secret-key',
      CRYPTO_CARDS_GAS_URL: gasUrl,
      CRYPTO_CARDS_GAS_SECRET: 'gas-shared-secret',
    };
    const res = await handleCryptoCardsPost({ request: gasPostRequest(), env, fetchFn: strictFetch });
    expect(res.status).toBe(201);
    expect(calls).toHaveLength(3);
    expect(calls[2].init?.method ?? 'GET').toBe('GET');
  });

  it('Workers strict fetch: GAS direct 200 { ok: true } returns 201', async () => {
    const { strictFetch, calls } = makeStrictFetch([
      new Response(JSON.stringify({ success: true }), { status: 200 }),
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    ]);
    const env: CryptoCardsApiEnv = {
      TURNSTILE_SECRET_KEY: 'secret-key',
      CRYPTO_CARDS_GAS_URL: 'https://script.google.com/macros/s/AKfycbx_test/exec',
      CRYPTO_CARDS_GAS_SECRET: 'gas-shared-secret',
    };
    const res = await handleCryptoCardsPost({ request: gasPostRequest(), env, fetchFn: strictFetch });
    expect(res.status).toBe(201);
    expect(calls).toHaveLength(2);
  });

  it('Workers strict fetch: Google Forms fallback confirmed 200 returns 201', async () => {
    const { strictFetch, calls } = makeStrictFetch([
      new Response(JSON.stringify({ success: true }), { status: 200 }),
      new Response('<div class="freebirdFormviewerViewResponseConfirmationMessage">ok</div>', { status: 200 }),
    ]);
    const env: CryptoCardsApiEnv = { TURNSTILE_SECRET_KEY: 'secret-key' };
    const res = await handleCryptoCardsPost({ request: gasPostRequest(), env, fetchFn: strictFetch });
    expect(res.status).toBe(201);
    expect(calls).toHaveLength(2);
  });

  it('503 upstream failures no longer carry the temporary X-Upstream-Diag header', async () => {
    const gasMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { Location: 'https://evil.example/steal' } }));
    const gasRes = await handleCryptoCardsPost({
      request: gasPostRequest(),
      env: {
        TURNSTILE_SECRET_KEY: 'secret-key',
        CRYPTO_CARDS_GAS_URL: 'https://script.google.com/macros/s/AKfycbx_test/exec',
        CRYPTO_CARDS_GAS_SECRET: 'gas-shared-secret',
      },
      fetchFn: gasMock,
    });
    expect(gasRes.status).toBe(503);
    expect(gasRes.headers.get('x-upstream-diag')).toBeNull();

    const formsMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { Location: 'https://www.google.com/sorry/' } }));
    const formsRes = await handleCryptoCardsPost({
      request: gasPostRequest(),
      env: { TURNSTILE_SECRET_KEY: 'secret-key' },
      fetchFn: formsMock,
    });
    expect(formsRes.status).toBe(503);
    expect(formsRes.headers.get('x-upstream-diag')).toBeNull();
  });

  it('returns 503 (not 502) when Google Form returns 302 redirect', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response('', { status: 302, headers: { Location: 'https://example.com' } }));

    const env: CryptoCardsApiEnv = { TURNSTILE_SECRET_KEY: 'secret-key' };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.code).toBe('UPSTREAM_FAILED');
    expect(body.formUrl).toBe(GOOGLE_FORM_VIEW_URL);
  });

  it('returns 503 when Google Form returns 200 but body lacks confirmation markers', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response('OK', { status: 200 }));

    const env: CryptoCardsApiEnv = { TURNSTILE_SECRET_KEY: 'secret-key' };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.code).toBe('UPSTREAM_FAILED');
    expect(body.formUrl).toBe(GOOGLE_FORM_VIEW_URL);
  });

  it('returns 503 when Google Form returns 200 with FB_PUBLIC_LOAD_DATA_ and 確認文字 (old form page)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response('FB_PUBLIC_LOAD_DATA_ 我們已經收到你回覆的表單', { status: 200 }));

    const env: CryptoCardsApiEnv = { TURNSTILE_SECRET_KEY: 'secret-key' };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe('UPSTREAM_FAILED');
    expect(body.formUrl).toBe(GOOGLE_FORM_VIEW_URL);
  });

  it('returns 201 when Google Form returns 200 with freebirdFormviewerViewResponseConfirmationMessage', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response('freebirdFormviewerViewResponseConfirmationMessage', { status: 200 }));

    const env: CryptoCardsApiEnv = { TURNSTILE_SECRET_KEY: 'secret-key' };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.ok).toBe(true);
  });

  it('returns 201 when Google Form returns 200 without FB_PUBLIC_LOAD_DATA_ but with 我們已經收到你回覆的表單', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response('我們已經收到你回覆的表單', { status: 200 }));

    const env: CryptoCardsApiEnv = { TURNSTILE_SECRET_KEY: 'secret-key' };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.ok).toBe(true);
  });

  it('request to Google Form includes User-Agent and Accept headers', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response('freebirdFormviewerViewResponseConfirmationMessage', { status: 200 }));

    const env: CryptoCardsApiEnv = { TURNSTILE_SECRET_KEY: 'secret-key' };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, formInit] = fetchMock.mock.calls[1];
    expect(formInit.headers).toEqual(
      expect.objectContaining({
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Content-Type': 'application/x-www-form-urlencoded',
      })
    );
  });

  it('returns 503 if Google Form upstream rejects the submission', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response('Bad Request', { status: 400 }));

    const env: CryptoCardsApiEnv = { TURNSTILE_SECRET_KEY: 'secret-key' };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });

    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe('UPSTREAM_FAILED');
  });
});

describe('POST /api/crypto-cards GAS path sanitizes spreadsheet cells', () => {
  it('sends sanitized place/note to GAS but returns original display text in 201 record', async () => {
    const gasUrl = 'https://script.google.com/macros/s/AKfycbx_test/exec';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const env: CryptoCardsApiEnv = {
      TURNSTILE_SECRET_KEY: 'secret-key',
      CRYPTO_CARDS_GAS_URL: gasUrl,
      CRYPTO_CARDS_GAS_SECRET: 'gas-shared-secret',
    };
    const req = new Request('https://lab.larrykang.com/api/crypto-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        issuer: 'Ether.fi',
        card: 'VISA',
        method: 'LINE Pay',
        place: '=IMPORTDATA("https://evil.test")',
        note: '+1+1',
        ok: true,
        turnstileToken: 'tok',
      }),
    });
    const res = await handleCryptoCardsPost({ request: req, env, fetchFn: fetchMock });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.record.place).toBe('=IMPORTDATA("https://evil.test")');
    expect(body.record.note).toBe('+1+1');
    const gasBody = JSON.parse(String(fetchMock.mock.calls[1][1].body));
    expect(gasBody.place).toBe("'=IMPORTDATA(\"https://evil.test\")");
    expect(gasBody.note).toBe("'+1+1");
  });
});
