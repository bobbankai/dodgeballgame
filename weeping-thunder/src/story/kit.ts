// What every chapter leans on: beats that can be started from cold, things to touch, boss duels, memories, and letters nobody sent.
import * as THREE from 'three/webgpu'; import type { Game } from '../game/game'; import type { Hud } from '../ui/hud'; import { Stage, V, V3 } from './stage'; import { makeBoss, Boss } from '../game/bosses'; import { bell, rainDoll, paperTag } from '../chars/props'; import { eclipse, tower } from '../render/sky'; import { K } from '../fx/fx'; import { sheathed } from '../chars/figure';
export type Look = { place: string; mood: string; rain?: number; drift?: any[]; amb?: string | null; music?: string | null; tower?: number; eclipse?: number };
export type Beat = { id: string; at: string; look: Look; /** put the world right when a story is picked up here */ cold?: (c: Ctx) => Promise<void> | void; run: (c: Ctx, cold: boolean) => Promise<void> };
export type Chapter = { n: string; k: string; t: string; q: string; beats: Beat[]; unlock?: string[] };
type Use = { p: V3; r: number; label: string; fn: () => void; once?: boolean; key?: string };
export const PETAL = { maple: [{ n: 260, size: .085, cols: [0xe0502a, 0xf09030, 0xf0c040, 0xc83020], fall: .8, sway: .8 }], snow: [{ n: 1500, size: .03, cols: [0xffffff, 0xdfe8ff], fall: .8, sway: .5, round: true, box: 22, glow: .12 }], fire: [{ n: 90, size: .022, cols: [0xffe08a, 0xfff0b0], fall: .22, up: true, sway: 1.2, round: true, glow: 5, wind: .3 }], ash: [{ n: 420, size: .035, cols: [0x4a2030, 0x8a2838, 0x20101a], fall: .5, sway: .9, glow: .15 }], grass: [{ n: 160, size: .05, cols: [0xd8c878, 0xb0a860, 0xf0e0a0], fall: .5, sway: .7, wind: 2.4 }], higan: [{ n: 150, size: .06, cols: [0xe03030, 0xb01828], fall: .6, sway: .9, wind: 2 }], motes: [{ n: 160, size: .018, cols: [0xfff4d0, 0xffffff], fall: .12, up: true, sway: .8, round: true, glow: 1.6, wind: .3 }] } as Record<string, any[]>;
/** How each of the great ones is written when they step into the ring: umbrella mother, fox dance, last train, his own name, black thunder... and the same sound again, weeping. */
const NAMES: Record<string, string> = { shigure: '傘母', tsubaki: '狐舞', mio: '終車', itsuki: '黒瀬樹', kokurai: '黒雷', storm: '哭雷' };
export class Ctx {
  uses: Use[] = []; bell: THREE.Object3D; letters = new Set<string>(); onLetter: ((n: number) => void) | null = null; private marks: THREE.Object3D[] = []; dolls = new Set<string>();
  constructor(public g: Game, public hud: Hud, public st: Stage) {
    this.bell = bell(g.player.fig.cu); g.ticks.push(() => this.tickUse()); g.player.onUse = () => { const u = this.near; if (!u) return false; if (u.once !== false) this.unuse(u); this.hud.use(null); u.fn(); return true; }; g.bark = id => { void this.st.chat(id); };
  }
  private near: Use | null = null; private tk = 0;
  private tickUse() { const g = this.g, p = g.player; this.tk++; if (this.near && !this.uses.includes(this.near)) this.near = null; let b: Use | null = null, bd = 1e9; if (!g.combat && !g.cine && !p.busy && !p.dead) for (const u of this.uses) { const d = Math.hypot(u.p.x - p.pos.x, u.p.z - p.pos.z); if (d < u.r && d < bd && Math.abs(u.p.y - p.pos.y) < 2.6) { bd = d; b = u; } } if (b !== this.near) { this.near = b; this.hud.use(b?.p || null, b?.label); } if (this.tk % 26 === 0) for (const m of this.marks) if (m.visible && m.position.distanceToSquared(p.pos) < 900) g.fx.add.add({ p: m.position.clone().add(V((Math.random() - .5) * .3, Math.random() * .5, (Math.random() - .5) * .3)), s: .03, s1: .01, c: new THREE.Color(.8, 1.3, 1.9), v: V(0, .3, 0), life: 1.3, k: K.glow }); for (const m of this.marks) { m.rotation.y += .02; m.position.y += Math.sin(this.tk * .04) * .0009; } }
  use(p: V3, label: string, fn: () => void, r = 2, once = true): Use { const u = { p: p.clone(), r, label, fn, once }; this.uses.push(u); return u; } unuse(u: Use) { const i = this.uses.indexOf(u); if (i >= 0) this.uses.splice(i, 1); }
  /** Wait for somebody to touch it. */
  async touch(p: V3, label: string, r = 2) { let ok = false; const u = this.use(p, label, () => { ok = true; }, r); try { await this.g.until(() => ok); } finally { this.unuse(u); this.hud.use(null); } }
  clear() { this.uses.length = 0; this.hud.use(null); this.near = null; for (const m of this.marks) m.removeFromParent(); this.marks.length = 0; }
  // ------------------------------------------------------------------ the world
  async look(l: Look, t = 0) { const g = this.g; if (g.placeName !== l.place) { await g.enter(l.place); g.setDrift(PETAL[l.drift as any] || l.drift || []); this.driftN = String(l.drift || ''); } else if (this.driftN !== String(l.drift || '')) { this.driftN = String(l.drift || ''); g.setDrift(PETAL[l.drift as any] || l.drift || []); } g.setMood(l.mood, t); g.setRain(l.rain ?? 0); tower.value = l.tower ?? 0; eclipse.value = l.eclipse ?? 0; if (l.amb !== undefined) g.audio.ambient(l.amb); if (l.music !== undefined) g.audio.music(l.music); } private driftN = '';
  /** Things that wait along the road: dolls to rest by, letters to read. */
  furnish(ch: number, place: string) {
    this.clear(); const g = this.g; for (const [k, m] of Object.entries(g.place!.marks)) if (k.startsWith('doll')) { const p = V(...m.p as [number, number, number]).setY(m.p[1] + 1.35), id = place + k; const add = () => this.use(p, 'Ring the rain doll\'s bell', () => { g.player.hp = g.player.max; g.player.thunder = Math.max(g.player.thunder, 60); g.sfx('bell'); g.fx.release(p.clone().setY(p.y - 1), 1.4, 0xffe6a8, 22); this.hud.saved(this.dolls.has(id) ? 'Rested' : 'Someone hung this here for you'); this.dolls.add(id); g.wait(6).then(add).catch(() => {}); }, 2.3); add(); }
    for (const [i, L] of LETTERS.entries()) if (L.ch === ch && L.place === place && !this.letters.has(L.id)) { const F = this.st.frame(L.at), p = F.g(L.x, L.z); p.y += .95; const o = paperTag(); o.position.copy(p); o.scale.setScalar(1.5); g.scene.add(o); this.marks.push(o); this.use(p, 'Read', () => { this.letters.add(L.id); o.removeFromParent(); this.marks.splice(this.marks.indexOf(o), 1); g.sfx('paper'); this.onLetter?.(i); }, 2); }
  }
  /** Stand Kaito somewhere, ready. */
  at(m: string, cam = true) { const q = this.g.mark(m), p = this.g.player; p.fig.show(true); p.acting = false; p.control = true; p.reset(q.p.clone(), q.yaw); p.sheath(this.st.unarmed); if (cam) { this.g.cam.set(null); this.g.cam.behind(q.yaw); } }
  /** The bell in his hand, for talking to. */
  ring(on: boolean) { const f = this.g.player.fig; if (on) { f.hold('L', this.bell); this.bell.userData.hang = -.115; } else f.hold('L', null); }
  // ------------------------------------------------------------------ duels
  async duel(n: string, at: string, o: { p: V3; yaw?: number; music: string; col?: number; r?: number; setup?: (b: Boss) => Promise<void> | void; calm?: boolean }) {
    const g = this.g, m = g.mark(at), b = await g.live(makeBoss(g, n), x => x.dispose()); g.audio.music(o.music); b.spawn(o.p); b.arrive = 9; b.ghosty = 0; b.fig.show(true); b.fig.cu.dissolve.value = 0; if (o.yaw !== undefined) b.yaw = o.yaw; b.set('idle'); b.cd = 1.4; b.play(b.idleC, { fade: .01 }); b.sync(1 / 60, 5); g.addFoe(b); await o.setup?.(b); g.setArena(m.p, o.r || m.r || 13, o.col ?? 0x6fb8ff); g.combat = true; this.st.fast = false; this.hud.fight(true); g.player.loose = false; g.player.lock = b; this.hud.meet(NAMES[n], b.title); await g.until(() => b.ended); g.combat = false; g.player.lock = null; g.setArena(null); this.hud.fight(false); this.hud.hint(null); g.audio.music(o.calm === false ? null : 'hush'); return b;
  }
  /** Put the boss's stand-in on stage where the fight ended, and take the fighter away. */
  async yield_(b: Boss, k: string, clip: string, face: string, model = k) { const p = b.pos.clone(); await this.st.bring(k, model); const h = this.g.place?.smooth(p.x, p.z, p.y) ?? p.y; p.y = h; b.dispose(); this.g.foes.splice(this.g.foes.indexOf(b), 1); this.st.put(k, p, b.yaw, clip, face); return p; }
  // ------------------------------------------------------------------ before
  /** A memory: white, then somewhere that is gone. */
  async memory(l: Look, fn: () => Promise<void>) { const g = this.g, st = this.st, p = g.player; await st.scene(async () => { g.fade(1, 1.1, 0xffffff); await st.wait(1.3); g.audio.ambient(null); st.clear(); this.clear(); p.fig.show(false); st.canSkip = true; await this.look(l); p.pos.set(0, -30, 0); p.fixedY = -30; g.fade(0, 1.6, 0xffffff); g.sfx('memory'); await fn(); g.fade(1, 1.2, 0xffffff); await st.wait(1.4); }, { keep: true }); st.clear(); p.fixedY = null; p.fig.show(true); st.skipping = false; g.fadeV = g.fadeTo = 1; }
  async unlock(f: 'f1' | 'f2' | 'f3' | 'ult', k: string, t: string, h: string) { const g = this.g, p = g.player; p.unlocked[f] = true; if (f === 'ult') p.storm = 100; else { p.form = f; p.thunder = 100; } g.sfx('unlock'); this.hud.calli(k, t); this.hud.hint('un' + f, h, 9); }
}
export type Letter = { id: string; ch: number; place: string; at: string; x: number; z: number; to: string; t: string };
/** Words found on the road. Read, not spoken. */
export const LETTERS: Letter[] = [
  { id: 'l1', ch: 0, place: 'l1', at: 'f2', x: 3.4, z: -5, to: 'To the noodle shop', t: 'I never paid you for the winter of the bad harvest. You said there was nothing to pay. I counted the bowls. It was forty-one.' },
  { id: 'l2', ch: 0, place: 'l1', at: 'f3', x: -4.2, z: 2, to: 'To my neighbour', t: 'It was my dog that dug up your radishes. I let you blame the boar for six years. I am sorry about the boar.' },
  { id: 'l3', ch: 0, place: 'l1', at: 'f5', x: 4.6, z: 3, to: 'To Mama', t: 'We put the lantern in the window like you showed us. Big brother says you can see it from the river. I am not scared. I am a little bit scared.' },
  { id: 'l4', ch: 1, place: 'l2', at: 'f1', x: -5, z: 1, to: 'To whoever carries the drums next year', t: 'The left strap is rotten. I meant to mend it. Every year I mean to mend it.' },
  { id: 'l5', ch: 1, place: 'l2', at: 'f3', x: 3.1, z: 4, to: 'To the dancer', t: 'We got to the ridge and counted heads, and there was one missing, and nobody would say whose. I will say it. Tsubaki. I knew before we counted.' },
  { id: 'l6', ch: 1, place: 'l2', at: 'f4', x: -4.4, z: -2, to: 'To Saburo', t: 'You asked me at the third festival, and I laughed because I was surprised, not because it was funny. You never asked again.' },
  { id: 'l7', ch: 2, place: 'l3', at: 'f1', x: 5.4, z: 1, to: 'To the station master', t: 'I missed the 6:10 on purpose. I missed it every day for a month. She sells tickets at window two.' },
  { id: 'l8', ch: 2, place: 'l3', at: 'f2', x: -8, z: 1, to: 'To Conductor Mio', t: 'I have a room now, with a window. I bought two cups. I kept thinking you would say something on the platform. Perhaps you kept thinking the same. The hat is terrible. Ren.' },
  { id: 'l9', ch: 2, place: 'l3b', at: 'f3', x: -.9, z: 5, to: 'To my son', t: 'I said the city would swallow you. I said it because I had nothing else to hold you with.' },
  { id: 'l10', ch: 3, place: 'l4', at: 'f1', x: -6.5, z: 2, to: 'To Kagari', t: 'If this one flowers, tell the others I was right about the soil.' },
  { id: 'l11', ch: 3, place: 'l4', at: 'f2', x: 6.4, z: 1, to: 'To Itsuki', t: 'Haru came to the kitchen again last night. I gave him rice. He looked at my hands the whole time. I have not told the Captain. I wanted to ask you first.' },
  { id: 'l12', ch: 3, place: 'l4', at: 'f3', x: -5.4, z: -1, to: 'To Haru', t: 'I am going to be back by morning. I am going to be back every morning. Eat the ripe ones. Leave the green ones for Kaito, he pretends.' },
  { id: 'l13', ch: 4, place: 'l5', at: 'f1', x: -4.2, z: 1, to: 'To the levee crew', t: 'It will not hold. We all know it will not hold. Nobody has put down his shovel. I wanted to write that down somewhere. Minase.' },
  { id: 'l14', ch: 4, place: 'l5', at: 'f2', x: 4.4, z: 1, to: 'To Papa', t: 'Nii-chan went out without his umbrella. I am only going to the corner. I will be back before the rice is done. Hina.' },
  { id: 'l15', ch: 4, place: 'l5', at: 'f3', x: -4.6, z: 2, to: 'To Hina', t: 'I have started this letter two hundred times. It always starts the same way.' },
];
export { sheathed, rainDoll, bell }; export type { Boss };
