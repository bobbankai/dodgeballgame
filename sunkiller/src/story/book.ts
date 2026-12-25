// The chapters in order, fetched when they are needed.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { Chapter } from './teller';
import { look } from '../render/stage';

export const BOOK: Record<number, () => Promise<Chapter>> = {
  1: () => import('./ch1').then((m) => m.ch1),
};
/* until it is finished the prologue only opens when asked for: ?at=0 */ if (/[?&]at=0/.test(globalThis.location?.search ?? '')) BOOK[0] = () => import('./ch0').then((m) => m.ch0);
/** behind the title: the field, and him in it, looking the way it went down */
export async function backdrop(g: Game) {
  const [{ above }, { open, stand }] = await Promise.all([import('../world/above'), import('../cine/kit')]); const W = (g.world = await above(g.stage, g.fx)), a = g.lior, c = open(g, 'backdrop', new THREE.Vector3(0.6, 0, -84), 7), t0 = g.stage.time, T = () => g.stage.time - t0;
  c.skippable = false; c.at(0, () => { g.stage.setMood(W.moods.day); a.show(true); a.anim.clear(); a.loco.speed = 0; a.loco.idle = 'Idle'; stand(c, g, a, 0, 0, 4); a.settle(); a.look.at = c.w(3, 14, 60); a.look.w = 0.7; });
  c.shot(0, { p: () => c.w(1.7 + Math.sin(T() * 0.09) * 0.45, 0.78 + Math.sin(T() * 0.13) * 0.08, -4.3), l: () => c.w(-1.35 + Math.sin(T() * 0.09) * 0.2, 2.35, 8), fov: 36, hand: 0.10, ap: 0.012, range: 10, focus: () => c.w(0, 1.4, 0), sh: 14, sc: [0, 2, 4] }); c.at(36000, () => {}); c.world = () => { look.letterbox.value = 0; }; void g.scene('backdrop', c, { skippable: false });
}
export async function playScene(_g: Game, _id: string) { void THREE; }
