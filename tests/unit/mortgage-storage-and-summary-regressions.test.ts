import { afterEach, describe, expect, it, vi } from 'vitest';
import { calculatePersonalLoan, solveMonthlyIrr } from '../../src/lib/calculators/loan';
import { parseImport } from '../../src/lib/io';
import type { Values } from '../../src/lib/parse';
import { loadTool } from '../../src/lib/storage';
import { mortgageTool } from '../../src/lib/tools/mortgage';
import { portfolioTool } from '../../src/lib/tools/portfolio';
import { mountTool } from '../../src/lib/ui/engine';
import { schemaOf } from '../../src/lib/ui/schema';
import { isListSpec } from '../../src/lib/ui/types';

// 模擬元件事件與本機儲存。這些測試只操作按鈕與欄位，不需要版面量測。
class TestElement extends EventTarget {
  children: TestElement[] = [];
  attributes = new Map<string, string>();
  parent?: TestElement;
  textContent = '';
  value = '';
  checked = false;
  selectionStart = 0;
  selectionEnd = 0;
  classList = { toggle: () => {} };

  setAttribute(key: string, value: string) { this.attributes.set(key, value); }
  setSelectionRange(start: number, end: number) {
    this.selectionStart = start;
    this.selectionEnd = end;
  }
  append(...children: Array<TestElement | string>) {
    for (const child of children) {
      const node = typeof child === 'string' ? Object.assign(new TestElement(), { textContent: child }) : child;
      node.parent = this;
      this.children.push(node);
    }
  }
  replaceChildren(...children: Array<TestElement | string>) {
    this.children = [];
    this.append(...children);
  }
  before(sibling: TestElement) {
    const siblings = this.parent!.children;
    sibling.parent = this.parent;
    siblings.splice(siblings.indexOf(this), 0, sibling);
  }
  remove() {
    const siblings = this.parent!.children;
    siblings.splice(siblings.indexOf(this), 1);
  }
  click() { this.dispatchEvent(new Event('click')); }
  contains() { return false; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  *descendants(): Generator<TestElement> {
    for (const child of this.children) {
      yield child;
      yield* child.descendants();
    }
  }
}

const mortgageSchema = schemaOf(mortgageTool);

function singleScenarioExample(): Values {
  const [scenario] = mortgageTool.example().scenarios as Values[];
  return { scenarios: [scenario] };
}

function mountMortgage(example = singleScenarioExample, storage = new Map<string, string>()) {
  vi.useFakeTimers();
  const container = new TestElement();
  const body = new TestElement();
  body.append(container);
  const find = (test: (element: TestElement) => boolean) => [...container.descendants()].find(test);
  const byId = (id: string) => find((element) => element.attributes.get('id') === id);
  vi.stubGlobal('document', {
    body,
    activeElement: null,
    documentElement: new TestElement(),
    createElement: () => new TestElement(),
    createElementNS: () => new TestElement(),
    createTextNode: (text: string) => Object.assign(new TestElement(), { textContent: text }),
    getElementById: byId,
    addEventListener: () => {},
  });
  vi.stubGlobal('window', { addEventListener: () => {}, matchMedia: () => ({ matches: false }) });
  vi.stubGlobal('ResizeObserver', class { observe() {} });
  vi.stubGlobal('InputEvent', Event);
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  mountTool({ ...mortgageTool, example }, container as unknown as HTMLElement);
  return {
    click: (text: string) => find((element) => element.attributes.get('type') === 'button'
      && [...element.descendants()].some((child) => child.textContent === text))!.click(),
    hasText: (text: string) => Boolean(find((element) => element.textContent.includes(text))),
    read: (field: string, scenario = 0) => byId(`f-scenarios-${scenario}-${field}`)!.value,
    edit: (field: string, value: string, scenario = 0) => {
      const input = byId(`f-scenarios-${scenario}-${field}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    },
    remember: () => {
      const checkbox = byId('remember-toggle')!;
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event('change'));
      return checkbox;
    },
    reload: () => mountMortgage(example, storage),
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('房貸利率與本機儲存', () => {
  it.each([
    { count: 2, removed: 1, expectedSegments: [{ startMonth: '1', annualRate: '2.4' }] },
    { count: 3, removed: 1, expectedSegments: [{ startMonth: '1', annualRate: '2.4' }, { startMonth: '61', annualRate: '3' }] },
    { count: 3, removed: 2, expectedSegments: [{ startMonth: '1', annualRate: '2.0' }, { startMonth: '61', annualRate: '3' }] },
  ])('$count 段利率刪除第 $removed 段後仍可試算、匯入及自動儲存後重載', async ({ count, removed, expectedSegments }) => {
    const ui = mountMortgage(() => {
      const root = mortgageTool.example();
      const [, scenario] = root.scenarios as Values[];
      if (count === 3) (scenario.segments as Values[]).push({ startMonth: '61', annualRate: '3' });
      return root;
    });
    ui.click('方案 2（範例：寬限期）');
    ui.remember();
    const download = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:export');
    ui.click(`刪除利率段 ${removed}`);
    ui.click('匯出設定檔（JSON）');
    const [blob] = download.mock.calls[0];
    if (!(blob instanceof Blob)) throw new Error('匯出的設定檔應為 Blob');
    const text = await blob.text();
    const imported = parseImport(text, 'mortgage', mortgageSchema);
    expect(imported.ok, imported.ok ? undefined : imported.error).toBe(true);
    if (!imported.ok) throw new Error(imported.error);
    const [, scenario] = imported.value.scenarios as Values[];
    expect(mortgageTool.evaluate(scenario, imported.value).errors).toEqual({});
    const expected = { fixedRate: expectedSegments[0].annualRate, segments: expectedSegments };
    expect(scenario).toMatchObject(expected);
    const saved = loadTool('mortgage', mortgageSchema);
    expect((saved?.scenarios as Values[])?.[1]).toMatchObject(expected);
    const reloaded = ui.reload();
    reloaded.click('方案 2（範例：寬限期）');
    expect(reloaded.read('segments-0-startMonth', 1)).toBe('1');
    expect(reloaded.read('fixedRate', 1)).toBe(expected.fixedRate);
  });

  it('自動儲存新增方案的未填欄位，重載後仍可繼續編輯', () => {
    const ui = mountMortgage();
    ui.remember();
    ui.click('＋ 複製目前方案');
    ui.edit('price', '', 1);
    vi.advanceTimersByTime(250);
    const saved = loadTool('mortgage', mortgageSchema);
    expect(saved?.scenarios).toMatchObject([{ price: '12,000,000' }, { name: '方案 2', price: '' }]);
    const reloaded = ui.reload();
    reloaded.click('方案 2');
    expect(reloaded.read('price', 1)).toBe('');
  });

  it('手動儲存未填完的方案之後可載入草稿', () => {
    const ui = mountMortgage();
    ui.edit('price', '');
    ui.click('儲存目前方案');
    expect(loadTool('mortgage:snapshot', mortgageSchema)?.scenarios).toMatchObject([{ price: '' }]);
    ui.edit('price', '10000000');
    ui.click('載入已儲存方案');
    expect(ui.read('price')).toBe('');
  });

  it('自動儲存保留上次有效設定，修正後才更新', () => {
    const ui = mountMortgage();
    const checkbox = ui.remember();
    const key = 'larry-lab:v1:tool:mortgage';
    const previous = localStorage.getItem(key);
    const saved = loadTool('mortgage', mortgageSchema);
    expect(saved?.scenarios).toMatchObject([{ fixedRate: '2.2' }]);
    ui.edit('fixedRate', '101');
    vi.advanceTimersByTime(250);
    expect(localStorage.getItem(key)).toBe(previous);
    expect(loadTool('mortgage', mortgageSchema)).toEqual(saved);
    expect(checkbox.checked).toBe(true);
    ui.edit('fixedRate', '3.5');
    vi.advanceTimersByTime(250);
    expect(loadTool('mortgage', mortgageSchema)?.scenarios).toMatchObject([{ fixedRate: '3.5' }]);
  });

  it('勾選記住時驗證防抖重算前的最新輸入，修正後自動儲存', () => {
    const ui = mountMortgage();
    ui.edit('fixedRate', '101');
    const checkbox = ui.remember();
    expect(localStorage.getItem('larry-lab:v1:tool:mortgage')).toBeNull();
    expect(checkbox.checked).toBe(true);
    ui.edit('fixedRate', '3.5');
    vi.advanceTimersByTime(250);
    expect(loadTool('mortgage', mortgageSchema)?.scenarios).toMatchObject([{ fixedRate: '3.5' }]);
  });

  it('手動儲存拒絕尚未重算的無效利率，保留上一份房貸方案', () => {
    const ui = mountMortgage();
    ui.click('儲存目前方案');
    const saved = loadTool('mortgage:snapshot', mortgageSchema);
    expect(saved?.scenarios).toMatchObject([{ fixedRate: '2.2' }]);
    ui.edit('fixedRate', '101');
    ui.click('儲存目前方案');
    expect(loadTool('mortgage:snapshot', mortgageSchema)).toEqual(saved);
  });
});

describe('v1.0.4 房貸資料相容性', () => {
  const scenario: Values = {
    name: '舊版方案',
    inputMode: 'principal',
    principal: '120,000',
    termMonths: '120',
    method: 'annuity',
    fixedRate: '0',
    segments: [{ startMonth: '37', annualRate: '0' }],
  };
  const envelope = (toolId: string, overrides: Values = {}) => JSON.stringify({
    schemaVersion: 1, toolId, inputs: { scenarios: [{ ...scenario, ...overrides }] },
  });
  const key = (toolId: string) => `larry-lab:v1:tool:${toolId}`;

  it.each([
    { fixedRate: '101', annualRate: '101' },
    { fixedRate: '2.2', annualRate: '3' },
  ])('舊快照固定利率 $fixedRate、首段利率 $annualRate 時仍可載入', ({ fixedRate, annualRate }) => {
    const toolId = 'mortgage:snapshot';
    const segments = [{ startMonth: '1', annualRate }];
    const text = envelope(toolId, { fixedRate, segments });
    const ui = mountMortgage(singleScenarioExample, new Map([[key(toolId), text]]));
    expect(loadTool(toolId, mortgageSchema)?.scenarios).toMatchObject([{ fixedRate, segments }]);
    ui.click('載入已儲存方案');
    expect(ui.read('segments-0-annualRate')).toBe(annualRate);
  });

  it.each(['mortgage', 'mortgage:snapshot'])('舊本機設定 %s 的單段利率從第 1 個月試算', (toolId) => {
    const ui = mountMortgage(singleScenarioExample, new Map([[key(toolId), envelope(toolId)]]));
    if (toolId === 'mortgage:snapshot') ui.click('載入已儲存方案');
    expect(ui.read('segments-0-startMonth')).toBe('1');
    expect(ui.hasText('NT$1,000')).toBe(true);
  });

  it('匯入舊 JSON 後，單段利率從第 1 個月試算', () => {
    const imported = parseImport(envelope('mortgage'), 'mortgage', mortgageSchema);
    if (!imported.ok) throw new Error(imported.error);
    const [importedScenario] = imported.value.scenarios as Values[];
    const result = mortgageTool.evaluate(importedScenario, imported.value);
    expect(importedScenario.segments).toEqual([{ startMonth: '1', annualRate: '0' }]);
    expect(result.errors).toEqual({});
    expect(result.cards.find((card) => card.compareKey === 'firstPayment')?.value).toBe('NT$1,000');
  });

  it('保留房貸多段利率及其他工具的起始月份', () => {
    const segments = [{ startMonth: '2', annualRate: '0' }, { startMonth: '37', annualRate: '1' }];
    const cases = [
      { toolId: 'mortgage', segments },
      { toolId: 'mortgage:snapshot', segments },
      { toolId: 'other', segments: scenario.segments },
    ];
    const storage = new Map(cases.map(({ toolId, segments }) => [key(toolId), envelope(toolId, { segments })]));
    mountMortgage(singleScenarioExample, storage);
    for (const { toolId, segments } of cases) {
      expect(loadTool(toolId, mortgageSchema)?.scenarios).toMatchObject([{ segments }]);
      if (toolId !== 'mortgage:snapshot') {
        const result = parseImport(storage.get(key(toolId))!, toolId, mortgageSchema);
        expect(result).toMatchObject({ ok: true, value: { scenarios: [{ segments }] } });
      }
    }
  });

  it('手動儲存經利率格式同步的快照之後可載入', () => {
    const ui = mountMortgage(() => ({ scenarios: [{
      ...scenario, fixedRate: '0.0', segments: [{ startMonth: '1', annualRate: '0' }],
    }] }));
    ui.click('儲存目前方案');
    expect(loadTool('mortgage:snapshot', mortgageSchema)?.scenarios).toMatchObject([{ fixedRate: '0' }]);
    ui.edit('fixedRate', '3');
    ui.click('載入已儲存方案');
    expect(ui.read('fixedRate')).toBe('0');
    expect(ui.hasText('NT$1,000')).toBe(true);
  });

  it('表單輸入單段起始月份 2 時仍顯示錯誤', () => {
    const ui = mountMortgage();
    ui.edit('segments-0-startMonth', '2');
    vi.advanceTimersByTime(250);
    expect(ui.read('segments-0-startMonth')).toBe('2');
    expect(ui.hasText('第一段利率必須從第 1 個月開始')).toBe(true);
  });
});

describe('試算與摘要', () => {
  it('80 萬元、60 期且零利率零費用時可試算，IRR 精確為零', () => {
    const result = calculatePersonalLoan({ principal: 800_000, termMonths: 60, annualRate: 0, fee: 0, feeMode: 'deducted' });
    expect(result.status).toBe('valid');
    expect(result.monthlyPayment).toBeCloseTo(800_000 / 60, 8);
    expect(result.monthlyIrr).toBe(0);
    expect(result.effectiveAnnualCost).toBe(0);
  });

  it.each([59, 60])('IRR 的零點容許 %i 筆還款加總造成的浮點誤差', (term) => {
    const principal = 1_000_000_000;
    expect(solveMonthlyIrr(principal, Array<number>(term).fill(principal / term))).toBe(0);
  });

  it.each(['2', '', '1.5'])('房貸單段起始月份「%s」須受既有規則驗證', (startMonth) => {
    const root = mortgageTool.example();
    const [scenario] = root.scenarios as Values[];
    scenario.segments = [{ startMonth, annualRate: '2.2' }];
    const result = mortgageTool.evaluate(scenario, root);
    expect(result.errors).toHaveProperty(['segments.0.startMonth']);
    expect(result.cards).toEqual([]);
  });

  it('長期配置摘要與試算都接受帶百分比符號的權重', () => {
    const root = portfolioTool.example();
    root.mode = 'accumulation';
    const [scenario] = root.scenarios as Values[];
    (scenario.accAssets as Values[])[0].weight = '70%';
    expect(portfolioTool.evaluate(scenario, root).errors).toEqual({});
    const list = portfolioTool.scenarioFields.filter(isListSpec).find((spec) => spec.key === 'accAssets')!;
    expect(list.summary!(scenario)).toBe('配置權重合計 100%（已達 100%）');
  });

  it('資產與負債摘要不將格式無效的金額計入總額', () => {
    const root = portfolioTool.example();
    const [scenario] = root.scenarios as Values[];
    (scenario.assets as Values[])[0].value = '1,00';
    (scenario.loans as Values[])[0].principal = '2,00';
    expect(portfolioTool.evaluate(scenario, root).errors).toHaveProperty(['assets.0.value']);
    expect(portfolioTool.evaluate(scenario, root).errors).toHaveProperty(['loans.0.principal']);
    expect(portfolioTool.scenarioBadge!(scenario, root)).toBe('總資產待修正');
    expect(portfolioTool.advancedSummary!(scenario, root)).toBe('負債金額待修正');
  });

  it('房貸摘要依試算解析含千分位的月份，並辨別格式無效的金額', () => {
    const root = mortgageTool.example();
    const [scenario] = root.scenarios as Values[];
    Object.assign(scenario, { termMonths: '0,060', graceMonths: '0,012', fee: '1,00', otherMonthlyDebt: '2,00' });
    const result = mortgageTool.evaluate(scenario, root);
    expect(result.errors).toHaveProperty('fee');
    expect(result.errors).toHaveProperty('otherMonthlyDebt');
    expect(mortgageTool.advancedSummary!(scenario, root)).toBe('本息均攤 ｜ 寬限期 12 個月');
    expect(mortgageTool.compareInputs!(scenario, result)).toEqual(expect.arrayContaining([
      { label: '貸款期數／年限', value: '60 個月（約 5 年）' },
      { label: '寬限期', value: '12 個月' },
      { label: '一次性費用', value: '待修正' },
      { label: '其他月債務', value: '待修正' },
    ]));
  });
});
