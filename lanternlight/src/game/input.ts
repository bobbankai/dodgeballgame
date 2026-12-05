// Lane input from the keyboard (arrows plus WASD or DFJK) and from touch: a full-screen
// hitbox split into four columns, multi-touch, where sliding a finger into the next column
// moves the press with it.

import { options } from '../save';

export type LaneHandler = (lane: number, down: boolean, stamp: number) => void;

const ARROWS: Record<string, number> = { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };
const WASD: Record<string, number> = { KeyA: 0, KeyS: 1, KeyW: 2, KeyD: 3 };
const DFJK: Record<string, number> = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };

export function laneForKey(code: string): number {
  if (code in ARROWS) return ARROWS[code];
  const set = options.keys === 'dfjk' ? DFJK : WASD;
  return code in set ? set[code] : -1;
}

export class LaneInput {
  enabled = false;
  private keyDown = new Set<string>();
  private touches = new Map<number, number>();
  private laneCount = [0, 0, 0, 0];

  constructor(private readonly handler: LaneHandler, private readonly hitbox: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const lane = laneForKey(e.code);
      if (lane < 0) return;
      e.preventDefault();
      if (e.repeat || this.keyDown.has(e.code)) return;
      this.keyDown.add(e.code);
      this.change(lane, 1, e.timeStamp);
    });
    window.addEventListener('keyup', (e) => {
      if (!this.keyDown.has(e.code)) return;
      this.keyDown.delete(e.code);
      const lane = laneForKey(e.code);
      if (lane >= 0) this.change(lane, -1, e.timeStamp);
    });
    window.addEventListener('blur', () => this.releaseAll());

    const laneAt = (x: number): number => {
      const r = hitbox.getBoundingClientRect();
      return Math.max(0, Math.min(3, Math.floor(((x - r.left) / r.width) * 4)));
    };
    hitbox.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      const lane = laneAt(e.clientX);
      this.touches.set(e.pointerId, lane);
      this.change(lane, 1, e.timeStamp);
    });
    hitbox.addEventListener('pointermove', (e) => {
      const old = this.touches.get(e.pointerId);
      if (old === undefined) return;
      const lane = laneAt(e.clientX);
      if (lane !== old) {
        this.touches.set(e.pointerId, lane);
        this.change(old, -1, e.timeStamp);
        this.change(lane, 1, e.timeStamp);
      }
    });
    const up = (e: PointerEvent) => {
      const old = this.touches.get(e.pointerId);
      if (old === undefined) return;
      this.touches.delete(e.pointerId);
      this.change(old, -1, e.timeStamp);
    };
    hitbox.addEventListener('pointerup', up);
    hitbox.addEventListener('pointercancel', up);
    hitbox.addEventListener('lostpointercapture', up);
    hitbox.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** a lane is held while any key or finger holds it */
  private change(lane: number, d: number, stamp: number): void {
    const before = this.laneCount[lane] > 0;
    this.laneCount[lane] = Math.max(0, this.laneCount[lane] + d);
    const after = this.laneCount[lane] > 0;
    if (before !== after) {
      const col = this.hitbox.children[lane] as HTMLElement | undefined;
      col?.classList.toggle('on', after);
      this.handler(lane, after, stamp);
    }
  }

  held(lane: number): boolean { return this.laneCount[lane] > 0; }

  releaseAll(): void {
    for (let l = 0; l < 4; l++) {
      if (this.laneCount[l] > 0) { this.laneCount[l] = 1; this.change(l, -1, performance.now()); }
    }
    this.keyDown.clear();
    this.touches.clear();
  }
}
