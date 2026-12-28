import { test, expect, type Page } from '@playwright/test';
import { SKINS, SKIN_KEY, setSkin } from './skin-helpers';

const woff2 = (page: Page) => {
  const hits: string[] = [];
  page.on('request', (r) => { if (/\.woff2(\?|$)/.test(r.url())) hits.push(new URL(r.url()).pathname); });
  return hits;
};
const skinAttr = (page: Page) => page.locator('html').getAttribute('data-skin');
const BG = { light: 'rgb(244, 247, 243)', dark: 'rgb(16, 28, 27)' } as const;

test.describe('預設與 no-JS：經典（等同 main 外觀）', () => {
  test('沒有儲存值時為經典：data-skin=classic、沒有請求像素字型、沒有字型 preload、不套用像素樣式', async ({ page }) => {
    const fonts = woff2(page);
    for (const path of ['/', '/tools/personal-loan/', '/tools/mortgage/', '/guides/']) await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    expect(await skinAttr(page)).toBe('classic');
    expect(fonts).toEqual([]);
    await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(0);
    const look = await page.evaluate(() => {
      const h1 = getComputedStyle(document.querySelector('h1')!).fontFamily;
      const card = document.querySelector('.card, .tool-card, .handbook-results');
      return { h1, radius: card ? getComputedStyle(card).borderTopLeftRadius : '', bgImage: getComputedStyle(document.body).backgroundImage, header: getComputedStyle(document.querySelector('.site-header')!).borderBottomWidth, loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family) };
    });
    expect(look.h1).not.toMatch(/MRW Pixel Heading/);
    expect(look.bgImage).toBe('none');
    expect(look.header).toBe('1px');
    expect(look.loaded).toEqual([]);
  });

  test('經典沒有 #FFE066 答案貼紙，卡片仍是圓角', async ({ page }) => {
    await page.goto('/tools/personal-loan/');
    await expect(page.locator('.card').first()).toBeVisible();
    const r = await page.evaluate(() => ({
      marker: [...document.querySelectorAll<HTMLElement>('body *')].filter((e) => getComputedStyle(e).backgroundColor === 'rgb(255, 224, 102)').length,
      radius: parseFloat(getComputedStyle(document.querySelector('.card')!).borderTopLeftRadius),
    }));
    expect(r.marker).toBe(0);
    expect(r.radius).toBeGreaterThan(0);
  });

  test('停用 JavaScript：沒有 data-skin、維持經典、切換控制項不顯示、沒有請求像素字型', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    try {
      const page = await context.newPage();
      const fonts = woff2(page);
      await page.goto('/tools/personal-loan/');
      expect(await skinAttr(page)).toBeNull();
      await expect(page.locator('.skin-switch')).toBeHidden();
      expect(await page.evaluate(() => getComputedStyle(document.querySelector('h1')!).fontFamily)).not.toMatch(/MRW Pixel Heading/);
      expect(fonts).toEqual([]);
    } finally { await context.close(); }
  });

  test('head 內的 /skin.js 是同步、同源的外部腳本（CSP script-src 不含 unsafe-inline，不能用內嵌腳本）', async ({ request }) => {
    const html = await (await request.get('/')).text();
    const head = html.slice(0, html.indexOf('</head>'));
    const tag = head.match(/<script[^>]*src="\/skin\.js"[^>]*>/);
    expect(tag, '找不到 <script src="/skin.js">').not.toBeNull();
    expect(tag![0]).not.toMatch(/\b(async|defer)\b|type="module"/);
    const res = await request.get('/skin.js');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toMatch(/javascript/);
  });
});

