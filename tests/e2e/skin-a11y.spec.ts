import { test, expect, type Page } from '@playwright/test';
import { SKINS, setSkin } from './skin-helpers';

const TOOLS = ['mortgage', 'personal-loan', 'stock-pledge', 'portfolio', 'retirement'] as const;
const PAGES = ['/', ...TOOLS.map((id) => `/tools/${id}/`)];
const SCHEMES = ['light', 'dark'] as const;

/** 在瀏覽器內量測相對亮度與對比（與 handbook-theme.spec.ts 同一公式）。 */
const contrastHelpers = `
  const lum = (c) => c.slice(0, 3).map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const nums = (s) => (s.match(/[\\d.]+/g) || []).map(Number);
  const effBg = (el) => { for (let n = el; n; n = n.parentElement) { const v = nums(getComputedStyle(n).backgroundColor); if (v.length >= 3 && (v.length < 4 || v[3] > 0.99)) return v; } return [255, 255, 255]; };
  const probe = (name) => { const i = document.createElement('i'); i.style.color = 'var(' + name + ')'; document.body.append(i); const c = nums(getComputedStyle(i).color); i.remove(); return c; };
`;

async function gotoScheme(page: Page, path: string, scheme: (typeof SCHEMES)[number]) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
}

/** 無障礙與互動規則在「經典」與「像素」兩種風格都必須成立（與 light/dark 互相獨立）。 */
for (const skin of SKINS) {
  test.describe(`[${skin}]`, () => {
    test.beforeEach(async ({ page }) => { await setSkin(page, skin); });

  test.describe('觸控目標 ≥44px（WCAG 2.5.5／web-design-guidelines CRITICAL）', () => {
    for (const path of PAGES) {
      test(`${path} 的按鈕、分頁、表單控制項、摘要與導覽連結至少 44px`, async ({ page }) => {
        await page.goto(path);
        const small = await page.evaluate(() => {
          const out: string[] = [];
          const sel = '.nav-list a, button, summary, select, input:not([type=checkbox]):not([type=radio]):not([type=hidden]), .tab, .tool-card, .handbook-tool';
          for (const el of document.querySelectorAll<HTMLElement>(sel)) {
            const r = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            if (r.width === 0 || r.height === 0 || style.visibility === 'hidden' || el.closest('[hidden]') || el.closest('.sr-only')) continue;
            if (el.closest('.skip-link')) continue;
            const isNav = el.matches('.nav-list a');
            if (r.height < 43.5 || (isNav && r.width < 43.5)) out.push(`${el.tagName.toLowerCase()}.${el.className} ${Math.round(r.width)}x${Math.round(r.height)} "${(el.textContent ?? '').trim().slice(0, 12)}"`);
          }
          return out;
        });
        expect(small).toEqual([]);
      });
    }

    test('FAQ 摘要（details > summary）與分頁在手機也不低於 44px', async ({ page }) => {
      await page.goto('/tools/personal-loan/');
      const heights = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('details > summary, .tab, .btn.small')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.getBoundingClientRect().height));
      expect(heights.length).toBeGreaterThan(0);
      expect(Math.min(...heights)).toBeGreaterThanOrEqual(43.5);
    });
  });

  test.describe('鍵盤焦點', () => {
    test('html 的 scroll-padding-top 不小於 sticky header 高度，標題有 scroll-margin', async ({ page }) => {
      await page.goto('/tools/personal-loan/');
      const m = await page.evaluate(() => {
        const header = document.querySelector('.site-header')!.getBoundingClientRect().height;
        const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
        const h2 = parseFloat(getComputedStyle(document.querySelector('main h2')!).scrollMarginTop) || 0;
        return { header, pad, h2 };
      });
      expect(m.pad).toBeGreaterThanOrEqual(m.header);
      expect(m.h2).toBeGreaterThanOrEqual(m.header);
    });

    test('sticky header 換行變高時（視窗寬度改變），scroll-padding-top 隨實際高度更新', async ({ page }) => {
      await page.goto('/tools/personal-loan/');
      for (const width of [320, 641, 768, 1100]) {
        await page.setViewportSize({ width, height: 800 });
        await expect.poll(async () => page.evaluate(() => {
          const header = document.querySelector('.site-header')!.getBoundingClientRect().height;
          const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
          return pad - header;
        }), `${width}px`).toBeGreaterThanOrEqual(0);
      }
    });

    for (const scheme of SCHEMES) {
      test(`${scheme}：Tab 走過計算機頁時，焦點元素不被 sticky header 蓋住且都有 ≥2px 可見外框`, async ({ page }) => {
        test.setTimeout(60_000);
        await gotoScheme(page, '/tools/personal-loan/', scheme);
        const bad: string[] = [];
        for (let i = 0; i < 60; i++) {
          await page.keyboard.press('Tab');
          const info = await page.evaluate(() => {
            const e = document.activeElement as HTMLElement | null;
            if (!e || e === document.body) return null;
            const r = e.getBoundingClientRect();
            const s = getComputedStyle(e);
            const header = document.querySelector('.site-header')!.getBoundingClientRect().bottom;
            return { tag: `${e.tagName.toLowerCase()}.${e.className}`, top: r.top, header, visible: r.height > 0, inHeader: !!e.closest('.site-header'), skip: e.classList.contains('skip-link'), outline: s.outlineStyle, width: parseFloat(s.outlineWidth) };
          });
          if (!info || !info.visible) continue;
          if (!info.inHeader && !info.skip && info.top < info.header - 1 && info.top > -1) bad.push(`被 header 蓋住：${info.tag} top=${Math.round(info.top)} header=${Math.round(info.header)}`);
          if (info.outline === 'none' || info.width < 2) bad.push(`無可見外框：${info.tag}`);
        }
        expect(bad).toEqual([]);
      });
    }
  });

  test('工具卡片被鍵盤聚焦時，滑鼠同時移上去焦點外框仍在', async ({ page }) => {
    await page.goto('/tools/');
    let found = false;
    for (let i = 0; i < 40 && !found; i++) {
      await page.keyboard.press('Tab');
      found = await page.evaluate(() => document.activeElement?.classList.contains('tool-card') ?? false);
    }
    expect(found, '用 Tab 找到 .tool-card').toBe(true);
    await page.locator('.tool-card:focus').hover();
    const o = await page.locator('.tool-card:focus').evaluate((e) => { const s = getComputedStyle(e); return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) }; });
    expect(o.style).not.toBe('none');
    expect(o.width).toBeGreaterThanOrEqual(2);
  });

  test.describe('對比 ≥ 4.5:1（淺色／深色）', () => {
    const samples: Array<[string, string, number]> = [
      ['/', '.hero-subtitle', 4.5], ['/', '.search-meta span', 4.5], ['/', '.handbook-question', 4.5], ['/', '.handbook-tool-name', 4.5], ['/', '.hero h1', 3],
      ['/tools/personal-loan/', '.field > label', 4.5], ['/tools/personal-loan/', '.cards-core > .card-featured:first-child .card-label', 4.5],
      ['/tools/personal-loan/', '.cards-core > .card-featured:first-child .card-value', 4.5], ['/tools/personal-loan/', '.cards-core > .card-featured:first-child .card-note', 4.5],
      ['/tools/personal-loan/', '.cards-secondary .card-label', 4.5], ['/tools/personal-loan/', '.cards-secondary .card-value', 4.5],
      ['/tools/personal-loan/', '.btn.primary', 4.5], ['/tools/personal-loan/', '.tab.active', 4.5], ['/tools/personal-loan/', '.tab:not(.active)', 4.5],
      ['/tools/personal-loan/', '.nav-list a[aria-current]', 4.5], ['/tools/personal-loan/', '.nav-list a:not([aria-current])', 4.5], ['/tools/personal-loan/', 'thead th', 4.5],
      ['/tools/personal-loan/', 'tbody td', 4.5], ['/tools/personal-loan/', '.footer-links a', 4.5], ['/tools/personal-loan/', '.brand span', 3],
    ];
    for (const scheme of SCHEMES) {
      test(`${scheme}：代表性文字／背景組合`, async ({ page }) => {
        const failures: string[] = [];
        let currentPath = '';
        for (const [path, selector, min] of samples) {
          if (path !== currentPath) { await gotoScheme(page, path, scheme); currentPath = path; }
          const loc = page.locator(selector).locator('visible=true').first();
          if ((await loc.count()) === 0) { failures.push(`找不到 ${selector}`); continue; }
          const r = await loc.evaluate(new Function('el', `${contrastHelpers} const fg = nums(getComputedStyle(el).color); const bg = effBg(el); return ratio(fg, bg);`) as (el: Element) => number);
          if (r < min) failures.push(`${path} ${selector} ${r.toFixed(2)} < ${min}`);
        }
        expect(failures).toEqual([]);
      });

      test(`${scheme}：方格紙格線上的文字（最壞情況＝文字壓在格線色上）仍 ≥4.5:1`, async ({ page }) => {
        test.skip(skin !== 'pixel', '只有像素風格有方格紙');
        await gotoScheme(page, '/', scheme);
        const worst = await page.evaluate(new Function(`${contrastHelpers}
          const grid = probe('--grid');
          const out = [];
          for (const sel of ['.hero-subtitle', '.search-meta span', 'main p']) { const el = document.querySelector(sel); if (el) out.push([sel, ratio(nums(getComputedStyle(el).color), grid)]); }
          return out;`) as () => Array<[string, number]>);
        expect(worst.length).toBeGreaterThan(0);
        for (const [sel, r] of worst) expect(r, sel).toBeGreaterThanOrEqual(4.5);
      });
    }
  });

  test.describe('資料區 hover 不位移，按鈕按下才位移', () => {
    const targets: Array<[string, string]> = [
      ['/', '.handbook-results'], ['/', '.handbook-tool'], ['/tools/personal-loan/', '.card'], ['/tools/personal-loan/', '.cards-secondary .card'],
      ['/tools/personal-loan/', '.tool-form'], ['/tools/personal-loan/', '.table-scroll'], ['/tools/personal-loan/', '.chart'],
    ];
    for (const [path, selector] of targets) {
      test(`${path} ${selector} hover 前後位置、尺寸、transform 不變`, async ({ page }) => {
        await page.goto(path);
        if (path.startsWith('/tools/')) await expect(page.locator('#tool-root')).toHaveAttribute('data-ready', 'true');
        const loc = page.locator(selector).locator('visible=true').first();
        test.skip((await loc.count()) === 0, `${selector} 不在 ${path}`);
        await loc.scrollIntoViewIfNeeded();
        const snap = (e: Element) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return [r.x, r.y + scrollY, r.width, r.height, s.transform, s.top, s.left, s.marginTop].join('|'); };
        await page.mouse.move(0, 0);
        const before = await loc.evaluate(snap);
        await loc.hover();
        await page.waitForTimeout(250);
        expect(await loc.evaluate(snap)).toBe(before);
      });
    }

    test('主按鈕按下時位移 2px，放開後回到文件座標的原位', async ({ page }) => {
      test.skip(skin !== 'pixel', '按下位移是像素風格的視覺語彙；經典沒有');
      await page.goto('/tools/personal-loan/');
      const btn = page.locator('.btn.primary').locator('visible=true').first();
      await btn.scrollIntoViewIfNeeded(); // 手機上主按鈕在首屏外；先捲動，避免 hover 的自動捲動改變視窗座標
      // 用文件座標（含 scrollY）比較：點擊後工具頁會捲到結果區，視窗座標不可靠
      const docPos = () => btn.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x + scrollX, r.y + scrollY, r.width, r.height]; });
      const pos0 = await docPos();
      await btn.hover();
      await page.mouse.down();
      const pressed = await btn.evaluate((e) => getComputedStyle(e).transform);
      await page.mouse.move(0, 0); // 在按鈕外放開，不觸發點擊（不改變頁面狀態與捲動）
      await page.mouse.up();
      expect(pressed).toBe('matrix(1, 0, 0, 1, 2, 2)');
      expect(await btn.evaluate((e) => getComputedStyle(e).transform)).toBe('none');
      expect(await docPos()).toEqual(pos0);
    });
  });

    test.describe('版面', () => {
      for (const path of PAGES) {
        test(`${path} 在視窗寬度下沒有橫向捲動`, async ({ page }) => {
          await page.goto(path);
          const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
          expect(o.sw).toBeLessThanOrEqual(o.cw);
        });
      }
    });
  });
}
