import { expect, test } from '@playwright/test';

for (const route of ['/', '/tools/']) {
  test(`站外市場週報入口與本站試算清單分開：${route}`, async ({ page }) => {
    await page.goto(route);
    const market = page.getByRole('region', { name: 'Larry 市場觀測站' });
    await expect(market.getByRole('link', { name: '前往Larry 市場觀測站' }))
      .toHaveAttribute('href', 'http://market.larrykang.com/');
    await expect(page.locator('[data-tool-id]')).toHaveCount(5);
  });
}
