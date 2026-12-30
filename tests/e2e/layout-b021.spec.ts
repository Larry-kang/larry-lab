import { expect, test, type Page } from '@playwright/test';
import { SKINS, setSkin } from './skin-helpers';

const PORTFOLIO_NOTE = '衝擊後總資產 NT$865,000；淨值報酬率 -16.88%（變動 -NT$135,000）';

type Fill = { path: string; value: string };
type DesktopCase = {
  tool: string;
  url: string;
  fills: Fill[];
  waitLabel: string;
  waitValue: string;
};

const DESKTOP_CASES: DesktopCase[] = [
  {
    tool: 'retirement',
    url: '/tools/retirement/',
    fills: [
      { path: 'scenarios.0.assets', value: '1000000000' },
      { path: 'scenarios.0.monthlyContribution', value: '1000000000' },
      { path: 'scenarios.0.monthlySpending', value: '1000000000' },
    ],
    waitLabel: '目標退休所需本金（今天購買力）',
    waitValue: 'NT$273,325,424,906',
  },
  {
    tool: 'stock-pledge',
    url: '/tools/stock-pledge/',
    fills: [
      { path: 'scenarios.0.collateralValue', value: '1000000000' },
      { path: 'scenarios.0.loanAmount', value: '1000000000' },
    ],
    waitLabel: '目前簡化維持率',
    waitValue: '100.00%',
  },
  {
    tool: 'personal-loan',
    url: '/tools/personal-loan/',
    fills: [{ path: 'scenarios.0.principal', value: '1000000000' }],
    waitLabel: '期初可用金額',
    waitValue: 'NT$999,995,000',
  },
  {
    tool: 'portfolio',
    url: '/tools/portfolio/',
    fills: [{ path: 'scenarios.0.assets.0.value', value: '1000000000' }],
    waitLabel: '總資產',
    waitValue: 'NT$1,000,400,000',
  },
];

function exact(text: string) {
  return new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
}

function cardValue(page: Page, tool: string, label: string) {
  return page
    .locator(`#tool-root[data-tool="${tool}"] .tool-results .cards-core > .card`)
    .filter({ has: page.locator('.card-label', { hasText: exact(label) }) })
    .locator('.card-value');
}

function isLongNumericValue(value: string) {
  return !/[\u3400-\u9fff]/.test(value) && value.trim().replace(/\s+/g, '').length >= 13;
}

async function measurePortfolioNote(page: Page) {
  return page.evaluate(() => {
    const note = [...document.querySelectorAll<HTMLElement>('#tool-root[data-tool="portfolio"] .tool-results .cards-core .card-note')]
      .find((el) => el.textContent?.includes('衝擊後總資產'));
    if (!note) throw new Error('找不到投資組合衝擊註記');

    const walker = document.createTreeWalker(note, NodeFilter.SHOW_TEXT);
    const nodes: { node: Text; start: number }[] = [];
    let text = '';
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      nodes.push({ node, start: text.length });
      text += node.textContent ?? '';
    }

    const tokens = [...text.matchAll(/[+-](?:NT\$)?\d[\d,]*(?:\.\d+)?%?/g)].map((match) => {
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
    return { text, tokens };
  });
}

async function measureCoreCards(page: Page, tool: string) {
  return page.evaluate((toolId) => {
    const grid = document.querySelector<HTMLElement>(`#tool-root[data-tool="${toolId}"] .tool-results .cards-core`);
    if (!grid) throw new Error(`找不到 ${toolId} 核心結果卡`);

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
      const style = getComputedStyle(value);
      const cardRect = card.getBoundingClientRect();
      const valueRect = value.getBoundingClientRect();
      const valueTextRange = document.createRange();
      valueTextRange.selectNodeContents(value);
      const valueTextRect = valueTextRange.getBoundingClientRect();
      return {
        label: label.textContent?.trim() ?? '',
        value: value.textContent?.trim() ?? '',
        tokens: numericTokens(value),
        fontSize: parseFloat(style.fontSize),
        whiteSpace: style.whiteSpace,
        overflowWrap: style.overflowWrap,
        wordBreak: style.wordBreak,
        valueOverflow: value.scrollWidth - value.clientWidth,
        cardRect: { left: cardRect.left, right: cardRect.right, top: cardRect.top, bottom: cardRect.bottom },
        valueRect: { left: valueRect.left, right: valueRect.right, top: valueRect.top, bottom: valueRect.bottom },
        valueTextRect: { left: valueTextRect.left, right: valueTextRect.right },
      };
    });

    return {
      cards,
      columnCount: getComputedStyle(grid).gridTemplateColumns.split(/\s+/).filter(Boolean).length,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  }, tool);
}

