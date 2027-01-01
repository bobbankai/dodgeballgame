// Dev only: photographs any cutscene. __cut('daybreak', {times:[...], cols, w, h, o}) makes a contact sheet.
import * as THREE from 'three/webgpu';
import { Stage, MOOD0, type Mood } from '../src/render/stage';
import { CelMaterial } from '../src/render/cel';
import { G } from '../src/render/globals';
import { look, resetLook } from '../src/render/post';
import { loadLibrary } from '../src/anim/clip';
import { makeLior } from '../src/chars/lior';
import { Blade } from '../src/chars/blade';
import { Fx } from '../src/vfx/fx';
import { Title, loadFonts } from '../src/cine/title';
import { trackTitle, type Ctx, type Foe } from '../src/cine/context';
import { Cut, stepTo } from '../src/cine/cut';
import { daybreak } from '../src/cine/daybreak';
const W: any = window, q = new URLSearchParams(location.search), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
(async () => {
  const s = new Stage(); await s.init(document.body, { quality: (q.get('q') as any) ?? 'low' }); await Promise.all([loadLibrary(), loadFonts()]); const lior = await makeLior(); lior.addTo(s.scene); const fx = new Fx(s); await fx.load(['burst', 'puff', 'ring', 'flame', 'wisp']); const title = new Title(s), blade = new Blade(lior), log: string[] = [];
  const night: Mood = { ...MOOD0, sky: { ...MOOD0.sky }, keyI: 0.75 };
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new CelMaterial({ kind: 'ground', color: '#3a3c49', detail: 0.7 })); gr.receiveShadow = true; s.scene.add(gr); const rk = new THREE.DodecahedronGeometry(1, 0); for (let i = 0; i < 60; i++) { const m = new THREE.Mesh(rk, new CelMaterial({ kind: 'world', color: '#474a59', detail: 0.6 })), a = i * 2.4, r = 6 + i * 0.9; m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); m.scale.set(0.3 + (i % 5) * 0.3, 0.2 + (i % 7) * 0.3, 0.4 + (i % 3) * 0.4); m.castShadow = m.receiveShadow = true; s.scene.add(m); }
  const beast = new THREE.Group(), bm = new CelMaterial({ kind: 'giant', color: '#15131c', glow: undefined as any }); void bm; const bmat = new CelMaterial({ kind: 'world', color: '#191722', detail: 0.4 }); const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.8, 4, 6, 16), bmat); body.position.y = 4; beast.add(body); for (const x of [-0.6, 0.6]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.16), new THREE.MeshBasicNodeMaterial({ color: '#cfe4ff' })); e.position.set(x, 5.6, -1.7); beast.add(e); } beast.traverse((o: any) => { o.castShadow = true; }); s.scene.add(beast);
  const ctx: Ctx = { stage: s, fx, snd: { say: () => 1, sfx: (n) => { log.push(n); }, music: () => {} }, lior, blade, title, trackTitle: trackTitle(title) };
  // every effect on a bare stage, a few at a time
  const bench = (o: any) => { const c = new Cut(s, fx, null); lior.show(false); beast.visible = false; c.shot(0, { p: o.p ?? [0, 3, 16], l: o.l ?? [0, 2.4, 0], fov: 36, ap: 0, hand: 0 }, o.dur ?? 3); c.at(0, () => (0, eval)('(' + o.f + ')')(fx, V, THREE, s)); c.end = () => { lior.show(true); beast.visible = true; }; return c; };
  const CUTS: Record<string, (o: any) => any> = { bench, daybreak: (o) => { beast.position.set(0, 0, 15); beast.visible = true; const foe: Foe = { pos: beast.position, height: 7, dist: 15 }; return daybreak(ctx, foe, o); } };
  W.__s = s; W.__a = lior; W.__fx = fx; W.__G = G; W.THREE = THREE; W.__log = log; W.__look = look; W.__blade = blade; W.__title = title; let c: any = null;
  W.__cut = async (name: string, o: any) => {
    const w = o.w ?? 480, h = o.h ?? 270, cols = o.cols ?? 4, T: number[] = o.times ?? Array.from({ length: o.n ?? 12 }, (_, i) => o.from + ((o.to - o.from) * i) / ((o.n ?? 12) - 1)); if (c) { c.skip(); fx.clear(); resetLook(); } s.resize(w, h); s.setMood(night); lior.show(true); lior.at(0, 0, 0, 0); s.time = 0; s.tick(0); c = CUTS[name](o.o ?? {}).begin(); const cv = document.createElement('canvas'); cv.width = w * cols; cv.height = h * Math.ceil(T.length / cols); const g = cv.getContext('2d')!;
    for (let i = 0; i < T.length; i++) { stepTo(c, s, T[i], o.fps ?? 60); if (o.lit) { look.exposure.value = o.lit; look.vignette.value = 0; look.letterbox.value = 0; } g.drawImage(await s.grabCanvas(), (i % cols) * w, Math.floor(i / cols) * h, w, h); g.fillStyle = '#fffa'; g.font = '11px monospace'; g.fillText(T[i].toFixed(2), (i % cols) * w + 4, Math.floor(i / cols) * h + 12); } W.__last = cv.toDataURL('image/png'); return c.dur;
  };
  W.__grab = async () => W.__last ?? s.grab(); W.__ready = true; void V;
})().catch((e) => { console.error(e.stack || e); W.__failed = true; });
