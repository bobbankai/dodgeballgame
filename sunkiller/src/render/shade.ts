// Sunlight that is stopped by things. One map cannot be sharp at his feet and reach the horizon as well, so there are four:
//   near  whoever and whatever moves within some metres of the hero or of the shot, drawn for every picture
//   stand the standing world round the same place, a little wider: drawn when he gets near its edge, when the sun turns, or when something of it changes, and kept in between
//   walk  whoever moves further away than that, several times as far, every other picture, and only if there is anybody
//   far   the standing world as a whole, drawn once and kept
// In the first two an edge gets softer the further a thing stands from its shadow. Nothing has to ask for any of it: the light itself carries the
// shadow, so whatever receives shadows has all four, however it got into the scene; and what of the standing world comes, goes or moves is noticed (`watch`).
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { Fn, If, Loop, abs, clamp, cos, cross, dFdx, dFdy, distance, dot, float, floor, ivec2, max, min, mix, positionWorld, screenCoordinate, select, sin, smoothstep, sqrt, texture, uniform, vec2, vec3, vec4, type N } from './tsl';
import { MOVERS } from './motion';
import { G } from './globals';
import { noise } from './noise';
import { UNSEEN, allLods, folkIn } from '../world/lod';

/** the standing world. (Only on this layer, not on the first one: a camera has to look at it too, `Stage` sees to that) */ export const STILL = 6; /** things that move but leave no streak of their own: a gate, stones, a crowd */ export const LOOSE = 7; /** what stands but sways in the wind */ export const SWAYS = 8;
/** the same two, but only there for their shadows: no lens looks at these layers */ export const STILL_ = 10, SWAYS_ = 11;
let seen = 0;
/** something of the standing world came, went, broke or was moved */ export const changed = () => { seen++; };
const each = (o: THREE.Object3D, f: (m: THREE.Mesh) => void) => o.traverse((x: any) => { if (x.isMesh && x.castShadow) f(x); });
/** these belong to the standing world: their shadows reach everywhere and cost nothing from picture to picture. Batch and Terrain say it for all they build */
export function still(...o: THREE.Object3D[]) { for (const r of o) each(r, (m) => m.layers.set(STILL)); changed(); }
/** throws its shadow and is not seen itself */ export function shadowOnly(o: THREE.Object3D, sways: boolean) { o.layers.set(sways ? SWAYS_ : STILL_); changed(); }
/** the same for leaves and flowers: where the picture can afford it their shadows move with them */
export function swaying(...o: THREE.Object3D[]) { for (const r of o) each(r, (m) => m.layers.set(SWAYS)); changed(); }
/** does it belong to the standing world? */ export const stands = (o: THREE.Object3D) => (o.layers.mask & ((1 << STILL) | (1 << SWAYS) | (1 << STILL_) | (1 << SWAYS_))) !== 0;
/** and these no longer do, or never did: they move */
export function loose(...o: THREE.Object3D[]) { for (const r of o) each(r, (m) => { if (stands(m)) changed(); m.layers.disable(STILL); m.layers.disable(SWAYS); m.layers.enable(0); m.layers.enable(LOOSE); }); }

/** pieces that can be moved but mostly stand still: once such a thing has rested for a second it belongs to the standing world, until somebody moves it again */
const dozers = new Set<WeakRef<THREE.Object3D>>(), naps = new WeakMap<THREE.Object3D, { h: number; n: number }>();
export function dozes(...o: THREE.Object3D[]) { for (const m of o) dozers.add(new WeakRef(m)); }
const place = (m: THREE.Object3D) => { const e = m.matrixWorld.elements; return e[12] * 1.37 + e[13] * 2.11 + e[14] * 3.17 + e[0] * 5.3 + e[1] * 3.9 + e[9] * 7.1 + e[8] * 4.7; };
function nap() { for (const r of dozers) { const m = r.deref(); if (!m) { dozers.delete(r); continue; } if (!m.parent) continue; const h = place(m), q = naps.get(m); if (!q) { naps.set(m, { h, n: 0 }); continue; } if (Math.abs(h - q.h) > 1e-5) { q.h = h; q.n = 0; if (stands(m)) loose(m); } else if (++q.n === 5 && !stands(m)) still(m); } }

