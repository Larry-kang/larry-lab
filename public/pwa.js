if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // The website and calculators still work without the install helper.
    });
  }, { once: true });
}
