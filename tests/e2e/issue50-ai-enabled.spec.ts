import { test, expect, type Page } from '@playwright/test';

const base = 'https://ai.larrykang.com/v1/lab/health-check';
const disclaimer = '僅供壓力情境參考，非財務或投資建議';
const maliciousText = '<img src=x onerror=alert(1)> 維持率風險';
async function setup(page: Page, status = 200, verify = true, delayMs = 30) {
  let scripts = 0;
  const posts: unknown[] = [];
  await page.route('https://challenges.cloudflare.com/**', async (route) => {
    scripts += 1;
    await route.fulfill({ contentType: 'application/javascript', body:
      'window.turnstile={ render:(_, options)=>{ setTimeout(()=>options[' + (verify ? '"callback"' : '"error-callback"') + ']("synthetic-token"), ' + delayMs + '); return "mock"; }, remove:()=>{} };' });
  });
  await page.route('https://ai.larrykang.com/**', async (route) => {
    expect(route.request().url()).toBe(base);
    if (route.request().method() === 'POST') posts.push(route.request().postDataJSON());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({status: 204, headers});
    return route.fulfill({status, headers, json: status === 200 ? {
      points: [maliciousText, '借款成本及還款負擔', '壓力情境下的風險提醒'], disclaimer, cached: false,
    } : { error: status === 429 ? 'rate_limited' : 'feature_disabled' } });
  });
  return { posts, scripts: () => scripts };
}

async function open(page: Page, tool: string) {
  await page.goto('/tools/' + tool + '/');
  await expect(page.locator('#tool-root')).toHaveAttribute('data-ready', 'true');
  return page.getByRole('region', { name: 'AI 風險健檢' });
}

for (const tool of ['mortgage', 'stock-pledge']) {
  test(tool + ' consent, lazy, exact numeric request, text-only cards and no overflow', async ({ page }) => {
    const mock = await setup(page);
    const box = await open(page, tool);
    const button = box.getByRole('button', { name: 'AI 風險健檢' });
    await expect(button).toBeDisabled();
    expect(mock.scripts()).toBe(0); expect(mock.posts).toEqual([]);
    const consent = box.getByRole('checkbox');
    await consent.check();
    await consent.uncheck();
    await expect(button).toBeDisabled();
    expect(mock.scripts()).toBe(0); expect(mock.posts).toEqual([]);
    await consent.check();
    await button.click();
    await expect(box.getByText('AI 風險健檢完成。', { exact: false })).toBeVisible();
    await expect(box.locator('[data-ai-point]')).toHaveCount(3);
    await expect(box.locator('[data-ai-point]').first()).toHaveText(maliciousText);
    await expect(box.locator('[data-ai-point] img')).toHaveCount(0);
    await expect(box.getByText(disclaimer)).toBeVisible();
    expect(mock.scripts()).toBe(1);
    expect(mock.posts).toHaveLength(1);
    const request = mock.posts[0] as {tool:string;metrics:Record<string,number>;turnstileToken:string};
    expect(Object.keys(request).sort()).toEqual(['metrics','tool','turnstileToken']);
    expect(request.tool).toBe(tool === 'mortgage' ? 'mortgage' : 'pledge');
    expect(request.turnstileToken).toBe('synthetic-token');
    expect(Object.values(request.metrics).every(v => typeof v === 'number' && Number.isFinite(v))).toBe(true);
    await expect(button).toBeDisabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

for (const status of [429, 503, 403]) {
  test('HTTP ' + status + ' leaves local calculation intact', async ({ page }) => {
    const mock = await setup(page, status);
    const box = await open(page, 'stock-pledge');
    const card = page.locator('.card-featured').first();
    const before = await card.textContent();
    await box.getByRole('checkbox').check();
    await box.getByRole('button').click();
    await expect(box.getByRole('status')).toContainText(status === 429 ? '額度' : status === 503 ? '暫停' : '驗證未通過');
    expect(mock.posts).toHaveLength(1);
    await expect(card).toHaveText(before!);
    await expect(box.locator('[data-ai-point]')).toHaveCount(0);
  });
}
test('verification failure sends no gateway request', async ({page}) => {
  const mock = await setup(page, 200, false);
  const box = await open(page, 'stock-pledge');
  await box.getByRole('checkbox').check();
  await box.getByRole('button').click();
  await expect(box.getByRole('status')).toContainText('安全驗證或 AI 健檢暫時無法完成');
  expect(mock.posts).toEqual([]);
});
test('missing income and unsupported loan deliberately disable request', async ({page}) => {
  const mock = await setup(page);
  const box = await open(page, 'mortgage');
  await page.locator('.field[data-field="scenarios.0.monthlyIncome"]').evaluate(el => {
    const field = el.querySelector('input')!;
    field.value = '';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(box.getByText('未填寫時不會代入假設數值。', {exact:false})).toBeVisible();
  await expect(box.getByRole('button')).toBeDisabled();
  expect(mock.scripts()).toBe(0);
  expect(mock.posts).toEqual([]);
});

test('editing a scenario during verification invalidates one-shot consent before POST', async ({page}) => {
  const mock = await setup(page, 200, true, 1500);
  const box = await open(page, 'stock-pledge');
  await box.getByRole('checkbox').check();
  await box.getByRole('button').click();
  await expect.poll(mock.scripts).toBe(1);
  await page.locator('input[data-path="scenarios.0.loanAmount"]').fill('900000');
  // The mocked verification callback fires after the input has changed.
  await page.waitForTimeout(1600);
  await expect(box.getByRole('button')).toBeDisabled();
  await expect(box.getByRole('checkbox')).not.toBeChecked();
  expect(mock.posts).toEqual([]);
});
