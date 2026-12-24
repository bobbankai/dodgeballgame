// Dev only: line-ups. __line({who:['cast/orli6.glb'], gap, view:[yaw,dist,y,ty], clip, t, feel, w, h, fov, night})
import * as THREE from 'three/webgpu';
import { Stage } from '../src/render/stage';
import { CelMaterial } from '../src/render/cel';
import { loadGlb } from '../src/core/assets';
import { Actor } from '../src/chars/actor';
import { loadLibrary } from '../src/anim/clip';
import { MOVES } from './moves';
const W: any = window, q = new URLSearchParams(location.search);
(async () => {
  const s = new Stage(); await s.init(document.body, { quality: (q.get('q') as any) ?? 'medium' }); await loadLibrary();
  const day = { ...s.mood, keyI: 1.55, key: '#ffeeda', keyAt: [30, 40] as [number, number], amb: 2.1, up: '#5c6a86', down: '#2a2c38', fog: [0, 200, 0, 0] as any, sky: { ...s.mood.sky, zen: '#3b4252', hor: '#7b8498', gnd: '#3a3e49', cov: 0, sunI: 0, corona: 0, glowAmt: 0 }, vignette: 0, bloom: 0.2, rimI: 0.9 }, night = { ...s.mood };
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new CelMaterial({ kind: 'ground', color: '#6d7280', detail: 0.4 })); gr.receiveShadow = true; s.scene.add(gr); s.shadowRange = 4; const cache: Record<string, Actor> = {}; W.__s = s;
  W.__line = async (o: any) => {
    const w = o.w ?? 1200, h = o.h ?? 640; s.resize(w, h); s.setMood(o.night ? night : day); s.cam.fov = o.fov ?? 24; s.cam.updateProjectionMatrix(); for (const a of Object.values(cache)) a.show(false); const list: Actor[] = []; for (const f of o.who) list.push(cache[f] ??= new Actor(await loadGlb(f), { name: f, walk: false }));
    list.forEach((a, i) => { a.addTo(s.scene); a.show(true); a.at((i - (list.length - 1) / 2) * (o.gap ?? 0.95), 0, 0, o.turn ?? 0); a.anim.clear(); const c = o.clip ? (Array.isArray(o.clip) ? o.clip[i % o.clip.length] : o.clip) : 'Idle'; a.play(MOVES[c] ?? c, { fade: 0, loop: true }); if (o.feel) a.feel(Array.isArray(o.feel) ? o.feel[i % o.feel.length] : o.feel, 1, 0); if (a.face) { a.face.auto = !o.feel; } });
    const [y, D, cy, ty] = o.view ?? [0, 6, 1, 0.9]; for (let t = 0; t < (o.t ?? 0.8); t += 1 / 60) { for (const a of list) a.update(1 / 60); s.tick(1 / 60); } if (o.setup) (0, eval)('(' + o.setup + ')')(list, s, THREE); s.cam.position.set(Math.sin(y) * D, cy, Math.cos(y) * D); s.cam.lookAt(0, ty, 0); s.focus.set(0, 0.8, 0); for (const a of list) a.update(0); s.tick(0); W.__last = await s.grab();
  };
  W.__grab = async () => W.__last ?? s.grab(); W.__ready = true;
})().catch((e) => { console.error(e.stack || e); W.__failed = true; });
