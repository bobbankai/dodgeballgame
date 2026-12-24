// The player's hands: keyboard and mouse, gamepad, or thumbs on glass. Whatever was touched last is what the prompts show.
import * as THREE from 'three/webgpu';
import type { Action, IInput } from './types';
import { glass, h } from '../ui/dom';
import { ICON, type Glyph } from '../ui/glyphs';

const KEYS: Record<string, Action[]> = {
  KeyJ: ['attack'], KeyK: ['heavy'], Space: ['dodge', 'skip'], ShiftLeft: ['dodge'], ShiftRight: ['dodge'], KeyL: ['dodge'], KeyQ: ['lock'], Tab: ['lock'], KeyE: ['interact'], KeyF: ['interact'], Enter: ['interact', 'confirm', 'skip'], NumpadEnter: ['confirm'],
  Digit1: ['light1'], Digit2: ['light2'], Digit3: ['light3'], KeyZ: ['light1'], KeyX: ['light2'], KeyC: ['light3'], Escape: ['pause', 'back'], KeyP: ['pause'], Backspace: ['back'],
};
const PAD: Record<number, Action[]> = { 0: ['dodge', 'confirm', 'skip'], 1: ['interact', 'back'], 2: ['attack'], 3: ['heavy'], 4: ['light1'], 5: ['light2'], 6: ['light3'], 7: ['heavy'], 9: ['pause'], 10: ['dodge'], 11: ['lock'] };
const G_KB: Record<Action, Glyph> = { attack: { shape: 'mouse', text: 'l' }, heavy: { shape: 'mouse', text: 'r' }, dodge: { shape: 'wide', text: 'Space' }, lock: { shape: 'key', text: 'Q' }, interact: { shape: 'key', text: 'E' }, light1: { shape: 'key', text: '1' }, light2: { shape: 'key', text: '2' }, light3: { shape: 'key', text: '3' }, pause: { shape: 'key', text: 'Esc' }, skip: { shape: 'wide', text: 'Space' }, confirm: { shape: 'wide', text: 'Enter' }, back: { shape: 'key', text: 'Esc' } };
const G_PAD: Record<Action, [string, string]> = { attack: ['X', '□'], heavy: ['Y', '△'], dodge: ['A', '✕'], lock: ['R3', 'R3'], interact: ['B', '○'], light1: ['LB', 'L1'], light2: ['RB', 'R1'], light3: ['LT', 'L2'], pause: ['≡', '≡'], skip: ['A', '✕'], confirm: ['A', '✕'], back: ['B', '○'] };
const FIGHT = new Set<Action>(['attack', 'heavy', 'dodge', 'lock', 'interact', 'light1', 'light2', 'light3']);
const curve = (x: number) => { const a = Math.abs(x); return a < 0.14 ? 0 : Math.sign(x) * Math.pow((a - 0.14) / 0.86, 1.5); };

