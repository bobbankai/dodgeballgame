// The chapters in order, fetched when they are needed.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { Chapter } from './teller';
import type { World } from '../game/types';
import { look } from '../render/stage';

export const BOOK: Record<number, () => Promise<Chapter>> = {
  1: () => import('./ch1').then((m) => m.ch1),
};
/* until it is finished the prologue only opens when asked for: ?at=0 */ if (/[?&]at=0/.test(globalThis.location?.search ?? '')) BOOK[0] = () => import('./ch0').then((m) => m.ch0);
/** behind the title: the field, and him in it, looking the way it went down. The sky on the left is kept clear for the words */
export async function titleCut(g: Game, W: World) {
  const { open, stand } = await import('../cine/kit'), a = g.lior, c = open(g, 'backdrop', new THREE.Vector3(0.6, 0, -84), 7), t0 = g.stage.time, T = () => g.stage.time - t0;
  c.skippable = false; c.at(0, () => { g.stage.setMood((W as any).moods.day); a.show(true); a.anim.clear(); a.loco.speed = 0; a.loco.idle = 'Idle'; stand(c, g, a, 0, 0, 4); a.settle(); a.look.at = c.w(3, 14, 60); a.look.w = 0.7; });
  c.shot(0, { p: () => c.w(0.42 + Math.sin(T() * 0.09) * 0.16, 0.36 + Math.sin(T() * 0.13) * 0.05, -3.45 + Math.sin(T() * 0.07) * 0.12), l: () => c.w(1.9 + Math.sin(T() * 0.09) * 0.1, 2.62, 6), fov: 44, hand: 0.08, ap: 0.012, range: 10, focus: () => c.w(0, 1.4, 0), peek: false, sh: 14, sc: [0, 2, 4] }); c.at(36000, () => {}); c.world = () => { look.letterbox.value = 0; }; return c;
}
export async function backdrop(g: Game) { const { above } = await import('../world/above'); g.world = await above(g.stage, g.fx); void g.scene('backdrop', await titleCut(g, g.world), { skippable: false }); }
export async function playScene(_g: Game, _id: string) { void THREE; }
