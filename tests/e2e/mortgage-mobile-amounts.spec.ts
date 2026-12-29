import { expect, test, type Page } from '@playwright/test';
import { SKINS, setSkin } from './skin-helpers';

const WIDTHS = [320, 360, 390] as const;
const CASES = [
  { input: null, values: ['NT$36,451', 'NT$3,522,461', 'NT$13,137,461'] },
  { input: '10000000', values: ['NT$30,376', 'NT$2,935,384', 'NT$10,950,384'] },
  { input: '1000000000', values: ['NT$3,037,607', 'NT$293,538,423', 'NT$1,093,553,423'] },
] as const;

async function measureCoreCards(page: Page) {
  return page.evaluate(() => {
    const grid = document.querySelector<HTMLElement>('#tool-root[data-tool="mortgage"] .tool-results .cards-core')!;
    const cards = [...grid.querySelectorAll<HTMLElement>(':scope > .card')].map((card) => {
      const label = card.querySelector<HTMLElement>('.card-label')!;
      const value = card.querySelector<HTMLElement>('.card-value')!;
      const note = card.querySelector<HTMLElement>('.card-note');
      const range = document.createRange();
      range.selectNodeContents(value);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      const lines = new Set(rects.map((r) => Math.round(r.top))).size;
      const cardRect = card.getBoundingClientRect();
      const valueRect = value.getBoundingClientRect();
      return {
        label: label.textContent?.trim() ?? '',
        value: value.textContent?.trim() ?? '',
        lines,
        card: { left: cardRect.left, right: cardRect.right, top: cardRect.top, bottom: cardRect.bottom },
        valueRect: { left: valueRect.left, right: valueRect.right, top: valueRect.top, bottom: valueRect.bottom },
        labelBottom: label.getBoundingClientRect().bottom,
        noteTop: note?.getBoundingClientRect().top ?? null,
        valueOverflow: value.scrollWidth - value.clientWidth,
      };
    });
    return {
      cards,
      columns: getComputedStyle(grid).gridTemplateColumns.split(/\s+/).filter(Boolean).length,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
}

test('手機 320／360／390：核心結果卡單欄、金額單行且不裁切重疊', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium-mobile', '手機尺寸只在 chromium-mobile 執行');
  for (const skin of SKINS) {
    await setSkin(page, skin);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/tools/mortgage/');
      await expect(page.locator('html')).toHaveAttribute('data-skin', skin);
      const values = page.locator('#tool-root[data-tool="mortgage"] .tool-results .cards-core > .card > .card-value');
      await expect(values).toHaveCount(3);

      for (const { input, values: expected } of CASES) {
        if (input !== null) {
          await page.locator('input[data-path="scenarios.0.price"]').fill(input);
        }
        await expect(values).toHaveText([...expected]);
        const m = await measureCoreCards(page);
        const label = `${skin} ${width} ${input ?? '預設'}`;
        expect(m.horizontalOverflow, `${label} 頁面不可橫向溢出`).toBe(false);

        for (const [i, card] of m.cards.entries()) {
          const context = `${label} ${card.label}`;
          expect(card.lines, `${context} 金額行數`).toBe(1);
          expect(card.valueOverflow, `${context} 金額不可被裁切`).toBeLessThanOrEqual(1);
          expect(card.valueRect.left, `${context} 金額左緣`).toBeGreaterThanOrEqual(card.card.left - 0.5);
          expect(card.valueRect.right, `${context} 金額右緣`).toBeLessThanOrEqual(card.card.right + 0.5);
          expect(card.labelBottom, `${context} 標籤不重疊`).toBeLessThanOrEqual(card.valueRect.top + 0.5);
          if (card.noteTop !== null) {
            expect(card.valueRect.bottom, `${context} 註記不重疊`).toBeLessThanOrEqual(card.noteTop + 0.5);
          }
          if (i > 0) {
            const prev = m.cards[i - 1];
            expect(Math.abs(card.card.left - prev.card.left), `${context} 單欄左緣對齊`).toBeLessThanOrEqual(0.5);
            expect(card.card.top, `${context} 卡片不重疊`).toBeGreaterThanOrEqual(prev.card.bottom - 0.5);
          }
        }
      }
    }
  }
});

test('桌面 1440：房貸核心結果卡維持兩欄', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium-desktop', '1440 只在 chromium-desktop 執行');
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const skin of SKINS) {
    await setSkin(page, skin);
    await page.goto('/tools/mortgage/');
    await expect(page.locator('html')).toHaveAttribute('data-skin', skin);
    const values = page.locator('#tool-root[data-tool="mortgage"] .tool-results .cards-core > .card > .card-value');
    await expect(values).toHaveText([...CASES[0].values]);
    const m = await measureCoreCards(page);
    expect(m.cards, `${skin} 核心卡片數量`).toHaveLength(3);
    expect(m.columns, `${skin} 1440 核心結果卡欄數`).toBe(2);
    expect(m.horizontalOverflow, `${skin} 1440 不可橫向溢出`).toBe(false);
    expect(Math.abs(m.cards[1].card.top - m.cards[2].card.top), `${skin} 第二、三張同列`).toBeLessThanOrEqual(1);
    expect(m.cards[2].card.left, `${skin} 第三張位於右欄`).toBeGreaterThan(m.cards[1].card.left + 1);
  }
});
