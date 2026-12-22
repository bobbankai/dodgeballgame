// What every surface leaves behind for the later passes: view normal, kind of thing, and one over its depth. The
// inverse averages sensibly when the samples of a pixel are merged, so outlines against far things stay clean.
import { vec4, float, max } from './tsl';
export const ID = { env: 0, foliage: .25, water: .5, face: .75, body: 1 };
export const gbuf = (n: any, id: any, z: any) => vec4(n.x, n.y, id, float(1).div(max(z, .02)));
export const depthOf = (a: any) => float(1).div(max(a.w, 1e-5));
