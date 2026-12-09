import { test, expect, type Page } from '@playwright/test';
import { setSkin } from './skin-helpers';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const TOOLS = ['mortgage', 'personal-loan', 'stock-pledge', 'portfolio', 'retirement'] as const;
const PAGES = ['/', ...TOOLS.map((id) => `/tools/${id}/`)];
const SCHEMES = ['light', 'dark'] as const;


async function gotoScheme(page: Page, path: string, scheme: (typeof SCHEMES)[number]) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
}

/** 只屬於「像素」風格（方格筆記本）的視覺與字型；進入每個測試前先切到像素。 */
test.beforeEach(async ({ page }) => { await setSkin(page, 'pixel'); });

test.describe('方格筆記本視覺', () => {
  test('背景為方格紙（兩層 linear-gradient），首頁問句清單為紙帶（虛線引導線）', async ({ page }) => {
    await page.goto('/');
    const bg = await page.locator('body').evaluate((e) => getComputedStyle(e).backgroundImage);
    expect((bg.match(/linear-gradient/g) ?? []).length).toBe(2);
    const lead = await page.locator('.handbook-question').first().evaluate((e) => { const s = getComputedStyle(e, '::after'); return { content: s.content, style: s.borderBottomStyle, width: s.borderBottomWidth }; });
    expect(lead.style).toBe('dotted');
    expect(lead.width).toBe('2px');
  });

  for (const scheme of SCHEMES) {
    test(`${scheme}：#FFE066 只出現在答案數值，且文字為墨色`, async ({ page }) => {
      for (const path of PAGES) {
        await gotoScheme(page, path, scheme);
        // 條件式等待：工具頁的結果由 tool.ts 渲染，等答案數值出現再掃描（全套 e2e 偶發在結果渲染前掃描而得 0 筆）
        if (path !== '/') await expect(page.locator('.cards-core > .card-featured:first-child .card-value')).toBeVisible();
        const hits = await page.evaluate(() => {
          const marker = 'rgb(255, 224, 102)';
          const out: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>('body *')) {
            const s = getComputedStyle(el);
            if ([s.backgroundColor, s.color, s.borderTopColor, s.outlineColor, s.boxShadow].some((v) => v.includes(marker))) out.push(`${el.tagName.toLowerCase()}.${el.className}`);
          }
          return out;
        });
        const answer = path === '/' ? 0 : 1;
        expect(hits.length, `${scheme} ${path} ${hits.join(',')}`).toBe(answer);
        if (answer) expect(hits[0]).toMatch(/card-value/);
      }
    });
  }

  for (const id of TOOLS) {
    test(`${id}：答案數字單行、不超出卡片`, async ({ page }) => {
      await page.goto(`/tools/${id}/`);
      const m = await page.locator('.cards-core > .card-featured:first-child').first().evaluate((card) => {
        const v = card.querySelector('.card-value') as HTMLElement;
        const rc = card.getBoundingClientRect(); const rv = v.getBoundingClientRect();
        const lh = parseFloat(getComputedStyle(v).lineHeight);
        return { right: rv.right, cardRight: rc.right, lines: Math.round(rv.height / lh), text: v.textContent };
      });
      expect(m.right, m.text ?? '').toBeLessThanOrEqual(m.cardRight);
      expect(m.lines).toBe(1);
    });
  }
});

test.describe('字型', () => {
  test('標題載入 MRW Pixel Heading，內文／數字／表單用 Roboto，且為同源 /fonts/', async ({ page }) => {
    const fontRequests: string[] = [];
    page.on('response', (r) => { if (/\.woff2(\?|$)/.test(r.url())) fontRequests.push(`${r.status()} ${new URL(r.url()).pathname}`); });
    await page.goto('/tools/personal-loan/');
    await page.evaluate(() => document.fonts.ready);
    const r = await page.evaluate(() => {
      const fam = (sel: string) => getComputedStyle(document.querySelector(sel)!).fontFamily;
      return { h1: fam('h1'), brand: fam('.brand span'), p: fam('main p'), input: fam('.field input'), value: fam('.card-value'), tnum: getComputedStyle(document.querySelector('.card-value')!).fontVariantNumeric, loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family}|${f.weight}`) };
    });
    expect(r.h1).toMatch(/^"?MRW Pixel Heading/);
    expect(r.brand).toMatch(/^"?MRW Pixel Heading/);
    for (const f of [r.p, r.input, r.value]) expect(f).not.toMatch(/MRW Pixel Heading/);
    expect(r.input).toMatch(/Roboto/);
    expect(r.tnum).toContain('tabular-nums');
    expect(r.loaded.join(',')).toMatch(/MRW Pixel Heading/);
    expect(r.loaded.join(',')).toMatch(/Roboto\|400/);
    expect(fontRequests.length).toBeGreaterThanOrEqual(2);
    for (const f of fontRequests) expect(f).toMatch(/^200 \/fonts\//);
  });

  test('所有靜態頁的 h1–h3 與站名字元都在像素字型子集內', async () => {
    const subset = new Set(readFileSync(join(process.cwd(), 'scripts/pixel-heading-chars.txt'), 'utf8'));
    const dist = join(process.cwd(), 'dist');
    const missing = new Set<string>();
    for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
      const html = readFileSync(join(entry.parentPath, entry.name), 'utf8');
      const where = relative(dist, join(entry.parentPath, entry.name)).split(sep).join('/');
      const texts = [...html.matchAll(/<(h[1-3])\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2].replace(/<[^>]+>/g, '')).concat(['Larry Lab']);
      for (const ch of texts.join('')) if (/\S/.test(ch) && !subset.has(ch)) missing.add(`${ch}@${where}`);
    }
    expect([...missing]).toEqual([]);
  });
});
