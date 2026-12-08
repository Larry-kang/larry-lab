import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultSkinId, skinStorageKey, skins } from '../../src/config/skins';
import { buildSkinScript } from '../../src/lib/skin-script';

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

describe('skin 註冊表', () => {
  it('id 唯一、第一筆是預設「經典」、第二筆是「像素」，key 為 lab-theme', () => {
    expect(new Set(skins.map((s) => s.id)).size).toBe(skins.length);
    expect(skins.map((s) => [s.id, s.label])).toEqual([['classic', '經典'], ['pixel', '像素']]);
    expect(defaultSkinId).toBe('classic');
    expect(skinStorageKey).toBe('lab-theme');
  });

  it('經典不載入任何字型；像素只列出像素標題字型與 Roboto 400，且都在 public/fonts', () => {
    expect(skins.find((s) => s.id === 'classic')!.fonts).toEqual([]);
    expect(skins.find((s) => s.id === 'pixel')!.fonts).toEqual(['/fonts/mrw-pixel-heading.woff2', '/fonts/roboto-latin-400-normal.woff2']);
    for (const font of skins.flatMap((s) => s.fonts)) expect(() => readFileSync(join(process.cwd(), 'public', font))).not.toThrow();
  });

  it('非預設風格都有對應的 CSS 區塊（html[data-skin="<id>"] 範圍），新增風格＝一個色票區塊＋一筆註冊', () => {
    for (const skin of skins.filter((s) => s.id !== defaultSkinId)) {
      const css = read(`src/styles/${skin.id}.css`);
      expect(css, skin.id).toContain(`html[data-skin="${skin.id}"]`);
    }
  });
});

/** 以最小假 DOM 執行 buildSkinScript 產生的腳本。 */
function run(opts: { stored?: string | null; storageThrows?: boolean } = {}) {
  const attrs: Record<string, string> = {};
  const appended: Array<Record<string, string>> = [];
  const store = new Map<string, string>();
  if (opts.stored != null) store.set('lab-theme', opts.stored);
  const listeners: Record<string, Array<(e?: unknown) => void>> = {};
  const on = (target: Record<string, Array<(e?: unknown) => void>>) => (type: string, fn: (e?: unknown) => void) => { (target[type] ??= []).push(fn); };
  const winListeners: Record<string, Array<(e?: unknown) => void>> = {};
  const localStorage = {
    getItem: (k: string) => { if (opts.storageThrows) throw new Error('blocked'); return store.get(k) ?? null; },
    setItem: (k: string, v: string) => { if (opts.storageThrows) throw new Error('blocked'); store.set(k, v); },
    removeItem: (k: string) => { if (opts.storageThrows) throw new Error('blocked'); store.delete(k); },
  };
  const document = {
    documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v; }, getAttribute: (k: string) => attrs[k] ?? null },
    head: { appendChild: (el: Record<string, string>) => { appended.push(el.attrs as unknown as Record<string, string>); } },
    createElement: () => { const attrsOfEl: Record<string, string> = {}; return { attrs: attrsOfEl, setAttribute: (k: string, v: string) => { attrsOfEl[k] = v; } }; },
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: on(listeners),
  };
  const window: Record<string, unknown> = { addEventListener: on(winListeners) };
  new Function('window', 'document', 'localStorage', buildSkinScript(skins, defaultSkinId, skinStorageKey))(window, document, localStorage);
  return { attrs, appended, store, window, winListeners, labSkin: window.labSkin as { get(): string; set(id: string): boolean } };
}

describe('buildSkinScript（head 同步腳本）', () => {
  it('沒有儲存值：套用 classic，不預載任何字型', () => {
    const r = run();
    expect(r.attrs['data-skin']).toBe('classic');
    expect(r.appended).toEqual([]);
  });

  it('儲存為 pixel：套用 pixel，並為每個字型各加一個 preload（同源、font/woff2、crossorigin）', () => {
    const r = run({ stored: 'pixel' });
    expect(r.attrs['data-skin']).toBe('pixel');
    expect(r.appended.map((a) => a.href)).toEqual(['/fonts/mrw-pixel-heading.woff2', '/fonts/roboto-latin-400-normal.woff2']);
    for (const a of r.appended) expect(a).toMatchObject({ rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '' });
  });

  it('儲存值無效或 localStorage 丟例外：退回 classic', () => {
    expect(run({ stored: 'neon' }).attrs['data-skin']).toBe('classic');
    expect(run({ storageThrows: true }).attrs['data-skin']).toBe('classic');
  });

  it('window.labSkin.set：只接受已註冊的 id，寫入 lab-theme、套用並預載；重複呼叫不重複預載', () => {
    const r = run();
    expect(r.labSkin.get()).toBe('classic');
    expect(r.labSkin.set('nope')).toBe(false);
    expect(r.attrs['data-skin']).toBe('classic');
    expect(r.labSkin.set('pixel')).toBe(true);
    expect(r.attrs['data-skin']).toBe('pixel');
    expect(r.store.get('lab-theme')).toBe('pixel');
    expect(r.appended).toHaveLength(2);
    r.labSkin.set('classic');
    r.labSkin.set('pixel');
    expect(r.appended).toHaveLength(2);
  });

  it('儲存被阻擋時 set 仍套用到目前分頁，不丟例外', () => {
    const r = run({ storageThrows: true });
    expect(() => r.labSkin.set('pixel')).not.toThrow();
    expect(r.attrs['data-skin']).toBe('pixel');
  });

  it('larry-theme-reset 事件把風格還原為 classic 並清掉儲存值', () => {
    const r = run({ stored: 'pixel' });
    for (const fn of r.winListeners['larry-theme-reset'] ?? []) fn();
    expect(r.attrs['data-skin']).toBe('classic');
    expect(r.store.has('lab-theme')).toBe(false);
  });
});

