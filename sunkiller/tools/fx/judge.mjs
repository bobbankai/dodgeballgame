// node tools/fx/judge.mjs <out.json> [names,comma separated | all]   films every effect on the bench from three sides, whole / only its light / without it, and saves what was measured.
// PAR browsers at once (3), PORT (5199). Then: python tools/fx/board.py out.json
import { createRequire } from 'module'; import fs from 'fs'; import { LIST } from './list.mjs';
const { chromium } = createRequire(import.meta.url)('/opt/node22/lib/node_modules/playwright'), [out, pick = 'all'] = process.argv.slice(2), names = pick === 'all' ? Object.keys(LIST) : pick.split(','), R = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {}, Q = [...names], t0 = Date.now();
await Promise.all([...Array(+(process.env.PAR ?? 3))].map(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--disable-gpu-watchdog'] }), p = await b.newPage({ viewport: { width: 320, height: 200 } }); p.on('pageerror', (e) => console.log('[error]', String(e.stack ?? e).slice(0, 400)));
  await p.goto(`http://localhost:${process.env.PORT ?? 5199}/dev/fx.html?q=${process.env.Q ?? 'low'}`, { waitUntil: 'load', timeout: 60000 }); await p.waitForFunction(() => window.__ready || window.__failed, null, { timeout: 60000 });
  for (let n; (n = Q.shift()); ) { const e = LIST[n], t = Date.now(); try { const r = await p.evaluate(([js, o]) => window.__judge(js, o), [e.js, { fov: 40, w: 224, h: 126, T: e.T, hit: e.hit, who: e.o.lior === false ? 'foe' : 'lior', ...e.o, views: e.o.views.slice(0, +(process.env.VIEWS ?? 2)) }]); R[n] = { kind: e.kind, hold: e.hold ?? 0, major: !!e.major, ...r }; fs.writeFileSync(out, JSON.stringify(R)); console.log(n, ((Date.now() - t) / 1000).toFixed(1) + 's', r.t.length, 'moments'); } catch (x) { console.log(n, 'FAILED', String(x).slice(0, 500)); } }
  await b.close();
})); console.log('all in', ((Date.now() - t0) / 1000).toFixed(0) + 's');
