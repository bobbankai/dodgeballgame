// node tools/cap.mjs <url> <outDir> '<json steps>' [w] [h]
// Drives a page in headless Chromium with software WebGPU and saves frames.
// steps: [{ "eval": "js", "shot": "name", "wait": ms }, ...]; `shot` grabs the page's canvas via window.__grab()
// when it exists (reads the WebGPU canvas directly), otherwise takes a page screenshot. "page": true forces a page
// screenshot (canvas + HTML overlay).
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const [url, outDir, stepsArg, w = '960', h = '540'] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const steps = JSON.parse(stepsArg.startsWith('@') ? fs.readFileSync(stepsArg.slice(1), 'utf8') : stepsArg);
const gl = process.env.GL === '1'; // GL=1 tests the WebGL2 fallback
const browser = await chromium.launch({
  args: [...(gl ? ['--disable-features=WebGPU'] : ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan']),
    '--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const logs = [];
const t0 = Date.now();
const log = (s) => { if (logs.length < 80) logs.push(s.slice(0, 700)); };
page.on('console', (m) => { if (m.type() !== 'debug' && !/\[vite\]/.test(m.text())) log(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => log(`[pageerror] ${e.stack || e.message}`));
let code = 0;
try {
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ready === true || window.__failed, null, { timeout: +(process.env.READY ?? 90000) });
  log(`ready in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  for (const s of steps) {
    if (s.eval) {
      const r = await page.evaluate(async (js) => { try { const v = await (0, eval)(`(async()=>{${js}})()`); return v === undefined ? null : v; } catch (e) { return 'ERR ' + (e.stack || e); } }, s.eval);
      if (r !== null) log('[eval] ' + JSON.stringify(r));
    }
    if (s.wait) await page.waitForTimeout(s.wait);
    if (s.shot) {
      const p = `${outDir}/${s.shot}.png`;
      const data = s.page ? null : await page.evaluate(async () => (window.__grab ? await window.__grab() : null));
      if (data) fs.writeFileSync(p, Buffer.from(data.split(',')[1], 'base64'));
      else await page.screenshot({ path: p, timeout: 60000 });
    }
  }
} catch (e) { log('[harness] ' + (e.stack || e)); code = 1; }
log(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(logs.join('\n'));
await browser.close();
process.exit(code);
