import { expect, test } from '@playwright/test';

test.describe('/crypto-cards/ 加密貨幣信用卡台灣可使用地點', () => {
  test('桌面版載入、篩選、置中彈窗互動（Esc 與點遮罩關閉）與即時回報更新／失敗回滾', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/crypto-cards/');

    await expect(page.getByRole('heading', { level: 1 })).toContainText('加密貨幣信用卡台灣可使用地點');
    await expect(page.locator('[data-cc-stat="total"]')).toHaveText('69');
    await expect(page.locator('[data-cc-stat="places"]')).toHaveText('57');
    await expect(page.locator('[data-cc-stat="rate"]')).toContainText('89.9%');

    // No horizontal overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    // Search filter
    await page.fill('#cc-search', '中油');
    await expect(page.locator('.cc-place-card')).toHaveCount(2);
    await page.fill('#cc-search', '');

    // Open desktop centered modal
    await page.click('#cc-open-modal');
    const modal = page.locator('#cc-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toHaveAttribute('role', 'dialog');
    await expect(modal).toHaveAttribute('aria-modal', 'true');

    const box = await modal.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.width).toBeGreaterThanOrEqual(550);
      expect(box.width).toBeLessThanOrEqual(600);
      const centerX = box.x + box.width / 2;
      expect(Math.abs(centerX - 640)).toBeLessThan(6);
    }

    // Close via Esc
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();

    // Reopen and close via backdrop click
    await page.click('#cc-open-modal');
    await expect(modal).toBeVisible();
    await page.mouse.click(20, 20);
    await expect(modal).toBeHidden();

    // Test 503 failure rollback (no phantom record)
    await page.route('**/api/crypto-cards', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: false,
            code: 'TURNSTILE_NOT_CONFIGURED',
            error: 'Turnstile 尚未完成設定',
          }),
        });
      } else {
        await route.continue();
      }
    });

    await page.click('#cc-open-modal');
    await page.fill('#cc-place-input', '測試失敗地點');
    await page.click('#cc-submit-btn');
    await expect(page.locator('#cc-form-error')).toBeVisible();
    await expect(page.locator('[data-cc-stat="total"]')).toHaveText('69');

    // Test 201 success -> immediate UI & stats update
    await page.unroute('**/api/crypto-cards');
    await page.route('**/api/crypto-cards', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            record: {
              id: 99999,
              date: '2026-12-22',
              issuer: 'Ether.fi',
              card: 'VISA',
              method: 'Apple Pay',
              place: '台北 101 美食街',
              note: '感應順暢',
              ok: true,
            },
          }),
        });
      } else {
        await route.continue();
      }
    });

    await page.fill('#cc-place-input', '台北 101 美食街');
    await page.fill('#cc-note-input', '感應順暢');
    await page.click('#cc-submit-btn');
    await expect(modal).toBeHidden();
    await expect(page.locator('[data-cc-stat="total"]')).toHaveText('70');
    await expect(page.locator('[data-cc-stat="places"]')).toHaveText('58');
    await expect(page.locator('#cc-toast')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('手機版 390×844 無水平溢位且彈窗正常開啟', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/crypto-cards/');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    await page.click('#cc-open-modal');
    const modal = page.locator('#cc-modal');
    await expect(modal).toBeVisible();
    const box = await modal.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.width).toBeGreaterThanOrEqual(388);
    }

    await page.click('#cc-modal-close');
    await expect(modal).toBeHidden();
    expect(errors).toEqual([]);
  });
});
