import { expect, test } from '@playwright/test';

for (const route of ['/', '/tools/']) {
  test(`站外市場週報入口與本站試算清單分開：${route}`, async ({ page }) => {
    await page.goto(route);
    const market = page.getByRole('region', { name: '台灣市場週報' });
    await expect(market.getByRole('link', { name: '前往台灣市場週報' }))
      .toHaveAttribute('href', 'http://market.larrykang.com/');
    await expect(page.locator('[data-tool-id]')).toHaveCount(5);
  });
}
