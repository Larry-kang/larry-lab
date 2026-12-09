import type { Skin } from '../config/skins';

/**
 * 產生 /skin.js 的內容（ES5，同步載入於 <head>，第一幀繪製前執行）。
 * CSP 不允許內嵌腳本，所以以同源外部檔提供；內容由註冊表在建置時產生，不可手寫第二份。
 */
export function buildSkinScript(skins: readonly Skin[], defaultId: string, storageKey: string): string {
  const registry = JSON.stringify(skins.map((s) => ({ id: s.id, fonts: s.fonts })));
  return `(function () {
  'use strict';
  var skins = ${registry};
  var defaultId = ${JSON.stringify(defaultId)};
  var key = ${JSON.stringify(storageKey)};
  var root = document.documentElement;
  var preloaded = {};
  function find(id) { for (var i = 0; i < skins.length; i++) if (skins[i].id === id) return skins[i]; return null; }
  function read() {
    try { var v = localStorage.getItem(key); if (find(v)) return v; } catch (e) { /* 儲存被阻擋：用預設 */ }
    return defaultId;
  }
  function preload(skin) {
    for (var i = 0; i < skin.fonts.length; i++) {
      var href = skin.fonts[i];
      if (preloaded[href]) continue;
      preloaded[href] = true;
      var link = document.createElement('link');
      link.setAttribute('rel', 'preload');
      link.setAttribute('as', 'font');
      link.setAttribute('type', 'font/woff2');
      link.setAttribute('href', href);
      link.setAttribute('crossorigin', '');
      link.setAttribute('data-skin-preload', skin.id);
      document.head.appendChild(link);
    }
  }
  function syncButtons(id) {
    var buttons = document.querySelectorAll('.skin-switch [data-skin-id]');
    for (var i = 0; i < buttons.length; i++) buttons[i].setAttribute('aria-pressed', buttons[i].getAttribute('data-skin-id') === id ? 'true' : 'false');
  }
  function apply(id) {
    var skin = find(id) || find(defaultId);
    root.setAttribute('data-skin', skin.id);
    preload(skin);
    syncButtons(skin.id);
  }
  function set(id) {
    if (!find(id)) return false;
    try { localStorage.setItem(key, id); } catch (e) { /* 只在目前分頁套用 */ }
    apply(id);
    return true;
  }
  apply(read());
  window.labSkin = { get: function () { return root.getAttribute('data-skin'); }, set: set };
  window.addEventListener('storage', function (event) {
    if (event.key !== key && event.key !== null) return;
    apply(read());
  });
  window.addEventListener('larry-theme-reset', function () {
    try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
    apply(defaultId);
  });
  function wire() {
    var group = document.querySelector('.skin-switch');
    if (!group) return;
    group.addEventListener('click', function (event) {
      var target = event.target;
      var button = target && target.closest ? target.closest('[data-skin-id]') : null;
      if (button) set(button.getAttribute('data-skin-id'));
    });
    syncButtons(root.getAttribute('data-skin'));
    group.removeAttribute('hidden');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
`;
}