export class Input implements IInput {
  move = new THREE.Vector2(); look = new THREE.Vector2(); mode: 'kb' | 'pad' | 'touch' = 'kb'; enabled = true; /** told when the player changes hands */ onMode?: (m: 'kb' | 'pad' | 'touch') => void; /** may the mouse be captured now? */ wantLock = false; allowRumble = true;
  private src = new Map<string, Action[]>(); private hits = new Set<Action>(); private now = new Set<Action>(); private was = new Set<Action>(); private fresh = new Set<Action>(); private held = new Map<Action, number>(); private keys = new Set<string>(); private mx = 0; private my = 0; private sony = false; private pads = new Set<number>(); private drag = false; touch: Touch;
  constructor(private el: HTMLElement) {
    this.touch = new Touch(this); addEventListener('keydown', (e) => { if (e.repeat) return; const t = e.target as HTMLElement; if (t?.tagName === 'INPUT') return; if (KEYS[e.code] && this.wantLock) e.preventDefault(); if (/^(Key[WASD]|Arrow)/.test(e.code) && this.wantLock) e.preventDefault(); this.keys.add(e.code); this.to('kb'); if (KEYS[e.code]) this.press('k' + e.code, KEYS[e.code]); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); this.lift('k' + e.code); }); addEventListener('blur', () => { this.keys.clear(); this.src.clear(); this.touch.drop(); });
    el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') return; this.to('kb'); if (!this.wantLock) return; if (!document.pointerLockElement) { try { const p = el.requestPointerLock?.() as any; p?.catch?.(() => { this.drag = true; }); } catch { this.drag = true; } } this.press('m' + e.button, e.button === 0 ? ['attack'] : e.button === 2 ? ['heavy'] : ['lock']); });
    addEventListener('pointerup', (e) => { if (e.pointerType !== 'touch') this.lift('m' + e.button); }); addEventListener('mousemove', (e) => { if (document.pointerLockElement || (this.drag && e.buttons)) { this.mx += e.movementX; this.my += e.movementY; } }); el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('touchstart', () => this.to('touch'), { passive: true }); if (matchMedia?.('(pointer: coarse)').matches) this.to('touch');
  }
  private to(m: 'kb' | 'pad' | 'touch') { if (this.mode === m) return; this.mode = m; document.documentElement.dataset.hands = m; this.onMode?.(m); }
  press(id: string, a: Action[]) { this.src.set(id, a); for (const x of a) this.hits.add(x); }
  lift(id: string) { this.src.delete(id); }
  release() { try { document.exitPointerLock?.(); } catch { /* nothing to let go of */ } }
  down(a: Action) { return this.ok(a) && this.now.has(a); }
  pressed(a: Action) { return this.ok(a) && this.fresh.has(a); }
  released(a: Action) { return this.ok(a) && this.was.has(a) && !this.now.has(a); }
  heldFor(a: Action) { return this.down(a) ? this.held.get(a) ?? 0 : 0; }
  private ok(a: Action) { return this.enabled || !FIGHT.has(a); }
  /** forget everything pressed so far: the click that closed a menu should not swing a sword */
  flush() { this.hits.clear(); this.fresh.clear(); this.src.clear(); this.mx = this.my = 0; }
  glyph(a: Action): Glyph { if (this.mode === 'touch') return { shape: 'tap', text: '' }; if (this.mode === 'pad') { const t = G_PAD[a][this.sony ? 1 : 0]; return /3$/.test(t) ? { shape: 'stick', text: t } : { shape: t.length > 1 ? 'wide' : 'round', text: t }; } return G_KB[a]; }
  label(a: Action) { const g = this.glyph(a); return g.shape === 'tap' ? 'Tap' : g.shape === 'mouse' ? (g.text === 'l' ? 'Click' : 'Right-click') : g.text; }
  update(dt: number) {
    const k = this.keys; let x = 0, y = 0, lx = 0, ly = 0; if (k.has('KeyW')) y++; if (k.has('KeyS')) y--; if (k.has('KeyD')) x++; if (k.has('KeyA')) x--; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } if (k.has('AltLeft')) { x *= 0.5; y *= 0.5; }
    if (k.has('ArrowLeft')) lx -= 2.4 * dt; if (k.has('ArrowRight')) lx += 2.4 * dt; if (k.has('ArrowUp')) ly -= 1.4 * dt; if (k.has('ArrowDown')) ly += 1.4 * dt; lx += this.mx * 0.0024; ly += this.my * 0.0020; this.mx = this.my = 0;
    const gp = navigator.getGamepads?.() ?? []; let used = false; for (const g of gp) { if (!g?.connected) continue; this.sony = /054c|sony|dualshock|dualsense/i.test(g.id); const ax = curve(g.axes[0] ?? 0), ay = curve(g.axes[1] ?? 0), bx = curve(g.axes[2] ?? 0), by = curve(g.axes[3] ?? 0); if (ax || ay) { x = ax; y = -ay; used = true; } if (bx || by) { lx += bx * 3.1 * dt; ly += by * 1.9 * dt; used = true; } g.buttons.forEach((b, i) => { const id = 'p' + i, on = b.pressed || b.value > 0.4; if (on && !this.pads.has(i)) { this.pads.add(i); used = true; if (PAD[i]) this.press(id, PAD[i]); } else if (!on && this.pads.has(i)) { this.pads.delete(i); this.lift(id); } }); break; } if (used) this.to('pad');
    const t = this.touch; if (t.stick.lengthSq() > 0) { x = t.stick.x; y = t.stick.y; } lx += t.dx * 0.0058; ly += t.dy * 0.0042; t.dx = t.dy = 0;
    this.move.set(x, y); if (this.move.lengthSq() > 1) this.move.normalize(); this.look.set(lx, ly); if (!this.enabled) { this.move.set(0, 0); this.look.set(0, 0); }
    const w = this.was; this.was = this.now; w.clear(); for (const L of this.src.values()) for (const a of L) w.add(a); this.now = w; this.fresh.clear(); for (const a of this.hits) this.fresh.add(a); this.hits.clear(); for (const a of this.now) this.held.set(a, this.was.has(a) ? (this.held.get(a) ?? 0) + dt : 0);
  }
  rumble(strong: number, weak: number, ms: number) { if (!this.allowRumble) return; if (this.mode === 'pad') for (const g of navigator.getGamepads?.() ?? []) (g as any)?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); else if (this.mode === 'touch' && strong > 0.45) try { navigator.vibrate?.(Math.min(60, ms * 0.4)); } catch { /* not allowed here */ } }
}

