// Dev only: loads any GLB/VRM and renders it from a few angles.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const W: any = window;
const q = new URLSearchParams(location.search);
const files = (q.get('f') ?? '').split('|').filter(Boolean);
const r = new THREE.WebGPURenderer({ antialias: true });
r.setSize(innerWidth, innerHeight); document.body.append(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ?? '#8a93a0');
const cam = new THREE.PerspectiveCamera(+(q.get('fov') ?? 24), innerWidth / innerHeight, 0.05, 200);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 2.2));
const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(1.5, 3, 3); scene.add(d);
(async () => {
  await r.init();
  const roots: THREE.Object3D[] = [];
  for (const [i, f] of files.entries()) {
    const buf = await (await fetch(f)).arrayBuffer();
    const g = await new GLTFLoader().parseAsync(buf, '');
    g.scene.position.x = (i - (files.length - 1) / 2) * +(q.get('gap') ?? 1);
    if (q.get('face') === '1') g.scene.rotation.y = Math.PI;
    if (q.get('vc') !== '1') g.scene.traverse((o: any) => { if (o.material) { o.material.vertexColors = false; o.material.needsUpdate = true; } o.geometry?.deleteAttribute?.('color'); }); // colours hold shading data
    scene.add(g.scene); roots.push(g.scene);
  }
  W.__view = (yaw: number, dist: number, y: number, x = 0) => { cam.position.set(x + Math.sin(yaw) * dist, y, Math.cos(yaw) * dist); cam.lookAt(x, y, 0); };
  W.__THREE = THREE; W.__scene = scene; W.__cam = cam; W.__roots = roots;
  W.__view(0, +(q.get('d') ?? 6), +(q.get('y') ?? 0.85));
  const rt = new THREE.RenderTarget(innerWidth, innerHeight, { type: THREE.UnsignedByteType, samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  W.__grab = async () => {
    r.setRenderTarget(rt); r.render(scene, cam);
    const px: any = await r.readRenderTargetPixelsAsync(rt, 0, 0, rt.width, rt.height); r.setRenderTarget(null);
    const c = document.createElement('canvas'); c.width = rt.width; c.height = rt.height;
    const im = c.getContext('2d')!.createImageData(rt.width, rt.height);
    const stride = px.length / rt.height; // rows may be padded to 256 bytes
    for (let y = 0; y < rt.height; y++) im.data.set(px.subarray(y * stride, y * stride + rt.width * 4), y * rt.width * 4);
    for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
    c.getContext('2d')!.putImageData(im, 0, 0); return c.toDataURL('image/png');
  };
  W.__ready = true;
})().catch((e) => { console.error(e.stack || e); W.__failed = true; });
