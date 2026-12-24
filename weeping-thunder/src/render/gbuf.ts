// What every surface leaves behind for the later passes, in two pictures: a small one that says which way it faces and what kind of thing it is, and, in the fourth
// number beside its colour, one over its distance. The inverse averages sensibly when the samples of a pixel are merged, so outlines against far things stay clean.
import * as THREE from 'three/webgpu'; import * as T from 'three/tsl'; import { vec4, float, max, output, common, clamp, smoothstep, abs } from './tsl'; import { U } from './env';
export const ID = { env: 0, foliage: .25, water: .5, face: .75, body: 1 };
/** `n`: the normal as the eye sees it (in whole steps, so that nought is kept exactly). `much`: how much of the pixel is covered, for leaves; the chip looks for it here. */
export const gbuf = (n: any, id: any, much: any = float(1)) => vec4(n.x.mul(127 / 255).add(128 / 255), n.y.mul(127 / 255).add(128 / 255), id, much);
/** The normal's first two numbers again. */
export const facing = (a: any) => a.xy.mul(255 / 127).sub(128 / 127);
export const depthOf = (a: any) => float(1).div(max(a.w, 1e-5));
class FragZ extends (THREE as any).Node { constructor() { super('float'); } generate(b: any) { return b.getFragCoord().replace(/\.xy$/, '.z'); } }
/** One over the distance, straight from the depth the chip has worked out anyway: no surface has to send it along. */
export const nearness = (T as any).nodeObject(new FragZ()).mul((U.depthK as any).x).add((U.depthK as any).y);
export const exposure = common(.6);
/** Where the lens is sharp, how deep that is, and whether it blurs at all (0..1). */ export const focus = common(6), focusR = common(3), dof = common(0);
/** How far out of focus something at this distance is: below nought before the sharp place, above it behind. A spot of light grows to `SPOT` of the picture's height. */ export const SPOT = .013, coc = (d: any) => clamp(d.sub(focus).div(focusR), -1, 1).mul(smoothstep(0, .25, abs(d.sub(focus)).div(focusR)));
/** The colour as it is kept. Each sample of a pixel is squeezed as the screen would show it before they are averaged, and opened again after (`opened`): a lamp's edge then has steps in between instead of stairs. */
export const kept = (near: any = nearness) => vec4(output.rgb.div(max(output.r, max(output.g, output.b)).mul(exposure).max(0).min(64).add(1)), near);
export const opened = (c: any) => c.rgb.div(float(1).sub(max(c.r, max(c.g, c.b)).mul(exposure)).max(1 / 65));
/** As far away as anything can be: the sky. */ export const FAR = float(1 / 5000);
