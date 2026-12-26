// node tools/test/resume.mjs [baseUrl] : plays a little, slams the tab shut, opens the game again and presses Continue.
// Checks that he stands where he stood, with the same health, lamps and finished events, and that the title offers it.
import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('/opt/node22/lib/node_modules/playwright');
const base = process.argv[2] ?? 'http://localhost:5199/index.html', b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--disable-gpu-watchdog'] }), ctx = await b.newContext({ viewport: { width: 640, height: 360 } });
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + n, x); };
const open = async () => { const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300))); await p.goto(base + '?test&title&q=low'); await p.waitForFunction(() => window.__ready, null, { timeout: 60000 }); await p.waitForSelector('[data-r=new]', { timeout: 60000 }); return p; };
const ready = (p) => p.waitForFunction(() => window.__flow.ch && !window.__game.asleep && !window.__game.saves.idle, null, { timeout: 60000 });
const see = (p) => p.evaluate(() => { const g = window.__game; return { ch: g.data.chapter, pt: g.data.point, pos: g.player.pos.toArray().map((x) => +x.toFixed(2)), hp: +g.player.hp.toFixed(1), lit: g.world.lamps.filter((l) => l.lit).map((l) => l.id), done: [...g.done].sort().join(' '), foes: g.foes.length }; });
// 1. a new game, some of it played
let p = await open(); ok('a fresh browser offers no Continue', !(await p.$('[data-r=continue]'))); await p.click('[data-r=new]'); await ready(p);
await p.evaluate(async () => { const g = window.__game; await window.__step(0.5); if (g.data.chapter === 0) { void window.__flow.begin(1, ''); while (!window.__flow.ch || window.__flow.ch.id !== 1 || g.asleep) await new Promise((r) => setTimeout(r, 50)); await window.__step(0.3); } while (g.cut) { g.cut.skip(); await window.__step(0.2); } g.player.tp(new window.THREE.Vector3(2.6, 0, -50.5), 25); g.player.hp = 71; await window.__step(0.5); g.world.lamps.find((l) => l.id === 'field').light(true); await window.__step(4); g.player.tp(new window.THREE.Vector3(1.2, 0, -47.5), 25); await window.__step(3.4); });
const a = await see(p); console.log('  before', JSON.stringify(a)); await p.close({ runBeforeUnload: false });
// 2. come back
p = await open(); const label = await p.textContent('[data-r=continue]').catch(() => null); ok('the title offers Continue', !!label, label ?? ''); await p.click('[data-r=continue]'); await ready(p); await p.evaluate(() => window.__step(0.2)); const c = await see(p); console.log('  after ', JSON.stringify(c));
ok('same chapter', c.ch === a.ch); ok('same place', Math.hypot(c.pos[0] - a.pos[0], c.pos[2] - a.pos[2]) < 1.5); ok('health kept', Math.abs(c.hp - a.hp) < 12, `${a.hp} -> ${c.hp}`); ok('lamps kept', a.lit.join() === c.lit.join()); ok('finished things stay finished', a.done.split(' ').every((x) => c.done.includes(x)));
// 3. killed without any goodbye: the whole browser context's page crashes
await p.evaluate(async () => { const g = window.__game; g.player.tp(new window.THREE.Vector3(-3, 0, -40), 0); await window.__step(3.6); }); const d = await see(p); const cdp = await ctx.newCDPSession(p); await Promise.race([cdp.send('Page.crash').catch(() => {}), new Promise((r) => setTimeout(r, 800))]);
p = await open(); await p.click('[data-r=continue]'); await ready(p); await p.evaluate(() => window.__step(0.2)); const e = await see(p); console.log('  crash ', JSON.stringify(e)); ok('after a crash he is within a few steps', Math.hypot(e.pos[0] - d.pos[0], e.pos[2] - d.pos[2]) < 3);
await b.close(); console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
