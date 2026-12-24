// node tools/motion.mjs [lib|act|moves|all] [filter] [--bad]   measures every movement in the game (see tools/motion/measure.ts)
import { rolldown } from 'rolldown';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const root = path.resolve(import.meta.dirname, '..'), args = process.argv.slice(2), only = args.includes('--bad'), feet = args.includes('--feet') /* as shown in the game, feet planted */, [what = 'all', filter = ''] = args.filter((a) => !a.startsWith('--'));
const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'motion-')), entry = path.join(root, 'tools/motion/.entry.ts');
fs.writeFileSync(entry, `export * from './measure';\nexport { MOVES } from '../../dev/moves';\n`);
const b = await rolldown({ input: entry, platform: 'node', external: ['three/webgpu', 'three/tsl', /^node:/], transform: { define: { 'import.meta.env.BASE_URL': '"/"' } }, logLevel: 'silent' }); await b.write({ dir: path.join(root, 'node_modules/.motion'), format: 'esm', entryFileNames: 'm.mjs' }); fs.rmSync(entry); fs.rmSync(dir, { recursive: true });
const M = await import(path.join(root, 'node_modules/.motion/m.mjs') + '?' + Date.now()), body = M.bodyOf(path.join(root, 'public/chars/lior.glb')), LIB = M.loadLib(path.join(root, 'public/anim')), out = [];
const lib = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(root, 'public/anim/lib.json'))).clips));
if (what !== 'moves') for (const [n, c] of Object.entries(LIB)) if ((what === 'all' || (what === 'lib') === lib.has(n)) && n.includes(filter)) out.push(feet ? M.measureFeet(c, body) : M.measureClip(c, body));
if (what === 'moves' || what === 'all') for (const [n, m] of Object.entries(M.MOVES)) if (n.includes(filter)) out.push(M.measureMove(n, m, body, feet));
for (const r of out) if (!only || M.bad(r)) console.log((M.bad(r) ? '! ' : '  ') + M.line(r)); console.log(`${out.filter((r) => M.bad(r)).length} of ${out.length} need work`);
if (args.includes('--stance')) for (const n of ['Walk', 'Walk_Formal', 'Walk_Carry', 'Jog_Fwd', 'Sprint', 'Crouch_Fwd', 'Zombie_Walk_Fwd', 'SadWalk', 'HandInHandA']) console.log(n, 'speed', M.stance(LIB[n], body).toFixed(2), 'm/s, stride', (M.stance(LIB[n], body) * LIB[n].dur / body.hipH).toFixed(2), 'hip heights', LIB[n].v ?? '');
