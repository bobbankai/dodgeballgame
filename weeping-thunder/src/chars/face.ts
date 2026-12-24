// Faces. One feeling grows out of the one before, lips follow the recorded voice, brows rise where it leans on a word, eyes drop to hide
// what they feel and come back, and tears stay on a cheek until they dry.
import * as THREE from 'three/webgpu'; import type { CharUniforms } from '../render/toon';
/** What a recorded line does to a face (tools/anim/faces.py): five mouths (A I U E O) 30 times a second in `m`, and 15 times a second twelve more things in `e`: smile left and right, frown, inner brows up, brows down left and right,
 *  outer brows up left and right, narrow eyes, wide eyes, a word leaned on, a sob. */
export type Spoken = { m: Uint8Array; e: Uint8Array; n: number; k: number };
export type Feelings = [string, number][];
type Set = Record<string, number>;
/** `_L` and `_R` are the halves of a shape (left is the person's own left); without them both sides move. More than 1 goes further than the model was drawn. */
export const FACES: Record<string, Set> = {
  neutral: { MTH_Sorrow: .06 }, calm: { BRW_Sorrow: .16, MTH_Fun: .12 }, soft: { BRW_Sorrow: .48, MTH_Fun: .5, EYE_Joy: .12, EYE_Sorrow: .12 }, smile: { BRW_Fun: .55, BRW_Sorrow: .12, MTH_Fun: .95, EYE_Joy: .26 }, joy: { BRW_Joy: 1.1, EYE_Joy: .92, MTH_Joy: .85 }, laugh: { BRW_Joy: .9, BRW_Sorrow: .3, EYE_Joy: .96, MTH_Joy: 1, MTH_Fun: .3 }, smirk: { BRW_Angry_L: .5, BRW_Angry_R: .2, BRW_Surprised_R: .4, MTH_Fun_L: 1.05, MTH_Fun_R: .22, EYE_Joy: .08 },
  sad: { BRW_Sorrow: 1.1, EYE_Sorrow: .6, EYE_Close: .12, MTH_Sorrow: .85 }, cry: { BRW_Sorrow: 1.5, BRW_Angry: .2, EYE_Sorrow: .8, EYE_Close: .42, MTH_Sorrow: 1.1, MTH_E: .16, MTH_Angry: .2 }, tearsmile: { BRW_Sorrow: 1.3, EYE_Joy: .42, EYE_Sorrow: .35, EYE_Close: .1, MTH_Fun: 1 }, worried: { BRW_Sorrow: .95, BRW_Surprised: .28, EYE_Sorrow: .28, MTH_Sorrow: .45 }, plead: { BRW_Sorrow: 1.35, EYE_Sorrow: .35, EYE_Surprised: .3, MTH_Sorrow: .7, MTH_E: .1 }, lost: { BRW_Sorrow: .8, BRW_Surprised: .5, EYE_Surprised: .3, MTH_O: .1, MTH_Sorrow: .2 },
  bitter: { BRW_Angry_L: .5, BRW_Angry_R: .25, BRW_Sorrow: .55, EYE_Sorrow: .4, EYE_Close: .15, MTH_Sorrow_L: 1.1, MTH_Sorrow_R: .4, MTH_Fun_R: .3 }, pout: { BRW_Angry: .5, BRW_Sorrow: .2, EYE_Angry: .3, MTH_Sorrow: .9, MTH_U: .22 }, tired: { BRW_Sorrow: .5, EYE_Close: .34, EYE_Sorrow: .3, MTH_Sorrow: .35, MTH_E: .06 },
  angry: { BRW_Angry: 1.2, EYE_Angry: .9, MTH_Angry: .65 }, shout: { BRW_Angry: 1.35, EYE_Angry: .8, EYE_Surprised: .25, MTH_Angry: .5, MTH_A: .8 }, scream: { BRW_Sorrow: 1.2, BRW_Angry: .5, EYE_Close: .7, MTH_Sorrow: .3, MTH_A: 1.05 }, pain: { BRW_Angry: .9, BRW_Sorrow: .6, EYE_Close: .6, EYE_Sorrow: .3, MTH_E: .5, MTH_Angry: .3 }, shock: { BRW_Surprised: 1.05, BRW_Sorrow: .3, EYE_Surprised: 1.1, MTH_O: .3 }, resolve: { BRW_Angry: .7, EYE_Angry: .3, MTH_Down: .1, MTH_Sorrow: .2 }, closed: { EYE_Close: 1, BRW_Sorrow: .5, MTH_Sorrow: .35 }, sleep: { EYE_Close: 1 },
};
/** What comes with a feeling: how wet the eyes are, how much runs down, how red the cheeks, how often the eyes seek the ground, how deep and how fast the breath. */
const WITH: Record<string, [number, number, number, number, number, number]> = {
  neutral: [0, 0, 0, .1, .5, .24], calm: [0, 0, 0, .15, .5, .22], soft: [.12, 0, .12, .2, .5, .22], smile: [0, 0, .16, .1, .5, .25], joy: [0, 0, .32, 0, .8, .34], laugh: [.25, 0, .36, .1, 1.2, .5], smirk: [0, 0, 0, .2, .5, .24], sad: [.45, 0, .12, .62, .8, .24], cry: [1, 1, .6, .7, 1.6, .5], tearsmile: [1, .8, .62, .35, 1.2, .38], worried: [.18, 0, .05, .3, .8, .32], plead: [.8, .4, .4, .08, 1.3, .42], lost: [.4, 0, 0, .6, .9, .3], bitter: [.4, 0, .08, .75, .8, .26], pout: [.12, 0, .26, .75, .6, .26], tired: [.1, 0, 0, .6, 1.3, .3], angry: [.08, 0, .16, 0, 1.2, .38], shout: [.15, 0, .3, 0, 1.6, .5], scream: [1, .8, .5, 0, 1.8, .55], pain: [.5, .1, .2, .4, 1.8, .55], shock: [.12, 0, 0, 0, .9, .4], resolve: [.06, 0, .05, 0, .9, .28], closed: [.35, 0, .1, 0, 1, .22], sleep: [0, 0, 0, 0, .7, .2],
};
const SPLIT = ['BRW_Fun', 'BRW_Sorrow', 'BRW_Angry', 'BRW_Joy', 'BRW_Surprised', 'MTH_Fun', 'MTH_Sorrow', 'MTH_Angry'], VOW = ['MTH_A', 'MTH_I', 'MTH_U', 'MTH_E', 'MTH_O'];
/** Once per model: shapes that should not always move both sides alike are cut down the middle; and where the eyes and the chin are, for the tears (x of an eye, its lower lid, half its width, the chin). */
export function halves(m: any, ex: any) {
  const g = m.geometry as THREE.BufferGeometry, T = g.morphAttributes.position as THREE.BufferAttribute[], D = m.morphTargetDictionary as Record<string, number>, P = g.getAttribute('position'), C = g.getAttribute('color'), N = P.count; if (!T || !D || 'BRW_Sorrow_L' in D) return; let x0 = 9, x1 = 0, y0 = 9, y2 = 9;
  for (let i = 0; i < N; i++) { const x = P.getX(i), y = P.getY(i); if (y < y2) y2 = y; if (Math.round(C.getX(i) * 12.75) !== 2 || x < .002) continue; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; } if (x1 > 0) ex.eye = [(x0 + x1) / 2, y0, (x1 - x0) / 2, y2];
  const out: THREE.BufferAttribute[] = [], names: string[] = [], s = Math.max(.004, (x1 - x0) * .12); for (const n of Object.keys(D).sort((a, b) => D[a] - D[b])) { const t = T[D[n]]; if (!SPLIT.includes(n)) { t.name = n; out.push(t); names.push(n); continue; } for (const q of [1, -1]) { const a = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const u = Math.max(0, Math.min(1, P.getX(i) * q / s * .5 + .5)), k = u * u * (3 - 2 * u); a[i * 3] = t.getX(i) * k; a[i * 3 + 1] = t.getY(i) * k; a[i * 3 + 2] = t.getZ(i) * k; } const b = new THREE.BufferAttribute(a, 3); b.name = n + (q > 0 ? '_L' : '_R'); out.push(b); names.push(b.name); } }
  g.morphAttributes.position = out; m.morphTargetDictionary = Object.fromEntries(names.map((n, i) => [n, i])); m.morphTargetInfluences = names.map(() => 0);
}
const rnd = (a: number, b: number) => a + Math.random() * (b - a), clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, at = (a: Uint8Array, w: number, n: number, i: number, u: number, c: number) => { const p = a[clamp(i - 1, 0, n - 1) * w + c], q = a[clamp(i, 0, n - 1) * w + c], r = a[clamp(i + 1, 0, n - 1) * w + c], s = a[clamp(i + 2, 0, n - 1) * w + c]; return Math.max(0, (q + .5 * u * (r - p + u * (2 * p - 5 * q + 4 * r - s + u * (3 * (q - r) + s - p)))) / 255); };
/** Soft noise, different for every seed. */
const wave = (t: number, s: number) => (Math.sin(t * 1.31 + s * 7.1) + Math.sin(t * 2.17 + s * 3.7) * .6 + Math.sin(t * .53 + s * 1.9) * .8) / 2.4;
export class Face {
  name = 'neutral'; private to: Set = {}; private x: Record<string, number> = {}; private v: Record<string, number> = {}; private names: string[]; private wet = 0; private run = 0; private red = 0; private seed = Math.random() * 100; private time = 0;
  /** What the head, the chest and the eyes should add to what the body does (radians): a nod, a tilt, a turn; a sob; breath. */ nod = 0; tilt = 0; turn = 0; sob = 0; air = 0; /** Where the eyes would rather look. */ away = [0, 0]; private awayT = 0; private awayTo = [0, 0]; private bt = rnd(.4, 3); private bk = -1; private bslow = 1; private phase = Math.random() * 6; private wa = WITH.neutral;
  /** 1 in scenes: the small life of a face in close-up; 0 in play, where nobody could see it. */ life = 0;
  private sp: Spoken | null = null; private keys: Feelings | null = null; private env: ((t: number) => number) | null = null; private vowel = 0; private loud = 0; st = 0; dur = 0; private shake = 0;
  constructor(private m: any, private cu: CharUniforms) { this.names = Object.keys(m.morphTargetDictionary); for (const n of this.names) { this.x[n] = 0; this.v[n] = 0; } this.set('neutral'); }
  set(n: string, now = false) { const F = FACES[n]; if (!F) return; this.name = n; this.wa = WITH[n]; const t: Set = this.to = {}; for (const k in F) if (SPLIT.includes(k)) { t[k + '_L'] = (t[k + '_L'] || 0) + F[k]; t[k + '_R'] = (t[k + '_R'] || 0) + F[k]; } else t[k] = (t[k] || 0) + F[k]; if (now) { for (const k of this.names) { this.x[k] = t[k] || 0; this.v[k] = 0; } this.wet = this.wa[0]; this.run = this.wa[1]; this.red = this.wa[2]; } }
  /** Speak a line: its recorded face if there is one, or just how loud it is; `keys` are the feelings it passes through. */
  speak(dur: number, sp: Spoken | null, keys: Feelings | null, env: ((t: number) => number) | null) { this.st = 0; this.dur = dur; this.sp = sp; this.env = env; this.keys = keys?.length ? keys : null; if (this.keys) this.set(this.keys[0][0]); if (Math.random() < this.wa[3]) this.avert(rnd(.4, .9)); if (this.bt > .5) this.bt = rnd(.05, .4); }
  hush() { this.sp = null; this.env = null; if (this.keys) { this.set(this.keys[this.keys.length - 1][0]); this.keys = null; } }
  get speaking() { return !!(this.sp || this.env); }
  private avert(t: number) { this.awayT = t; const s = Math.random() < .5 ? -1 : 1; this.awayTo = [s * rnd(.05, .13), rnd(.03, .09)]; }
  blink(slow = 1) { if (this.bk < 0) { this.bk = 0; this.bslow = slow; } }
  /** Does not blink for so long. */ stare(t: number) { this.bk = -1; this.bt = t; }
  update(dt: number) {
    const m = this.m, D = m.morphTargetDictionary, I = m.morphTargetInfluences, x = this.x, v = this.v, to = this.to, w = this.wa, cu = this.cu; this.time += dt; const T = this.time, L = this.life, S = this.seed;
    // --- the line: which feeling it has come to, and what the lips do
    let A = [0, 0, 0, 0, 0], e: number[] | null = null, open = 0; const talk = this.sp || this.env;
    if (talk) {
      this.st += dt; const t = this.st, u = this.dur ? t / this.dur : 1; if (this.keys) { let n = this.keys[0][0]; for (const k of this.keys) if (u >= k[1] - .04) n = k[0]; if (n !== this.name) this.set(n); }
      const s = this.sp; if (s) { const f = t * 30, i = Math.floor(f), r = f - i; if (i < s.n) for (let c = 0; c < 5; c++) A[c] = at(s.m, 5, s.n, i, r, c); const g = t * 15, j = Math.floor(g), q = g - j; if (j < s.k) { e = []; for (let c = 0; c < 12; c++) e.push(at(s.e, 12, s.k, j, q, c)); } }
      else if (this.env) { const l = clamp(this.env(t), 0, 1); if (l > .3 && this.loud < .32) this.vowel = [0, 4, 3, 0, 1][Math.random() * 5 | 0]; this.loud += (l - this.loud) * (1 - Math.exp(-dt * 26)); A[this.vowel] = this.loud * .85; }
      open = Math.min(1, A[0] + A[4] + A[3] * .8 + A[1] * .5 + A[2] * .5); if (t > this.dur + .1) { this.sp = null; this.env = null; }
    } else this.loud = 0;
    // --- blinking: quicker to close than to open, slower with grief; and always once when something has been said
    this.bt -= dt; if (this.bt < 0) { this.blink(w[3] > .5 || w[4] > 1.4 ? rnd(1.2, 1.7) : 1); this.bt = Math.random() < .14 ? .26 : rnd(1.5, 4.6) / (talk ? 1.35 : 1); } let bl = 0; if (this.bk >= 0) { this.bk += dt / this.bslow; const b = this.bk; bl = b < .065 ? b / .065 : b < .085 ? 1 : 1 - (b - .085) / .13; if (b > .215) { this.bk = -1; bl = 0; } bl = clamp(bl, 0, 1); bl = bl * bl * (3 - 2 * bl); }
    // --- a lip that trembles before it speaks, and brows that cannot keep still
    const sore = L * Math.max(0, w[0] - .55) * 2.2; this.shake += ((talk && open > .25 ? .25 : 1) * sore - this.shake) * (1 - Math.exp(-dt * 5)); const tr = this.shake * (.5 + .5 * wave(T * 2.3, S)) * (Math.sin(T * 47) * .6 + Math.sin(T * 61 + 1) * .4);
    for (const n of this.names) {
      let t = to[n] || 0; const b = n.charCodeAt(0) === 66, y = n.charCodeAt(0) === 69, om = b ? 9.5 : y ? 13 : 11; if (L && (b || n.startsWith('MTH_F') || n.startsWith('MTH_S')) && t) t *= 1 + .14 * wave(T * .8, S + n.length + (n.endsWith('_L') ? 3 : 8)); if (b && L && !t && n.startsWith('BRW_Surprised')) t = .06 * Math.max(0, wave(T * .6, S + (n.endsWith('_L') ? 0 : 2)));
      if (e) switch (n) { case 'MTH_Fun_L': t += e[0] * .4; break; case 'MTH_Fun_R': t += e[1] * .4; break; case 'MTH_Sorrow_L': case 'MTH_Sorrow_R': t += e[2] * .35; break; case 'BRW_Sorrow_L': case 'BRW_Sorrow_R': t += e[3] * .4; break; case 'BRW_Angry_L': t += e[4] * .35; break; case 'BRW_Angry_R': t += e[5] * .35; break; case 'BRW_Surprised_L': t += e[6] * .35 + e[10] * .26; break; case 'BRW_Surprised_R': t += e[7] * .35 + e[10] * .30; break; case 'EYE_Sorrow': t += e[8] * .3; break; case 'EYE_Surprised': t += e[9] * .3 + e[10] * .16; break; }
      const k = Math.ceil(dt * om * .7) || 1, h = dt / k; for (let i = 0; i < k; i++) { v[n] += ((t - x[n]) * om * om - 2 * om * v[n]) * h; x[n] += v[n] * h; }
      let o = x[n]; if (!b && !y) { const c = VOW.indexOf(n); if (talk) o *= 1 - open * (c >= 0 ? 1 : n.startsWith('MTH_J') ? .5 : .55); if (c >= 0) o += A[c]; if (tr) { if (n === 'MTH_E' || n === 'MTH_I') o += Math.max(0, tr) * .10; else if (n.startsWith('MTH_Sorrow')) o += tr * .16; } } else if (b && tr && n.startsWith('BRW_Sorrow')) o += tr * .07; else if (n === 'EYE_Close') o = Math.max(o + (tr ? Math.abs(tr) * .05 : 0), bl * (1 - Math.min(1, x.EYE_Joy || 0)));
      I[D[n]] = o < .002 && o > -.002 ? 0 : o;
    }
    // --- tears come quickly and dry slowly
    const go = (a: number, b: number, up: number, down: number) => a + (b - a) * (1 - Math.exp(-dt / (b > a ? up : down))); this.wet = go(this.wet, w[0], .9, 5); this.run = go(this.run, w[1], 2.4, 9); this.red = go(this.red, w[2], 1.4, 5); (cu.cry.value as THREE.Vector4).set(this.wet * L, this.run * L, this.red * L, T);
    // --- eyes that seek the ground, and return for the last words
    this.awayT -= dt; if (this.awayT < 0) { if (this.awayTo[0] || this.awayTo[1]) { this.awayTo = [0, 0]; this.awayT = rnd(.9, 2.6) * (1.2 - w[3] * .6); if (Math.random() < .4) this.blink(); } else if (L && Math.random() < w[3] * (talk && this.st > this.dur * .72 ? .15 : 1)) this.avert(rnd(.5, 1.2 + w[3] * 1.6)); else this.awayT = rnd(.5, 1.6); } const ea = 1 - Math.exp(-dt * 14); this.away[0] += (this.awayTo[0] - this.away[0]) * ea; this.away[1] += (this.awayTo[1] - this.away[1]) * ea;
    // --- what the head and the chest add
    const beat = e ? e[10] : 0, sb = e ? e[11] : 0, hk = 1 - Math.exp(-dt * 16); this.nod += ((beat * .055 + (talk ? wave(T * 1.7, S) * .018 : wave(T * .6, S) * .008) + this.away[1] * .5) * L - this.nod) * hk; this.tilt += ((wave(T * .9, S + 5) * (talk ? .03 : .014)) * L - this.tilt) * (1 - Math.exp(-dt * 6)); this.turn += ((wave(T * .7, S + 9) * (talk ? .03 : .015) + this.away[0] * .45) * L - this.turn) * (1 - Math.exp(-dt * 6));
    this.phase += dt * w[5] * 6.283; const ragged = w[0] > .8 ? Math.max(0, Math.sin(this.phase * 3.1)) * Math.max(0, Math.sin(this.phase)) * .5 : 0; this.air = L * (Math.sin(this.phase) + ragged) * w[4] * .011 * (talk && open > .1 ? .5 : 1); this.sob += (Math.max(sb * Math.min(1, w[0] * 1.2), ragged * .45 * w[1]) * L - this.sob) * (1 - Math.exp(-dt * 22));
  }
}
