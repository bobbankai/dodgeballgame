// Dev only: contact sheets of the giants. __sheet({file, clip, times, views:[[yaw,dist,y,ty]], w, h, fov, setup})
import * as THREE from 'three/webgpu';
import { Stage } from '../src/render/stage';
import { CelMaterial } from '../src/render/cel';
import { loadGlb } from '../src/core/assets';
import { Giant } from '../src/chars/giant';
import { loadLibrary } from '../src/anim/clip';
import { makeLior } from '../src/chars/lior';
const W: any = window, q = new URLSearchParams(location.search);
(async () => {
  const s = new Stage(); await s.init(document.body, { quality: (q.get('q') as any) ?? 'low' }); await loadLibrary(); const man = await makeLior(); man.addTo(s.scene); man.at(q.has('man') ? +q.get('man')! : 4, 0, 9, -160);
  const day = { ...s.mood, keyI: 1.7, key: '#ffe9cf', keyAt: [35, 42] as [number, number], amb: 2.4, up: '#5c6a86', down: '#2a2c38', fog: [0, 200, 0, 0] as any, sky: { ...s.mood.sky, zen: '#3b4252', hor: '#7b8498', gnd: '#3a3e49', cov: 0, sunI: 0, corona: 0, glowAmt: 0 }, vignette: 0, bloom: 0.25, rimI: 0.9 }, night = { ...s.mood };
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new CelMaterial({ kind: 'ground', color: '#6d7280', detail: 0.4 })); gr.receiveShadow = true; s.scene.add(gr); s.shadowRange = 22; const cache: Record<string, Giant> = {}; let g: Giant | null = null; W.__s = s;
  W.__sheet = async (o: any) => {
    const w = o.w ?? 300, h = o.h ?? 300, views = o.views ?? [[0.6, 46, 10, 9]], times: number[] = o.times ?? [0], cv = document.createElement('canvas'); if (g) g.remove(); g = cache[o.file] ??= new Giant(await loadGlb(o.file), { name: 'giant', ...(o.opts ?? {}) }); W.__g = g; g.addTo(s.scene); g.show(true); s.setMood(o.night ? night : day); s.resize(w, h); s.cam.fov = o.fov ?? 34; s.cam.updateProjectionMatrix(); gr.visible = !o.noground; cv.width = w * times.length; cv.height = h * views.length; const c = cv.getContext('2d')!; g.at(0, 0, 0, 0); if (o.clip) g.play(o.clip, { fade: 0 }); if (o.setup) (0, eval)('(' + o.setup + ')')(g, s, THREE); let t = 0; g.update(0); g.settle(); g.update(0); man.update(0); s.tick(0);
    for (let i = 0; i < times.length; i++) { while (t < times[i] - 1e-6) { const d = Math.min(1 / 60, times[i] - t); g.update(d); s.tick(d); man.update(d); t += d; } for (let k = 0; k < views.length; k++) { const [y, D, cy, ty, tx = 0, tz = 0] = views[k]; s.cam.position.set(tx + Math.sin(y) * D, cy, tz + Math.cos(y) * D); s.cam.lookAt(tx, ty, tz); s.focus.set(0, 6, 0); c.drawImage(await s.grabCanvas(), i * w, k * h, w, h); } c.fillStyle = '#fff'; c.font = '11px monospace'; c.fillText(times[i].toFixed(2), i * w + 4, 12); }
    W.__last = cv.toDataURL('image/png'); return Object.fromEntries(Object.entries(g.clips).map(([k, v]) => [k, +v.duration.toFixed(2)]));
  };
  W.__grab = async () => W.__last ?? s.grab(); W.__ready = true;
})().catch((e) => { console.error(e.stack || e); W.__failed = true; });
