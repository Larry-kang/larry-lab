import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mortgageTool } from '../../src/lib/tools/mortgage';
import { pledgeTool } from '../../src/lib/tools/pledge';
import { requestHealthCheck } from '../../src/lib/ai/health-check';

const mortgage = (overrides = {}) => mortgageTool.evaluate({
  ...(mortgageTool.example().scenarios as Record<string, unknown>[])[0], ...overrides,
}, {});
const pledge = (overrides = {}) => pledgeTool.evaluate({
  ...(pledgeTool.example().scenarios as Record<string, unknown>[])[0], ...overrides,
}, {});

describe('Issue #50 numerical scenario mapping', () => {
  beforeAll(() => vi.stubEnv('PUBLIC_LAB_AI_ENABLED', 'true'));
  afterAll(() => vi.unstubAllEnvs());
  it('maps actual principal, percentage-point rates, and payment burden', () => {
    const result = mortgage({ monthlyIncome: '70,000', otherMonthlyDebt: '50,000' });
    expect(result.healthCheck?.request).toMatchObject({
      tool: 'mortgage', metrics: { annualRatePct: 2.2, termYears: 30, monthlyIncomeTwd: 70000 },
    });
    const metrics = result.healthCheck?.request?.metrics;
    expect(metrics && 'debtToIncomePct' in metrics && metrics.debtToIncomePct).toBeGreaterThan(100);
    expect(metrics).not.toHaveProperty('stressRatePct');
  });

  it.each([{ monthlyIncome: '' }, { termMonths: '361' }, { graceMonths: '13' },
    { segments: [{ startMonth: '1', annualRate: '2' }, { startMonth: '25', annualRate: '3' }] },
  ])('does not invent a missing or unrepresentable metric', (input) => {
    expect(mortgage(input).healthCheck?.request).toBeUndefined();
  });

  it('maps already breached margin to zero remaining drop and omits non-existent liquidation rate', () => {
    expect(pledge({ collateralValue: '1,000,000', loanAmount: '900,000', warningRatio: '130' }).healthCheck?.request)
      .toEqual({ tool: 'pledge', metrics: {
        collateralValueTwd: 1000000, loanAmountTwd: 900000, annualRatePct: 3,
        maintenanceRatioPct: 1000000 / 900000 * 100, marginCallRatioPct: 130, dropToCallPct: 0,
      } });
    expect(pledge({ loanAmount: '0' }).healthCheck?.request).toBeUndefined();
  });

  it('rejects excessive contract values without affecting existing results', () => {
    const result = pledge({ loanAmount: '1' });
    expect(result.cards.length).toBeGreaterThan(0);
    expect(result.healthCheck?.request).toBeUndefined();
  });
});

describe('Issue #50 gateway mock', () => {
  const request = { tool: 'pledge' as const, metrics: {
    collateralValueTwd: 1000000, loanAmountTwd: 900000, annualRatePct: 3,
    maintenanceRatioPct: 111.111, marginCallRatioPct: 130, dropToCallPct: 0,
  } };
  const response = { points: ['<script>純文字</script>', '維持率不足', '借款有利息成本'], disclaimer: '僅供壓力情境參考，非財務或投資建議', cached: false };
  it('sends only numeric metrics and token, accepts fixed three points', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(response), { status: 200 }));
    expect(await requestHealthCheck(request, 'test-token', fetcher)).toEqual({ ok: true, ...response });
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe('https://ai.larrykang.com/v1/lab/health-check');
    expect(JSON.parse(String(init?.body))).toEqual({ ...request, turnstileToken: 'test-token' });
    expect(init?.credentials).toBe('omit');
  });
  it.each([429, 503, 403, 400, 502])('handles HTTP %s', async (status) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status }));
    expect(await requestHealthCheck(request, 'test-token', fetcher)).toMatchObject({ ok: false });
  });
  it('handles malformed output, missing token and network failure', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ ...response, points: ['one'] })));
    expect(await requestHealthCheck(request, 'test-token', fetcher)).toMatchObject({ ok: false });
    expect(await requestHealthCheck(request, '', fetcher)).toMatchObject({ ok: false });
    expect(fetcher).toHaveBeenCalledTimes(1);
    fetcher.mockRejectedValue(new Error('network'));
    expect(await requestHealthCheck(request, 'test-token', fetcher)).toMatchObject({ ok: false });
  });
});