const T_ = TSL as any, Shadow = (THREE as any).ShadowNode, Base = (THREE as any).ShadowBaseNode, every = <X>(v: X): N => (uniform(v) as N).setGroup(T_.renderGroup);
/** the plane this very triangle lies in: a direction square to it, of any length. Rounded normals would lie about how deep the neighbours are */ const plane = T_.property('vec3', 'shadePlane');
/** how many metres one point of the picture covers here */ const grain = T_.property('float', 'shadeGrain');
/** how much of the sun the clouds take here, 0..1: their shade has no edge the light could turn at (cel.ts) */ export const dimmed = T_.property('float', 'sunDimmed');
const vogel = (i: N, n: number, turn: N, from: N): N => { const a = float(i).mul(2.399963).add(turn); return vec2(cos(a), sin(a)).mul(sqrt(float(i).add(from).div(n))); };
/** the mean of what the four neighbouring points worked out. Each of the four looks in other directions, so together they see four times as much, and the soft edges have no grain (after Penner) */
const four = T_.wgslFn('fn four(v: f32, px: vec2<f32>, k: f32) -> f32 { let q = vec2<f32>(vec2<u32>(px) & vec2<u32>(1u, 1u)); let a = v + (0.5 - q.x) * dpdxFine(v); let b = a + (0.5 - q.y) * dpdyFine(a); return mix(v, b, k); }') as (o: { v: N; px: N; k: N }) => N;
const UP = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), V = new THREE.Vector3(), M = new THREE.Vector3(), box = new THREE.Box3(), shared = { light: new THREE.DirectionalLight() } as any;

/** what a filter needs to know. `q` place on the map (0..1) and depth, `g` how much deeper the surface lies one metre further along the map, `span` metres across and through */
interface Look { map: THREE.DepthTexture; q: N; g: N; size: N; span: N }
/** one map. It knows how many metres it covers, so everything about its edges is said in metres */
class Cast extends Shadow {
  static get type() { return 'Cast'; }
  lamp!: THREE.DirectionalLight; span = every(new THREE.Vector3(30, 30, 260)); private right = every(new THREE.Vector3(1, 0, 0)); private upw = every(new THREE.Vector3(0, 1, 0)); private to = every(new THREE.Vector3(0, 1, 0));
  constructor(name: string, private read: (m: Look) => N) { const l = new THREE.DirectionalLight(); l.name = name; l.castShadow = true; l.shadow.bias = l.shadow.normalBias = 0; super(l, l.shadow); (this as any).lamp = l; }
  /** a colour picture has to come with the depths: make it as small as it can be */
  setupRenderTarget(shadow: any, b: any) { const o = super.setupRenderTarget(shadow, b), t = o.shadowMap.texture; t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.generateMipmaps = false; return o; }
  /** all maps draw with one material, so nothing is made ready three times */
  getShadowMaterial() { return super.getShadowMaterial.call(shared); }
  /** (a function of its own: the library keeps the result and puts it into every material, and loose statements would only reach the first) */
  setupShadowFilter(_: any, { depthTexture, shadowCoord, shadow }: any) { return Fn(() => {
    const q = vec4(shadowCoord.xy, min(shadowCoord.z, 1), 0).xyz.toVar(), on = q.x.greaterThan(0).and(q.x.lessThan(1)).and(q.y.greaterThan(0)).and(q.y.lessThan(1)), out = float(1).toVar();
    If(on, () => { const d = dot(plane, this.to).toVar(), g = clamp(vec2(dot(plane, this.right), dot(plane, this.upw).negate()).div(select(abs(d).lessThan(1e-20), 1, d)), vec2(-10), vec2(10)).toVar(); out.assign(this.read({ map: depthTexture, q, g, size: T_.reference('mapSize', 'vec2', shadow).setGroup(T_.renderGroup), span: this.span })); }); return out;
  })(); }
  /** lay the box: its middle, how far it reaches to each side, how far towards the light `d` and how deep. It only ever slides by whole points of the map, so edges stand still while it follows someone */
  place(mid: THREE.Vector3, d: THREE.Vector3, w: number, h: number, near: number, deep: number) {
    const l = this.lamp, c = l.shadow.camera as THREE.OrthographicCamera, s = l.shadow.mapSize; X.crossVectors(UP, d).normalize(); Y.crossVectors(d, X); const tx = (2 * w) / s.x, ty = (2 * h) / s.y, a = mid.dot(X), b = mid.dot(Y);
    if (c.right !== w || c.top !== h || c.far !== deep) { c.left = -w; c.right = w; c.bottom = -h; c.top = h; c.near = 0.5; c.far = deep; c.updateProjectionMatrix(); }
    l.target.position.copy(mid).addScaledVector(X, Math.round(a / tx) * tx - a).addScaledVector(Y, Math.round(b / ty) * ty - b); l.position.copy(l.target.position).addScaledVector(d, near); l.updateMatrixWorld(); l.target.updateMatrixWorld();
    this.span.value.set(2 * w, 2 * h, deep - 0.5); this.right.value.copy(X); this.upw.value.copy(Y); this.to.value.copy(d);
  }
}

