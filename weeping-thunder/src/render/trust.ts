// A phone does not always do what it says it can. So the game looks at its own picture: was every shader taken, and does the map stand where it must?
// If something is missing it takes the other of its two roads (WebGPU, WebGL 2) by itself, carries on where the player was, and remembers.
import * as THREE from 'three/webgpu'; import type { Game } from '../game/game'; import { U } from './env';
export type Road = 'webgpu' | 'webgl';
type Note = { /** which build learned this: a newer one tries again */ v: string; bad: Partial<Record<Road, string>>; /** where the player was */ go?: [number, number] | null };
const KEY = 'weeping-thunder-road', V = import.meta.url.split('/').pop()!.split('?')[0];
/** Written in two places: a page inside another page may be refused a store of its own, but it keeps its name when it loads again. */
function read(): Note | null { for (const f of [() => window.name.startsWith(KEY) ? window.name.slice(KEY.length) : null, () => localStorage.getItem(KEY)]) try { const n = JSON.parse(f() || 'null'); if (n?.v === V && n.bad) return n; } catch { /* refused */ } return null; }
function write(n: Note) { try { window.name = KEY + JSON.stringify(n); } catch { /* refused */ } try { localStorage.setItem(KEY, JSON.stringify({ v: n.v, bad: n.bad })); } catch { /* refused */ } }
/** The records three.js keeps about things, kept on the things themselves. It uses WeakMaps, and those of Safari on iOS 27 can lose an entry: a shadow map it no longer knows is then made a second time, which throws, frame after frame (three.js 35069). */
class OnThing { private s = Symbol('rec'); constructor(private was: WeakMap<object, any>) {} get(k: any) { const v = k[this.s]; if (v !== undefined) return v; const w = this.was.get(k); if (w !== undefined) this.set(k, w); return w; } set(k: any, v: any) { if (Object.prototype.hasOwnProperty.call(k, this.s)) k[this.s] = v; else Object.defineProperty(k, this.s, { value: v, writable: true, configurable: true, enumerable: false }); return this; } has(k: any) { return this.get(k) !== undefined; } delete(k: any) { const h = this.has(k); if (h) { k[this.s] = undefined; this.was.delete(k); } return h; } }
type Young = { n: string; hard: boolean; d: any; t: number }; type Point = [number, number, number, string]; const ROWS = [.05, .14, .23, .32, .41, .52, .7, .88]; // more of them up where the houses are: what lies on the ground hides much of it
/** `inSight` of `lit.ts` in numbers, as `paintMaterial(hung)` asks for it: is the roof `t` metres along this line open, or half open, so that the hero is seen? */
const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const opened = (eye: THREE.Vector3, d: THREE.Vector3, t: number, s: THREE.Vector4) => { if (!s.w) return false; const ax = s.x - eye.x, ay = s.y - eye.y, az = s.z - eye.z, L = Math.max(.01, Math.hypot(ax, ay, az)), k = t * (d.x * ax + d.y * ay + d.z * az) / L, r = Math.sqrt(Math.max(0, t * t - k * k)); return ease(1.3, .8, r / (Math.max(0, k / L) * .62 + .186)) * ease(L - .7, L - 1.54, k) > .02; };
class Trust {
  note = read(); road: Road = 'webgpu'; /** `?gl`, `?gpu` and tests stay where they are and only say what they see. */ fixed = false; refused: string[] = []; errors: string[] = []; /** What the last look found: points looked at, how many of them had nothing where something stands, and what that means. */ seen = { n: 0, gone: 0, blank: 0, why: '' }; looks = 0; /** looks at this place */ here = 0; onTurn: (() => [number, number] | null) | null = null; private young: Young[] = []; private busy = false; private bad = 0; private wait = 1; private turned = false; private soft = false; /** Looks by itself only once the first scene has been judged. */ open = false;
  /** The road to take: the one asked for, unless this build has already seen it fail here and the other one not. */
  pick(want: Road, can: boolean): Road { const b = this.note?.bad || {}, o: Road = want === 'webgpu' ? 'webgl' : 'webgpu'; return b[want] && !b[o] && (o === 'webgl' || can) ? o : want; }
  /** Where to carry on after taking the other road; asked once. */
  resume() { const g = this.note?.go || null; if (this.note && g) { this.note.go = null; write(this.note); } return g; }
  /** Put right what is known to go wrong, and listen for shaders that are refused. */
  attach(r: THREE.WebGPURenderer) {
    const R = r as any, B = R.backend, gpu = !!B.isWebGPUBackend; this.road = gpu ? 'webgpu' : 'webgl';
    for (const m of [R._attributes, R._geometries, R._nodes, R._bindings, R._pipelines, R._textures, B]) if (m?.data instanceof WeakMap) m.data = new OnThing(m.data);
    if (gpu) { const T = B.textureUtils, make = T.createTexture.bind(T); T.createTexture = (t: any, o: any) => { if ((t.isDepthTexture || t.isRenderTargetTexture) && B.get(t).initialized) return; make(t, o); }; }
    const make = B.createRenderPipeline.bind(B); B.createRenderPipeline = (o: any, ps: any) => { make(o, ps); const m = o.material, d = B.get(o.pipeline); if (!gpu && !B.gl.isContextLost() && B.gl.getProgramParameter(d.programGPU, B.gl.LINK_STATUS) === false) d.error = true; this.young.push({ n: m?.name || m?.type || '?', hard: !m?.transparent, d, t: performance.now() }); };
    const say = r.onError.bind(r); r.onError = (i: any) => { if (this.errors.length < 9) this.errors.push(String(i?.message || i?.type).slice(0, 160)); say(i); };
  }
  /** Everything opaque is the world itself, or a pass all of the picture goes through; what is laid over it can be missing without anybody being lost. */
  private sift() { const now = performance.now(); let hard = ''; this.young = this.young.filter(y => { if (y.d.error) { this.refused.push(y.n); if (y.hard) hard ||= y.n; else this.soft = true; return false; } return now - y.t < 5000; }); if (hard) this.turn('refused: ' + hard); }
  /** The other road, once. Where both have failed the one in use stays: something is better than going round in circles. */
  turn(why: string) {
    if (this.turned) return; const n: Note = this.note = { v: V, bad: { ...this.note?.bad }, go: null }, o: Road = this.road === 'webgpu' ? 'webgl' : 'webgpu', known = !!n.bad[this.road]; n.bad[this.road] = why.slice(0, 120); if (!known) console.error(`picture: ${why} (${this.road})`); if (this.fixed) return;
    if (n.bad[o] || (o === 'webgpu' && !(navigator as any).gpu)) { write(n); return; } this.turned = true; n.go = this.onTurn?.() || null; write(n); location.reload();
  }
  /** A new place: look soon. */ fresh() { this.wait = .3; this.bad = this.here = 0; }
  /** The page is about to be loaded again for another reason: carry on where the player is. */
  carry() { write({ v: V, bad: { ...this.note?.bad }, go: this.onTurn?.() || null }); }
  /** At a cut, when it is dark anyway: the time to give up a road on which only small things were missing. */
  cut() { if (this.soft) this.turn('refused: ' + this.refused[0]); return this.turned; }
  tick(g: Game, dt: number) { if (this.young.length) this.sift(); if (!this.open || (this.wait -= dt) > 0 || this.busy) return; this.wait = [1, 3, 6][this.here] || 15; void this.look(g).then(ok => { if (ok === false) this.wait = .4; }); }
  /** Behind the curtain, before anybody sees anything. The frames are drawn here one by one, each waited for: under an opaque page the browser no longer holds the game back, and a slow chip would find hundreds of them waiting. */
  async first(g: Game) {
    let end = performance.now() + 15000; const step = async (n: number) => { while (n--) { g.frame(1 / 60); await new Promise(r => setTimeout(r, 20)); } };
    try { await step(2); for (let i = 0; i < 4 && !this.turned; i++) { await step(1); this.sift(); if (await Promise.race([this.look(g), new Promise(r => setTimeout(r, Math.max(0, end - performance.now()), null))]) !== false) break; end = performance.now() + 15000; /* something is missing: worth being sure */ } this.sift(); } catch (e) { reportError(e); this.turn('threw: ' + ((e as Error)?.message || e)); }
    this.open = true; this.wait = 1; return !this.turned;
  }
  /** Still behind the curtain: one picture after the other until `p` is done, each waited for, so that the chip has finished every shader before anybody looks. */
  async draw(g: Game, p: Promise<unknown>) {
    let on = true; void p.catch(() => {}).then(() => { on = false; }); const end = performance.now() + 15000, Q = (g.r.backend as any).device?.queue, nap = (t: number) => new Promise<void>(r => setTimeout(r, t));
    while (on && performance.now() < end) { g.frame(1 / 60); await (Q?.onSubmittedWorkDone ? Promise.race([Q.onSubmittedWorkDone(), nap(4000)]).then(() => nap(0)) : nap(20)); }
  }
  /** What the picture shows at some fifty points, beside what the shapes of the map say must stand there: how far it should be, how far it is, how bright, painted with what. */
  async measure(g: Game): Promise<Point[] | null> {
    const P = g.place, p = g.pipe, W = p.main.width, H = p.main.height, out: Point[] = []; if (!P || g.packed || g.dry || W < 16) return null;
    const gl = this.road === 'webgl', cam = g.camera, eye = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), sight = ((U.sight as any).value as THREE.Vector4).clone(), un = cam.projectionMatrixInverse.clone(), turn = new THREE.Matrix3().setFromMatrix4(cam.matrixWorld), Y = ROWS.map(v => Math.floor(v * H)), row = (y: number, k: number) => p.r.readRenderTargetPixelsAsync(p.main, 0, gl ? H - 1 - y : y, W, 1, k) as Promise<any>;
    const asked = Promise.all(Y.map(y => row(y, 1))); // colour, and in its fourth number one over the distance
     if (gl) { const B = (p.r as any).backend; B.state.bindFramebuffer(B.gl.READ_FRAMEBUFFER, null); } /* three leaves it bound while it waits */ const got = await asked, half = THREE.DataUtils.fromHalfFloat, v = new THREE.Vector3(); if (gl && got.every(a => !a.some((x: number) => x))) return null; // some phones cannot read such a picture back: nothing is known then
    let t0 = performance.now(); for (let j = 0; j < Y.length; j++) for (let i = 0; i < 9; i++) {
      if (performance.now() - t0 > 5) { await new Promise(r => setTimeout(r, 12)); t0 = performance.now(); if (g.place !== P) return null; } // a little at a time: nobody must feel this
      const x = Math.floor((i + .5) / 9 * W); v.set((x + .5) / W * 2 - 1, 1 - (Y[j] + .5) / H * 2, .5).applyMatrix4(un).normalize(); const face = -v.z, m = P.meet(eye, v.applyMatrix3(turn), 70); if (!m || m[2] > .2 || (m[1] === 'over' && opened(eye, v, m[0], sight))) continue; /* what swings in the wind (a rain doll, a banner) is not where its shape says, and a roof opens over the hero */ const c = got[j], k = x * 4, near = Math.ceil(W / 640); let inv = half(c[k + 3]); for (let q = Math.max(0, x - near); q <= Math.min(W - 1, x + near); q++) inv = Math.max(inv, half(c[q * 4 + 3])); /* a twig in the wind is a dot or two further on */ out.push([m[0] * face, 1 / Math.max(inv, 1e-5), half(c[k]) + half(c[k + 1]) + half(c[k + 2]), m[1]]);
    } return out;
  }
  /** Nearer things may stand before the map (people, grass, water, rain); nothing may be further than it. Judged for each kind of paint by itself: a street without its houses is still a missing map. */
  static judge(L: Point[]) { const K: Record<string, { n: number; gone: number; blank: number }> = {}; for (const [want, is, l, m] of L) for (const w of m === 'ground' ? [m] : [m, 'what stands on it']) { const k = K[w] ||= { n: 0, gone: 0, blank: 0 }; k.n++; if (!(is < want * 1.12 + .8)) k.gone++; if (!(l > 0 && l < 1e4)) k.blank++; } let why = ''; for (const m in K) { const k = K[m], few = m === 'ground' ? 5 : 8; /* the ground is never in doubt; five points on the twigs of a bare tree are */ if (k.n >= few && k.gone > k.n * (k.n < 10 ? .75 : .55)) why ||= `${m} was not drawn (${k.gone} of ${k.n} points)`; else if (k.n >= 5 && k.blank > k.n * .9) why ||= `${m} was drawn black (${k.blank} of ${k.n} points)`; } return { K, why }; }
  private async look(g: Game): Promise<boolean | null> {
    if (this.busy) return null; this.busy = true;
    try { const L = await this.measure(g); if (!L) return null; const { K, why } = Trust.judge(L), V = Object.values(K); this.seen = { n: L.length, gone: Math.max(...V.map(k => k.gone)), blank: Math.max(...V.map(k => k.blank)), why }; this.looks++; this.here++; if (!why) { this.bad = 0; return L.length < 8 ? null : true; } if (++this.bad >= 2) this.turn(why); return false; }
    catch (e) { console.warn('look', e); return null; } finally { this.busy = false; }
  }
  /** For the settings page, and for a picture of it. */
  said(q: string) { const s = this.seen, r = [...new Set(this.refused)]; return `Drawn with ${this.road === 'webgpu' ? 'WebGPU' : 'WebGL 2'}, ${q}. ${r.length ? `Refused: ${r.slice(0, 5).join(', ')}` : 'Every shader accepted'}. ${s.n ? s.why ? 'Of the map, ' + s.why : 'The map is complete' : 'Map not looked at yet'}.${this.note?.bad.webgpu && this.road === 'webgl' ? ` (WebGPU: ${this.note.bad.webgpu})` : ''}`; }
}
export const trust = new Trust();
