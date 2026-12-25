// Dev only: the effects bench. Uneven ash ground at night, a few stones and dead sunflowers, Lior, and one effect at a time.
// __fx('js', { times, views: [[yaw in degrees, distance, height of the lens, height it looks at, x?, z?]], w, h, fov, lior: false | { clip, at, yaw }, pre })
//   the js gets (fx, s, V, lior, blade, THREE, G, until, foe) and runs at t = 0; one run is filmed from every view at once, so they show the same moment
// __tick(dt) and __cam(yaw, dist, high, up) let tools/rec.mjs film it: setup 'await __stage({...}); __go("js")'
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { Stage } from '../src/render/stage';
import { G } from '../src/render/globals';
import { CelMaterial } from '../src/render/cel';
import { Fx } from '../src/vfx/fx';
import { loadLibrary } from '../src/anim/clip';
import { makeLior } from '../src/chars/lior';
import { Blade } from '../src/chars/blade';
import { Batch, loadKit, drift } from '../src/world/kit';
import { MOVES } from './moves';
import * as acts from '../src/vfx/acts';
import { stockSkulks, skulks } from '../src/foes/skulk';
import { stockHusks, husks } from '../src/foes/husk';
const W: any = window, q = new URLSearchParams(location.search);
(async () => {
  const s = new Stage(); await s.init(document.body, { quality: (q.get('q') as any) ?? 'medium', gl: q.get('gl') === '1' }); const fx = new Fx(s); await Promise.all([fx.load(), loadLibrary(), loadKit('stone_a', 'stone_b')]); const lior = await makeLior(); lior.addTo(s.scene); const blade = new Blade(lior);
  s.setMood({ ...s.mood, key: '#8fa6d8', keyI: 0.62, keyAt: [-40, 38], up: '#39456a', down: '#1b1d2a', amb: 1.0, fog: [0.018, 6, 0.12, 0] as any, rimI: 0.8 }, 0);
  const H = (x: number, z: number) => Math.sin(x * 0.42 + 1.3) * 0.13 + Math.cos(z * 0.35 - x * 0.12) * 0.15 + Math.sin(x * 1.3 + z * 0.9) * 0.035, geo = new THREE.PlaneGeometry(120, 120, 200, 200).rotateX(-Math.PI / 2), P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, H(P.getX(i), P.getZ(i))); geo.computeVertexNormals(); const gr = new THREE.Mesh(geo, new CelMaterial({ kind: 'ground', color: '#7c849a', detail: 0.4 })); gr.receiveShadow = true; s.scene.add(gr);
  const b = new Batch({ ground: H, vary: 0.2 }); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 5.2 + (i % 9) * 1.35; b.add(['sunflowerDead', 'sunflowerDead2'][i % 2], { x: Math.sin(a) * r, z: Math.cos(a) * r, yaw: i, s: 0.8 + (i % 5) * 0.08 }); } for (const [x, z, n] of [[-4.4, -3.6, 'pillarC'], [5.4, -4.2, 'pillarC'], [-7, 3, 'pillarC']] as const) b.add(n, { x, z, yaw: x }); const g = new THREE.Group(); b.build(g); s.scene.add(g); const ash = drift({ n: 260, color: ['#9aa3bb', '#6d7488'], size: [0.012, 0.03], box: [12, 6, 12] }); s.scene.add(ash.mesh); fx.floor = H; fx.earth('#5d6478', '#39353e');
  Object.assign(W, { __s: s, __fxs: fx, __G: G, __a: lior, __blade: blade, THREE, __TSL: TSL }); s.r.info.autoReset = false; let view = [35, 6, 1.6, 0.9, 0, 0], t = 0, ticks: ((dt: number, t: number) => void)[] = []; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const look = (v: number[]) => { const [yaw, D, h, up, x = 0, z = 0] = v, a = (yaw * Math.PI) / 180, y0 = H(x, z); s.cam.position.set(x + Math.sin(a) * D, y0 + h, z + Math.cos(a) * D); s.cam.lookAt(x, y0 + up, z); s.focus.set(x, y0 + 0.6, z); }, step = (dt: number) => { for (const f of ticks) f(dt, t); lior.update(dt); foe?.update(dt); fx.update(dt); s.tick(dt); t += dt; };
  W.__cam = (...v: number[]) => { view = v; }; W.__tick = (dt: number) => { look(view); step(dt); }; let foe: any = null; W.__stage = async (o: any = {}) => { foe?.off(); foe = null; if (o.foe) { const F = o.foe, k = F.kind ?? 'skulk'; if (k === 'skulk') { await stockSkulks(1); const g = skulks[0]; g.glow.dissolve.value = 0; g.addTo(s.scene); g.show(true); g.speed = F.speed ?? 1; g.at(F.x ?? 0, H(F.x ?? 0, F.z ?? 1.9), F.z ?? 1.9, ((F.yaw ?? 180) * Math.PI) / 180); g.play(F.clip ?? 'idle', { fade: 0, loop: !F.clip, at: F.at ?? 0 }); g.settle(); foe = { b: g, glow: g.glow, meshes: () => g.skins, pt: (n: string, o = V()) => g.worldPos(n, o), update: (dt: number) => g.update(dt), off: () => g.remove() }; } else { await stockHusks(1); const g = husks[0].a; g.glow.dissolve.value = 0; g.addTo(s.scene); g.show(true); g.anim.clear(); g.at(F.x ?? 0, H(F.x ?? 0, F.z ?? 2.4), F.z ?? 2.4, ((F.yaw ?? 180) * Math.PI) / 180); g.play(MOVES[F.clip] ?? F.clip ?? 'Zombie_Idle', { fade: 0, loop: !F.clip, at: F.at ?? 0 }); g.settle(); foe = { b: g, glow: g.glow, meshes: () => g.skins.filter((m: any) => m.name === 'body'), pt: (n: string, o = V()) => g.worldPos(n, o), update: (dt: number) => g.update(dt), off: () => g.remove() }; } } W.__foe = foe; fx.clear(); ticks = []; t = 0; s.cam.fov = o.fov ?? 34; s.cam.updateProjectionMatrix(); s.shadowRange = o.sr ?? 9; const L = o.lior; lior.show(L !== false); lior.anim.clear(); lior.at(L?.x ?? 0, H(L?.x ?? 0, L?.z ?? 0), L?.z ?? 0, ((L?.yaw ?? 0) * Math.PI) / 180); lior.glow.power.value = L?.power ?? 0; lior.glow.dissolve.value = 0; lior.play(MOVES[L?.clip] ?? L?.clip ?? 'Sword_Idle', { fade: 0, loop: !L?.clip, at: L?.at ?? 0, speed: L?.speed ?? 1 }); blade.show(L?.blade ?? 0); lior.settle(); if (o.pre) await run(o.pre); };
  const run = async (js: string) => (0, eval)(`(async(fx,s,V,lior,blade,THREE,G,every,H,A,foe)=>{${js}})`)(fx, s, V, lior, blade, THREE, G, (f: any) => ticks.push(f), H, acts, foe); W.__go = (js: string) => run(js);
  W.__fx = async (js: string, o: any = {}) => {
    const w = o.w ?? 420, h = o.h ?? 260, views: number[][] = o.views ?? [[35, 7, 1.7, 0.9]], times: number[] = o.times, c = document.createElement('canvas'); c.width = w * times.length; c.height = h * views.length; const x = c.getContext('2d')!; s.resize(w, h); await W.__stage(o); look(views[0]); for (let i = 0; i < 6; i++) step(1 / 60); t = 0; await run(js); let peak = 0, draws = 0;
    for (let i = 0; i < times.length; i++) { while (t < times[i] - 1e-6) step(Math.min(1 / 60, times[i] - t)); for (let k = 0; k < views.length; k++) { look(views[k]); s.tick(0); s.r.info.reset(); x.drawImage(await s.grabCanvas(), i * w, k * h, w, h); draws = Math.max(draws, (s.r.info.render as any).drawCalls); peak = Math.max(peak, fx.parts.crowd); x.fillStyle = '#ffe'; x.font = '12px monospace'; if (!k) x.fillText(times[i].toFixed(2), i * w + 5, 14); } }
    W.__last = c.toDataURL('image/png'); return { draws, crowd: +peak.toFixed(3), live: fx.live.length };
  };
  W.__grab = async () => W.__last ?? s.grab(); W.__ready = true;
})().catch((e) => { console.error(e.stack || e); W.__failed = true; });
