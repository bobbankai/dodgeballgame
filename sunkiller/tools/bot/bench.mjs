// node tools/bot/bench.mjs [--only a,b,c] [--q medium] [--w 960] [--h 540] [--port 5199] [--at 5210] [--gl] [--views]
// A bench for the light: opens real moments of the game (base.json), each in a page of its own, and keeps them open. Then any number of
// versions can be photographed within seconds, because nothing has to be loaded again:
//   curl -s 'localhost:5210/shoot?out=/path/name' --data-binary 'G.airSun.value = 0.2'     every page, written to /path/name.<moment>.png
//   curl -s 'localhost:5210/shoot?only=p1-village&out=…' --data-binary @version.js          one of them
//   curl -s 'localhost:5210/quit'
// The code sees g (the game), W (the place), st (the stage), G (the shared values), look (the knobs of the picture) and mood(patch), which lays
// changes over the light of this moment. What a version changes stays changed: say everything a version needs, or start it with reset().
import { createRequire } from 'module'; import fs from 'fs'; import http from 'http'; import path from 'path'; import { wayTo } from './moment.mjs';
const { chromium } = createRequire(import.meta.url)('/opt/node22/lib/node_modules/playwright'), a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; }, has = (k) => a.includes('--' + k), w = +opt('w', 960), h = +opt('h', 540), q = opt('q', 'medium'), only = opt('only', 'p1-village,p1-climb,p0-stair').split(',');
const all = JSON.parse(fs.readFileSync(path.dirname(new URL(import.meta.url).pathname) + '/base.json', 'utf8')).moments.filter((m) => only.includes(m.n)), gl = has('gl'), pages = new Map();
const open = [], launch = async () => { const b = await chromium.launch({ args: [...(gl ? ['--disable-features=WebGPU'] : ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan']), '--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--autoplay-policy=no-user-gesture-required'] }); open.push(b); return b; }; // (a browser each: they do not wait for one another's shaders)
const run = (p, js) => p.evaluate(async (js) => { try { const v = await (0, eval)(`(async()=>{${js}})()`); return v === undefined ? null : v; } catch (e) { return 'ERR ' + (e.stack || e); } }, js);
const start = () => Promise.all(all.map(async (m) => {
  const t0 = Date.now(), p = await (await launch()).newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 }); p.on('pageerror', (e) => console.log(m.n, '[pageerror]', String(e.stack || e).slice(0, 400))); p.on('console', (c) => { if (c.type() === 'error') console.log(m.n, '[error]', c.text().slice(0, 500)); });
  await p.goto(`http://localhost:${opt('port', 5199)}/index.html?test&at=${m.at}&q=${q}${has('views') ? '&views' : ''}`, { waitUntil: 'load', timeout: 60000 }); await p.waitForFunction(() => window.__ready === true || window.__failed, null, { timeout: 400000 });
  const r = await run(p, wayTo(m, w, h) + `\nwindow.__bench={g,W,c,mood0:JSON.parse(JSON.stringify(g.stage.cur)),look:null}; const P=await import('/src/render/post.ts'); __bench.look=P.look; g.stage.render(); return null;`); if (r) console.log(m.n, r); pages.set(m.n, p); console.log(m.n, 'open', ((Date.now() - t0) / 1000).toFixed(0), 's');
}));
const PRE = `const {g,W,c,look,mood0}=__bench, st=g.stage, G=__G, mood=(p)=>{ st.setMood({...mood0,...p},0); st.tick(1e-4); }, reset=()=>mood({});`;
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), say = (x) => { res.end(JSON.stringify(x) + '\n'); }; let body = ''; req.on('data', (d) => (body += d)); req.on('end', async () => {
    if (u.pathname === '/quit') { say('bye'); await Promise.all(open.map((b) => b.close())); process.exit(0); }
    const which = (u.searchParams.get('only') || '').split(',').filter(Boolean), list = [...pages].filter(([n]) => !which.length || which.includes(n)), t0 = Date.now(), out = u.searchParams.get('out'), said = {};
    await Promise.all(list.map(async ([n, p]) => { const r = await run(p, `${PRE} ${body}\n;${out ? `const cv=await st.grabCanvas(); window.__shot=cv.toDataURL('image/png');` : ''}`); if (r !== null) said[n] = r; if (out && !(typeof r === 'string' && r.startsWith('ERR'))) { const d = await p.evaluate(() => window.__shot); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(`${out}.${n}.png`, Buffer.from(d.split(',')[1], 'base64')); } })); say({ s: +((Date.now() - t0) / 1000).toFixed(1), ...said });
  });
}).listen(+opt('at', 5210), () => console.log('bench on', opt('at', 5210)));
await start(); console.log('all open');
