import { expect, test } from '@playwright/test';

test('首頁與工具頁公布同一個可安裝的 Larry Lab 應用程式', async ({ page, request }) => {
  for (const path of ['/', '/tools/']) {
    await page.goto(path);
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  }

  const response = await request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toContain('application/manifest+json');
  const manifest = await response.json();
  expect(manifest).toMatchObject({
    id: '/', start_url: '/', scope: '/', display: 'standalone', name: 'Larry Lab', lang: 'zh-Hant-TW',
  });

  for (const purpose of ['any', 'maskable']) {
    for (const size of [192, 512]) {
      const icon = manifest.icons.find((item: { purpose: string; sizes: string }) =>
        item.purpose === purpose && item.sizes === `${size}x${size}`);
      expect(icon?.type).toBe('image/png');
      const image = await request.get(icon.src);
      expect(image.ok()).toBe(true);
      expect(image.headers()['content-type']).toContain('image/png');
      const bytes = await image.body();
      expect(bytes.readUInt32BE(16)).toBe(size);
      expect(bytes.readUInt32BE(20)).toBe(size);
    }
  }
});

test('離線僅提供重連提示，連線恢復後原路徑可用且沒有儲存試算頁', async ({ context, page }) => {
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.goto('/tools/');
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  expect(await page.evaluate(() => caches.keys())).toEqual([]);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: '目前沒有網路連線' })).toBeVisible();
  await expect(page.getByRole('link', { name: '重新載入' })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('link', { name: '重新載入' }).click();
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  expect(new URL(page.url()).pathname).toBe('/tools/');
  expect(await page.evaluate(() => caches.keys())).toEqual([]);
});