test.describe('切換控制項', () => {
  test('標頭有「介面風格」群組，兩顆按鈕「經典／像素」各 ≥44px，aria-pressed 反映目前風格', async ({ page }) => {
    await page.goto('/');
    const group = page.getByRole('group', { name: '介面風格' });
    await expect(group).toBeVisible();
    const classic = group.getByRole('button', { name: '經典' });
    const pixel = group.getByRole('button', { name: '像素' });
    await expect(classic).toHaveAttribute('aria-pressed', 'true');
    await expect(pixel).toHaveAttribute('aria-pressed', 'false');
    for (const b of [classic, pixel]) { const box = await b.boundingBox(); expect(box!.width).toBeGreaterThanOrEqual(43.5); expect(box!.height).toBeGreaterThanOrEqual(43.5); }
    const inHeader = await group.evaluate((e) => !!e.closest('.site-header'));
    expect(inHeader).toBe(true);
  });

  test('手機標頭維持兩列：切換控制項與「網站外觀」選單同在第 1 列、標頭高度 ≤110px（首屏預算，≥360px；320px 導覽本來就會換行），320／360／414 寬都不橫向溢位', async ({ page }) => {
    test.skip(test.info().project.name !== 'chromium-mobile', '手機專用');
    for (const width of [320, 360, 414]) {
      await page.setViewportSize({ width, height: 740 });
      await page.goto('/tools/mortgage/');
      const m = await page.evaluate(() => {
        const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        return { header: rect('.site-header').height, switchTop: rect('.skin-switch').top, selectTop: rect('.theme-control select').top, navTop: rect('.nav-list').top, overflow: document.documentElement.scrollWidth - window.innerWidth };
      });
      if (width >= 360) expect(m.header, `${width}px`).toBeLessThanOrEqual(110);
      expect(Math.abs(m.switchTop - m.selectTop), `${width}px 切換與選單同列`).toBeLessThan(4);
      expect(m.navTop, `${width}px 導覽在下一列`).toBeGreaterThan(m.switchTop + 40);
      expect(m.overflow, `${width}px`).toBeLessThanOrEqual(0);
      await expect(page.getByRole('link', { name: 'Larry Lab 首頁' })).toBeVisible();
    }
  });

  test('點「像素」立即切換並寫入 localStorage（lab-theme）；跨頁、重整都維持；點「經典」回到經典', async ({ page }) => {
    await page.goto('/');
    const group = page.getByRole('group', { name: '介面風格' });
    await group.getByRole('button', { name: '像素' }).click();
    expect(await skinAttr(page)).toBe('pixel');
    expect(await page.evaluate((k) => localStorage.getItem(k), SKIN_KEY)).toBe('pixel');
    await expect(group.getByRole('button', { name: '像素' })).toHaveAttribute('aria-pressed', 'true');
    await expect(group.getByRole('button', { name: '經典' })).toHaveAttribute('aria-pressed', 'false');
    await page.reload();
    expect(await skinAttr(page)).toBe('pixel');
    await page.goto('/tools/mortgage/');
    expect(await skinAttr(page)).toBe('pixel');
    await page.getByRole('group', { name: '介面風格' }).getByRole('button', { name: '經典' }).click();
    expect(await skinAttr(page)).toBe('classic');
    expect(await page.evaluate((k) => localStorage.getItem(k), SKIN_KEY)).toBe('classic');
    await page.goto('/guides/');
    expect(await skinAttr(page)).toBe('classic');
  });

  test('鍵盤可操作：Tab 到按鈕按 Enter／Space 即切換', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: '像素' }).focus();
    await page.keyboard.press('Enter');
    expect(await skinAttr(page)).toBe('pixel');
    await page.getByRole('button', { name: '經典' }).focus();
    await page.keyboard.press('Space');
    expect(await skinAttr(page)).toBe('classic');
  });

  test('儲存值無效（例如被竄改）時退回經典，不丟例外', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((k) => localStorage.setItem(k, 'neon'), SKIN_KEY);
    await page.goto('/');
    expect(await skinAttr(page)).toBe('classic');
    expect(errors).toEqual([]);
  });

  test('localStorage 被阻擋時仍可在目前分頁切換，重整回到經典', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }); });
    await page.goto('/');
    await page.getByRole('button', { name: '像素' }).click();
    expect(await skinAttr(page)).toBe('pixel');
    await page.reload();
    expect(await skinAttr(page)).toBe('classic');
  });

  test('另一個分頁切換風格時，這個分頁透過 storage 事件同步', async ({ page, context }) => {
    await page.goto('/');
    const other = await context.newPage();
    await other.goto('/privacy/');
    await other.getByRole('button', { name: '像素' }).click();
    await expect.poll(() => skinAttr(page)).toBe('pixel');
    await other.close();
  });

  test('「一鍵清除本站所有本機儲存設定」會把風格還原為經典', async ({ page }) => {
    await page.goto('/privacy/');
    await page.getByRole('button', { name: '像素' }).click();
    expect(await skinAttr(page)).toBe('pixel');
    await page.getByRole('button', { name: '一鍵清除本站所有本機儲存設定' }).click();
    expect(await skinAttr(page)).toBe('classic');
    expect(await page.evaluate((k) => localStorage.getItem(k), SKIN_KEY)).toBeNull();
  });
});

