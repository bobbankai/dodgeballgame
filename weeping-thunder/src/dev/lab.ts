import * as THREE from 'three/webgpu';
import { figure, figuresInit, equip } from '../chars/figure'; import { CLIPS } from '../anim/animator';
import { Pipeline, Quality } from '../render/pipeline'; import { U, applyMood, lights } from '../render/env'; import { makeSky, tower } from '../render/sky'; import { ID } from '../render/toon';
import { Fn, vec4, vec3, vec2, positionWorld, normalWorld, normalize, cameraPosition, mrt, normalView, positionView, float, mix, dot, smoothstep } from '../render/tsl'; import { ambient, lampLight } from '../render/lit'; import { brush, nz } from '../render/noise';
const Q = new URLSearchParams(location.search);
export async function lab() {
  const canvas = document.querySelector('canvas')!; const r = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL: Q.has('gl') }); await r.init(); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .1, 900); const p = new Pipeline(r, scene, cam, (Q.get('quality') || 'high') as Quality);
  applyMood({ sun: [-140, 38], sunCol: 0xffe2b8, sunPow: 1.9, ambTop: 0x8fb4ff, ambBot: 0x6a5570, ambPow: .85, shade: 0x8a86d8, skyTop: 0x2f6fc4, skyMid: 0x8cc4ee, skyHor: 0xffe6c4, glow: 0xffc070, fog: 0xa9c4e6, fogSun: 0xffe0b0, fogDen: .012, cloud: .55 });
  const sky = makeSky(); scene.add(sky);
  const g: any = new THREE.MeshBasicNodeMaterial(); g.colorNode = Fn(() => { const P = positionWorld, N = normalize(normalWorld.add(vec3(brush(P.xz.mul(.22)).rg.sub(.5).mul(.35), 0).xzy)), V = normalize(cameraPosition.sub(P)); const b = mix(vec3(.30, .36, .16), vec3(.5, .42, .24), smoothstep(.4, .6, nz(P.xz.mul(.05)).r)); const s = p.shadow.at(P, N), l = smoothstep(-.05, .5, dot(N, U.sunDir)).mul(s); const lamp = lampLight(P, N, V, float(0), float(.2), float(0), float(20)); return vec4(b.mul(mix(ambient(N).mul(U.shadeTint).mul(1.2), ambient(N).add(U.sunCol.mul(U.sunPow)), l).add(lamp.rgb)), 1); })(); g.mrtNode = mrt({ aux: vec4(normalView.xy, ID.env, positionView.z.negate()) });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), g); scene.add(ground);
  figuresInit(p.shadow); const chars: any[] = []; const names = (Q.get('c') || 'kaito').split(','), strip = Q.get('strip'), n = strip ? +(Q.get('n') || 8) : names.length, gap = +(Q.get('gap') || .95);
  for (let i = 0; i < n; i++) { const nm = names[strip ? 0 : i], f = equip(await figure(nm)); scene.add(f.root); f.root.position.x = (i - (n - 1) / 2) * gap; f.root.rotation.y = +(Q.get('ry') || 0); (f as any).o = f.root; if (strip) { const c = CLIPS[strip], t0 = +(Q.get('t0') || 0), t1 = +(Q.get('t1') || c.dur); f.anim.play(strip, { t: t0 + (t1 - t0) * i / (n - 1), speed: 0 }); } else if (Q.has('pose')) f.anim.play(Q.get('pose')!, {}); else { f.anim.play('stand'); } if (Q.has('face')) f.setFace(Q.get('face')!); chars.push(f); }
  const at = (Q.get('cam') || '0,1.35,5.2').split(',').map(Number), to = (Q.get('to') || '0,.95,0').split(',').map(Number); cam.position.set(at[0], at[1], at[2]); cam.lookAt(to[0], to[1], to[2]); if (Q.get('fov')) cam.fov = +Q.get('fov')!;
  const W: any = window; W.lab = { tower, p, U, scene, cam, chars, lights, THREE, applyMood, frame }; let t = 0;
  function frame(dt = 1 / 30) { t += dt; (U.time as any).value = t; (U.realTime as any).value = t; sky.position.copy(cam.position); scene.updateMatrixWorld(); for (const c of chars) for (let k = 0; k < (Q.has('settle') && t < .05 ? 40 : 1); k++) c.update(k ? 1 / 60 : dt, t + k / 60); lights.update(dt, cam.position, new THREE.Vector3(0, 1, 0), t); p.resize(innerWidth, innerHeight, 1); p.render(new THREE.Vector3(0, 1, 0)); }
  if (!Q.has('test')) r.setAnimationLoop(() => frame()); W.ready = true;
}
