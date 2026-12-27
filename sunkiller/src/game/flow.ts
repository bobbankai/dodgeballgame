// What comes after what: the title, the chapters in order, getting up again after a fall, and coming back another day.
import * as THREE from 'three/webgpu';
import type { Game } from './game';
import type { Menu } from '../ui/menu';
import { Teller, type Chapter } from '../story/teller';
import { progress } from '../core/assets';
import { look } from '../render/stage';
import type { Run } from './types';
import { rad } from '../core/math';
import { PLACES } from '../story/places';

export class Flow {
  private turn = 0; ch: Chapter | null = null; t: Teller | null = null; busy = false; private point = ''; onScene?: (id: string) => Promise<void>;
  constructor(public g: Game, public menu: Menu, public book: Record<number, () => Promise<Chapter>>, public opts: { quick?: boolean; backdrop?: (g: Game) => Promise<void> } = {}) {
    g.onDeath = () => void this.fell(); g.onQuit = (r) => { if (r === 'title') { g.saves.leave(); void this.title(); } else void this.again(); };
  }
  /** the picture closes like an eye, unless this is a test */
  private async shut() { if (this.opts.quick) return; await this.menu.veil.close(1.1); }
  private async load(what: () => Promise<void>) { const me = this.turn, m = this.menu, a = progress.done, t0 = progress.total; m.loading(0.02); let on = true; const tick = () => { if (!on) return; const n = progress.total - t0; m.loading(n ? Math.min(0.92, 0.05 + 0.87 * ((progress.done - a) / n)) : 0.05); }; progress.on = tick; await what(); on = false; progress.on = () => {}; return me === this.turn; }
  async title() {
    const g = this.g, me = ++this.turn; g.asleep = true; g.saves.idle = true; g.hud.show(false); await this.shut(); g.clear(); if (this.opts.backdrop) { if (!(await this.load(() => this.opts.backdrop!(g)))) return; await g.warm(); } this.menu.loading(null); await g.saves.ready; if (me !== this.turn) return; g.saves.onNewer = undefined; g.asleep = false; g.audio.music('title', { fade: 3 }); if (!this.opts.quick) void this.menu.veil.open(2.2);
    const r = await this.menu.title(); if (me !== this.turn) return; if (r.go === 'new') { g.saves.fresh(); void this.begin(this.book[0] ? 0 : 1); } else if (r.go === 'continue') { const d = g.data; void this.begin(d.chapter, d.point, d.run); } else if (r.go === 'place') { const l = PLACES.find((e) => e.ch === r.ch)?.at.find((s) => s.id === r.id)?.lights ?? 0; g.saves.mark({ chapter: r.ch!, point: r.id!, lights: l }); void this.begin(r.ch!, r.id!); } else if (r.id) { await this.shut(); await this.onScene?.(r.id); if (me === this.turn) void this.title(); }
  }
  /** go to a place in the story. `run` puts him back exactly where he was */
  async begin(id: number, point = '', run: Run | null = null): Promise<void> {
    const g = this.g, me = ++this.turn, make = this.book[id]; if (!make) { if (id > 1 && !this.opts.quick) { g.asleep = true; g.hud.show(false); await this.shut(); if (me !== this.turn) return; this.menu.loading(0.6, 'To be continued. The next chapter is still being built.'); await new Promise((r) => setTimeout(r, 6000)); if (me !== this.turn) return; } void this.title(); return; } g.asleep = true; g.hud.show(false); await this.shut(); if (me !== this.turn) return; g.audio.music(null, { fade: 1.2 }); g.clear(); let C!: Chapter; if (!(await this.load(async () => { C = await make(); await C.load(g); }))) return;
    this.ch = C; const at = C.points.includes(point) ? point : C.points[0]; this.point = at; if (g.data.chapter !== id || g.data.point !== at) g.saves.mark({ chapter: id, point: at }); g.done = new Set(run?.done ?? []); const P = g.player; P.hp = run ? Math.max(35, run.hp) : P.max; P.light = run?.light ?? Math.min(P.light, 3); g.lior.show(P === g.hero); if (run) { for (const l of g.world.lamps) if (run.lamps.includes(l.id) && !l.lit) l.light(true, true); const [x, y, z, w] = run.at; P.tp(new THREE.Vector3(x, y, z), w); g.rig.snap(rad(w)); } else { const s = g.world.spots[C.starts?.[at] ?? '']; if (s) { P.tp(s.p.clone(), s.yaw); g.rig.snap(rad(s.yaw)); } }
    const t = (this.t = new Teller(g, C, at)); g.always.push((dt) => t.glim.update(dt)); g.onLamp = () => { g.keep(); }; await g.warm(); if (me !== this.turn) return; g.saves.idle = false; g.input.enabled = true; g.keep(); this.menu.loading(null); look.fade.value = 0; g.asleep = false; g.audio.ambience(g.world.ambience ?? null, 3); t.glim.start(); if (run) g.hud.show(true); if (!this.opts.quick) void this.menu.veil.open(1.6);
    await C.run(t, at); if (me !== this.turn) return; void this.begin(id + 1);
  }
  /** from the last lamp */
  again() { const g = this.g, s = g.safe; return this.begin(this.ch!.id, g.data.point || this.point, s ? { ...s, hp: g.player.max } : null); }
  private async fell() { const g = this.g, me = this.turn, r = await g.hud.gameOver(); if (me !== this.turn) return; if (r === 'quit') void this.title(); else void this.again(); }
}
