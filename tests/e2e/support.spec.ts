import { test, expect } from '@playwright/test';

test('由頁尾進入支持頁，三種網路依序顯示，支援鍵盤複製且不發送跨站請求', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // 先確認共用頁尾可用，而非只直接開啟新路由。
  await page.goto('/tools/mortgage/');
  const externalRequests: string[] = [];
  const origin = new URL(page.url()).origin;
  page.on('request', request => {
    if (new URL(request.url()).origin !== origin) externalRequests.push(request.url());
  });
  await page.getByRole('contentinfo').getByRole('link', { name: '支持 Larry Lab' }).click();
  await expect(page).toHaveURL(/\/support\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('支持 Larry Lab');
  await expect(page.locator('.support-option h2')).toHaveText(['Base／USDC', 'TRON／USDT', 'Ethereum 主網／USDC']);
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, follow');
  const backup = page.locator('details.support-backup');
  await expect(backup).not.toHaveAttribute('open', '');
  await expect(backup.getByRole('heading')).toBeHidden();
  await backup.locator('summary').press('Enter');
  await expect(backup).toHaveAttribute('open', '');
  for (const [network, token] of [['Base', 'USDC'], ['TRON', 'USDT'], ['Ethereum 主網', 'USDC']]) {
    const card = page.getByRole('region', { name: new RegExp(`^${network}／`) });
    const qr = card.getByRole('img', { name: `${network} 收款地址 QR Code` });
    await expect(qr).toBeVisible();
    await expect.poll(() => qr.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    const address = await card.locator('code').innerText();
    const button = card.getByRole('button', { name: `複製 ${network}／${token} 地址` });
    await button.focus();
    await expect(button).toBeFocused();
    await button.press('Enter');
    await expect(card.getByRole('status')).toHaveText('已複製收款地址。');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(address);
  }
  const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
  expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport);
  expect(externalRequests).toEqual([]);
});

test('瀏覽器拒絕存取剪貼簿時可手動複製地址', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('Clipboard permission denied')) },
    });
  });
  await page.goto('/support/');
  const card = page.getByRole('region', { name: 'Base／USDC' });
  await card.getByRole('button', { name: '複製 Base／USDC 地址' }).click();
  await expect(card.getByRole('status')).toContainText('手動複製');
  await expect(card.locator('code')).toBeVisible();
});
