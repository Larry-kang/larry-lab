import {
  handleCryptoCardsGet,
  handleCryptoCardsPost,
  type CryptoCardsApiEnv,
} from '../../src/lib/crypto-cards-api';

interface PagesFunctionContext {
  request: Request;
  env: CryptoCardsApiEnv;
  waitUntil(promise: Promise<unknown>): void;
}

interface CfCacheStorage {
  default: Cache;
}

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const cfCaches = (globalThis as unknown as { caches?: CfCacheStorage }).caches;
  const cacheKey = new Request(context.request.url, { method: 'GET' });

  if (cfCaches?.default) {
    const cached = await cfCaches.default.match(cacheKey);
    if (cached) return cached;
  }

  const response = await handleCryptoCardsGet({ env: context.env });

  if (cfCaches?.default && response.ok) {
    context.waitUntil(cfCaches.default.put(cacheKey, response.clone()));
  }

  return response;
}

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const response = await handleCryptoCardsPost({
    request: context.request,
    env: context.env,
  });

  // Invalidate GET cache after successful submission so subsequent loads see fresh data sooner.
  if (response.status === 201) {
    const cfCaches = (globalThis as unknown as { caches?: CfCacheStorage }).caches;
    if (cfCaches?.default) {
      const cacheKey = new Request(context.request.url, { method: 'GET' });
      context.waitUntil(cfCaches.default.delete(cacheKey));
    }
  }

  return response;
}
