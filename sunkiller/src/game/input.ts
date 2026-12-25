// The player's hands: keyboard and mouse, gamepad, or thumbs on glass. Whatever was touched last is what the prompts show.
import * as THREE from 'three/webgpu';
import type { Action, IInput } from './types';
import { glass, h } from '../ui/dom';
import { ICON, type Glyph } from '../ui/glyphs';
import { clamp } from '../core/math';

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
  move = new THREE.Vector2(); look = new THREE.Vector2(); mode: 'kb' | 'pad' | 'touch' = 'kb'; enabled = true; /** told when the player changes hands */ onMode?: (m: 'kb' | 'pad' | 'touch') => void; /** may the mouse be captured now? */ wantLock = false; allowRumble = true; /** anything at all was touched since the frame before */ stirred = false; stir = false;
  private src = new Map<string, Action[]>(); private hits = new Set<Action>(); private now = new Set<Action>(); private was = new Set<Action>(); private fresh = new Set<Action>(); private held = new Map<Action, number>(); private keys = new Set<string>(); private mx = 0; private my = 0; private sony = false; private pads = new Set<number>(); private drag = false; touch: Touch;
  constructor(private el: HTMLElement) {
    this.touch = new Touch(this); addEventListener('keydown', (e) => { if (e.repeat) return; this.stir = true; const t = e.target as HTMLElement; if (t?.tagName === 'INPUT' || !(KEYS[e.code] || /^(Key[WASD]|Arrow|AltLeft)/.test(e.code))) return; if (this.wantLock) e.preventDefault(); this.keys.add(e.code); this.to('kb'); if (KEYS[e.code]) this.press('k' + e.code, KEYS[e.code]); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); this.lift('k' + e.code); }); addEventListener('blur', () => { this.keys.clear(); this.src.clear(); this.touch.forget(); }); document.addEventListener('visibilitychange', () => this.touch.forget()); addEventListener('orientationchange', () => this.touch.forget());
    el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; this.stir = true; this.to('kb'); if (!this.wantLock) return; if (!document.pointerLockElement) { try { const p = el.requestPointerLock?.() as any; p?.catch?.(() => { this.drag = true; }); } catch { this.drag = true; } } this.press('m' + e.button, e.button === 0 ? ['attack'] : e.button === 2 ? ['heavy'] : ['lock']); });
    addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') this.lift('m' + e.button); }); addEventListener('mousemove', (e) => { if (document.pointerLockElement || (this.drag && e.buttons)) { this.mx += e.movementX; this.my += e.movementY; } }); el.addEventListener('contextmenu', (e) => e.preventDefault());
    if (matchMedia?.('(pointer: coarse)').matches) this.to('touch');
  }
  /** whose hands these are now */ to(m: 'kb' | 'pad' | 'touch') { if (this.mode === m) return; this.mode = m; document.documentElement.dataset.hands = m; this.onMode?.(m); }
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
    this.stirred = this.stir; this.stir = false; const k = this.keys; let x = 0, y = 0, lx = 0, ly = 0; if (k.has('KeyW')) y++; if (k.has('KeyS')) y--; if (k.has('KeyD')) x++; if (k.has('KeyA')) x--; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } if (k.has('AltLeft')) { x *= 0.5; y *= 0.5; }
    if (k.has('ArrowLeft')) lx -= 2.4 * dt; if (k.has('ArrowRight')) lx += 2.4 * dt; if (k.has('ArrowUp')) ly -= 1.4 * dt; if (k.has('ArrowDown')) ly += 1.4 * dt; lx += this.mx * 0.0024; ly += this.my * 0.0020; this.mx = this.my = 0;
    const gp = navigator.getGamepads?.() ?? []; let used = false; for (const g of gp) { if (!g?.connected || (g.mapping !== 'standard' && g.axes.length < 4)) continue; const meant = this.mode === 'pad' || g.axes.slice(0, 4).some((a) => Math.abs(a) > 0.4); this.sony = /054c|sony|dualshock|dualsense/i.test(g.id); const ax = curve(g.axes[0] ?? 0), ay = curve(g.axes[1] ?? 0), bx = curve(g.axes[2] ?? 0), by = curve(g.axes[3] ?? 0); if (meant && (ax || ay)) { x = ax; y = -ay; used = true; } if (meant && (bx || by)) { lx += bx * 3.1 * dt; ly += by * 1.9 * dt; used = true; } g.buttons.forEach((b, i) => { const id = 'p' + i, on = b.pressed || b.value > 0.4; if (on && !this.pads.has(i)) { this.pads.add(i); used = this.stir = true; if (PAD[i]) this.press(id, PAD[i]); } else if (!on && this.pads.has(i)) { this.pads.delete(i); this.lift(id); } }); break; } if (used) this.to('pad');
    const t = this.touch; t.update(); if (t.stick.lengthSq() > 0) { x = t.stick.x; y = t.stick.y; } lx += t.dx * 0.0058; ly += t.dy * 0.0042; t.dx = t.dy = 0;
    this.move.set(x, y); if (this.move.lengthSq() > 1) this.move.normalize(); this.look.set(lx, ly); if (!this.enabled) { this.move.set(0, 0); this.look.set(0, 0); }
    const w = this.was; this.was = this.now; w.clear(); for (const L of this.src.values()) for (const a of L) w.add(a); this.now = w; this.fresh.clear(); for (const a of this.hits) this.fresh.add(a); this.hits.clear(); for (const a of this.now) this.held.set(a, this.was.has(a) ? (this.held.get(a) ?? 0) + dt : 0);
  }
  rumble(strong: number, weak: number, ms: number) { if (!this.allowRumble) return; if (this.mode === 'pad') for (const g of navigator.getGamepads?.() ?? []) (g as any)?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); else if (this.mode === 'touch' && strong > 0.45) try { navigator.vibrate?.(Math.min(60, ms * 0.4)); } catch { /* not allowed here */ } }
}

