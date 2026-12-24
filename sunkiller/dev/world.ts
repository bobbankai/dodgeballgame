// Dev only: places and the pieces they are made of.
// __pieces({files, names, gap, view:[yaw,dist,y,ty], w, h, night, skin, put})
// __shot({place:'above', o:{}, cam:[x,y,z], at:[x,y,z], fov, mood, t, w, h, lior:[x,z,yaw,y?], setup:'(w,s,THREE,fx)=>{}', focus:[..]}) -> draws, triangles
import * as THREE from 'three/webgpu';
import { Stage, resetLook, look } from '../src/render/stage';
import { G } from '../src/render/globals';
import { CelMaterial } from '../src/render/cel';
import { Fx } from '../src/vfx/fx';
import { Batch, loadKit, PIECES, ATLAS } from '../src/world/kit';
import { MOVES } from './moves';
const W: any = window, q = new URLSearchParams(location.search), mods = import.meta.glob('../src/world/*.ts') as Record<string, () => Promise<any>>;
(async () => {
  const s = new Stage(); await s.init(document.body, { quality: (q.get('q') as any) ?? 'medium', gl: q.get('gl') === '1' }); const fx = new Fx(s); await fx.load();
  const day = { ...s.mood, keyI: 1.75, key: '#ffeeda', keyAt: [35, 42] as [number, number], amb: 2.0, up: '#5c6a86', down: '#2a2c38', fog: [0, 200, 0, 0] as any, sky: { ...s.mood.sky, zen: '#3b4252', hor: '#7b8498', gnd: '#3a3e49', cov: 0, sunI: 0, corona: 0, glowAmt: 0 }, vignette: 0, bloom: 0.2, rimI: 0.9 }, night = { ...s.mood };
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), new CelMaterial({ kind: 'ground', color: '#6d7280', detail: 0.4 })); gr.receiveShadow = true; s.scene.add(gr); let shown: THREE.Object3D | null = null, cur: any = null; const cache = new Map<string, any>(); Object.assign(W, { __s: s, __fx: fx, __G: G, __look: look, THREE, __PIECES: PIECES, __ATLAS: ATLAS });
  s.r.info.autoReset = false; const shoot = async () => { s.r.info.reset(); W.__last = await s.grab(); const i: any = s.r.info.render; return { draws: i.drawCalls, tris: i.triangles }; };
  let lior: any = null; const getLior = async () => { if (lior) return lior; const { makeLior } = await import('../src/chars/lior'), { loadLibrary } = await import('../src/anim/clip'); await loadLibrary(); lior = await makeLior(); lior.addTo(s.scene); return lior; };
  W.__pieces = async (o: any) => {
    s.resize(o.w ?? 1200, o.h ?? 640); await loadKit(...o.files); shown?.removeFromParent(); if (cur) cur.group.visible = false; gr.visible = true; s.setMood(o.night ? night : { ...day, ...(o.mood ?? {}) }); const g = new THREE.Group(), b = new Batch({ ground: () => 0, skin: o.skin, vary: 0 }), names: string[] = o.names ?? [...PIECES.keys()], cols = o.cols ?? names.length; let far = 0;
    names.forEach((n, i) => { const c = i % cols, r = Math.floor(i / cols); b.add(n, { x: (c - (Math.min(cols, names.length) - 1) / 2) * (o.gap ?? 3), z: -r * (o.row ?? o.gap ?? 3), yaw: o.turn ?? 0, ...(o.put ?? {}) }); far = r; }); b.build(g); s.scene.add(g); shown = g; void far;
    const [y, D, cy, ty, tx = 0, tz = 0] = o.view ?? [0, 12, 3, 1.2]; s.cam.fov = o.fov ?? 28; s.cam.updateProjectionMatrix(); s.cam.position.set(tx + Math.sin(y) * D, cy, tz + Math.cos(y) * D); s.cam.lookAt(tx, ty, tz); s.shadowRange = o.sr ?? 12; s.focus.set(tx, 0, tz); if (o.setup) await (0, eval)('(' + o.setup + ')')(g, s, THREE); s.tick(o.t ?? 0.5); return shoot();
  };
  W.__shot = async (o: any) => {
    if (o.w) s.resize(o.w, o.h ?? Math.round(o.w * 9 / 16)); if (o.place) { const key = o.place + JSON.stringify(o.o ?? {}); if (!cache.has(key)) { const t0 = performance.now(), m = await mods[`../src/world/${o.place}.ts`](); cache.set(key, await m[o.fn ?? o.place](s, fx, o.o)); console.log(key, 'built in', Math.round(performance.now() - t0), 'ms'); } const w = cache.get(key); for (const x of cache.values()) x.group.visible = x === w; cur = w; if (shown) shown.visible = false; gr.visible = false; }
    const w = cur; if (o.look) resetLook(); s.setMood(typeof o.mood === 'object' ? { ...w.mood, ...o.mood } : o.mood ? w.moods[o.mood] : w.mood); if (o.look) for (const k in o.look) (look as any)[k].value = o.look[k]; const c = typeof o.cam === 'string' ? w.spots[o.cam].p : new THREE.Vector3(...o.cam), a = typeof o.at === 'string' ? w.spots[o.at].p : new THREE.Vector3(...(o.at ?? [0, 1, 0]));
    if (o.lior) { const L = await getLior(), [x, z, yaw = 0, y] = o.lior; L.show(true); L.at(x, y ?? w.ground(x, z), z, yaw); L.play(MOVES[o.clip] ?? o.clip ?? 'Idle', { fade: 0, loop: true }); L.settle?.(); } else lior?.show(false);
    s.cam.fov = o.fov ?? 45; s.cam.updateProjectionMatrix(); s.cam.position.copy(c); if (o.eye) s.cam.position.y = w.ground(c.x, c.z) + o.eye; s.cam.lookAt(a); if (o.roll) s.cam.rotateZ(o.roll); s.shadowRange = o.sr ?? 18; s.focus.copy(o.focus ? new THREE.Vector3(...(o.focus as [number, number, number])) : o.lior ? new THREE.Vector3(o.lior[0], w.ground(o.lior[0], o.lior[1]), o.lior[1]) : s.cam.position.clone().lerp(a, Math.min(1, 14 / Math.max(1, s.cam.position.distanceTo(a))))); if (o.setup) await (0, eval)('(' + o.setup + ')')(w, s, THREE, fx, G);
    const n = Math.max(1, Math.round((o.t ?? 0.5) * 30)); for (let i = 0; i < n; i++) { if (o.lior) lior.update(1 / 30); w.update(1 / 30); fx.update(1 / 30); s.tick(1 / 30); } return shoot();
  };
  W.__grab = async () => W.__last ?? s.grab(); W.__ready = true;
})().catch((e) => { console.error(e.stack || e); W.__failed = true; });