test.describe('無閃爍（no FOUC）與像素字型只在像素風格載入', () => {
  test('儲存為像素時，data-skin 在 body 出現之前（解析 head 時）就已設定', async ({ page }) => {
    await setSkin(page, 'pixel');
    await page.addInitScript(() => {
      const w = window as unknown as { __skinSeen?: { body: boolean; state: string; value: string } };
      const original = Element.prototype.setAttribute;
      Element.prototype.setAttribute = function (name: string, value: string) {
        if (name === 'data-skin' && !w.__skinSeen) w.__skinSeen = { body: !!document.body, state: document.readyState, value };
        return original.call(this, name, value);
      };
    });
    await page.goto('/tools/personal-loan/');
    const seen = await page.evaluate(() => (window as unknown as { __skinSeen?: { body: boolean; state: string; value: string } }).__skinSeen);
    expect(seen).toEqual({ body: false, state: 'loading', value: 'pixel' });
  });

  test('儲存為像素時，第一次繪製（requestAnimationFrame）已是像素字型與像素樣式，沒有先經典再閃成像素', async ({ page }) => {
    await setSkin(page, 'pixel');
    await page.addInitScript(() => {
      const w = window as unknown as { __firstFrame?: { skin: string | null; bg: string } };
      requestAnimationFrame(() => { w.__firstFrame = { skin: document.documentElement.getAttribute('data-skin'), bg: document.body ? getComputedStyle(document.body).backgroundImage : 'no-body' }; });
    });
    await page.goto('/');
    const f = await page.evaluate(() => (window as unknown as { __firstFrame?: { skin: string | null; bg: string } }).__firstFrame);
    expect(f?.skin).toBe('pixel');
    expect(f?.bg === 'no-body' || /linear-gradient/.test(f?.bg ?? '')).toBe(true);
  });

  test('像素：有字型 preload 並載入 MRW Pixel Heading；經典：兩者都沒有；由經典切到像素才開始請求字型', async ({ page }) => {
    const fonts = woff2(page);
    await page.goto('/');
    expect(fonts).toEqual([]);
    await page.getByRole('button', { name: '像素' }).click();
    await expect.poll(() => fonts.some((f) => f === '/fonts/mrw-pixel-heading.woff2')).toBe(true);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('h1')!).fontFamily)).toMatch(/^"?MRW Pixel Heading/);
    await expect(page.locator('link[rel="preload"][as="font"][href="/fonts/mrw-pixel-heading.woff2"]')).toHaveCount(1);
    for (const f of fonts) expect(f.startsWith('/fonts/')).toBe(true);
  });
});

test.describe('風格 × 淺色／深色互相獨立（2×2）', () => {
  for (const skin of SKINS) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`${skin} × ${scheme}：背景維持 Lab 原色，切換外觀不影響風格，切換風格不影響外觀`, async ({ page }) => {
        await setSkin(page, skin);
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto('/');
        await expect(page.locator('body')).toHaveCSS('background-color', BG[scheme]);
        expect(await skinAttr(page)).toBe(skin);
        // 手動切外觀（select）：風格不變
        const other = scheme === 'light' ? 'dark' : 'light';
        await page.getByRole('combobox', { name: '網站外觀' }).selectOption(other);
        await expect(page.locator('html')).toHaveAttribute('data-theme', other);
        await expect(page.locator('body')).toHaveCSS('background-color', BG[other]);
        expect(await skinAttr(page)).toBe(skin);
        // 手動切風格：外觀不變
        const target = skin === 'classic' ? 'pixel' : 'classic';
        await page.getByRole('button', { name: target === 'pixel' ? '像素' : '經典' }).click();
        expect(await skinAttr(page)).toBe(target);
        await expect(page.locator('html')).toHaveAttribute('data-theme', other);
        await expect(page.locator('body')).toHaveCSS('background-color', BG[other]);
      });
    }
  }
});

test.describe('共用中繼資料', () => {
  test('theme-color 依淺色／深色各一個、品牌名 translate="no"、head 沒有靜態字型 preload', async ({ page }) => {
    await page.goto('/');
    const metas = await page.locator('meta[name="theme-color"]').evaluateAll((els) => els.map((e) => [e.getAttribute('media'), e.getAttribute('content')]));
    expect(metas).toEqual([['(prefers-color-scheme: light)', '#ffffff'], ['(prefers-color-scheme: dark)', '#182826']]);
    await expect(page.locator('.brand span[translate="no"]')).toHaveText('Larry Lab');
    const staticPreload = await (await page.request.get('/')).text();
    expect(staticPreload).not.toMatch(/rel="preload"[^>]*as="font"/);
  });
});
