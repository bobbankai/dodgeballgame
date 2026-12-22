// Keyboard and mouse, touch, gamepad: all become the same few intentions, remembered for a moment so early presses count.
export type Act = 'light' | 'heavy' | 'dodge' | 'jump' | 'guard' | 'form' | 'ult' | 'lock' | 'use' | 'pause' | 'next' | 'f1' | 'f2' | 'f3';
const KEYS: Record<string, Act> = { KeyJ: 'light', KeyK: 'heavy', ShiftLeft: 'dodge', ShiftRight: 'dodge', Space: 'jump', KeyF: 'guard', KeyL: 'guard', KeyE: 'use', KeyQ: 'form', KeyR: 'ult', Tab: 'lock', Escape: 'pause', KeyP: 'pause', Digit1: 'f1', Digit2: 'f2', Digit3: 'f3', Enter: 'next' };
const PAD: [number, Act][] = [[0, 'jump'], [1, 'dodge'], [2, 'light'], [3, 'heavy'], [4, 'guard'], [5, 'form'], [7, 'ult'], [6, 'guard'], [11, 'lock'], [9, 'pause'], [12, 'f1'], [15, 'f2'], [13, 'f3']];
export class Input {
  held = new Set<Act>(); private buf = new Map<Act, number>(); mx = 0; my = 0; lx = 0; ly = 0; private keys = new Set<string>(); touch = false; tx = 0; ty = 0; sens = 1; invert = false; enabled = true; pad = false; private padHeld = new Set<Act>(); any = 0; locked = false; now = 0; wantLock = false; /** The browser would not give us the mouse: look with the free pointer instead. */ free = false; private ex = 0; onAny: (() => void) | null = null;
  constructor(public el: HTMLElement) {
    addEventListener('keydown', e => { if (e.repeat) return; if (e.code === 'Tab' || e.code === 'Space') e.preventDefault(); this.keys.add(e.code); const a = KEYS[e.code]; if (a) this.press(a); this.pad = false; this.touch = false; this.poke(); }); addEventListener('keyup', e => { this.keys.delete(e.code); const a = KEYS[e.code]; if (a) this.release(a); }); addEventListener('blur', () => { this.keys.clear(); this.held.clear(); });
    el.addEventListener('mousedown', e => { if (this.touch) return; this.poke(); if (this.wantLock && document.pointerLockElement !== el) { try { (el.requestPointerLock() as any)?.catch?.(() => { this.free = true; }); } catch { this.free = true; } } this.press(e.button === 0 ? 'light' : e.button === 2 ? 'heavy' : 'lock'); }); addEventListener('mouseup', e => this.release(e.button === 0 ? 'light' : e.button === 2 ? 'heavy' : 'lock')); addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (this.touch) return; const on = document.pointerLockElement === el; if (on) this.free = false; const u = e.clientX / innerWidth; this.ex = this.free && this.wantLock && e.target === el ? u < .07 ? -1 : u > .93 ? 1 : 0 : 0; if (on || (this.free && this.wantLock) || e.buttons & 6) { this.lx += e.movementX * .0024 * this.sens; this.ly += e.movementY * .0022 * this.sens; } }); document.addEventListener('pointerlockerror', () => { this.free = true; }); document.addEventListener('mouseleave', () => { this.ex = 0; }); document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (was && !this.locked && this.wantLock) this.press('pause'); });
  }
  private poke() { this.any++; this.onAny?.(); }
  press(a: Act) { this.held.add(a); this.buf.set(a, this.now); } release(a: Act) { this.held.delete(a); }
  tapped() { this.poke(); }
  /** True once per press, if it happened within the last `w` seconds. */
  take(a: Act, w = .22) { const t = this.buf.get(a); if (t === undefined || !this.enabled || this.now - t > w) return false; this.buf.delete(a); return true; }
  peek(a: Act, w = .22) { const t = this.buf.get(a); return this.enabled && t !== undefined && this.now - t <= w; }
  is(a: Act) { return this.enabled && this.held.has(a); } clear() { this.buf.clear(); this.held.clear(); }
  update(dt: number) {
    this.now += dt; if (this.ex) this.lx += this.ex * dt * 2 * this.sens; let x = 0, y = 0; const k = this.keys; if (k.has('KeyW') || k.has('ArrowUp')) y += 1; if (k.has('KeyS') || k.has('ArrowDown')) y -= 1; if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1; if (k.has('KeyD') || k.has('ArrowRight')) x += 1; if (this.touch) { x += this.tx; y += this.ty; }
    const g = navigator.getGamepads ? [...navigator.getGamepads()].find(p => p && p.connected && p.mapping === 'standard') : null; if (g) { const dz = (v: number) => Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84; const gx = dz(g.axes[0]), gy = dz(g.axes[1]); x += gx; y -= gy; this.lx += dz(g.axes[2]) * dt * 3.2 * this.sens; this.ly += dz(g.axes[3]) * dt * 2.2 * this.sens; for (const [i, a] of PAD) { const on = g.buttons[i]?.pressed; if (on && !this.padHeld.has(a)) { this.padHeld.add(a); this.press(a); if (a === 'jump') { this.buf.set('use', this.now); this.buf.set('next', this.now); } this.pad = true; this.touch = false; this.poke(); } else if (!on && this.padHeld.has(a)) { this.padHeld.delete(a); this.release(a); } } if (gx || gy) this.pad = true; }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.mx = this.enabled ? x : 0; this.my = this.enabled ? y : 0;
  }
  look() { const r = [this.lx, this.ly * (this.invert ? -1 : 1)]; this.lx = this.ly = 0; return r; }
}
