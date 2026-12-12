const offlinePage = `<!doctype html>
<html lang="zh-Hant-TW">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>目前沒有網路連線｜Larry Lab</title>
</head>
<body>
  <main>
    <h1>目前沒有網路連線</h1>
    <p>Larry Lab 需要連線才能載入網頁。不會離線保存試算頁或輸入資料。</p>
    <p><a href="">重新載入</a></p>
  </main>
</body>
</html>`;

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.mode !== 'navigate'
      || new URL(request.url).origin !== self.location.origin) return;

  // Always use the network. Never put tool pages or user inputs in Cache Storage.
  event.respondWith(fetch(request, { cache: 'no-store' }).catch(() => new Response(offlinePage, {
    status: 503,
    statusText: 'Service Unavailable',
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    },
  })));
});
