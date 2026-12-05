(() => {
  'use strict';
  const key = 'larry-lab-theme';
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const normalize = (value) => value === 'light' || value === 'dark' ? value : 'system';
  const read = () => {
    try { return normalize(localStorage.getItem(key)); } catch { return 'system'; }
  };

  let preference = read();
  let control;
  const apply = () => {
    if (preference === 'system') delete root.dataset.theme;
    else root.dataset.theme = preference;
    if (control) {
      control.value = preference;
      control.options[0].textContent = `跟隨系統（${system.matches ? '深色' : '淺色'}）`;
    }
  };
  const set = (value) => {
    preference = normalize(value);
    try {
      if (preference === 'system') localStorage.removeItem(key);
      else localStorage.setItem(key, preference);
    } catch { /* 僅在目前分頁套用，重整後跟隨系統。 */ }
    apply();
  };

  // 同源、同步執行，第一幀繪製前讀取手動選擇，不需要放寬 CSP。
  apply();
  system.addEventListener('change', apply);
  window.addEventListener('storage', (event) => {
    if (event.key !== key && event.key !== null) return;
    preference = read();
    apply();
  });
  window.addEventListener('larry-theme-reset', () => set('system'));
  document.addEventListener('DOMContentLoaded', () => {
    control = document.getElementById('site-theme');
    if (!control) return;
    control.addEventListener('change', () => set(control.value));
    apply();
    control.closest('.theme-control').hidden = false;
  });
})();
