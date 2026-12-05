import { test, expect } from '@playwright/test';

test('首頁搜尋在手機首屏顯示可直接開啟的唯一工具', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('searchbox', { name: '搜尋財金試算工具' }).fill('FIRE');
  await expect(page.locator('#search-count')).toContainText('找到 1 項工具');
  const match = page.locator('.tool-card-item:not([hidden])');
  await expect(match).toHaveCount(1);
  const result = match.getByRole('link', { name: /退休試算/ });
  await expect(result).toBeInViewport();
  await result.click();
  await expect(page).toHaveURL(/\/tools\/retirement\/$/);
});

test('試算結果捷徑可用鍵盤抵達，改輸入後結果說明維持正確', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tools/mortgage/');
  const link = page.getByRole('link', { name: '看目前試算結果' });
  await expect(link).toBeInViewport();
  await link.focus();
  await link.press('Enter');
  const heading = page.getByRole('heading', { name: /^試算結果：/ });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  const price = page.getByRole('textbox', { name: /^房價/ }).first();
  const amount = page.locator('.cards-core .card-value').first();
  const initial = await amount.innerText();
  await price.fill('10000000');
  await expect(amount).not.toHaveText(initial);
  await expect(page.locator('.sample-tag')).toHaveText('依目前輸入估算');
});

test('略過導覽連結在聚焦及滑鼠懸停時保有淺色文字', async ({ page, isMobile }) => {
  test.skip(isMobile, '行動裝置不測滑鼠懸停');
  await page.goto('/');
  const skip = page.getByRole('link', { name: '跳到主要內容' });
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await skip.hover();
  await expect(skip).toHaveCSS('color', 'rgb(255, 255, 255)');
  await skip.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('推薦與贊助頁不重複顯示推薦面板，頁尾指向已發布指南', async ({ page }) => {
  for (const route of ['/recommendations/', '/support/']) {
    await page.goto(route);
    await expect(page.getByTestId('rec-aside')).toHaveCount(0);
    await expect(page.getByTestId('rec-mobile')).toHaveCount(0);
    await expect(page.getByRole('contentinfo').getByRole('link', {name: '教學指南'})).toHaveAttribute('href','/guides/');
    if (route === '/recommendations/') {
      for (const button of await page.locator('main button[data-copy]').all()) {
        const visibleText = (await button.innerText()).trim();
        expect(await button.getAttribute('aria-label')).toContain(visibleText);
      }
    }
  }
});