test('投資組合 390：兩種外觀的註記負號與金額同行，文字不變', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium-mobile', '390 寬度只在 chromium-mobile 執行');
  await page.setViewportSize({ width: 390, height: 844 });

  for (const skin of SKINS) {
    await setSkin(page, skin);
    await page.goto('/tools/portfolio/');
    await expect(page.locator('html')).toHaveAttribute('data-skin', skin);
    const note = page
      .locator('#tool-root[data-tool="portfolio"] .tool-results .cards-core .card-note')
      .filter({ hasText: '衝擊後總資產' });
    await expect(note).toHaveText(PORTFOLIO_NOTE);

    const measured = await measurePortfolioNote(page);
    expect(measured.text, `${skin} 註記文字內容`).toBe(PORTFOLIO_NOTE);
    expect(measured.tokens.some((token) => token.text === '-NT$135,000'), `${skin} 應包含負向變動金額`).toBe(true);
    for (const token of measured.tokens) {
      expect(token.lines, `${skin}「${token.text}」不可斷行`).toBe(1);
    }
  }
});

test('投資組合經典 320：fieldset.list 不造成橫向溢出', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium-desktop', '320 寬度只在 chromium-desktop 執行');
  await page.setViewportSize({ width: 320, height: 844 });
  await setSkin(page, 'classic');
  await page.goto('/tools/portfolio/');
  await expect(page.locator('html')).toHaveAttribute('data-skin', 'classic');
  await expect(
    page.locator('#tool-root[data-tool="portfolio"] .tool-results .cards-core .card-note').filter({ hasText: '衝擊後總資產' }),
  ).toContainText('NT$865,000');

  const measured = await page.evaluate(() => {
    const fieldsets = [...document.querySelectorAll<HTMLElement>('#tool-root[data-tool="portfolio"] fieldset.list')];
    return {
      scrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      innerWidth: window.innerWidth,
      maxFieldsetRight: Math.max(0, ...fieldsets.map((el) => el.getBoundingClientRect().right)),
    };
  });
  expect(measured.scrollWidth, '頁面不可橫向溢出').toBeLessThanOrEqual(measured.innerWidth);
  expect(measured.bodyScrollWidth, 'body 不可橫向溢出').toBeLessThanOrEqual(measured.innerWidth);
  expect(measured.maxFieldsetRight, 'fieldset 右緣不可超出視窗').toBeLessThanOrEqual(measured.innerWidth);
});

test('桌面 1440 像素：四個工具大額／上限核心卡數值不斷行且不裁切', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium-desktop', '1440 寬度只在 chromium-desktop 執行');
  await page.setViewportSize({ width: 1440, height: 900 });
  await setSkin(page, 'pixel');

  for (const current of DESKTOP_CASES) {
    await page.goto(current.url);
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'pixel');
    for (const fill of current.fills) {
      await page.locator(`input[data-path="${fill.path}"]`).fill(fill.value);
    }
    // 等待 250ms 防抖重算完成，確認新數值已出現再量測。
    await expect(cardValue(page, current.tool, current.waitLabel)).toHaveText(current.waitValue);

    const measured = await measureCoreCards(page, current.tool);
    const context = `1440 pixel ${current.tool}`;
    expect(measured.horizontalOverflow, `${context} 頁面不可橫向溢出`).toBe(false);
    expect(measured.cards.length, `${context} 核心卡片數量`).toBeGreaterThanOrEqual(3);
    expect(measured.columnCount, `${context} 維持兩欄`).toBe(2);
    expect(Math.abs(measured.cards[1].cardRect.top - measured.cards[2].cardRect.top), `${context} 第二、三張同列`).toBeLessThanOrEqual(1);
    expect(measured.cards[2].cardRect.left, `${context} 第三張位於右欄`).toBeGreaterThan(measured.cards[1].cardRect.left + 1);

    for (const [i, card] of measured.cards.entries()) {
      const cardContext = `${context} ${card.label}`;
      expect(card.valueOverflow, `${cardContext} 數值不可裁切`).toBeLessThanOrEqual(1);
      expect(card.valueRect.left, `${cardContext} 數值左緣`).toBeGreaterThanOrEqual(card.cardRect.left - 0.5);
      expect(card.valueRect.right, `${cardContext} 數值右緣`).toBeLessThanOrEqual(card.cardRect.right + 0.5);
      for (const token of card.tokens) {
        expect(token.lines, `${cardContext}「${token.text}」不可斷行`).toBe(1);
      }
      if (i > 0) {
        expect(card.fontSize, `${cardContext} 字級不可大於原本 32px`).toBeLessThanOrEqual(32.01);
        if (isLongNumericValue(card.value)) {
          expect(card.fontSize, `${cardContext} 長金額放不下時只縮小`).toBeLessThan(32);
        } else {
          expect(card.fontSize, `${cardContext} 非長金額維持 32px`).toBeCloseTo(32, 1);
        }
        if (card.tokens.length === 0) {
          expect(card.whiteSpace, `${cardContext} 文字值不可強制不換行`).not.toBe('nowrap');
          expect(card.overflowWrap, `${cardContext} 文字值自然換行`).toBe('anywhere');
          expect(card.wordBreak, `${cardContext} 文字值自然換行`).toBe('normal');
        }
      }
    }
  }
});

