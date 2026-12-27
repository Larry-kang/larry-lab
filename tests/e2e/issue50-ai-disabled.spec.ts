import { expect, test } from '@playwright/test';

test('default feature flag hides AI controls and makes no external AI or verification requests', async ({ page }) => {
  const requests: string[] = [];
  await page.route(/https:\/\/(ai\.larrykang\.com|challenges\.cloudflare\.com)/, async (route) => {
    requests.push(route.request().url());
    await route.abort();
  });
  for (const tool of ['mortgage', 'stock-pledge', 'retirement']) {
    await page.goto('/tools/' + tool + '/');
    await expect(page.locator('#tool-root')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByRole('button', { name: 'AI 風險健檢' })).toHaveCount(0);
  }
  expect(requests).toEqual([]);
});
