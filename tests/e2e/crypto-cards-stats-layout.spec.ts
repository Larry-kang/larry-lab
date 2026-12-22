import { expect, test, type Page } from '@playwright/test';

/**
 * 社群統計面板版面回歸：
 * - KPI 數字與標籤必須完整落在各自 KPI 卡片內（不可溢出／被蓋住）
 * - 說明文字（含日期）不可與 KPI 卡片或「成功／失敗比例」重疊，且需有間距
 * - 日期不可被拆成兩行
 */
const viewports = [
  { name: '1280×800', width: 1280, height: 800 },
  { name: '1440×900', width: 1440, height: 900 },
  { name: '390×844', width: 390, height: 844 },
];
const skins = ['classic', 'pixel'] as const;
const themes = ['light', 'dark'] as const;

async function applyAppearance(page: Page, skin: string, theme: string) {
  await page.addInitScript(
    ([s, t]) => {
      try {
        localStorage.setItem('lab-theme', s);
        localStorage.setItem('larry-lab-theme', t);
      } catch {
        /* ignore */
      }
    },
    [skin, theme],
  );
}

async function measureStats(page: Page) {
  return page.evaluate(() => {
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height };
    };
    const kpis = [...document.querySelectorAll('.cc-kpi-box')].map((box) => ({
      box: rect(box),
      label: rect(box.querySelector('.cc-kpi-label')!),
      value: rect(box.querySelector('.cc-kpi-val')!),
      labelText: box.querySelector('.cc-kpi-label')!.textContent,
    }));
    const sub = document.querySelector('.cc-stats-sub')!;
    const date = sub.querySelector('time') ?? sub;
    const ratio = document.querySelector('.cc-ratio-block');
    const dateStyle = getComputedStyle(date);
    return {
      skin: document.documentElement.dataset.skin,
      theme: document.documentElement.dataset.theme,
      kpis,
      sub: rect(sub),
      date: rect(date),
      dateLineHeight: parseFloat(dateStyle.lineHeight) || parseFloat(dateStyle.fontSize) * 1.4,
      ratio: ratio ? rect(ratio) : null,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
}

test.describe('/crypto-cards/ 社群統計面板版面', () => {
  for (const vp of viewports) {
    for (const skin of skins) {
      for (const theme of themes) {
        test(`KPI 標籤在卡片內、說明文字不重疊、日期不拆行（${vp.name}／${skin}／${theme}）`, async ({ page }) => {
          await applyAppearance(page, skin, theme);
          await page.setViewportSize({ width: vp.width, height: vp.height });
          await page.goto('/crypto-cards/');
          await expect(page.locator('.cc-ratio-block')).toBeVisible();
          await page.evaluate(() => document.fonts.ready);

          const m = await measureStats(page);
          expect(m.skin).toBe(skin);
          expect(m.theme).toBe(theme);
          expect(m.kpis).toHaveLength(4);

          const eps = 0.5;
          for (const k of m.kpis) {
            expect(k.label.top, `${k.labelText} 標籤上緣`).toBeGreaterThanOrEqual(k.box.top - eps);
            expect(k.label.bottom, `${k.labelText} 標籤下緣`).toBeLessThanOrEqual(k.box.bottom - 4);
            expect(k.value.top, `${k.labelText} 數字上緣`).toBeGreaterThanOrEqual(k.box.top + 4);
            expect(k.label.left).toBeGreaterThanOrEqual(k.box.left - eps);
            expect(k.label.right).toBeLessThanOrEqual(k.box.right + eps);
          }

          const kpiBottom = Math.max(...m.kpis.map((k) => k.box.bottom));
          expect(m.sub.top - kpiBottom, '說明文字與 KPI 卡片間距').toBeGreaterThanOrEqual(8);

          expect(m.ratio, '成功／失敗比例區塊').not.toBeNull();
          expect(m.ratio!.top - m.sub.bottom, '說明文字與成功／失敗比例間距').toBeGreaterThanOrEqual(8);

          expect(m.date.height, '日期不可拆成兩行').toBeLessThanOrEqual(m.dateLineHeight * 1.5);
          expect(m.horizontalOverflow).toBe(false);
        });
      }
    }
  }
});
