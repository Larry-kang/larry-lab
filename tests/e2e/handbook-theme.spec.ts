import { test, expect } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

test('外觀：預設跟隨系統、手動優先、跨頁／分頁記憶並能清除', async ({ page, context }) => {
  const html = page.locator('html');
  const control = page.getByRole('combobox', { name: '網站外觀' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(control).toHaveValue('system');
  await expect(control.locator('option:checked')).toHaveText('跟隨系統（深色）');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(16, 28, 27)');

  await control.selectOption('light');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(control).toHaveValue('light');
  await page.goto('/tools/mortgage/');
  await expect(control).toHaveValue('light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(244, 247, 243)');
  const other = await context.newPage();
  await other.goto('/privacy/');
  await expect(other.getByRole('combobox', { name: '網站外觀' })).toHaveValue('light');
  await other.getByRole('combobox', { name: '網站外觀' }).selectOption('dark');
  await expect(control).toHaveValue('dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(16, 28, 27)');
  await other.getByRole('button', { name: '一鍵清除本站所有本機儲存設定' }).click();
  await expect(control).toHaveValue('system');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(244, 247, 243)');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(control.locator('option:checked')).toHaveText('跟隨系統（深色）');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(16, 28, 27)');
  await other.close();
});

test('淺色與深色的空白搜尋欄提示文字有足夠對比', async ({ page }) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');
    const contrast = await page.locator('#home-tool-search').evaluate((input) => {
      const luminance = (color: string) =>
        (color.match(/\d+/g) ?? []).slice(0, 3).map(Number)
          .map((v) => v / 255)
          .map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
          .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
      const placeholder = getComputedStyle(input, '::placeholder');
      const textColor = luminance(placeholder.color);
      const background = luminance(getComputedStyle(input).backgroundColor);
      return { ratio: (Math.max(textColor, background) + 0.05) / (Math.min(textColor, background) + 0.05), opacity: placeholder.opacity };
    });
    expect(contrast.opacity).toBe('1');
    expect(contrast.ratio, colorScheme).toBeGreaterThanOrEqual(4.5);
  }
});

test('外觀：阻擋儲存仍可手動切換，重整回到系統', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
  });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/guides/');
  const control = page.getByRole('combobox', { name: '網站外觀' });
  await expect(control).toHaveValue('system');
  await control.selectOption('light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(244, 247, 243)');
  await page.reload();
  await expect(control).toHaveValue('system');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(16, 28, 27)');
});

test('外觀：停用 JavaScript 時仍跟隨系統，不顯示無作用控制', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, colorScheme: 'dark', baseURL });
  try {
    const page = await context.newPage();
    await page.goto('/about/');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(16, 28, 27)');
    await expect(page.getByRole('combobox', { name: '網站外觀' })).toBeHidden();
  } finally { await context.close(); }
});

test('31 個靜態頁面在指定視口以淺色、深色正確呈現', async ({ page }) => {
  test.setTimeout(90_000);
  const dist = join(process.cwd(), 'dist');
  const htmlFiles = readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.html'));
  for (const mode of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: mode });
    for (const entry of htmlFiles) {
      const path = relative(dist, join(entry.parentPath, entry.name)).split(sep).join('/');
      const route = '/' + path.replace(/index\.html$/, '');
      const response = await page.goto(route);
      expect(response?.status(), route).toBe(200);
      await expect(page.getByRole('combobox', { name: '網站外觀' })).toHaveValue('system');
      await expect(page.locator('body'), route).toHaveCSS('background-color', mode === 'dark' ? 'rgb(16, 28, 27)' : 'rgb(244, 247, 243)');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route).toBe(true);
    }
  }
});

test('房貸：桌面並排，手機第一屏月付連動有效方案且可以跳完整結果', async ({ page, isMobile }) => {
  await page.goto('/tools/mortgage/');
  const root = page.locator('#tool-root');
  await expect(root).toHaveAttribute('data-ready', 'true');
  const summary = page.getByRole('region', { name: '目前月付摘要' });
  const full = root.locator('.cards-core .card-value').first();
  if (!isMobile) {
    await expect(summary).toBeHidden();
    const formBox = await page.locator('.tool-form').boundingBox();
    const resultBox = await page.locator('.tool-results').boundingBox();
    expect(resultBox!.x).toBeGreaterThan(formBox!.x + formBox!.width);
    expect(Math.abs(resultBox!.y - formBox!.y)).toBeLessThan(3);
  } else {
    await expect(summary).toBeInViewport();
    await expect(summary.locator('.mortgage-glance-value')).toHaveText((await full.textContent())!);
    const initial = await full.textContent();
    const price = root.locator('input[data-path="scenarios.0.price"]');
    await price.fill('10000000');
    await expect(full).not.toHaveText(initial!);
    await expect(summary.locator('.mortgage-glance-value')).toHaveText((await full.textContent())!);
    await price.fill('');
    await expect(summary.locator('.mortgage-glance-value')).toHaveText('輸入待修正');
    await summary.getByRole('link', { name: '看目前試算結果' }).click();
    await expect(page.locator('#results-heading')).toBeFocused();
  }
});
