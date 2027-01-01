// Dev only: contact sheets of clips and moves. __sheet({clip, times, views:[[yaw,dist,y]], w, h, fov, face})
import * as THREE from 'three/webgpu';
import { Stage } from '../src/render/stage';
import { CelMaterial } from '../src/render/cel';
import { loadLibrary, LIB } from '../src/anim/clip';
import { makeLior } from '../src/chars/lior';
import { Blade } from '../src/chars/blade';
const W: any = window, q = new URLSearchParams(location.search);
(async () => {
  const s = new Stage(); await s.init(document.body, { quality: 'low' }); await loadLibrary(); const a = await makeLior(); a.addTo(s.scene);
  s.setMood({ ...s.mood, keyI: 1.5, key: '#ffe9cf', keyAt: [35, 45], amb: 2.2, up: '#5c6a86', down: '#2a2c38', fog: [0, 100, 0, 0], sky: { ...s.mood.sky, zen: '#3b4252', hor: '#6b7488', gnd: '#3a3e49', cov: 0, sunI: 0, corona: 0, glowAmt: 0 }, vignette: 0, bloom: 0.25, rimI: 0.8 });
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new CelMaterial({ kind: 'ground', color: '#6d7280', detail: 0.4 })); gr.receiveShadow = true; s.scene.add(gr); const grid = new THREE.GridHelper(20, 20, 0x222833, 0x3a4150); grid.position.y = 0.002; s.scene.add(grid);
  let moves: any = {}; const load = async () => { moves = await import(/* @vite-ignore */ './moves.ts?' + Date.now()).catch((e) => { console.warn(String(e)); return {}; }); }; if (!q.has('nomoves')) await load();
  s.focus.set(0, 1, 0); s.shadowRange = 4; W.__s = s; W.__a = a; W.__LIB = LIB; const blade = new Blade(a); W.__blade = blade;
  W.__sheet = async (o: any) => {
    const w = o.w ?? 220, h = o.h ?? 300, views = o.views ?? [[0.5, 4.6, 0.95]], clip = o.clip ? (moves.MOVES?.[o.clip] ?? o.clip) : null, times: number[] = o.times, c = document.createElement('canvas'); c.width = w * times.length; c.height = h * views.length; const g = c.getContext('2d')!; s.resize(w, h); s.cam.fov = o.fov ?? 26; s.cam.updateProjectionMatrix();
    a.anim.clear(); a.at(0, 0, 0, 0); a.look.at = null; a.face?.set('neutral', 1, 0); a.settle(); if (clip) a.play(clip, { fade: 0, loop: o.loop }); a.anim.loco = o.loco !== undefined ? a.loco : undefined; if (o.loco !== undefined) a.loco.speed = o.loco; blade.show(o.blade ?? 0); blade.flip(!!o.flip); if (o.setup) (0, eval)(o.setup)(a, s, THREE); let t = 0; a.update(0); s.tick(0);
    for (let i = 0; i < times.length; i++) { while (t < times[i] - 1e-6) { const d = Math.min(1 / 60, times[i] - t); a.update(d); s.tick(d); t += d; } for (let k = 0; k < views.length; k++) { const hp = o.still ? new THREE.Vector3() : a.worldPos('hips'); let [y, D, hy, x = 0, z = 0] = views[k]; x += hp.x; z += hp.z; s.cam.position.set(x + Math.sin(y) * D, hy, z + Math.cos(y) * D); s.cam.lookAt(x, hy, z); s.focus.set(x, 1, z); g.drawImage(await s.grabCanvas(), i * w, k * h, w, h); g.fillStyle = '#ffe'; g.font = '11px monospace'; if (!k) g.fillText(times[i].toFixed(2), i * w + 4, 12); } }
    W.__last = c.toDataURL('image/png');
  };
  W.__reload = load; W.__grab = async () => W.__last ?? s.grab(); W.__ready = true;
})().catch((e) => { console.error(e.stack || e); W.__failed = true; });