type Role = /** on the glass, nothing to do yet */ 'idle' | 'stick' | 'look' | 'button' | /** it belongs to a menu, a prompt, a page */ 'other';
interface Finger { id: number; x: number; y: number; /** where it landed */ x0: number; y0: number; /** the middle of its stick */ sx: number; sy: number; /** when it last moved */ t: number; role: Role; /** has been the stick before: keeps its middle */ was: boolean; b?: Action; /** landed on a prompt: a tap answers it, a push walks */ either: boolean }
const PRESS = 'button,a,input,label,select,textarea,.menu,.over,.scroll', R = 46;

/** Thumbs. Every finger is followed from the moment it lands until it leaves, whatever is on the screen meanwhile, and what the phone says is
 *  on the glass is believed over what we remember. So a thumb that was already resting there when play begins is the stick at once, one that
 *  was taken away without a word is noticed, and nothing drawn on the screen can stand between a thumb and its stick.
 *  Left half: a stick that appears under the thumb. Right half: turns the head. The buttons sit under the right thumb. */
class Touch {
  stick = new THREE.Vector2(); dx = 0; dy = 0; el: HTMLElement; private base: HTMLElement; private knob: HTMLElement; private btn: Record<string, HTMLElement> = {}; private on = false; private f = new Map<number, Finger>();
  constructor(private i: Input) {
    this.el = h('touch'); this.base = h('stick', '<i></i>'); this.knob = this.base.firstElementChild as HTMLElement; this.el.append(this.base);
    for (const [id, cls] of [['attack', 'big'], ['heavy', 'hv'], ['dodge', 'dg'], ['lock', 'lk'], ['light1', 'l1'], ['light2', 'l2'], ['light3', 'l3']] as [Action, string][]) { const b = (this.btn[id] = h('tb ' + cls, ICON[id as 'attack'] ?? '', 'button', { type: 'button', 'aria-label': id, 'data-a': id })); this.el.append(b); }
    if ('ontouchstart' in window) {
      const all = (e: TouchEvent) => { // the list of what is on the glass is the truth: lost endings and unknown fingers are put right by whatever happens next
        const T = Array.from(e.touches), here = new Set(T.map((t) => t.identifier)); for (const id of [...this.f.keys()]) if (!here.has(id)) this.up(id); let ours = true;
        for (const t of T) { const f = this.f.get(t.identifier); if (f) this.move(f, t.clientX, t.clientY); else this.down(t.identifier, t.clientX, t.clientY, t.target as Element); } for (const t of Array.from(e.changedTouches)) if ((t.target as Element)?.closest?.(PRESS) && !(t.target as Element).closest('.tb')) ours = false;
        if (ours && e.cancelable) e.preventDefault(); // no scrolling, zooming, going back or selecting on the game itself
      };
      for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) addEventListener(n, all, { capture: true, passive: false });
    } else { const o = { capture: true }, not = (e: PointerEvent) => e.pointerType === 'mouse'; addEventListener('pointerdown', (e) => { if (!not(e)) this.down(e.pointerId, e.clientX, e.clientY, e.target as Element); }, o); addEventListener('pointermove', (e) => { const f = this.f.get(e.pointerId); if (f) this.move(f, e.clientX, e.clientY); }, o); for (const n of ['pointerup', 'pointercancel'] as const) addEventListener(n, (e) => this.up(e.pointerId), o); }
    addEventListener('contextmenu', (e) => { if (this.i.mode === 'touch' && (e.target as Element)?.tagName !== 'INPUT') e.preventDefault(); }); addEventListener('gesturestart', (e) => e.preventDefault());
  }
  mount() { glass().append(this.el); }
  private who(r: Role) { for (const f of this.f.values()) if (f.role === r) return f; return null; }
  private down(id: number, x: number, y: number, el: Element | null) {
    this.i.stir = true; this.i.to('touch'); const b = el?.closest?.('.tb') as HTMLElement | null, f: Finger = { id, x, y, x0: x, y0: y, sx: x, sy: y, t: performance.now(), role: b ? 'button' : el?.closest?.(PRESS) ? 'other' : 'idle', was: false, either: !!el?.closest?.('.prompt') }; this.f.set(id, f);
    if (b) { f.b = b.dataset.a as Action; b.classList.add('on'); this.i.press('t' + f.b, [f.b]); return; }
    const S = this.who('stick'); if (S && f.role === 'idle' && this.on && x < innerWidth / 2 && this.stick.lengthSq() === 0 && f.t - S.t > 220) this.rest(S, 'other'); this.take(f); // a finger asleep on the stick gives way to one that means it
  }
  /** give a free finger the job of the side it is on */
  private take(f: Finger) {
    if (!this.on || f.role !== 'idle') return; const left = (f.was ? f.sx : f.x) < innerWidth / 2;
    if (left && !this.who('stick')) { f.role = 'stick'; if (!f.was) { f.sx = f.x; f.sy = f.y; } f.was = true; f.t = performance.now(); this.base.classList.add('on'); this.push(f); } else if (!left && !this.who('look')) f.role = 'look';
  }
  private move(f: Finger, x: number, y: number) {
    const dx = x - f.x, dy = y - f.y; if (!dx && !dy) return; f.x = x; f.y = y; f.t = performance.now();
    if (f.either && Math.hypot(x - f.x0, y - f.y0) > 14) { f.either = false; f.role = 'idle'; f.sx = f.x0; f.sy = f.y0; f.was = true; this.take(f); }
    if (f.role === 'stick') this.push(f); else if (f.role === 'look' || f.role === 'button') { const k = f.role === 'look' ? 1 : 0.8; this.dx += dx * k; this.dy += dy * k; }
  }
  private up(id: number) { const f = this.f.get(id); if (!f) return; this.f.delete(id); this.rest(f, 'idle'); }
  private rest(f: Finger, r: Role) { if (f.role === 'stick') { this.stick.set(0, 0); this.base.classList.remove('on'); this.base.style.transform = this.knob.style.transform = ''; } if (f.b) { const b = f.b; f.b = undefined; let still = false; for (const q of this.f.values()) if (q.b === b) still = true; if (!still) { this.btn[b].classList.remove('on'); this.i.lift('t' + b); } } f.role = r; }
  /** how far the thumb is from the middle. Beside an edge there is less room, so less is asked of it; far out, the middle comes along */
  private push(f: Finger) {
    const room = (d: number) => clamp(d - 8, 16, R), rx = room(f.x < f.sx ? f.sx : innerWidth - f.sx), ry = room(f.y < f.sy ? f.sy : innerHeight - f.sy); let ex = (f.x - f.sx) / rx, ey = (f.y - f.sy) / ry; const d = Math.hypot(ex, ey);
    if (d > 1.35) { const k = (d - 1.35) / d; f.sx += (f.x - f.sx) * k; f.sy += (f.y - f.sy) * k; } if (d > 1) { ex /= d; ey /= d; }
    this.base.style.transform = `translate(${f.sx}px,${f.sy}px)`; this.knob.style.transform = `translate(${ex * rx}px,${ey * ry}px)`; const m = Math.min(1, d), k = clamp((m - 0.14) / 0.66); this.stick.set(m ? (ex / m) * k : 0, m ? (-ey / m) * k : 0);
  }
  /** every frame: whoever is waiting on the glass gets to work as soon as there is work */
  update() { if (this.on) for (const f of this.f.values()) if (f.role === 'idle') this.take(f); }
  /** hands off for now: the fingers are still there */
  private drop() { for (const f of this.f.values()) if (f.role === 'stick' || f.role === 'look') this.rest(f, 'idle'); else if (f.role === 'button') this.rest(f, 'other'); this.dx = this.dy = 0; }
  /** the page lost sight of the glass: begin again with whatever is touched next */
  forget() { for (const id of [...this.f.keys()]) this.up(id); }
  /** make one button stand out, because the words are about it; false if there is no such button */
  point(a: Action | 'move' | null) { for (const k in this.btn) this.btn[k].classList.toggle('tip', k === a); return !!a && a in this.btn; }
  /** which buttons make sense */
  set(on: boolean, armed: boolean, known: number, pips: number) { this.on = on; this.el.classList.toggle('show', on); if (!on) this.drop(); this.el.classList.toggle('bare', !armed); for (let i = 1; i <= 3; i++) { const b = this.btn['light' + i]; b.classList.toggle('no', known < i); b.classList.toggle('dim', pips < i - 1e-3); } }
}
