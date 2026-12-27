import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 模擬 Cloudflare Pages _headers 的合併語意：
 * - 規則依檔案順序套用；同時命中多條規則時，header 會疊加（同名 header 出現多次）。
 * - `! Header-Name` 會移除「先前規則已加上」的該 header。
 * 參考：https://developers.cloudflare.com/pages/configuration/headers/
 */
type HeaderMap = Map<string, string[]>;

interface Rule {
  pattern: string;
  ops: ({ detach: true; name: string } | { detach: false; name: string; value: string })[];
}

function parseHeaders(text: string): Rule[] {
  const rules: Rule[] = [];
  let current: Rule | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (!/^\s/.test(raw)) {
      current = { pattern: line, ops: [] };
      rules.push(current);
      continue;
    }
    if (!current) continue;
    if (line.startsWith('! ')) {
      current.ops.push({ detach: true, name: line.slice(2).trim().toLowerCase() });
      continue;
    }
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    current.ops.push({ detach: false, name: line.slice(0, idx).trim().toLowerCase(), value: line.slice(idx + 1).trim() });
  }
  return rules;
}

function matches(pattern: string, pathname: string): boolean {
  if (pattern === '/*') return true;
  if (pattern.endsWith('/*')) return pathname.startsWith(pattern.slice(0, -1));
  if (pattern.includes('*')) {
    const re = new RegExp('^' + pattern.split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    return re.test(pathname);
  }
  return pattern === pathname;
}

function resolveHeaders(pathname: string): HeaderMap {
  const rules = parseHeaders(readFileSync(join(process.cwd(), 'public/_headers'), 'utf8'));
  const out: HeaderMap = new Map();
  for (const rule of rules) {
    if (!matches(rule.pattern, pathname)) continue;
    for (const op of rule.ops) {
      if (op.detach) {
        out.delete(op.name);
      } else {
        out.set(op.name, [...(out.get(op.name) ?? []), op.value]);
      }
    }
  }
  return out;
}

function directives(csp: string): Record<string, string[]> {
  return Object.fromEntries(
    csp
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => {
        const [name, ...sources] = d.split(/\s+/);
        return [name, sources];
      }),
  );
}

const TURNSTILE = 'https://challenges.cloudflare.com';

describe('public/_headers：Cloudflare Pages CSP 合併', () => {
  it('模擬器能重現 /* 的基本安全標頭', () => {
    const h = resolveHeaders('/');
    expect(h.get('x-content-type-options')).toEqual(['nosniff']);
    expect(h.get('x-frame-options')).toEqual(['DENY']);
  });

  it('/ 只有一條 CSP，且不開放 challenges.cloudflare.com', () => {
    const csp = resolveHeaders('/').get('content-security-policy') ?? [];
    expect(csp).toHaveLength(1);
    expect(csp[0]).not.toContain(TURNSTILE);
  });

  for (const path of ['/crypto-cards', '/crypto-cards/', '/crypto-cards/index.html']) {
    it(`${path} 只回傳一條 CSP（已用 ! Content-Security-Policy 解除 /* 繼承）`, () => {
      const csp = resolveHeaders(path).get('content-security-policy') ?? [];
      expect(csp, `${path} CSP 數量`).toHaveLength(1);
    });

    it(`${path} 的單條 CSP 允許 Turnstile（script-src / frame-src / connect-src）並保留原有來源`, () => {
      const csp = resolveHeaders(path).get('content-security-policy') ?? [];
      expect(csp).toHaveLength(1);
      const d = directives(csp[0]);
      expect(d['script-src']).toContain(TURNSTILE);
      expect(d['frame-src']).toContain(TURNSTILE);
      expect(d['connect-src']).toContain(TURNSTILE);
      expect(d['default-src']).toEqual(["'self'"]);
      expect(d['script-src']).toContain("'self'");
      expect(d['script-src']).toContain('https://static.cloudflareinsights.com/beacon.min.js');
      expect(d['connect-src']).toContain("'self'");
      expect(d['connect-src']).toContain('https://cloudflareinsights.com/cdn-cgi/rum');
      expect(d['style-src']).toEqual(["'self'", "'unsafe-inline'"]);
      expect(d['img-src']).toEqual(["'self'", 'data:']);
      expect(d['font-src']).toEqual(["'self'"]);
      expect(d['frame-ancestors']).toEqual(["'none'"]);
    });

    it(`${path} 其他安全標頭不重複`, () => {
      const h = resolveHeaders(path);
      for (const name of ['x-content-type-options', 'x-frame-options', 'referrer-policy']) {
        expect(h.get(name), `${path} ${name}`).toHaveLength(1);
      }
    });
  }
});

describe('AI 健檢 CSP 僅放行兩個試算頁', () => {
  for (const path of ['/tools/mortgage', '/tools/mortgage/', '/tools/mortgage/index.html',
    '/tools/stock-pledge', '/tools/stock-pledge/', '/tools/stock-pledge/index.html']) {
    it(path, () => {
      const csp = resolveHeaders(path).get('content-security-policy') ?? [];
      expect(csp).toHaveLength(1);
      const d = directives(csp[0]);
      expect(d['script-src']).toContain(TURNSTILE);
      expect(d['frame-src']).toEqual([TURNSTILE]);
      expect(d['connect-src']).toContain('https://ai.larrykang.com');
      expect(d['frame-ancestors']).toEqual(["'none'"]);
    });
  }
  for (const path of ['/', '/privacy/', '/tools/retirement/', '/tools/personal-loan/', '/crypto-cards/']) {
    it(path + ' does not allow gateway', () => {
      expect(resolveHeaders(path).get('content-security-policy')?.join(' ')).not.toContain('https://ai.larrykang.com');
    });
  }
});
