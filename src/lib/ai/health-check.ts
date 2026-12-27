import { validRequest, type HealthCheckRequest } from './metrics';

const DISCLAIMER = '僅供壓力情境參考，非財務或投資建議';
export const HEALTH_CHECK_URL = 'https://ai.larrykang.com/v1/lab/health-check';
type Result = { ok: true; points: string[]; disclaimer: string; cached: boolean } | { ok: false; message: string };

const fallback = 'AI 健檢暫時無法使用，原本的本機試算結果不受影響。';
const errors: Record<number, string> = {
  429: 'AI 健檢使用額度暫時不足，請稍後再試。',
  503: 'AI 健檢服務目前未開放或暫停，原本的本機試算結果不受影響。',
  403: '安全驗證未通過，請重新點擊健檢。',
  400: '目前情境不符合 AI 健檢的數值範圍，請確認輸入。',
};

export async function requestHealthCheck(
  request: HealthCheckRequest, token: string, fetcher = fetch, signal?: AbortSignal,
): Promise<Result> {
  if (token.length < 1 || token.length > 4096) return { ok: false, message: errors[403]! };
  if (!validRequest(request)) return { ok: false, message: errors[400]! };
  try {
    const res = await fetcher(HEALTH_CHECK_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal,
      body: JSON.stringify({ tool: request.tool, metrics: request.metrics, turnstileToken: token }),
    });
    if (!res.ok) return { ok: false, message: errors[res.status] ?? fallback };
    const data = await res.json() as Record<string, unknown> | null;
    if (!data || !Array.isArray(data.points) || data.points.length !== 3 ||
      !data.points.every((point) => typeof point === 'string' && point.trim().length > 0 && point.length <= 2000) ||
      data.disclaimer !== DISCLAIMER ||
      typeof data.cached !== 'boolean') return { ok: false, message: fallback };
    return { ok: true, points: data.points, disclaimer: data.disclaimer, cached: data.cached };
  } catch {
    return { ok: false, message: fallback };
  }
}
