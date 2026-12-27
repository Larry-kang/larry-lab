import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
// 本機重現：先建置目標版本，再於 repo 根目錄執行 node scripts/measure-ai-first-load.mjs。
// 每頁每尺寸五次全新瀏覽 context，封鎖所有外站請求，取本機 ready 與已載入 JS 大小中位數。
const server = spawn(process.execPath, ['scripts/serve-dist.mjs'], {env:{...process.env, PORT:'4481'}, stdio:'ignore'});
let browser;
try {
  for (let i=0; i<40; i++) {
    try { await fetch('http://localhost:4481/'); break; } catch { await delay(250); }
  }
  browser = await chromium.launch({headless:true});
  for (const route of ['mortgage','stock-pledge']) {
    for (const viewport of [{width:1280,height:800},{width:390,height:844}]) {
      const samples=[];
      for(let i=0;i<5;i++){
        const context=await browser.newContext({viewport,serviceWorkers:'block'});
        await context.route('**/*', r => r.request().url().startsWith('http://localhost:4481/') ? r.continue() : r.abort());
        const page=await context.newPage();
        await page.goto('http://localhost:4481/tools/'+route+'/');
        await page.locator('#tool-root[data-ready=true]').waitFor();
        const sample=await page.evaluate(()=> {
          const resources=performance.getEntriesByType('resource');
          const js=resources.filter(r=>r.name.endsWith('.js'));
          return {readyMs:Math.round(performance.now()), bytes:js.reduce((n,r)=>n+r.decodedBodySize,0), requests:js.length};
        });
        samples.push(sample);
        await context.close();
      }
      samples.sort((a,b)=>a.readyMs-b.readyMs);
      console.log(JSON.stringify({route, width:viewport.width, median:samples[2]}));
    }
  }
} finally { await browser?.close(); server.kill(); }
