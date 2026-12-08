import type { Page } from '@playwright/test';

export const SKINS = ['classic', 'pixel'] as const;
export type Skin = (typeof SKINS)[number];
export const SKIN_KEY = 'lab-theme';

/** 在每次導覽前先把風格寫進 localStorage（等同使用者先前選過）；只用在不測切換流程的測試。 */
export async function setSkin(page: Page, skin: Skin) {
  await page.addInitScript(([key, value]) => { try { localStorage.setItem(key, value); } catch { /* ignore */ } }, [SKIN_KEY, skin] as const);
}
