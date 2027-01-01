// node tools/bot/views.mjs <set> [--out dir] [--q ultra] [--w 1266] [--h 585] [--only gate,castle] [--single] [--mood name] [--port 5199] [--par 3]
// --setup 'js' = run before every picture, with (w = the place, s = stage, THREE, fx, G)
// --moods '[{}, {"amb":0.6}, …]' = every view once for each change of its mood, named <set>_<view>_m0, m1 … (to find a look)
// The buildings judge: the same views of every place, as somebody who walks there sees them, each picture beside the same
// picture without drawn lines. Lines must explain the form (where a thing ends, where it turns); wherever the left picture
// says less than the right one, the line is wrong.
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; }, has = (k) => a.includes('--' + k), here = path.dirname(new URL(import.meta.url).pathname), set = a[0], out = opt('out', 'shots'), w = +opt('w', 1266), h = +opt('h', 585), only = opt('only', '').split(',').filter(Boolean), par = +opt('par', 3);
const all = JSON.parse(fs.readFileSync(here + '/views.json', 'utf8'))[set].filter((v) => !only.length || only.includes(v.n)); fs.mkdirSync(out, { recursive: true });
const jobs = Array.from({ length: Math.min(par, all.length) }, () => []); all.forEach((v, i) => jobs[i % jobs.length].push(v));
await Promise.all(jobs.map((L, k) => new Promise((done) => {
  const M = opt('moods') ? JSON.parse(opt('moods')) : null, steps = L.flatMap((v) => (M ? M.map((m, i) => ({ ...v, n: v.n + '_m' + i, mood: m })) : [v])).map((v) => { const { n, abs, ...o } = v; return { eval: `await __shot(${JSON.stringify({ ...o, g: !abs, ab: !has('single'), w, h, t: 0.25, fps: 8, mood: opt('mood') ?? o.mood, setup: opt('setup') ?? o.setup })})`, shot: `${set}_${n}` }; }), f = path.join(out, `.views_${set}_${k}_${process.pid}.json`); fs.writeFileSync(f, JSON.stringify(steps));
  const p = spawn('node', [here + '/../cap.mjs', `http://localhost:${opt('port', 5199)}/dev/city.html?test&set=${set}&q=${opt('q', 'ultra')}`, out, '@' + f, w, h], { env: { ...process.env, READY: '80000' } }); let t = ''; p.stdout.on('data', (d) => (t += d)); p.stderr.on('data', (d) => (t += d)); p.on('close', () => { fs.rmSync(f, { force: true }); console.log(t.split('\n').filter((l) => /error|fail|Error/.test(l)).slice(0, 4).join('\n').slice(0, 900)); done(); });
})));
console.log(set, all.length, 'views');
