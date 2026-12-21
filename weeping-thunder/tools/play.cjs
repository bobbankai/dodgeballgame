// node tools/play.cjs <url> <outPrefix> <w> <h> <script.js>  : drives the game step by step. The script is an async function body with (ev, shot, page).
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const [url, out, w, h, file] = process.argv.slice(2); const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--use-angle=vulkan', '--ignore-gpu-blocklist'] }); const page = await b.newPage({ viewport: { width: +w, height: +h } }); const errs = [];
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' || /warn|error/i.test(t)) { if (errs.length < 12 && !/powerPreference|Autofocus|AudioContext/.test(t)) { errs.push(t); console.log('[page]', t.slice(0, 500)); } } else if (t.startsWith('>')) console.log(t); }); page.on('pageerror', e => console.log('[error]', String(e.stack || e).slice(0, 700)));
  await page.goto(url); await page.waitForFunction(() => window.ready || window.fail, null, { timeout: 60000, polling: 200 }); const f = await page.evaluate(() => window.fail); if (f) { console.log('FAIL', f); await b.close(); process.exit(1); }
  const ev = (s, a) => page.evaluate(s, a); const shot = async n => { await ev(() => new Promise(r => requestAnimationFrame(() => { window.shot && window.shot(); r(); }))); await ev(() => window.g?.r?.backend?.device?.queue?.onSubmittedWorkDone?.()).catch(() => {}); await page.screenshot({ path: `${out}${n}.png` }); console.log('shot', n); };
  try { await (new (Object.getPrototypeOf(async function () {}).constructor)('ev', 'shot', 'page', fs.readFileSync(file, 'utf8')))(ev, shot, page); } catch (e) { console.log('SCRIPT', String(e.stack || e).slice(0, 900)); }
  await b.close();
})();
