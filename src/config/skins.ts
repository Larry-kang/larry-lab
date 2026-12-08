/**
 * 介面風格（skin）註冊表 —— 唯一的真相來源。
 * 新增風格 = ① 在這裡加一筆 ② 新增 src/styles/<id>.css（所有規則限定在 html[data-skin="<id>"]）。
 * 此處的 fonts 只會在該風格啟用時才被 /skin.js 預載；CSS 的 @font-face 也只被該風格的規則引用，所以經典不會下載任何字型。
 * 注意：屬性叫 data-skin（不是 data-theme），因為 data-theme 已被淺色／深色機制（public/theme.js）使用。
 */
export interface Skin {
  id: string;
  label: string;
  /** 該風格啟用時要預載的同源 woff2。 */
  fonts: readonly string[];
}

export const skinStorageKey = 'lab-theme';
export const skinLabel = '介面風格';

export const skins: readonly Skin[] = [
  { id: 'classic', label: '經典', fonts: [] },
  { id: 'pixel', label: '像素', fonts: ['/fonts/mrw-pixel-heading.woff2', '/fonts/roboto-latin-400-normal.woff2'] },
];

/** 第一筆就是預設；沒有 JS、沒有儲存值、儲存值無效時都用它。 */
export const defaultSkinId = skins[0].id;
