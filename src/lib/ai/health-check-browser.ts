import { requestHealthCheck } from './health-check';
import type { HealthCheckRequest } from './metrics';

interface Turnstile {
  render(container: HTMLElement, options: {
    sitekey: string; action: string; size: 'flexible' | 'compact'; callback: (token: string) => void;
    'error-callback': () => void; 'expired-callback': () => void; 'timeout-callback': () => void;
  }): string;
  remove(widgetId: string): void;
}
const turnstile = () => (window as Window & { turnstile?: Turnstile }).turnstile;
let loading: Promise<Turnstile> | undefined;

function loadTurnstile(): Promise<Turnstile> {
  const existing = turnstile();
  if (existing) return Promise.resolve(existing);
  if (loading) return loading;
  loading = new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      clearTimeout(timeout);
      script.remove();
      reject(new Error('verification unavailable'));
    };
    const timeout = setTimeout(fail, 15_000);
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.addEventListener('load', () => {
      const api = turnstile();
      if (!api) { fail(); return; }
      clearTimeout(timeout);
      resolve(api);
    }, { once: true });
    script.addEventListener('error', fail, { once: true });
    document.head.append(script);
  }).catch((error: unknown) => { loading = undefined; throw error; });
  return loading;
}

export async function runHealthCheck(
  request: HealthCheckRequest, siteKey: string, widget: HTMLElement, status: HTMLElement,
  points: HTMLElement, signal: AbortSignal,
): Promise<void> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort, { once: true });
  if (signal.aborted) abort();
  const timeout = setTimeout(abort, 90_000);
  let api: Turnstile | undefined;
  let widgetId: string | undefined;
  try {
    if (signal.aborted) return;
    status.textContent = '正在進行安全驗證…';
    api = await loadTurnstile();
    if (controller.signal.aborted) throw new Error('aborted');
    const token = await new Promise<string>((resolve, reject) => {
      const fail = () => reject(new Error('verification failed'));
      controller.signal.addEventListener('abort', fail, { once: true });
      widgetId = api!.render(widget, {
        sitekey: siteKey, action: 'lab', size: widget.clientWidth < 300 ? 'compact' : 'flexible', callback: resolve,
        'error-callback': fail, 'expired-callback': fail, 'timeout-callback': fail,
      });
    });
    if (controller.signal.aborted) throw new Error('aborted');
    status.textContent = '正在產生風險提醒…';
    const result = await requestHealthCheck(request, token, fetch, controller.signal);
    if (signal.aborted) return;
    if (!result.ok) { status.textContent = result.message; return; }
    const cards = result.points.map((text, index) => {
      const item = document.createElement('div');
      item.className = 'notice notice-info';
      item.dataset.aiPoint = String(index + 1);
      item.textContent = text;
      return item;
    });
    const disclaimer = document.createElement('p');
    disclaimer.className = 'hint';
    disclaimer.textContent = result.disclaimer;
    points.replaceChildren(...cards, disclaimer);
    status.textContent = 'AI 風險健檢完成。請以本機試算公式及實際契約為準。';
  } catch {
    if (!signal.aborted) status.textContent = '安全驗證或 AI 健檢暫時無法完成，請稍後重試；本機試算不受影響。';
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
    if (widgetId !== undefined && api) { try { api.remove(widgetId); } catch { /* Widget may already be detached. */ } }
  }
}