test('桌面 1280／1440 像素：預設金額單行，只縮小放不下的金額，改回預設後恢復', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium-desktop', '桌面寬度只在 chromium-desktop 執行');
  await setSkin(page, 'pixel');

  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });

    for (const current of DESKTOP_CASES) {
      await page.goto(current.url);
      await expect(page.locator('html')).toHaveAttribute('data-skin', 'pixel');
      const context = `${width} pixel ${current.tool}`;

      const defaultWaitValue = (await cardValue(page, current.tool, current.waitLabel).textContent())?.trim() ?? '';
      const defaults = new Map<string, string>();
      for (const fill of current.fills) {
        defaults.set(fill.path, await page.locator(`input[data-path="${fill.path}"]`).inputValue());
      }

      const initial = await measureCoreCards(page, current.tool);
      expect(initial.columnCount, `${context} 維持兩欄`).toBe(2);
      expect(initial.horizontalOverflow, `${context} 預設頁面不可橫向溢出`).toBe(false);
      const scaledDefaultsAt1280 = new Set(['NT$23,551', 'NT$18,000', 'NT$495,000', 'NT$800,000', 'NT$665,000']);
      for (const [i, card] of initial.cards.entries()) {
        if (i === 0) continue;
        const cardContext = `${context} 預設「${card.label}」`;
        if (width === 1280 && scaledDefaultsAt1280.has(card.value)) {
          expect(card.fontSize, `${cardContext}放不下時縮小`).toBeLessThan(32);
          expect(card.fontSize, `${cardContext}縮小後仍不小於 24px`).toBeGreaterThanOrEqual(24);
        } else {
          expect(card.fontSize, `${cardContext}維持 32px`).toBeCloseTo(32, 1);
        }
        expect(card.valueTextRect.left, `${cardContext}文字左緣在卡片內`).toBeGreaterThanOrEqual(card.cardRect.left - 0.5);
        expect(card.valueTextRect.right, `${cardContext}文字右緣在卡片內`).toBeLessThanOrEqual(card.cardRect.right + 0.5);
        for (const token of card.tokens) {
          expect(token.lines, `${cardContext}「${token.text}」必須單行`).toBe(1);
        }
      }

      for (const fill of current.fills) {
        await page.locator(`input[data-path="${fill.path}"]`).fill(fill.value);
      }
      await expect(cardValue(page, current.tool, current.waitLabel)).toHaveText(current.waitValue);

      const long = await measureCoreCards(page, current.tool);
      expect(long.horizontalOverflow, `${context} 長金額頁面不可橫向溢出`).toBe(false);
      for (const [i, card] of long.cards.entries()) {
        if (i === 0) continue;
        const cardContext = `${context} 長金額「${card.label}」`;
        if (isLongNumericValue(card.value)) {
          expect(card.fontSize, `${cardContext} 放不下時只縮小`).toBeLessThan(32);
        } else {
          expect(card.fontSize, `${cardContext} 非長金額維持 32px`).toBeCloseTo(32, 1);
        }
        expect(card.valueOverflow, `${cardContext} 不可裁切`).toBeLessThanOrEqual(1);
        for (const token of card.tokens) {
          expect(token.lines, `${cardContext}「${token.text}」不可斷行`).toBe(1);
        }
      }

      for (const fill of current.fills) {
        await page.locator(`input[data-path="${fill.path}"]`).fill(defaults.get(fill.path)!);
      }
      await expect(cardValue(page, current.tool, current.waitLabel)).toHaveText(defaultWaitValue);

      const restored = await measureCoreCards(page, current.tool);
      for (const [i, card] of restored.cards.entries()) {
        if (i === 0) continue;
        const cardContext = `${context} 改回預設「${card.label}」`;
        const initialCard = initial.cards.find((c) => c.label === card.label);
        expect(initialCard, `${cardContext}應有初始同一卡片`).toBeDefined();
        expect(card.value, `${cardContext}數值與初始相同`).toBe(initialCard!.value);
        expect(card.fontSize, `${cardContext}字級與初始相同`).toBeCloseTo(initialCard!.fontSize, 2);
        expect(card.valueTextRect.left, `${cardContext}文字左緣在卡片內`).toBeGreaterThanOrEqual(card.cardRect.left - 0.5);
        expect(card.valueTextRect.right, `${cardContext}文字右緣在卡片內`).toBeLessThanOrEqual(card.cardRect.right + 0.5);
        for (const token of card.tokens) {
          expect(token.lines, `${cardContext}「${token.text}」恢復單行`).toBe(1);
        }
      }
    }
  }
});

