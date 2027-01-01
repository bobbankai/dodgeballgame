// A broken column that is really there: it stands in the way, until something goes through it.
import * as THREE from 'three/webgpu';
import type { Fx } from '../vfx/fx';
import type { Place } from './kit';
import type { Solid } from '../game/types';

export class Column {
  p: THREE.Vector3; broken = false; solid: Solid; private go: (() => void) & { off: () => void };
  /** `yaw` (radians): the way whatever is meant to hit it one day travels */
  constructor(place: Place, private fx: Fx, x: number, z: number, public yaw: number, public s = 1.12) { this.p = new THREE.Vector3(x, place.ground(x, z), z); this.solid = place.round(x, z, 0.62 * s); this.go = this.make('body', yaw); place.off.push(() => this.go.off()); }
  private make(kind: 'body' | 'top', yaw: number) { return this.fx.column(kind, { p: this.p, yaw, s: this.s, life: 60, keep: true }); }
  /** whole again */ mend() { if (this.broken) { this.go.off(); this.go = this.make('body', this.yaw); } this.broken = false; this.solid.on = true; }
  /** something goes through it (`body`) or takes the upper half (`top`), travelling this way */
  smash(kind: 'body' | 'top' = 'body', yaw = this.yaw) { if (this.broken) return; this.broken = true; if (kind === 'body') this.solid.on = false; if (kind !== 'body' || Math.abs(yaw - this.yaw) > 1e-3) { this.go.off(); this.go = this.make(kind, yaw); } this.go(); }
}