/** four compared reads that together weigh three by three points, or nine that weigh five by five: a clean, soft edge without grain (after Castaño) */
const tent = (m: Look, wide: boolean, loosely: N): N => {
  const p = m.q.xy.mul(m.size).toVar(), b = floor(p.add(0.5)).toVar(), s = p.add(0.5).sub(b).toVar(), o = b.sub(0.5), metre = m.span.xy.div(m.size), lean = m.g.mul(metre).div(m.span.z).toVar(), slack = max(metre.x, metre.y).mul(max(abs(m.g.x), abs(m.g.y)).mul(0.55).add(0.5)).add(loosely).div(m.span.z).toVar();
  const at = (x: N, y: N): N => { const u = o.add(vec2(x, y)).toVar(); return texture(m.map, u.div(m.size)).compare(m.q.z.add(dot(u.sub(p), lean)).sub(slack)); };
  if (!wide) { const w0 = float(3).sub(s.mul(2)).toVar(), w1 = float(1).add(s.mul(2)).toVar(), a = float(2).sub(s).div(w0).sub(1).toVar(), c = s.div(w1).add(1).toVar(); return at(a.x, a.y).mul(w0.x).mul(w0.y).add(at(c.x, a.y).mul(w1.x).mul(w0.y)).add(at(a.x, c.y).mul(w0.x).mul(w1.y)).add(at(c.x, c.y).mul(w1.x).mul(w1.y)).div(16); }
  const w0 = float(4).sub(s.mul(3)).toVar(), w2 = float(1).add(s.mul(3)).toVar(), a = float(3).sub(s.mul(2)).div(w0).sub(2).toVar(), c = float(3).add(s).div(7).toVar(), e = s.div(w2).add(2).toVar(), row = (y: N, wy: N): N => at(a.x, y).mul(w0.x).add(at(c.x, y).mul(7)).add(at(e.x, y).mul(w2.x)).mul(wy);
  return row(a.y, w0.y).add(row(c.y, float(7))).add(row(e.y, w2.y)).div(144);
};