describe('樣式範圍與載入順序', () => {
  /** 取出 CSS 中所有一般規則的選擇器（略過 @font-face，展開 @media／@supports）。 */
  function selectors(css: string): string[] {
    const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const out: string[] = [];
    const walk = (chunk: string) => {
      let i = 0;
      while (i < chunk.length) {
        const open = chunk.indexOf('{', i);
        if (open < 0) break;
        const head = chunk.slice(i, open).trim();
        let depth = 1; let j = open + 1;
        while (j < chunk.length && depth) { if (chunk[j] === '{') depth++; else if (chunk[j] === '}') depth--; j++; }
        const body = chunk.slice(open + 1, j - 1);
        if (head.startsWith('@media') || head.startsWith('@supports')) walk(body);
        else if (!head.startsWith('@')) {
          let depthParen = 0; let cur = '';
          for (const ch of head) { if (ch === '(') depthParen++; if (ch === ')') depthParen--; if (ch === ',' && !depthParen) { out.push(cur.trim()); cur = ''; } else cur += ch; }
          out.push(cur.trim());
        }
        i = j;
      }
    };
    walk(text);
    return out.filter(Boolean);
  }

  it('pixel.css 的每一條規則都限定在 html[data-skin="pixel"]（沒有 data-skin 或 no-JS 時完全不生效）', () => {
    const bad = selectors(read('src/styles/pixel.css')).filter((s) => !/^(:where\(html\[data-skin="pixel"\]\)|html\[data-skin="pixel"\])/.test(s));
    expect(bad).toEqual([]);
  });

  it('a11y.css 與 skin-switch.css 的規則都沒有限定風格（兩種風格共用），且都不碰 --bg', () => {
    for (const file of ['src/styles/a11y.css', 'src/styles/skin-switch.css']) {
      const css = read(file);
      expect(selectors(css).filter((s) => s.includes('data-skin')), file).toEqual([]);
      expect(css).not.toMatch(/--bg\s*:/);
    }
  });

  it('a11y.css 含 44px 觸控目標、--header-real-h 的 scroll-padding／scroll-margin、focus-visible 與 tool-card hover 焦點環', () => {
    const css = read('src/styles/a11y.css');
    expect(css).toMatch(/scroll-padding-top:\s*calc\(var\(--header-real-h,\s*var\(--header-h\)\)\s*\+\s*16px\)/);
    expect(css).toMatch(/scroll-margin-top:\s*calc\(var\(--header-real-h,\s*var\(--header-h\)\)\s*\+\s*16px\)/);
    expect(css).toMatch(/\.nav-list a\s*\{[^}]*min-width:\s*44px/);
    expect(css).toMatch(/\.tab[^{]*\{[^}]*min-height:\s*44px/);
    expect(css).toMatch(/details > summary\s*\{[^}]*min-height:\s*44px/);
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*3px solid/);
    expect(css).toMatch(/\.tool-card:hover:focus-visible/);
  });

  it('a11y.css 的 #results-heading 也用 --header-real-h；skin-switch.css 的手機版把切換控制項放在第 1 列（標頭不增高）並在 ≤460px 隱藏品牌字樣', () => {
    expect(read('src/styles/a11y.css')).toMatch(/#results-heading\s*\{\s*scroll-margin-top:\s*calc\(var\(--header-real-h,\s*var\(--header-h\)\)\s*\+\s*16px\)/);
    const sw = read('src/styles/skin-switch.css');
    expect(sw).toMatch(/\.skin-switch\s*\{[^}]*grid-row:\s*1/);
    expect(sw).toMatch(/@media \(max-width: 460px\)[^{]*\{\s*\.brand span/);
    expect(sw).toMatch(/\.skin-switch\[hidden\]\s*\{\s*display:\s*none/);
  });

  it('BaseLayout：global → a11y → skin-switch → pixel 的匯入順序；同步載入 /skin.js；沒有靜態字型 preload；切換控制項由註冊表產生', () => {
    const layout = read('src/layouts/BaseLayout.astro');
    const order = ["'../styles/global.css'", "'../styles/a11y.css'", "'../styles/skin-switch.css'", "'../styles/pixel.css'"].map((s) => layout.indexOf(`import ${s}`));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(layout).toMatch(/<script is:inline src="\/skin\.js"><\/script>/);
    expect(layout).not.toMatch(/rel="preload"/);
    expect(layout).toMatch(/class="skin-switch"[^>]*role="group"[^>]*hidden|class="skin-switch"[^>]*hidden[^>]*role="group"/);
    expect(layout).toMatch(/skins\.map/);
    expect(layout).toMatch(/aria-pressed/);
    expect(layout).toMatch(/<span translate="no">Larry Lab<\/span>/);
    expect(layout).toMatch(/name="theme-color"[^>]*prefers-color-scheme: light/);
    expect(layout).toMatch(/name="theme-color"[^>]*prefers-color-scheme: dark/);
  });

  it('不碰既有的 light/dark 機制：theme.js 與 handbook-theme.spec.ts 原樣，且 data-skin 與 data-theme 是不同屬性', () => {
    expect(read('public/theme.js')).toContain("'larry-lab-theme'");
    expect(read('public/theme.js')).not.toContain('data-skin');
    expect(read('src/lib/skin-script.ts')).not.toMatch(/dataset\.theme|data-theme/);
  });
});
