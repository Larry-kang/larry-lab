import { expect, test, type Page } from '@playwright/test';
import { SKINS, setSkin } from './skin-helpers';

const WIDTHS = [320, 360, 390] as const;

type Fill = { path: string; value: string };
type Case = { name: string; fills: Fill[]; label: string; value: string };
type ToolCase = { tool: string; url: string; cases: Case[] };

const TOOL_CASES: ToolCase[] = [
  {
    tool: 'retirement',
    url: '/tools/retirement/',
    cases: [
      { name: '預設', fills: [], label: '今天退休所需本金（今天購買力）', value: 'NT$18,314,114' },
      {
        name: '大額',
        fills: [{ path: 'scenarios.0.monthlySpending', value: '1000000' }],
        label: '今天退休所需本金（今天購買力）',
        value: 'NT$406,980,322',
      },
      {
        name: '上限',
        fills: [
          { path: 'scenarios.0.assets', value: '1000000000' },
          { path: 'scenarios.0.monthlyContribution', value: '1000000000' },
          { path: 'scenarios.0.monthlySpending', value: '1000000000' },
        ],
        label: '今天退休所需本金（今天購買力）',
        value: 'NT$406,980,321,793',
      },
    ],
  },
  {
    tool: 'stock-pledge',
    url: '/tools/stock-pledge/',
    cases: [
      { name: '預設', fills: [], label: '擔保品淨值', value: 'NT$400,000' },
      {
        name: '上限',
        fills: [
          { path: 'scenarios.0.collateralValue', value: '1000000000' },
          { path: 'scenarios.0.loanAmount', value: '1000000000' },
        ],
        label: '擔保品淨值',
        value: 'NT$0',
      },
    ],
  },
  {
    tool: 'personal-loan',
    url: '/tools/personal-loan/',
    cases: [
      { name: '預設', fills: [], label: '貸款本金', value: 'NT$500,000' },
      {
        name: '上限',
        fills: [{ path: 'scenarios.0.principal', value: '1000000000' }],
        label: '貸款本金',
        value: 'NT$1,000,000,000',
      },
    ],
  },
];

function exact(label: string) {
  return new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
}

function cardValue(page: Page, tool: string, label: string) {
  return page
    .locator(`#tool-root[data-tool="${tool}"] .tool-results .cards-secondary > .card`)
    .filter({ has: page.locator('.card-label', { hasText: exact(label) }) })
    .locator('.card-value');
}

async function measureSecondaryCards(page: Page, tool: string) {
  return page.evaluate((toolId) => {
    const grid = document.querySelector<HTMLElement>(`#tool-root[data-tool="${toolId}"] .tool-results .cards-secondary`);
    if (!grid) throw new Error(`找不到 ${toolId} 次要結果卡`);

    function numericTokens(value: HTMLElement) {
      const walker = document.createTreeWalker(value, NodeFilter.SHOW_TEXT);
      const nodes: { node: Text; start: number }[] = [];
      let text = '';
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        nodes.push({ node, start: text.length });
        text += node.textContent ?? '';
      }
      return [...text.matchAll(/-?(?:NT\$)?\d[\d,]*(?:\.\d+)?%?/g)].map((match) => {
        const start = match.index ?? 0;
        const tops: number[] = [];
        for (let i = start; i < start + match[0].length; i++) {
          const entry = nodes.find((n) => i >= n.start && i < n.start + n.node.length)!;
          const range = document.createRange();
          range.setStart(entry.node, i - entry.start);
          range.setEnd(entry.node, i - entry.start + 1);
          const rect = [...range.getClientRects()].find((r) => r.width > 0 && r.height > 0) ?? range.getBoundingClientRect();
          tops.push(rect.top);
        }
        return { text: match[0], lines: new Set(tops.map((top) => Math.round(top))).size };
      });
    }

    const cards = [...grid.querySelectorAll<HTMLElement>(':scope > .card')].map((card) => {
      const label = card.querySelector<HTMLElement>('.card-label')!;
      const value = card.querySelector<HTMLElement>('.card-value')!;
      const note = card.querySelector<HTMLElement>('.card-note');
      const style = getComputedStyle(card);
      const valueStyle = getComputedStyle(value);
      const cardRect = card.getBoundingClientRect();
      const valueRect = value.getBoundingClientRect();
      const contentWidth =
        cardRect.width -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth);
      return {
        label: label.textContent?.trim() ?? '',
        value: value.textContent?.trim() ?? '',
        tokens: numericTokens(value),
        layout: {
          display: style.display,
          gridTemplateAreas: style.gridTemplateAreas,
          columnTracks: style.gridTemplateColumns.split(/\s+/).filter(Boolean).length,
          beforeDisplay: getComputedStyle(card, '::before').display,
          whiteSpace: valueStyle.whiteSpace,
          contentWidth,
          cardRect: { left: cardRect.left, right: cardRect.right },
          labelRect: label.getBoundingClientRect(),
          valueRect: { left: valueRect.left, right: valueRect.right, top: valueRect.top, bottom: valueRect.bottom },
          noteRect: note ? note.getBoundingClientRect() : null,
          valueOverflow: value.scrollWidth - value.clientWidth,
        },
      };
    });

    return {
      containerDisplay: getComputedStyle(grid).display,
      cards,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  }, tool);
}