export class SunShade extends Base {
  static get type() { return 'SunShade'; }
  near: Cast; stand: Cast; walk: Cast; far: Cast;
  /** how wide the sun is: metres of soft edge for every metre between a thing and its shadow */ width = every(0.024); /** the widest edge, m */ widest = every(0.22);
  /** 0 four reads, 1 nine, 2 edges that soften with the distance (needs the depths themselves, which WebGL2 does not hand out) */ private grade = every(1); private walks = every(1);
  /** clouds before the sun: how much light they take (0 none), metres from one to the next, metres a second they travel along x and z */ clouds = every(new THREE.Vector4(0, 44, 0.9, 0.5)); /** a circle on the ground they leave alone: xz and its radius */ private open = every(new THREE.Vector3()); private time = every(0);
  private wide = 0; private was = new THREE.Vector3(1e9, 0, 0); /** a cut, or the hero was put somewhere else */ private jumped = true; private long = 4096; private sun = new THREE.Vector3(); private wait = 0; private count = -1; /** what the kept map was drawn for */ private kept = { d: new THREE.Vector3(), mid: new THREE.Vector3(), w: 0, count: -1 }; private list: THREE.Mesh[] = []; private listed = -1; private sum = 0; private walkers: THREE.Mesh[] = []; private n = 0; /** metres a kept shadow lies behind its thing: as much as a lighter version may be wrong */ private loosely = every(0.012); private hub = new THREE.Vector3(); private lo = new THREE.Vector3(); private hi = new THREE.Vector3();
  constructor(light: THREE.Light, private stage: { scene: THREE.Scene; gl: boolean }) {
    super(light); (this as any).updateBeforeType = 'none';
    const plain = (m: Look, most = true): N => { if (!most) return tent(m, false, this.loosely); const o = float(1).toVar(); If(this.grade.lessThan(0.5), () => { o.assign(tent(m, false, this.loosely)); }).Else(() => { o.assign(tent(m, true, this.loosely)); }); return o; };
    /** `most` = the simpler reading may take nine looks instead of four */ const soft = (most: boolean) => (m: Look) => {
      if (this.stage.gl) return plain(m, most); const out = float(1).toVar();
      If(this.grade.lessThan(1.5), () => { out.assign(plain(m, most)); }).Else(() => {
        const Q = 10, F = 16, px = screenCoordinate.xy, which = floor(px.x).mod(2).add(floor(px.y).mod(2).mul(2)).toVar(), turn = which.mul(Math.PI / 2).toVar(), from = which.add(0.5).div(4).toVar(), soft = float(0).toVar(), across = vec2(1).div(m.span.xy).toVar(), point = m.span.x.div(m.size.x).toVar(), lean = m.g.div(m.span.z).toVar(), n = float(0).toVar(), gap = float(0).toVar(), /* the way to the light, and how fast it gets lighter that way */ way = vec2(0).toVar();
        Loop(Q, ({ i }: any) => { const o = vogel(i, Q, turn, from).mul(this.widest.mul(0.5)).toVar(), z = (texture(m.map) as N).load(ivec2(clamp(m.q.xy.add(o.mul(across)), 0.0005, 0.9995).mul(m.size))).r, over = m.q.z.add(dot(o, lean)).sub(z).mul(m.span.z).toVar(); If(over.greaterThan(0.03), () => { n.addAssign(1); gap.addAssign(over); }); });
        n.assign(four({ v: n, px, k: float(1) })); gap.assign(four({ v: gap, px, k: float(1) }));
        If(n.lessThan(0.2), () => { out.assign(tent(m, false, this.loosely)); }).Else(() => {
          const r = clamp(gap.div(n).mul(this.width), point.mul(1.6), this.widest).mul(0.5).toVar(), slack = point.add(0.014).div(m.span.z), s = float(0).toVar(), to = vec2(0).toVar(), mid = vec2(0).toVar();
          Loop(F, ({ i }: any) => { const o = vogel(i, F, turn, from).mul(r).toVar(), lit = texture(m.map, m.q.xy.add(o.mul(across))).compare(m.q.z.add(dot(o, lean)).sub(slack)).toVar(); s.addAssign(lit); to.addAssign(o.mul(lit)); mid.addAssign(o); }); out.assign(s.div(F)); way.assign(to.sub(mid.mul(out)).mul(3 / F).div(r.mul(r))); soft.assign(smoothstep(1.5, 4, r.mul(2).div(grain)));
        }); out.assign(four({ v: out, px, k: soft }));
        { // the mean belongs to the middle of the four points. Taken as it is the edge would come down in steps two points wide, a fine mesh: so each gets its own share of the slope back
          const at = m.q.xy.div(across).toVar(), one = float(1), off = vec2(at.x.sub(four({ v: at.x, px, k: one })), at.y.sub(four({ v: at.y, px, k: one }))), slope = vec2(four({ v: way.x, px, k: one }), four({ v: way.y, px, k: one })); out.assign(out.add(clamp(dot(off, slope), -0.2, 0.2).mul(soft)).clamp(0, 1)); }
      }); return out;
    };
    this.near = new Cast('near', soft(false)); this.stand = new Cast('stand', soft(true)); this.walk = new Cast('walk', (m) => plain(m, false)); this.far = new Cast('far', plain); const eye = (c: Cast, ...l: number[]) => { const k = c.lamp.shadow.camera.layers; k.set(l[0]); for (const x of l) k.enable(x); }; eye(this.near, 0, MOVERS, LOOSE, UNSEEN); eye(this.stand, STILL, STILL_); eye(this.walk, MOVERS, LOOSE, UNSEEN); eye(this.far, STILL, SWAYS, STILL_, SWAYS_); for (const c of [this.stand, this.walk, this.far]) c.lamp.shadow.autoUpdate = false;
    // a kept map is drawn with the same shapes and in the same moment of the wind, whatever is near the lens just then; people throw their shadows in a lighter version
    const as = (c: Cast, dress: () => () => void) => { const draw = c.renderShadow; c.renderShadow = function (this: any, f: any) { const back = dress(); try { draw.call(this, f); } finally { back(); } }; }, calm = (k: () => number) => () => { const back = allLods(k()), t = G.time.value; G.time.value = 100; return () => { back(); G.time.value = t; }; };
    as(this.far, calm(() => 1)); as(this.stand, calm(() => (this.grade.value > 0 ? 0 : 1))); as(this.near, () => folkIn(1)); as(this.walk, () => folkIn(1));
  }
  setup() {
    return Fn((b: any) => {
      this.setupShadowPosition(b); const P = positionWorld; const Px = dFdx(P).toVar(), Py = dFdy(P).toVar(); plane.assign(cross(Px, Py)); grain.assign(max(Px.length(), Py.length())); dimmed.assign(0); const edge = (c: Cast): N => { const q = abs(T_.lightShadowMatrix(c.lamp).mul(vec4(P, 1)).xy.sub(0.5)).mul(2); return max(q.x, q.y); }, k = smoothstep(0.985, 0.84, edge(this.near)).toVar(), s = float(1).toVar();
      If(k.lessThan(0.999), () => { s.assign(this.far); If(this.walks.greaterThan(0.5), () => { const e = smoothstep(1, 0.85, edge(this.walk)).toVar(); If(e.greaterThan(0.001), () => { s.assign(min(s, mix(float(1), this.walk, e))); }); }); });
      If(k.greaterThan(0.001), () => { const a = float(this.stand).toVar(); a.assign(min(a, this.near)); s.assign(mix(s, a, k)); });
      If(this.clouds.x.greaterThan(0.001), () => { const c = this.clouds, d = G.sunDir, at = P.xz.sub(d.xz.mul(P.y.div(max(d.y, 0.25)))).sub(c.zw.mul(this.time)).div(c.y).toVar(), q = noise(at.mul(0.25)).r.add(noise(at.mul(0.83)).r.sub(0.5).mul(0.36)), free = smoothstep(this.open.z.mul(0.8), this.open.z.mul(1.7).add(0.01), distance(P.xz, this.open.xy)); dimmed.assign(smoothstep(0.56, 0.44, q).mul(c.x).mul(free)); s.mulAssign(dimmed.oneMinus()); }); return s;
    })();
  }
  /** the maps themselves, once they have been drawn: near, standing, whole place */
  get maps(): THREE.DepthTexture[] | null { const l = [this.near, this.stand, this.far].map((c) => (c as any).shadowMap?.depthTexture); return l.every(Boolean) ? l : null; }
  /** does the sun reach this point of the air? One look at each map that covers it, no soft edge: mist blurs it (0..1) */
  seen(P: N): N {
    const [near, stand, far] = this.maps!, look = (c: Cast, m: THREE.DepthTexture, out: N) => { const h = T_.lightShadowMatrix(c.lamp).mul(vec4(P, 1)), q = vec3(h.x.div(h.w), h.y.div(h.w).oneMinus(), h.z.div(h.w)).toVar(), on = q.x.greaterThan(0.005).and(q.x.lessThan(0.995)).and(q.y.greaterThan(0.005)).and(q.y.lessThan(0.995)).and(q.z.lessThan(1)).toVar(); If(on, () => { out.mulAssign((texture(m, q.xy) as N).compare(q.z)); }); return on; };
    return Fn(() => { const s = float(1).toVar(), by = look(this.stand, stand, s).toVar(); If(by.not(), () => { look(this.far, far, s); }); look(this.near, near, s);
      If(this.clouds.x.greaterThan(0.001), () => { const c = this.clouds, d = G.sunDir, at = P.xz.sub(d.xz.mul(P.y.div(max(d.y, 0.25)))).sub(c.zw.mul(this.time)).div(c.y); s.mulAssign(smoothstep(0.56, 0.44, noise(at.mul(0.25), float(0)).r).mul(c.x).oneMinus()); }); return s; })();
  }
  /** what the chosen quality can pay for: points across the near, the standing, the walking (0 = none) and, along its longer side, the far map */
  quality(near: number, stand: number, walk: number, far: number, grade: number) { this.near.lamp.shadow.mapSize.set(near, near); this.stand.lamp.shadow.mapSize.set(stand, stand); this.kept.count = -1; this.loosely.value = grade > 1 ? 0.012 : grade > 0 ? 0.025 : 0.04; /* leaves whose shadows move with them cost a map drawn for every picture */ for (const [c, on] of [[this.near, grade > 1], [this.stand, grade <= 1]] as const) for (const l of [SWAYS, SWAYS_]) if (on) c.lamp.shadow.camera.layers.enable(l); else c.lamp.shadow.camera.layers.disable(l); if (walk) this.walk.lamp.shadow.mapSize.set(walk, walk); this.wide = walk; this.walks.value = 0; this.grade.value = this.stage.gl ? Math.min(1, grade) : grade; this.long = far; this.count = -1; }
  /** lay the maps for this picture: light from `d`, `range` metres round `mid` in full detail, moved by `ahead` (0..1 of the range) to where the lens looks. `at` = the sun is a thing in the world and stands there */
  fit(d: THREE.Vector3, mid: THREE.Vector3, range: number, cam: THREE.Camera, ahead: number, at: THREE.Vector3 | null, time: number, clouds: number, scene: boolean) {
    this.time.value = time % 9000; this.clouds.value.x = clouds; this.open.value.set(mid.x, mid.z, scene ? range : 0);
    const e = cam.matrixWorld.elements, to = (k: number) => M.set(mid.x - e[8] * k, mid.y, mid.z - e[10] * k); this.jumped = this.was.distanceToSquared(mid) > 9; this.was.copy(mid); this.watch(); this.near.place(to(range * ahead), d, range, range, 130, 260);
    { // the standing world near by: wide enough for wherever the lens turns, and kept until he has walked as far as the margin
      const K = this.kept, reach = range * (1 + ahead), W = reach + Math.max(0.8, range * 0.3), off = Math.max(Math.abs(S.copy(mid).sub(K.mid).dot(X)), Math.abs(S.dot(Y))); if (K.count !== seen || Math.abs(K.w - W) > 0.01 || d.dot(K.d) < 0.9999966 || off > W - reach) { K.count = seen; K.w = W; K.d.copy(d); K.mid.copy(mid); this.stand.place(mid, d, W, W, 130, 260); this.stand.lamp.shadow.needsUpdate = true; }
    }
    if (this.wide && (this.n & 1 || this.grade.value > 1 || this.jumped)) { const any = this.beyond(this.near, range * 3.4 + range * 1.8); this.walks.value = any ? 1 : 0; if (any) { this.walk.place(to(range * 1.8), d, range * 3.4, range * 3.4, 130, 260); this.walk.lamp.shadow.needsUpdate = true; } }
    const fresh = this.count !== seen; if (fresh) { this.count = seen; this.hub.copy(mid); } const s = at ? V.copy(at).sub(this.hub).normalize() : V.copy(d); const turn = this.sun.dot(s), waits = this.wait-- > 0; /* a cut turns the sun at once; while it creeps, every seventh picture is enough */ if (!fresh && (turn > 0.99999048 || (waits && turn > 0.9994))) return;
    if (at && fresh && this.world(s)) { this.hub.set(0, 0, 0).addScaledVector(X, (this.lo.x + this.hi.x) / 2).addScaledVector(Y, (this.lo.y + this.hi.y) / 2).addScaledVector(s, (this.lo.z + this.hi.z) / 2); s.copy(at).sub(this.hub).normalize(); }
    this.sun.copy(s); this.wait = 6; if (this.world(this.sun)) { const { lo, hi } = this, w = (hi.x - lo.x) / 2 + 1, h = (hi.y - lo.y) / 2 + 1, k = this.long / Math.max(w, h), n = (x: number) => Math.max(64, Math.min(this.long, Math.ceil((x * k) / 64) * 64)); this.far.lamp.shadow.mapSize.set(n(w), n(h)); M.set(0, 0, 0).addScaledVector(X, (lo.x + hi.x) / 2).addScaledVector(Y, (lo.y + hi.y) / 2).addScaledVector(this.sun, hi.z); this.far.place(M, this.sun, w, h, 2, hi.z - lo.z + 6); } else this.far.place(M.set(0, -1e4, 0), this.sun, 1, 1, 1, 2);
    this.far.lamp.shadow.needsUpdate = true;
  }
  /** has something of the standing world come, gone, been hidden or moved without telling anybody? */
  private watch() {
    const scene = this.stage.scene; if (this.listed !== seen || this.n % 240 === 0) { const L: THREE.Mesh[] = []; scene.traverse((o: any) => { if (o.isMesh && o.castShadow && stands(o)) L.push(o); }); if (L.length !== this.list.length && this.listed === seen) changed(); this.list = L; this.listed = seen; }
    if (this.n % 12 === 5) nap(); if (this.n++ % 12 === 0 || this.jumped) { this.walkers.length = 0; scene.traverse((o: any) => { if (o.isMesh && o.castShadow && (o.layers.mask & ((1 << MOVERS) | (1 << LOOSE) | (1 << UNSEEN)))) this.walkers.push(o); }); }
    let h = 0; for (let i = 0; i < this.list.length; i++) { const m = this.list[i] as any, e = m.matrixWorld.elements; let p: THREE.Object3D | null = m, on = m.castShadow; while (p) { if (!p.visible) { on = false; break; } if (!p.parent && p !== scene) on = false; p = p.parent; } if (on) h += (i + 1) * (1.37 + e[12] * 0.0137 + e[13] * 0.0211 + e[14] * 0.0317 + e[0] * 0.05 + e[9] * 0.07 + (m.count ?? 0) * 0.01); }
    if (Math.abs(h - this.sum) > 1e-7 * Math.max(1, Math.abs(h))) { this.sum = h; changed(); this.listed = seen; }
  }
  /** does anybody who moves stand outside the near map, but within `r` metres of its middle? Along the light a shadow and its thing have the same place on a map */
  private beyond(c: Cast, r: number) {
    const cam = c.lamp.shadow.camera as THREE.OrthographicCamera, e = c.lamp.target.position, w = cam.right * 0.78; for (const m of this.walkers as any[]) { let p: THREE.Object3D | null = m, on = m.castShadow; while (p) { if (!p.visible) { on = false; break; } p = p.parent; } if (!on) continue; if (m.isInstancedMesh || m.geometry.isInstancedBufferGeometry) { if (m.isInstancedMesh && !m.count) continue; return true; }
      if (m.isSkinnedMesh) S.setFromMatrixPosition(m.skeleton.bones[Math.min(1, m.skeleton.bones.length - 1)].matrixWorld); else S.fromBufferAttribute(m.geometry.attributes.position, 0).applyMatrix4(m.matrixWorld); S.sub(e); const a = Math.max(Math.abs(S.dot(X)), Math.abs(S.dot(Y))); if (a > w && S.length() < r) return true; } return false;
  }
  /** the smallest box, turned to the sun, that holds everything that stands. Leaves its axes in X and Y */
  private world(d: THREE.Vector3) {
    const { lo, hi } = this; X.crossVectors(UP, d).normalize(); Y.crossVectors(d, X); lo.setScalar(1e9); hi.setScalar(-1e9); let any = false; const p = new THREE.Vector3();
    this.stage.scene.traverseVisible((o: any) => { if (!o.isMesh || !o.castShadow || !o.frustumCulled || !stands(o)) return; const g = o.isInstancedMesh ? o : o.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (g.boundingBox.isEmpty()) return; box.copy(g.boundingBox); any = true;
      for (let i = 0; i < 8; i++) { p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(o.matrixWorld); const a = p.dot(X), b = p.dot(Y), c = p.dot(d); if (a < lo.x) lo.x = a; if (a > hi.x) hi.x = a; if (b < lo.y) lo.y = b; if (b > hi.y) hi.y = b; if (c < lo.z) lo.z = c; if (c > hi.z) hi.z = c; } }); return any;
  }
}
