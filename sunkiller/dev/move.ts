// Dev only: film strips and motion trails of a body in motion.
// __run({who, script:'t,wx,wz,face|...', times | from,to,n, cols, w, h, fov, cam:[side,up,dist], trail:['handR',...]})
import * as THREE from 'three/webgpu';
import { Stage } from '../src/render/stage';
import { CelMaterial } from '../src/render/cel';
import { loadLibrary, LIB } from '../src/anim/clip';
import { makeLior } from '../src/chars/lior';
import { Mover } from '../src/anim/mover';
import { Blade } from '../src/chars/blade';
const W: any = window;
(async () => {
  const s = new Stage(); await s.init(document.body, { quality: 'low' }); await loadLibrary(); const a = await makeLior(); a.addTo(s.scene);
  s.setMood({ ...s.mood, keyI: 1.5, key: '#ffe9cf', keyAt: [35, 45], amb: 2.2, up: '#5c6a86', down: '#2a2c38', fog: [0, 100, 0, 0], sky: { ...s.mood.sky, zen: '#3b4252', hor: '#6b7488', gnd: '#3a3e49', cov: 0, sunI: 0, corona: 0, glowAmt: 0 }, vignette: 0, bloom: 0.25, rimI: 0.8 });
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new CelMaterial({ kind: 'ground', color: '#6d7280', detail: 0.4 })); gr.receiveShadow = true; s.scene.add(gr); const grid = new THREE.GridHelper(200, 400, 0x222833, 0x454d5c); grid.position.y = 0.002; s.scene.add(grid);
  const m = new Mover(a); let moves: any = {}; moves = await import('./moves.ts').catch(() => ({})); W.__s = s; W.__a = a; W.__m = m; W.__LIB = LIB; s.shadowRange = 4; const blade = new Blade(a);
  W.__run = async (o: any) => {
    const w = o.w ?? 200, h = o.h ?? 260, times: number[] = o.times ?? Array.from({ length: o.n }, (_, i) => o.from + ((o.to - o.from) * i) / (o.n - 1)), cols = o.cols ?? times.length, rows = Math.ceil(times.length / cols), c = document.createElement('canvas'); c.width = w * cols; c.height = h * rows; const g = c.getContext('2d')!; s.resize(w, h); s.cam.fov = o.fov ?? 26; s.cam.updateProjectionMatrix();
    const script = String(o.script ?? '0,0,0').split('|').map((x) => x.split(',').map((y) => (y === '' ? NaN : +y))), plays = (o.plays ?? []) as any[]; a.anim.clear(); a.at(0, 0, 0, o.yaw ?? 90); a.look.at = null; m.halt(); a.settle(); a.face?.set('resolve', 1, 0); blade.show(o.blade ?? 0); let t = 0, pi = 0; const [side, up, dist] = o.cam ?? [0, 0.95, 4.6], trail: Record<string, THREE.Vector3[]> = {}, v = new THREE.Vector3();
    const step = (dt: number) => { let k = script[0]; for (const q of script) if (q[0] <= t + 1e-6) k = q; while (pi < plays.length && plays[pi].t <= t + 1e-6) { const p = plays[pi++]; if (p.free !== undefined) a.anim.free(p.free); else a.play(moves.MOVES?.[p.clip] ?? p.clip, p.o); } const d = m.update(dt, k[1], k[2], { face: k[3] === undefined || Number.isNaN(k[3]) ? null : (k[3] * Math.PI) / 180 }); a.pos.x += d.x; a.pos.z += d.z; if (a.anim.top?.o.root && !(m as any).stop) { const M = a.anim.moved, y = a.yaw; a.pos.x += M.x * Math.cos(y) + M.z * Math.sin(y); a.pos.z += M.z * Math.cos(y) - M.x * Math.sin(y); } a.update(dt); t += dt; for (const b of o.trail ?? []) (trail[b] ??= []).push(a.worldPos(b, new THREE.Vector3())); };
    a.update(0); for (let i = 0; i < times.length; i++) { while (t < times[i] - 1e-6) { step(1 / 60); s.tick(1 / 60); } a.worldPos('hips', v); const cy = ((o.camYaw ?? 0) * Math.PI) / 180; s.cam.position.set(v.x + Math.sin(cy) * dist + side, up, v.z + Math.cos(cy) * dist); s.cam.lookAt(v.x, up, v.z); s.focus.set(v.x, 1, v.z); s.tick(0.0001); g.drawImage(await s.grabCanvas(), (i % cols) * w, Math.floor(i / cols) * h, w, h); g.fillStyle = '#ffe'; g.font = '11px monospace'; g.fillText(`${times[i].toFixed(2)} ${m.speed.toFixed(1)}`, (i % cols) * w + 4, Math.floor(i / cols) * h + 12); }
    W.__last = c.toDataURL('image/png'); W.__trail = trail;
  };
  W.__grab = async () => W.__last ?? s.grab(); W.__ready = true;
})().catch((e) => { console.error(e.stack || e); W.__failed = true; });