for (const toolCase of TOOL_CASES) {
  test(`手機 320／360／390：${toolCase.tool} 次要結果卡數字不分行`, async ({ page }) => {
    test.skip(test.info().project.name !== 'chromium-mobile', '窄螢幕只在 chromium-mobile 執行');
    for (const skin of SKINS) {
      await setSkin(page, skin);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(toolCase.url);
        await expect(page.locator('html')).toHaveAttribute('data-skin', skin);

        for (const current of toolCase.cases) {
          for (const fill of current.fills) {
            await page.locator(`input[data-path="${fill.path}"]`).fill(fill.value);
          }
          // 等待 250ms 防抖重算完成，確認新數值已出現再量測。
          await expect(cardValue(page, toolCase.tool, current.label)).toHaveText(current.value);

          const measured = await measureSecondaryCards(page, toolCase.tool);
          const context = `${skin} ${width} ${toolCase.tool} ${current.name}`;
          expect(measured.horizontalOverflow, `${context} 頁面不可橫向溢出`).toBe(false);
          expect(measured.cards.length, `${context} 次要卡片數量`).toBeGreaterThan(0);
          expect(
            measured.cards.some((card) => card.tokens.length > 0),
            `${context} 至少應有可檢查的數字`,
          ).toBe(true);

          for (const card of measured.cards) {
            const cardContext = `${context} ${card.label}`;
            for (const token of card.tokens) {
              expect(token.lines, `${cardContext}「${token.text}」不可斷行`).toBe(1);
            }
            expect(card.layout.valueOverflow, `${cardContext} 數值不可裁切`).toBeLessThanOrEqual(1);
            expect(card.layout.valueRect.left, `${cardContext} 數值左緣`).toBeGreaterThanOrEqual(card.layout.cardRect.left - 0.5);
            expect(card.layout.valueRect.right, `${cardContext} 數值右緣`).toBeLessThanOrEqual(card.layout.cardRect.right + 0.5);

            if (skin === 'pixel') {
              expect(card.layout.columnTracks, `${cardContext} 單欄`).toBe(1);
              expect(card.layout.beforeDisplay, `${cardContext} 隱藏虛線`).toBe('none');
              expect(card.layout.gridTemplateAreas, `${cardContext} 不保留虛線欄位`).not.toContain('lead');
              expect(card.layout.labelRect.bottom, `${cardContext} 標籤在數值上方`).toBeLessThanOrEqual(
                card.layout.valueRect.top + 0.5,
              );
              const valueWidth = card.layout.valueRect.right - card.layout.valueRect.left;
              expect(Math.abs(valueWidth - card.layout.contentWidth), `${cardContext} 數值佔滿整列`).toBeLessThanOrEqual(1.5);
              if (card.layout.noteRect) {
                expect(card.layout.valueRect.bottom, `${cardContext} 註記不重疊`).toBeLessThanOrEqual(
                  card.layout.noteRect.top + 0.5,
                );
              }
            }
          }

          if (toolCase.tool === 'retirement') {
            const textCard = measured.cards.find((card) => card.label === '首次資金不足年齡');
            expect(textCard, `${context} 文字值卡片`).toBeTruthy();
            expect(textCard!.layout.whiteSpace, `${context} 文字值不可強制 nowrap`).not.toBe('nowrap');
            expect(textCard!.layout.valueOverflow, `${context} 文字值不可裁切`).toBeLessThanOrEqual(1);
          }
        }
      }
    }
  });
}

test('桌面 1440：三工具次要結果卡版面維持不變', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium-desktop', '1440 只在 chromium-desktop 執行');
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const skin of SKINS) {
    await setSkin(page, skin);
    for (const toolCase of TOOL_CASES) {
      const initial = toolCase.cases[0];
      await page.goto(toolCase.url);
      await expect(page.locator('html')).toHaveAttribute('data-skin', skin);
      await expect(cardValue(page, toolCase.tool, initial.label)).toHaveText(initial.value);

      const measured = await measureSecondaryCards(page, toolCase.tool);
      const context = `${skin} 1440 ${toolCase.tool}`;
      expect(measured.horizontalOverflow, `${context} 頁面不可橫向溢出`).toBe(false);
      if (skin === 'pixel') {
        expect(measured.containerDisplay, `${context} 次要卡片容器`).toBe('block');
      } else {
        expect(measured.containerDisplay, `${context} 次要卡片容器`).toBe('grid');
      }

      for (const card of measured.cards) {
        const cardContext = `${context} ${card.label}`;
        for (const token of card.tokens) {
          expect(token.lines, `${cardContext}「${token.text}」不可斷行`).toBe(1);
        }
        if (skin === 'pixel') {
          expect(card.layout.display, `${cardContext} 三欄網格`).toBe('grid');
          expect(card.layout.columnTracks, `${cardContext} 欄數`).toBe(3);
          expect(card.layout.gridTemplateAreas, `${cardContext} 保留虛線欄位`).toContain('lead');
          expect(card.layout.beforeDisplay, `${cardContext} 保留虛線`).not.toBe('none');
          const verticalOverlap =
            Math.min(card.layout.labelRect.bottom, card.layout.valueRect.bottom) -
            Math.max(card.layout.labelRect.top, card.layout.valueRect.top);
          expect(verticalOverlap, `${cardContext} 標籤與數值同列`).toBeGreaterThan(0);
        } else {
          expect(card.layout.display, `${cardContext} 經典卡片版面`).toBe('block');
          expect(card.layout.labelRect.bottom, `${cardContext} 標籤在上、數值在下`).toBeLessThanOrEqual(
            card.layout.valueRect.top + 0.5,
          );
        }
      }
    }
  }
});
