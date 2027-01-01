// Things that stand between the lens and the one being watched step aside: they dissolve into a fine screen of dots.
import { cameraPosition, dot, float, interleavedGradientNoise, length, max, positionWorld, screenCoordinate, smoothstep, step } from 'three/tsl';
import { G } from './globals';
import type { N } from './tsl';

/** true where a surface may be drawn. wide: how far from the line of sight it starts to go and is gone (m); close: the same for the distance to the lens; keep: how much of it always stays */
export const peeking = (on: N = G.peek.w, wide: [number, number] = [0.95, 0.35], close: [number, number] = [1.7, 0.9], keep = 0): N => {
  const P: N = positionWorld, C: N = cameraPosition, A: N = G.peek.xyz.sub(C), L: N = length(A), d: N = A.div(L), q: N = P.sub(C), t: N = dot(q, d), off: N = length(q.sub(d.mul(t))), k: N = max(smoothstep(wide[0], wide[1], off).mul(step(t, L.sub(0.55))), smoothstep(close[0], close[1], length(q))).mul(on).mul(float(1 - keep)); return interleavedGradientNoise(screenCoordinate.xy).greaterThan(k.mul(1.02));
};
/** the same for creatures, only while he is being played: big ones must not hide him, but a trace of them stays */
export const clearing = () => peeking(G.clearing, [0.85, 0.30], [2.3, 1.2], 0.14);
