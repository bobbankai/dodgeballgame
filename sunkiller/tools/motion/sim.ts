// Plays movements outside the browser exactly as the game does (animator, small life, planted feet) and writes them down for judging.
import * as THREE from 'three/webgpu';
import fs from 'node:fs';
import { Animator, Loco } from '../../src/anim/animator';
import { Feet } from '../../src/anim/feet';
import { B, Fk, NB, Pose, type Body } from '../../src/anim/rig';
import { LIB, type Clip } from '../../src/anim/clip';
import { bakeMove } from '../../src/anim/pose';
export { bodyOf, loadLib } from './measure';
export { MOVES } from '../../dev/moves';
import { MOVES } from '../../dev/moves';
const MAP = ['hips', 'upperLegL', 'upperLegR', 'spine', 'lowerLegL', 'lowerLegR', 'chest', 'footL', 'footR', 'upperChest', 'toesL', 'toesR', 'neck', 'shoulderL', 'shoulderR', 'head', 'upperArmL', 'upperArmR', 'lowerArmL', 'lowerArmR', 'handL', 'handR'], KEY = ['hips', 'head', 'handL', 'handR', 'footL', 'footR', 'toesL', 'toesR', 'chest', 'lowerArmL', 'lowerArmR'];
export interface Step { t: number; play?: string | any; at?: number; fade?: number; root?: boolean; speed?: number; loop?: boolean; free?: number; idle?: string; walk?: number; /** changes the running clip's speed */ rate?: number }
/** run a list of steps for `sec` seconds; feet = plant them as the game does */
export function sim(body: Body, steps: Step[], sec: number, feet = true) {
  const an = new Animator(body), lo = new Loco(); lo.body = body; an.loco = lo; const ft = new Feet(body), fk = new Fk(body), root = new THREE.Object3D(), rec: any = { h: body.hipH, q: [], p: [], w: [], tag: [] }, dt = 1 / 60, L = steps.slice().sort((a, b) => a.t - b.t); let i = 0; const r = (x: number) => Math.round(x * 1e5) / 1e5, v = new THREE.Vector3(), cache = new Map<any, Clip>();
  for (let f = 0; f < sec * 60; f++) { const t = f * dt; while (i < L.length && L[i].t <= t + 1e-6) { const s = L[i++]; if (s.idle) lo.idle = s.idle; if (s.walk !== undefined) lo.speed = s.walk; if (s.free !== undefined) an.free(s.free); if (s.rate !== undefined && an.top) an.top.speed = s.rate; if (s.play) { if (typeof s.play === 'string' && !LIB[s.play] && (MOVES as any)[s.play]) s.play = (MOVES as any)[s.play]; let c = typeof s.play === 'string' ? LIB[s.play] : cache.get(s.play); if (!c) cache.set(s.play, (c = bakeMove(s.play, body, 'm'))); an.play(c, { at: s.at, fade: s.fade ?? 0.2, root: s.root, speed: s.speed ?? 1, loop: s.loop }); } }
    const P = an.update(dt); fk.run(P); root.updateMatrixWorld(); if (feet) { ft.update(dt, P, fk, root.matrixWorld, undefined, an.stand(dt)); fk.run(P); }
    const q: number[] = []; for (const m of MAP) for (let e = 0; e < 4; e++) q.push(r(P.q[B[m] * 4 + e])); rec.q.push(q); rec.p.push([r(P.p.x + root.position.x), r(P.p.y), r(P.p.z + root.position.z)]); const w: number[] = []; for (const k of KEY) { fk.pos(k, v); w.push(r(v.x + root.position.x), r(v.y), r(v.z + root.position.z)); } rec.w.push(w); rec.tag.push(an.top?.clip.name ?? 'move');
    root.position.x += an.moved.x; root.position.z += an.moved.z + (an.top ? 0 : lo.speed * dt); }
  return { map: MAP, key: KEY, rec: { lior: rec } };
}
export { NB, Pose, fs };