/** thumbs: the left half is a stick that appears where it is touched, the right half turns the head, buttons sit under the right thumb */
class Touch {
  stick = new THREE.Vector2(); dx = 0; dy = 0; el: HTMLElement; private base: HTMLElement; private knob: HTMLElement; private sid = -1; private lid = -1; private sx = 0; private sy = 0; private px = 0; private py = 0; private btn: Record<string, HTMLElement> = {};
  constructor(private i: Input) {
    this.el = h('touch'); this.base = h('stick', '<i></i>'); this.knob = this.base.firstElementChild as HTMLElement; this.el.append(this.base); const mk = (id: Action, cls: string) => { const b = h('tb ' + cls, ICON[id as 'attack'] ?? '', 'button', { type: 'button', 'aria-label': id }); this.btn[id] = b; let last: [number, number] | null = null; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch { /* fine without */ } b.classList.add('on'); this.i.press('t' + id, [id]); last = [e.clientX, e.clientY]; }); b.addEventListener('pointermove', (e) => { if (!last) return; const x = e.clientX - last[0], y = e.clientY - last[1]; if (Math.hypot(x, y) > 1) { this.dx += x * 0.8; this.dy += y * 0.8; last = [e.clientX, e.clientY]; } }); const up = () => { b.classList.remove('on'); this.i.lift('t' + id); last = null; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); this.el.append(b); };
    mk('attack', 'big'); mk('heavy', 'hv'); mk('dodge', 'dg'); mk('lock', 'lk'); mk('light1', 'l1'); mk('light2', 'l2'); mk('light3', 'l3');
    this.el.addEventListener('pointerdown', (e) => { if (e.target !== this.el) return; e.preventDefault(); if (e.clientX < innerWidth * 0.46 && this.sid < 0) { this.sid = e.pointerId; const m = 64; this.sx = Math.max(m, Math.min(innerWidth - m, e.clientX)); this.sy = Math.max(m, Math.min(innerHeight - m, e.clientY)); this.base.style.transform = `translate(${this.sx}px,${this.sy}px)`; this.base.classList.add('on'); this.at(e.clientX, e.clientY); } else if (this.lid < 0) { this.lid = e.pointerId; this.px = e.clientX; this.py = e.clientY; } try { this.el.setPointerCapture(e.pointerId); } catch { /* fine without */ } });
    this.el.addEventListener('pointermove', (e) => { if (e.pointerId === this.sid) this.at(e.clientX, e.clientY); else if (e.pointerId === this.lid) { this.dx += e.clientX - this.px; this.dy += e.clientY - this.py; this.px = e.clientX; this.py = e.clientY; } });
    const up = (e: PointerEvent) => { if (e.pointerId === this.sid) { this.sid = -1; this.stick.set(0, 0); this.base.classList.remove('on'); } if (e.pointerId === this.lid) this.lid = -1; }; this.el.addEventListener('pointerup', up); this.el.addEventListener('pointercancel', up); this.el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  mount() { glass().append(this.el); }
  private at(x: number, y: number) { const R = 46; let ex = (x - this.sx) / R, ey = (y - this.sy) / R; const d = Math.hypot(ex, ey); if (d > 1.35) { this.sx += (ex / d) * (d - 1.35) * R; this.sy += (ey / d) * (d - 1.35) * R; this.base.style.transform = `translate(${this.sx}px,${this.sy}px)`; } if (d > 1) { ex /= d; ey /= d; } this.knob.style.transform = `translate(${ex * R}px,${ey * R}px)`; const m = Math.min(1, d), k = m < 0.16 ? 0 : (m - 0.16) / 0.84; this.stick.set(d ? (ex / Math.max(1e-3, Math.hypot(ex, ey))) * k : 0, d ? (-ey / Math.max(1e-3, Math.hypot(ex, ey))) * k : 0); }
  drop() { this.sid = this.lid = -1; this.stick.set(0, 0); this.base.classList.remove('on'); for (const k in this.btn) this.btn[k].classList.remove('on'); }
  /** which buttons make sense */
  set(on: boolean, armed: boolean, known: number, pips: number) { this.el.classList.toggle('show', on); if (!on) this.drop(); this.el.classList.toggle('bare', !armed); for (let i = 1; i <= 3; i++) { const b = this.btn['light' + i]; b.classList.toggle('no', known < i); b.classList.toggle('dim', pips < i - 1e-3); } }
}
