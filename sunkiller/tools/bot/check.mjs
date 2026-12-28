// node tools/bot/check.mjs <scene ...|all> [--port 5199] [--out dir] [--q medium] [--from s] [--to s] [--fresh]      films a scene in the real game, measures it, says pass or fail, keeps the score
// node tools/bot/check.mjs --board                                                                                     the score of every scene so far
// One command, the same for every cutscene in the game: 1. the camera's own road through the scene, without pictures; 2. the film, 24 pictures a second; 3. tools/bot/gate.py, with the limits professional
// films set; 4. a sheet of pictures for somebody to look at, because a number has never yet told a good scene from a bad one by itself. The result goes into tools/bot/board.json.
// env: PY (a python with numpy, opencv, pillow), PAR (browsers at once, 3), W H
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { spawn, spawnSync, execSync } from 'child_process'; import { fileURLToPath } from 'url'; import { SCENES } from './scenes.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../..'), A = process.argv.slice(2), opt = (n, d) => { const i = A.indexOf('--' + n); return i < 0 ? d : A.splice(i, 2)[1]; }, flag = (n) => { const i = A.indexOf('--' + n); if (i < 0) return false; A.splice(i, 1); return true; };
const BOARD = path.join(here, 'board.json'), board = fs.existsSync(BOARD) ? JSON.parse(fs.readFileSync(BOARD, 'utf8')) : {};
const show = () => { console.log('scene            kind   verdict   smooth  rough  camera  alive  shot   film    checked      what fails'); for (const n in SCENES) { const b = board[n]; console.log(n.padEnd(17) + SCENES[n].kind.padEnd(7) + (b ? `${(b.pass ? 'PASSED' : 'not yet').padEnd(10)}${[b.smooth, b.rough, b.camj].map((x) => (x ?? 0).toFixed(2).padEnd(7)).join('')} ${(b.energy ?? 0).toFixed(2).padEnd(6)}${(b.shot ?? 0).toFixed(1).padEnd(6)}${(b.sec ?? 0).toFixed(1).padStart(5)} s  ${b.day} ${b.commit}  ${(b.bad ?? []).join(' ')}` : '-         never filmed')); } };
if (flag('board')) { show(); process.exit(0); }
const port = opt('port', '5199'), out = path.resolve(opt('out', path.join(root, 'films'))), q = opt('q', 'medium'), FROM = opt('from'), TO = opt('to'), fresh = flag('fresh'), PY = process.env.PY ?? 'python3', W = +(process.env.W ?? 640), H = +(process.env.H ?? 360), fps = 24; fs.mkdirSync(out, { recursive: true });
const names = A.filter((x) => !x.startsWith('--')); if (names[0] === 'all') names.splice(0, 1, ...Object.keys(SCENES)); if (!names.length) { show(); process.exit(0); } const { chromium } = createRequire(import.meta.url)('/opt/node22/lib/node_modules/playwright');
const SOUND = flag('sound'); if (SOUND) { const i = names.indexOf('--sound'); if (i >= 0) names.splice(i, 1); }
const start = (s) => `const g=__game; if(g.cut) g.cut.skip(); await __step(0.3); const c=await (${s.make})(g,g.world,__lib); window.__cut=c; void g.scene(c.name||'film',c,{});`;
/** the camera, picture by picture, and how long the scene really is */
async function road(n, s) {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--disable-gpu-watchdog'] }), p = await b.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', (e) => console.log('[pageerror]', String(e.stack || e).slice(0, 400)));
  await p.goto(`http://localhost:${port}/index.html?test&at=${s.at}&q=low`); await p.waitForFunction(() => window.__ready === true || window.__failed, null, { timeout: 110000 });
  const r = await p.evaluate(async ([js, fps]) => (0, eval)(`(async()=>{${js} const D=[], cam=g.stage.cam, r=(x)=>+x.toFixed(5); let n=0; while(!c.done){ g.frame(1/${fps}); if(c.done) break; D.push([r(c.t),...cam.position.toArray().map(r),...cam.quaternion.toArray().map(r),r(cam.position.distanceTo(c.focusP)),c.cur,cam.fov,cam.aspect]); if(++n%12===0) await new Promise(q=>setTimeout(q)); if(n>12000) break; } return {fps:${fps},d:D}; })()`), [start(s), fps]);
  await b.close(); fs.writeFileSync(path.join(out, n + '.road.json'), JSON.stringify(r)); return r.d.length / fps;
}
const run = (cmd, args, env = {}) => new Promise((ok) => { const c = spawn(cmd, args, { cwd: root, env: { ...process.env, ...env } }); let t = ''; c.stdout.on('data', (d) => (t += d)); c.stderr.on('data', (d) => (t += d)); c.on('close', (code) => ok({ code, t })); });
// --sound: the films are there already; play each scene again with its real mixer, join the sound to the film, and say how clearly every line stands above the rest
if (SOUND) {
  for (const n of names) { const s = SCENES[n], film = path.join(out, n + '.mp4'), D = JSON.parse(fs.readFileSync(path.join(out, n + '.road.json'), 'utf8')), from = +(FROM ?? s.from ?? 0), len = D.d.length / D.fps, job = film + '.sound.json', url = `http://localhost:${port}/index.html?test&at=${s.at}&q=low`; fs.writeFileSync(job, JSON.stringify({ setup: start(s), seconds: Math.max(0.5, (TO ? Math.min(+TO, len) : len) - from), from, fps, dt: 1 / fps, sub: 3, w: W, h: H }));
    const [, r] = await Promise.all([run('node', ['tools/sound.mjs', url, film, '@' + job], { MUTE: 'voice' }), run('node', ['tools/sound.mjs', url, film, '@' + job])]); fs.rmSync(job, { force: true }); if (r.code) { console.log(r.t); process.exit(2); } const h = await run(PY, ['tools/bot/hear.py', film.replace('.mp4', '_snd.wav'), film.replace('.mp4', '_snd_log.json')]), l = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', film.replace('.mp4', '_snd.wav'), '-af', 'ebur128=peak=true', '-f', 'null', '-']); console.log(`${n}\n${h.t.trimEnd()}\n${(l.t.match(/^\s+(I:|Peak:).*/gm) ?? []).slice(-2).join('\n')}`); }
  process.exit(0);
}
let bad = 0;
for (const n of names) {
  const s = SCENES[n]; if (!s) { console.log(`no scene called ${n}: ${Object.keys(SCENES).join(' ')}`); process.exit(2); }
  const t0 = Date.now(), film = path.join(out, n + '.mp4'), len = await road(n, s), from = +(FROM ?? s.from ?? 0), sec = Math.max(0.5, (TO ? Math.min(+TO, len) : len) - from);
  if (fresh || !fs.existsSync(film) || FROM || TO || Date.now() - fs.statSync(film).mtimeMs > 60_000) { const job = film + '.json'; fs.writeFileSync(job, JSON.stringify({ setup: start(s), seconds: sec, from, fps, dt: 1 / fps, sub: 3, w: W, h: H })); const r = await run('node', ['tools/rec.mjs', `http://localhost:${port}/index.html?test&at=${s.at}&q=${q}`, film, '@' + job]); fs.rmSync(job, { force: true }); if (r.code) { console.log(r.t); process.exit(2); } if (/error|ERR/i.test(r.t)) console.log(r.t.slice(0, 1200)); }
  const env = { GAUGE_CACHE: path.join(out, 'cache') }, g = await run(PY, ['tools/bot/gate.py', s.kind, film, '0', sec.toFixed(2), '--cam', path.join(out, n + '.road.json') + '@' + from, '-v'], env); console.log(g.t.trimEnd());
  const num = {}; for (const m of g.t.matchAll(/^\s+(pass|FAIL)\s+(\w+)\s+([\d.]+)/gm)) num[m[2]] = +m[3]; const fails = [...g.t.matchAll(/^\s+FAIL\s+(\w+)/gm)].map((m) => m[1]);
  let commit = ''; try { commit = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch { /* not a repository */ }
  const k = Math.max(1, Math.round((sec * fps) / 40)); spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', film, '-vf', `select=not(mod(n\\,${k})),scale=380:-2,tile=6x${Math.ceil((sec * fps) / k / 6)}`, '-frames:v', '1', path.join(out, n + '.png')]);
  board[n] = { pass: !fails.length && Object.keys(num).length > 5, sec: +sec.toFixed(2), ...num, bad: fails, day: new Date().toISOString().slice(0, 10), commit }; fs.writeFileSync(BOARD, JSON.stringify(board, null, 1) + '\n'); if (fails.length) bad++;
  console.log(`${n}: ${board[n].pass ? 'PASSED' : 'NOT GOOD ENOUGH YET'} · ${film} · look at ${path.join(out, n + '.png')} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
process.exit(bad ? 1 : 0);
