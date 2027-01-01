// Dev only: walks a camera round Hearthdeep, the house and the lake, or lays out the pieces of a GLB.
// ?set=hearthdeep|above|sunstair|house|lake|glb&file=world/city.glb  then __shot({cam:[x,y,z], look:[x,y,z], fov, mood, t, w, h, setup})
// g: true counts the heights from the ground; ab: true puts the same picture without drawn lines beside it (tools/bot/views.mjs)
import * as THREE from 'three/webgpu';
import { Stage, MOOD0, type Mood } from '../src/render/stage';
import { CelMaterial } from '../src/render/cel';
import { G } from '../src/render/globals';
import { look, resetLook } from '../src/render/post';
import { loadGlb } from '../src/core/assets';
const W: any = window, q = new URLSearchParams(location.search), V = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
(async () => {
  const s = new Stage(); await s.init(document.body, { quality: (q.get('q') as any) ?? 'medium', gl: q.has('gl') }); W.__s = s; W.THREE = THREE; W.__G = G; W.__look = look; const set = q.get('set') ?? 'glb'; let world: any = null;
  if (set === 'glb') {
    const day: Mood = { ...MOOD0, keyI: 1.7, key: '#ffeeda', keyAt: [35, 42], amb: 2.3, up: '#6d7f9a', down: '#3a3632', fog: [0, 200, 0, 0] as any, sky: { ...MOOD0.sky, zen: '#3b4252', hor: '#7b8498', gnd: '#3a3e49', cov: 0, sunI: 0, corona: 0, glowAmt: 0 }, vignette: 0, bloom: 0.2, rimI: 0.9 };
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new CelMaterial({ kind: 'ground', color: '#5d626e', detail: 0.4 })); gr.receiveShadow = true; s.scene.add(gr); s.setMood(day);
    W.__glb = async (o: any) => { // lay the named pieces out in a row
      const g = await loadGlb(o.file), list: THREE.Object3D[] = []; g.scene.updateMatrixWorld(true); for (const c of [...g.scene.children]) if (!o.names || o.names.includes(c.name)) list.push(c); let x = 0; const grp = new THREE.Group(); if (W.__grp) W.__grp.removeFromParent(); W.__grp = grp;
      for (const c of list) { const b = new THREE.Box3().setFromObject(c), w = b.max.x - b.min.x; c.traverse((m: any) => { if (!m.isMesh) return; const M: any = m.material; const vc = !!m.geometry.attributes.color; m.material = new CelMaterial({ kind: 'world', map: M.map ?? undefined, color: M.map ? undefined : M.color, vc, alphaTest: M.alphaTest || undefined, side: M.side, detail: 0 }); m.castShadow = m.receiveShadow = true; }); c.position.x += x - b.min.x; if (o.yaw) c.rotation.y = o.yaw; x += w + (o.gap ?? 1); grp.add(c); }
      grp.position.x = -x / 2; s.scene.add(grp); return { n: list.length, width: x, names: list.map((c) => c.name) };
    };
  } else {
    const { Fx } = await import('../src/vfx/fx'), { loadLibrary } = await import('../src/anim/clip'), fx = new Fx(s); await Promise.all([fx.load(['flame', 'wisp']), loadLibrary()]); W.__fx = fx; const names: Record<string, () => Promise<any>> = { hearthdeep: () => import('../src/world/hearthdeep'), above: () => import('../src/world/above'), sunstair: () => import('../src/world/sunstair'), house: () => import('../src/world/house'), lake: () => import('../src/world/lake') }; const m = await names[set](), t0 = performance.now(); world = await m[set](s, fx); console.log('built in', Math.round(performance.now() - t0), 'ms'); s.scene.add(world.group); W.__w = world; s.setMood(world.mood); { const { daylight } = await import('../src/render/daylight'); console.log('open sky', Math.round(daylight(s.scene)), 'ms'); }
  }
  const step = (dt: number) => { world?.update(dt); W.__fx?.update(dt); s.tick(dt); };
  W.__run = (t: number, fps = 30) => { for (let i = 0; i < Math.round(t * fps); i++) step(1 / fps); };
  W.__shot = async (o: any) => {
    s.resize(o.w ?? 1200, o.h ?? 640); if (o.reset) resetLook(); if (o.mood && world) s.setMood(typeof o.mood === 'string' ? world.moods[o.mood] ?? world.mood : { ...world.mood, ...o.mood, sky: { ...world.mood.sky, ...(o.mood.sky ?? {}) } }); if (o.setup) await (0, eval)('(async(w,s,THREE,fx,G)=>{' + o.setup + '})')(world, s, THREE, W.__fx, G); s.cam.fov = o.fov ?? 45; s.cam.near = o.near ?? 0.1; s.cam.updateProjectionMatrix(); const on = (a: number[]) => { const p = V(a); if (o.g) p.y += world.ground(p.x, p.z, o.top ?? 1e9); return p; }; s.cam.position.copy(on(o.cam)); s.cam.up.set(0, 1, 0); s.cam.lookAt(on(o.look)); s.cam.updateMatrixWorld(true); s.focus.copy(o.focus ? V(o.focus) : V(o.cam).lerp(V(o.look), 0.3)); s.shadowRange = o.sh ?? 14; W.__run(o.t ?? 0.5, o.fps); if (!o.ab) W.__last = await s.grab(); else { const cv = document.createElement('canvas'), x = cv.getContext('2d')!, a = await s.grabCanvas(); cv.width = a.width * 2 + 6; cv.height = a.height; x.drawImage(a, 0, 0); const k = G.outline.value; G.outline.value = 0; s.tick(1e-4); s.tick(1e-4); x.drawImage(await s.grabCanvas(), a.width + 6, 0); G.outline.value = k; W.__last = cv.toDataURL('image/png'); } const i = (s.r as any).info.render; return { calls: i.drawCalls ?? i.calls, tris: i.triangles };
  };
  W.__grab = async () => W.__last ?? s.grab(); W.__ready = true;
})().catch((e) => { console.error(e.stack || e); W.__failed = true; });
