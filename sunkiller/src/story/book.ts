// The chapters in order, fetched when they are needed.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { Chapter } from './teller';
import { rad } from '../core/math';

export const BOOK: Record<number, () => Promise<Chapter>> = {
  1: () => import('./ch1').then((m) => m.ch1),
};
/** behind the title: the field, and him in it, looking the way it went down */
export async function backdrop(g: Game) {
  const { above } = await import('../world/above'); g.world = await above(g.stage, g.fx); const W = g.world, a = g.lior; g.stage.setMood(W.moods.day); a.show(true); a.at(0.6, W.ground(0.6, -84), -84, 7); a.anim.clear(); a.loco.speed = 0; a.loco.idle = 'Idle'; a.settle(); let t = 0; const c = g.stage.cam;
  g.always.push((dt) => { t += dt; a.update(dt); const u = Math.sin(t * 0.09); c.position.set(-1.9 + u * 0.5, W.ground(-1.9, -88.4) + 0.92 + Math.sin(t * 0.13) * 0.08, -88.6); c.fov = 34; c.updateProjectionMatrix(); c.lookAt(1.9 + u * 0.2, 2.75, -76); void rad; });
}
export async function playScene(_g: Game, _id: string) { void THREE; }
