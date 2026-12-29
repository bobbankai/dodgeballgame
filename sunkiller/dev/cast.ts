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
  W.__day = day; W.__line = async (o: any) => {
    const w = o.w ?? 1200, h = o.h ?? 640; s.resize(w, h); s.setMood(o.night ? night : day); s.cam.fov = o.fov ?? 24; s.cam.updateProjectionMatrix(); for (const a of Object.values(cache)) a.show(false); const list: Actor[] = []; for (const f of o.who) list.push(cache[f] ??= new Actor(await loadGlb(f), { name: f, walk: false }));
    list.forEach((a, i) => { a.addTo(s.scene); a.show(true); a.at((i - (list.length - 1) / 2) * (o.gap ?? 0.95), 0, 0, o.turn ?? 0); a.anim.clear(); const c = o.clip ? (Array.isArray(o.clip) ? o.clip[i % o.clip.length] : o.clip) : 'Idle'; a.play(MOVES[c] ?? c, { fade: 0, loop: true }); if (o.feel) a.feel(Array.isArray(o.feel) ? o.feel[i % o.feel.length] : o.feel, 1, 0); if (a.face) { a.face.auto = !o.feel; } });
    const [y, D, cy, ty] = o.view ?? [0, 6, 1, 0.9]; for (let t = 0; t < (o.t ?? 0.8); t += 1 / 60) { for (const a of list) a.update(1 / 60); s.tick(1 / 60); } if (o.setup) (0, eval)('(' + o.setup + ')')(list, s, THREE); s.cam.position.set(Math.sin(y) * D, cy, Math.cos(y) * D); s.cam.lookAt(0, ty, 0); s.focus.set(0, 0.8, 0); for (const a of list) a.update(0); s.tick(0); W.__last = await s.grab();
  };
  W.__grab = async () => W.__last ?? s.grab(); W.__ready = true;
})().catch((e) => { console.error(e.stack || e); W.__failed = true; });
import { person } from '../src/chars/cast';
import { Ride } from '../src/chars/ride';
W.__ride = async (o: any = {}) => {
  const s = W.__s as Stage, A = await person(o.a ?? 'liorc'), B = await person(o.b ?? 'orli'), w = o.w ?? 420, h = o.h ?? 480, V: number[][] = o.views ?? [[0.6, 3.2, 1.0, 0.75]], T: number[] = o.times ?? [1], cv = document.createElement('canvas'); cv.width = w * T.length; cv.height = h * V.length; const g = cv.getContext('2d')!; s.resize(w, h); W.__day && s.setMood(W.__day); for (const x of [A, B]) { x.addTo(s.scene); x.show(true); } A.at(0, 0, 0, 0); A.anim.clear(); A.loco.speed = o.v ?? 1.1; A.loco.fwd = o.fwd ?? ['CarryWalk', 'WalkM']; const r = new Ride(A, B); W.__r = r; if (o.setup) (0, eval)('(' + o.setup + ')')(A, B, r); let t = 0;
  for (let i = 0; i < T.length; i++) { while (t < T[i]) { A.update(1 / 60); s.tick(1 / 60); t += 1 / 60; } for (let k = 0; k < V.length; k++) { const [y, D, cy, ty] = V[k]; s.cam.fov = o.fov ?? 24; s.cam.updateProjectionMatrix(); s.cam.position.set(Math.sin(y) * D, cy, Math.cos(y) * D); s.cam.lookAt(0, ty, 0); s.focus.set(0, 0.8, 0); s.tick(0); g.drawImage(await s.grabCanvas(), i * w, k * h, w, h); } } W.__last = cv.toDataURL('image/png');
};
import { loadMore } from '../src/anim/clip';
import * as hesperMoves from '../src/foes/hesper_moves';
/** someone with a lance, doing something: columns are moments, rows are views. o: who, clip (name or move), times, views [[yaw, dist, height, look height]], both {at, w} */
W.__lance = async (o: any = {}) => {
  const s = W.__s as Stage; await loadMore('duel'); const A = await person(o.who ?? 'hesper') as any, w = o.w ?? 240, h = o.h ?? 300, V: number[][] = o.views ?? [[0.7, 6.2, 1.3, 1.15], [-1.2, 6.2, 1.3, 1.15]], T: number[] = o.times ?? [0, 0.3, 0.6, 0.9, 1.2, 1.5], cv = document.createElement('canvas'); cv.width = w * T.length; cv.height = h * V.length; const g = cv.getContext('2d')!; s.resize(w, h); s.setMood(W.__day); A.addTo(s.scene); A.show(true); A.at(0, 0, 0, 0); A.anim.clear(); A.hands = {}; A.loco.speed = 0;
  A.lance.group.position.set(0, 0, o.slide ?? 0); A.both = o.both === null ? null : { at: null, w: 1, ...(o.both ?? {}) }; A.play((hesperMoves as any)[o.clip] ?? o.clip, { fade: 0, at: o.from ?? 0, loop: !!o.loop, speed: 1 }); A.update(1e-4); A.settle(); if (o.setup) (0, eval)('(' + o.setup + ')')(A, s); let t = o.from ?? 0; const p = new THREE.Vector3();
  for (let i = 0; i < T.length; i++) { while (t < T[i]) { A.update(1 / 60); s.tick(1 / 60); t += 1 / 60; } A.worldPos('hips', p); for (let k = 0; k < V.length; k++) { const [y, D, cy, ty] = V[k]; s.cam.fov = o.fov ?? 30; s.cam.updateProjectionMatrix(); s.cam.position.set(p.x + Math.sin(y) * D, cy, p.z + Math.cos(y) * D); s.cam.lookAt(p.x, ty, p.z); s.focus.set(p.x, 0.8, p.z); s.tick(0); g.drawImage(await s.grabCanvas(), i * w, k * h, w, h); } g.fillStyle = '#fff'; g.font = '12px monospace'; g.fillText(T[i].toFixed(2), i * w + 4, 14); } W.__last = cv.toDataURL('image/png');
};
/** somebody's left hand from near: a column for every [finger preset, 'fingers/palm'], a row for every view [yaw, height angle, distance] round it, degrees and metres */
W.__hands = async (o: any = {}) => {
  const s = W.__s as Stage, A = o.who === 'lior' ? await (await import('../src/chars/lior')).makeLior() : await person(o.who ?? 'orli'), w = o.w ?? 420, h = o.h ?? 420, V: number[][] = o.views ?? [[20, 50, 0.42], [-60, 15, 0.42]], L: [string, string][] = o.poses ?? [['relax', 'f/d'], ['fist', 'f/d']], cv = document.createElement('canvas'); cv.width = w * L.length; cv.height = h * V.length; const g = cv.getContext('2d')!; s.resize(w, h); s.setMood(W.__day); A.addTo(s.scene); A.show(true); A.at(0, 0, 0, 0); A.anim.clear(); A.loco.speed = 0; const H = A.body.hipH, p = new THREE.Vector3(), c = new THREE.Vector3(); (A as any).__o = o; if (o.setup) (0, eval)('(' + o.setup + ')')(A, s);
  for (let i = 0; i < L.length; i++) {
    const at = new THREE.Vector3(...((o.at ?? [0.20, 1.12, 0.42]) as [number, number, number])).multiplyScalar(H); A.hold('L', at, L[i][1]); A.hands.L!.fingers = L[i][0]; A.hold('R', at.clone().setX(-at.x), L[i][1]); A.hands.R!.fingers = L[i][0]; for (let k = 0; k < 40; k++) A.update(1 / 60); A.settle(); for (let k = 0; k < 4; k++) { A.update(1 / 60); s.tick(1 / 60); }
    A.worldPos('hand' + (o.side ?? 'L'), p); A.worldPos('middle1' + (o.side ?? 'L'), c); p.lerp(c, o.mid ?? 0.8); for (let k = 0; k < V.length; k++) { const [y, e, D] = V[k], a = (y * Math.PI) / 180, b = (e * Math.PI) / 180; s.cam.fov = o.fov ?? 24; s.cam.updateProjectionMatrix(); s.cam.position.set(p.x + Math.sin(a) * Math.cos(b) * D, p.y + Math.sin(b) * D, p.z + Math.cos(a) * Math.cos(b) * D); s.cam.lookAt(p); s.focus.copy(p); s.cutTo?.(); s.tick(0); g.drawImage(await s.grabCanvas(), i * w, k * h, w, h); } g.fillStyle = '#fff'; g.font = '13px monospace'; g.fillText(L[i].join(' '), i * w + 6, 16);
  } W.__last = cv.toDataURL('image/png');
};
/** where the lance goes in a clip: rows of [t, hips x z, right hand x y z, lantern x y z, point x y z, butt x y z], metres, from where the clip starts, facing +z */
W.__lanceTab = async (o: any = {}) => {
  await loadMore('duel'); const A = await person(o.who ?? 'hesper') as any, out: Record<string, number[][]> = {}, v = new THREE.Vector3(), P = (y: number) => { A.lance.group.localToWorld(v.set(0, y, 0)); return [v.x, v.y, v.z]; }, B3 = (b: string) => { A.worldPos(b, v); return [v.x, v.y, v.z]; };
  for (const name of o.clips) { const m = (hesperMoves as any)[name] ?? name; A.root.position.set(0, 0, 0); A.root.rotation.y = 0; A.root.updateMatrixWorld(true); A.anim.clear(); A.hands = {}; A.loco.speed = 0; A.lance.group.position.set(0, 0, o.slide ?? 0); A.both = null; A.play(m, { fade: 0, at: 0 }); A.update(1e-4); A.settle(); const dur = typeof m === 'string' ? A.anim.top.clip.dur : A.anim.top.clip.dur, rows: number[][] = []; const st = o.step ?? 0.05; for (let t = 0; t <= dur + 1e-6; t += st) { if (t > 0) for (let k = 0; k < 3; k++) A.update(st / 3); A.root.updateMatrixWorld(true); rows.push([t, ...B3('hips').filter((_, i) => i !== 1), ...B3('handR'), ...P(1.04), ...P(1.83), ...P(-0.94), ...(o.feet ? [...B3('footL'), ...B3('footR'), ...B3('head')] : [])].map((x) => +x.toFixed(2))); } out[name] = rows; }
  return out;
};
