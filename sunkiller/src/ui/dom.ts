// Small helpers for everything drawn on the glass: making elements, and moving things on the picture's own clock.
import { clamp, ease, type EaseName } from '../core/math';
import { injectStyle } from './style';

export const h = <T extends HTMLElement = HTMLDivElement>(cls: string, html = '', tag = 'div', attrs: Record<string, string> = {}): T => {
  const e = document.createElement(tag) as T; if (cls) e.className = cls; if (html) e.innerHTML = html;
  for (const k in attrs) e.setAttribute(k, attrs[k]); return e;
};
export const $ = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => root.querySelector(sel) as T;
export const $$ = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => [...root.querySelectorAll(sel)] as unknown as T[];
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** the player asked their device for less movement */
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
export const calm = () => !!mq?.matches;

let root: HTMLElement | null = null;
/** the glass itself: one element over the picture that everything else hangs on */
export function glass(): HTMLElement {
  if (root?.isConnected) return root;
  injectStyle(); root = h('sk'); root.id = 'ui'; document.body.append(root); return root;
}

// One clock for every small movement. It counts frames that were really shown, so a long stall (a level loading) never
// eats an animation, and it stops by itself when nothing is moving.
type Tick = (dt: number) => boolean | void;
const ticks = new Set<Tick>(); let raf = 0, last = 0;
const frame = (now: number) => {
  raf = 0; const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now;
  for (const f of [...ticks]) if (ticks.has(f) && f(dt) === false) ticks.delete(f);
  if (ticks.size && !raf) raf = requestAnimationFrame(frame);
};
/** run `f` every frame until it returns false; call the result to stop it */
export const onFrame = (f: Tick) => { ticks.add(f); if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } return () => { ticks.delete(f); }; };
/** 0..1 over `dur` seconds */
export const tween = (dur: number, f: (u: number) => void, e: EaseName = 'io') => new Promise<void>((done) => {
  let t = 0; f(0); onFrame((dt) => { t += dt; const u = clamp(t / Math.max(0.001, dur)); f(ease(e, u)); if (u >= 1) { done(); return false; } });
});
export const wait = (s: number) => new Promise<void>((done) => { let t = 0; onFrame((dt) => { t += dt; if (t >= s) { done(); return false; } }); });

/** the letters of a line, each in its own span so they can arrive one after another */
export const letters = (s: string) => { let i = 0; return s.split(' ').map((w) => `<span class="w">${[...w].map((c) => `<i style="--i:${i++}">${esc(c)}</i>`).join('')}</span>`).join(' '); };
