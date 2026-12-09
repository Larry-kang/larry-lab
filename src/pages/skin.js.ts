import type { APIRoute } from 'astro';
import { defaultSkinId, skinStorageKey, skins } from '../config/skins';
import { buildSkinScript } from '../lib/skin-script';

export const GET: APIRoute = () => new Response(buildSkinScript(skins, defaultSkinId, skinStorageKey), {
  headers: { 'Content-Type': 'text/javascript; charset=utf-8' },
});
