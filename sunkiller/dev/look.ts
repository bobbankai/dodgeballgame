// Dev only: the hero under the real renderer.
import * as THREE from 'three/webgpu';
import { Stage, look } from '../src/render/stage';
import { CelMaterial, OutlineMaterial, Glow } from '../src/render/cel';
import { G } from '../src/render/globals';
import { loadGlb } from '../src/core/assets';
const W: any = window, q = new URLSearchParams(location.search);
(async () => {
  const s = new Stage(); await s.init(document.body, { quality: (q.get('q') as any) ?? 'medium', gl: q.has('gl') });
  const g = await loadGlb(q.get('f') ?? 'chars/lior.glb'), glow = new Glow(), T = g.textures; s.scene.add(g.scene); W.__glow = glow;
  const add: THREE.Object3D[] = [];
  g.scene.traverse((o: any) => { if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; const n = o.name;
    if (n === 'body') { o.material = new CelMaterial({ kind: 'char', map: T.body, emi: T.body_emi, glow, alphaTest: 0.5 }); add.push(o); }
    else if (n === 'face') { o.material = new CelMaterial({ kind: 'face', map: T.face, emi: T.face_emi, glow }); add.push(o); }
    else if (n === 'face_overlay') { o.material = new CelMaterial({ kind: 'overlay', map: T.overlay, glow }); o.castShadow = false; }
    else if (n === 'hair') { o.material = new CelMaterial({ kind: 'hair', map: T.hair, glow, alphaTest: 0.5 }); add.push(o); } });
  for (const o of add as any[]) { const m = o.clone(); m.material = new OutlineMaterial({ map: o.material.o.map, glow }); m.castShadow = false; if (m.isSkinnedMesh) m.bind(o.skeleton, o.bindMatrix); o.parent.add(m); }
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(80, 80, 1, 1).rotateX(-Math.PI / 2), new CelMaterial({ kind: 'ground', color: '#5a5f6a', detail: 0.8 })); gr.receiveShadow = true; s.scene.add(gr);
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 2.4, 1), new CelMaterial({ kind: 'world', color: '#7a6f66', detail: 0.7 })); box.position.set(1.8, 1.2, -1.6); box.castShadow = box.receiveShadow = true; s.scene.add(box);
  const l = s.lights.add({ radius: 7, intensity: 3, color: new THREE.Color('#ffb057') }); l.pos.set(1.1, 1.5, 0.9); G.blobs.array[0].set(0, 0, 0, 0.45);
  W.__s = s; W.__l = l; W.__look = look; W.__G = G; W.__THREE = THREE; W.__root = g.scene;
  W.__view = (yaw: number, d: number, y: number, x = 0) => { s.cam.position.set(x + Math.sin(yaw) * d, y, Math.cos(yaw) * d); s.cam.lookAt(x, y, 0); }; s.cam.fov = +(q.get('fov') ?? 26); s.cam.updateProjectionMatrix(); W.__view(0.3, 5, 1);
  s.focus.set(0, 1, 0); s.shadowRange = 5; s.tick(0.1); W.__grab = () => { s.tick(0); return s.grab(); }; W.__ready = true;
})().catch((e) => { console.error(e.stack || e); W.__failed = true; });
