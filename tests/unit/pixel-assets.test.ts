import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const pixelCssPath = 'src/styles/pixel.css';
const css = () => read(pixelCssPath);

describe('像素 B「方格筆記本」資產', () => {
  it('字型與授權檔存在於 public/fonts', () => {
    for (const file of ['mrw-pixel-heading.woff2', 'roboto-latin-400-normal.woff2', 'roboto-latin-700-normal.woff2', 'OFL.txt', 'Roboto-LICENSE.txt']) {
      expect(existsSync(join(root, 'public/fonts', file)), file).toBe(true);
    }
    expect(read('public/fonts/OFL.txt')).toMatch(/SIL OPEN FONT LICENSE Version 1\.1/);
  });

  it('pixel.css 的 @font-face 皆指向同源 /fonts/ 且檔案存在，不含 /draft/ 路徑', () => {
    const text = css();
    expect(text).not.toMatch(/\/draft\//);
    const urls = [...text.matchAll(/url\("([^"]+\.woff2)"\)/g)].map((m) => m[1]);
    expect(urls.length).toBe(3);
    for (const url of urls) {
      expect(url.startsWith('/fonts/'), url).toBe(true);
      expect(existsSync(join(root, 'public', url)), url).toBe(true);
    }
  });

  it('CSP 仍只允許同源字型（font-src \'self\'）', () => {
    expect(read('public/_headers')).toMatch(/font-src 'self';/);
  });

  it('像素標題字型只套用在標題與站名，不出現在 body／表單／數字選擇器', () => {
    const text = css();
    const uses = [...text.matchAll(/font-family:\s*var\(--pixel-font\)/g)];
    expect(uses.length).toBe(1);
    const block = text.slice(0, text.indexOf('font-family:var(--pixel-font)'));
    const selector = block.slice(block.lastIndexOf('}') + 1);
    expect(selector).toMatch(/h1/);
    expect(selector).not.toMatch(/\b(body|input|select|td|th|button|\.btn|\.card-value)\b/);
  });

  it('#FFE066 螢光黃只定義為 --marker，且只在答案數值使用一次', () => {
    const text = css();
    const hexUses = text.match(/#ffe066/gi) ?? [];
    expect(hexUses.length).toBeGreaterThanOrEqual(1);
    for (const line of text.split('\n').filter((l) => /#ffe066/i.test(l))) expect(line).toMatch(/--marker\s*:/);
    expect((text.match(/var\(--marker\)/g) ?? []).length).toBe(1);
    expect(text).toMatch(/\.card-featured:first-child\s+\.card-value[^{]*\{[^}]*var\(--marker\)/);
  });

  it('保留 Lab 原背景色（handbook-theme.spec.ts 不需修改）', () => {
    const global = read('src/styles/global.css');
    expect(global).toMatch(/light-dark\(#f4f7f3,\s*#101c1b\)/);
    expect(css()).not.toMatch(/--bg\s*:/);
  });

  it('sticky header 的實際高度由 site.ts 量測成 --header-real-h（ResizeObserver），a11y.css 使用它（見 skins.test.ts）', () => {
    const site = read('src/scripts/site.ts');
    expect(site).toMatch(/--header-real-h/);
    expect(site).toMatch(/ResizeObserver/);
  });
});
