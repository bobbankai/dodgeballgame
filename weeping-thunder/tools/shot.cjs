// node tools/shot.cjs <url> <out.png> [w h] [js to eval before frame] [frames]: one deterministic picture on software WebGPU
const { chromium } = require('playwright');
(async () => {
  const [url, out, w = 960, h = 540, js = '', n = 3] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--use-angle=vulkan', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: +w, height: +h } });
  const seen = new Set(); p.on('console', m => { const t = m.text(); if (/error|warn/i.test(m.type()) && !seen.has(t.slice(0, 160)) && seen.size < 12) { seen.add(t.slice(0, 160)); console.log(m.type(), t.slice(0, 900)); } }); p.on('pageerror', e => console.log('PAGEERROR', e.stack || e.message));
  const t0 = Date.now(); await p.goto(url); await p.waitForFunction('window.ready||window.fail', null, { timeout: 45000 }); const f = await p.evaluate('window.fail'); if (f) { console.log('FAIL', f); await b.close(); return; }
  if (js) console.log(JSON.stringify(await p.evaluate(js)) ?? ''); const t1 = Date.now(); for (let i = 0; i < +n; i++) await p.evaluate('new Promise(r=>requestAnimationFrame(()=>{lab.frame();r()}))'); await p.evaluate('lab.p.r.backend.device?.queue?.onSubmittedWorkDone?.()').catch(() => {});
  await p.screenshot({ path: out }); console.log(`load ${t1 - t0} ms, ${n} frames ${Date.now() - t1} ms`); await b.close();
})();
