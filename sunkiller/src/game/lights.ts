// The Lights in the player's hands: spend Radiance, and the picture is taken over by the scene, in this very place, with
// whoever is really standing there. Then it is given back without a cut.
import * as THREE from 'three/webgpu';
import type { Game } from './game';
import type { Foe, HitKind } from './types';
import type { Cut } from '../cine/cut';
import type { Ctx, Foe as Target } from '../cine/context';
import { clamp, wrapPi } from '../core/math';

type Make = (c: Ctx, foe: Target, o: { short?: boolean }) => Cut;
const V = () => new THREE.Vector3();
export interface LightDef { id: string; kind: HitKind; dmg: number; boss: number; /** how far it reaches from where it lands */ r: number; load: () => Promise<Make> }
export const LIGHTS: LightDef[] = [
  { id: 'daybreak', kind: 'daybreak', dmg: 14, boss: 13, r: 7, load: () => import('../cine/daybreak').then((m) => m.daybreak as Make) },
];
const made: Make[] = [];
/** so that the first press is as quick as the tenth */
export async function readyLights() { for (let i = 0; i < LIGHTS.length; i++) made[i] ??= await LIGHTS[i].load(); }

export class Caster {
  busy = false; private no = 0; constructor(public g: Game) {}
  update() {
    const g = this.g, i = g.input, p = g.hero; if (this.busy || g.player !== p || p.locked || !p.alive || g.cut) return; this.no -= 1 / 60; if (p.state === 'hurt' || p.state === 'down' || p.state === 'act') return;
    for (let k = 0; k < 3; k++) if (i.pressed(('light' + (k + 1)) as 'light1')) { if (g.data.lights <= k || !LIGHTS[k]) continue; if (p.light < k + 1 - 1e-3) { this.deny('Not enough Radiance'); continue; } if (!made[k]) { void readyLights(); continue; } const f = p.seek(24, 2.0) ?? g.foes.filter((x) => x.alive && x.targetable).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0]; if (!f || f.pos.distanceTo(p.pos) > 30) { this.deny('Nothing to aim at'); continue; } void this.cast(k, f); return; }
  }
  private deny(s: string) { if (this.no > 0) return; this.no = 1.2; this.g.audio.sfx('ui_back', { v: 0.6 }); this.g.hud.toast(s); }
  /** somewhere to stand, along a line, no nearer than `lo` and no further than `hi` */
  private stand(from: THREE.Vector3, d: THREE.Vector3, hi: number, lo: number) { const g = this.g, w = g.world, q = V(); for (let r = hi; r >= lo; r -= 0.5) { q.copy(from).addScaledVector(d, r); const y = w.ground(q.x, q.z, from.y + 1.5); if (!Number.isFinite(y) || y < -50 || Math.abs(y - from.y) > 2.2) continue; if (w.limit) { const l = { x: q.x, z: q.z }; w.limit(l); if (Math.hypot(l.x - q.x, l.z - q.z) > 0.05) continue; } if (w.solids.some((s) => s.on !== false && (s.y0 ?? -99) < y + 1 && (s.y1 ?? 99) > y + 0.3 && Math.hypot(s.x - q.x, s.z - q.z) < (s.r ?? Math.max(s.hx ?? 0, s.hz ?? 0)) + 0.5)) continue; return q.setY(y); } return null; }
  async cast(k: number, f: Foe) {
    const g = this.g, p = g.hero, D = LIGHTS[k]; this.busy = true; p.give(-(k + 1)); p.reset(); const big = f.height > 5, need = big ? 15 : 9, dir = V().copy(f.pos).sub(p.pos).setY(0); const d0 = dir.length(); if (d0 < 0.1) dir.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); dir.normalize(); let dist = d0; if (d0 < need) { const at = this.stand(f.pos.clone().setY(p.pos.y), dir.clone().negate(), need, Math.max(4, d0)); if (at) { dist = Math.hypot(at.x - f.pos.x, at.z - f.pos.z); p.tp(at); } } p.yaw = Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z); const past = this.stand(f.pos.clone().setY(p.pos.y), dir, big ? 21 : 8.5, big ? 9 : 2.5) ?? (big ? this.stand(f.pos.clone().setY(p.pos.y), dir, 8.5, 2.5) : null) ?? p.pos.clone();
    let hit = false; const seen = g.data.seen.includes(D.id), T: Target = { pos: f.pos.clone(), height: f.height, dist, end: past, update: (dt: number) => { if (hit) for (const x of g.foes) x.update(dt); }, at: (b) => { if (b !== 'hit' && b !== 'burn') return; if (hit) return; hit = true; for (const x of g.foes.slice()) { if (!x.alive) continue; const q = Math.hypot(x.pos.x - f.pos.x, x.pos.z - f.pos.z); if (x !== f && q > D.r + x.radius) continue; x.hurt({ dmg: x.boss ? D.boss : D.dmg * (x === f ? 1 : clamp(1.15 - q / (D.r * 1.6), 0.5, 1)), from: p.pos, kind: D.kind, knock: 2.5 }, 'heart'); } } } as Target;
    const c = made[k](g.ctx, T, { short: true }); await g.scene(D.id, c, { blend: 0.7, keepHud: false, skippable: true }); void seen; void wrapPi; this.busy = false; p.locked = false;
  }
}