test('桌面 1280／1440 像素：房貸 13 字元金額在較寬卡片保持 32px 單行', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium-desktop', '桌面寬度只在 chromium-desktop 執行');
  await setSkin(page, 'pixel');

  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/tools/mortgage/');
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'pixel');
    const measured = await measureCoreCards(page, 'mortgage');
    const target = measured.cards.find((card) => card.label === '含費用總支出');
    expect(target, `${width} pixel 房貸含費用總支出`).toBeDefined();
    expect(target!.value, `${width} pixel 房貸含費用總支出金額`).toBe('NT$13,137,461');
    expect(target!.fontSize, `${width} pixel 房貸 13 字元金額可容納時維持 32px`).toBeCloseTo(32, 1);
    expect(target!.valueOverflow, `${width} pixel 房貸金額不可裁切`).toBeLessThanOrEqual(1);
    for (const token of target!.tokens) {
      expect(token.lines, `${width} pixel 房貸「${token.text}」不可斷行`).toBe(1);
    }
  }
});

test('桌面 1100、1200、1280、1366、1440 像素：房貸大額單行，可容納時保持原字級', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium-desktop', '桌面寬度只在 chromium-desktop 執行');
  await setSkin(page, 'pixel');

  for (const width of [1100, 1200, 1280, 1366, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/tools/mortgage/');
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'pixel');
    await page.locator('input[data-path="scenarios.0.price"]').fill('1000000000');
    await page.locator('input[data-path="scenarios.0.price"]').press('Tab');
    await expect(cardValue(page, 'mortgage', '含費用總支出')).toHaveText('NT$1,093,553,423');

    const measured = await measureCoreCards(page, 'mortgage');
    const target = measured.cards.find((card) => card.label === '含費用總支出');
    expect(target, `${width} pixel 房貸含費用總支出`).toBeDefined();
    const expectedOriginal = Math.min(32, Math.max(24, width * 0.026));
    if (width === 1100) {
      expect(target!.fontSize, `${width} pixel 房貸大額縮小至可容納字級`).toBeLessThan(28.6);
      expect(target!.fontSize, `${width} pixel 房貸字級不可小於 26`).toBeGreaterThanOrEqual(26);
    } else {
      expect(target!.fontSize, `${width} pixel 房貸原本放得下的金額保持原字級`).toBeCloseTo(expectedOriginal, 1);
    }
    expect(target!.fontSize, `${width} pixel 房貸字級不可大於原本上限`).toBeLessThanOrEqual(32.01);
    expect(target!.valueOverflow, `${width} pixel 房貸金額不可裁切`).toBeLessThanOrEqual(1);
    expect(target!.whiteSpace, `${width} pixel 房貸金額不可強制不換行以外的處理`).toBe('nowrap');
    for (const token of target!.tokens) {
      expect(token.lines, `${width} pixel 房貸金額保持單行`).toBe(1);
    }
  }
});
