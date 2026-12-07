import { test, expect } from '@playwright/test';

test('關於頁在作者簡介後展示獨立遊戲作品，雙主題均可使用', async ({ page }) => {
  await page.goto('/about/');
  const headings = page.getByRole('main').getByRole('heading', { level: 2 });
  expect((await headings.allTextContents()).slice(-2)).toEqual(['關於作者', '其他作品']);

  const projects = page.getByRole('region', { name: '其他作品' });
  await expect(projects.getByRole('heading', { name: '時代人生 · Epochs of One' })).toBeVisible();
  const play = projects.getByRole('link', { name: '開始遊玩' });
  await expect(play).toHaveAttribute('href', 'https://play.larrykang.com/');
  await expect(projects.getByRole('link', { name: '查看原始碼' }))
    .toHaveAttribute('href', 'https://github.com/Larry-kang/epochs-of-one');

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await play.focus();
    await expect(play).toBeFocused();
    await expect(play).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('遊戲不是主選單或財務工具項目', async ({ page }) => {
  for (const route of ['/', '/tools/']) {
    await page.goto(route);
    await expect(page.locator('a[href*="epochs-of-one"], a[href^="https://play.larrykang.com/"]')).toHaveCount(0);
  }
});
