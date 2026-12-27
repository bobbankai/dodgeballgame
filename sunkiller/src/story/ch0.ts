// Nought: Lastlight. A boy carries his sister up to borrow a little of the sun. Nobody fights; there is only the climb, how
// heavy she is getting, and what they say to each other on the way.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { Chapter, Teller } from './teller';
import { FLIGHTS, sunstair, type Sunstair } from '../world/sunstair';
import { person } from '../chars/cast';
import { Ride } from '../chars/ride';
import { Bracelet } from '../chars/beads';
import { Player } from '../game/player';
import * as scenes from '../cine/lastlight';
import { LADEN, post, type Kids } from '../cine/lastlight';
import { sunbreak } from '../cine/sunbreak';
import * as way from '../cine/wayside';
import type { Cut } from '../cine/cut';
import { clamp, damp, rad } from '../core/math';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), steep = (z: number) => FLIGHTS.some(([a, b]) => z > a + 0.3 && z < b - 0.3); let K: Kids;
/** the two of them and the guard, for whoever films this */ export const kids = () => K;
export const ch0: Chapter = {
  id: 0, over: 'Prologue', name: 'Lastlight', points: ['climb', 'bench', 'gate', 'sun'], starts: { climb: 'start', bench: 'landing3', gate: 'landing5', sun: 'gateIn' },
  async load(g: Game) {
    const [W, boy, girl, guard] = await Promise.all([sunstair(g.stage, g.fx), person('liorc'), person('orli'), person('hespery')]); g.world = W; g.stage.setMood(W.moods.gold); for (const a of [boy, girl, guard]) a.addTo(g.stage.scene); guard.show(false);
    const P = K?.P ?? new Player(g, boy, { armed: false, run: 1.2, walk: 0.8, dash: 1.2 }), beads = K?.beads ?? new Bracelet(0.0282, 0.0118, 0.76); if (!K) beads.wear(girl.bone('handL'), 'L', 0.008, 0.002, 0.003); K = { boy, girl, guard, P, ride: new Ride(boy, girl), beads };
    boy.loco.fwd = LADEN; boy.loco.sway = 1.1; if (boy.hair) boy.hair.limit = 0.42; if (girl.hair) girl.hair.limit = 0.26; g.lior.show(false); g.play(P); P.view = 0; g.rig.far = 0.84; g.rig.lift = -0.17; g.rig.eye = 1.16; const s = W.spots.start; P.tp(s.p.clone(), s.yaw); girl.settle(); g.rig.snap(rad(s.yaw)); g.spare = [guard.root];
    g.world.dispose = ((off) => function (this: any) { for (const a of [boy, girl, guard]) { a.remove(); a.anim.clear(); a.look.at = null; } K.ride.free(); boy.loco.fwd = ['WalkM', 'JogSoft', 'JogM', 'RunM', 'DashM']; boy.loco.sway = 0.75; off.call(this); })(W.dispose);
  },
  async run(t: Teller, at: string) {
    const g = t.g, W = g.world as Sunstair, { boy, girl, guard, P } = K; g.play(P); g.hud.arm(false); t.cast = { liorc: boy, orli: girl, hespery: guard }; t.glim.on = false; carry(t, W); asides(t, W); post(g, K); g.on.push((dt) => { if (!g.cut) guard.update(dt); });
    const both = (p: THREE.Vector3 | null, sec = 3) => { boy.look.at = girl.look.at = p; if (p) { g.rig.look(p, sec, 0.8); void g.wait(sec).then(() => { if (boy.look.at === p) boy.look.at = girl.look.at = null; }); } };
    // ── up out of the clouds ──
    if (t.before('climb')) {
      if (await t.scene('climb', () => scenes.climb(g, W, K), { yaw: 0, blend: 1.4 })) g.keep();
      t.music('prologue'); t.goal('The sun|Carry her up', 'bench'); const z0 = P.pos.z; void t.tip('Walk', 'move', () => P.pos.z > z0 + 2, 8);
      await t.past(12.6); both(W.bird.root.position.clone(), 2.6); await t.talk('p40');
      await t.past(27.2); both(V(7.3, 9.6, 30.4), 2.6); await t.past(32.4); if (!g.done.has('s:candle')) await t.talk('p45', 'p46');
      await t.past(41.6); t.point('bench');
    }
    // ── a bench, four beads ──
    if (t.before('bench')) {
      t.music('prologue');
      if (!g.done.has('s:beads')) { t.goal('The sun|Let her rest a moment', 'bench'); await new Promise<void>((ok) => { t.thing('rest', W.spots.bench.p, 'Let her rest', ok, 2.1); }); t.goal(null); await t.scene('beads', () => scenes.beads(g, W, K), { yaw: 0, blend: 1.3 }); g.keep(); }
      t.goal('The sun|Carry her up', 'gate'); await t.past(62.6); if (!g.done.has('s:bell')) await t.talk('p47', 'p48'); await t.past(70.6); await t.talk('p05', 'p06', 'p07', 'p08'); await t.past(76.5); t.point('gate');
    }
    // ── the only one still up here ──
    if (t.before('gate')) {
      t.goal('The sun|Go through the gate', 'gate'); await t.past(81.9); t.goal(null); await t.scene('gate', () => scenes.gate(g, W, K), { yaw: 0, blend: 1.2 }); t.point('sun');
    }
    // ── nobody says anything on the last flight ──
    t.goal('The sun|Almost', 'sun'); t.music(null, 6); boy.feel('awe', 0.5, 2); girl.feel('awe', 0.7, 2); void t.past(94).then(() => both(W.sun.at.clone(), 5));
    await t.near('sun', 2.5); t.goal(null); await t.scene('sunbreak', () => sunbreak(g, W, K), { first: true, blend: 0 }); g.play(g.hero); g.hud.arm(true);
  },
};
/** things by the way that nobody has to do: say hello to a bird, light a candle, ring a bell */
function asides(t: Teller, W: Sunstair) {
  const g = t.g;
  const small = (id: string, p: THREE.Vector3, text: string, make: () => Cut, r: number) => { if (g.done.has('s:' + id)) return; t.thing(id, p, text, () => t.scene(id, make, { blend: 0.9 }), r); };
  small('bird', V(W.bird.home.x - 0.3, 3.3, W.bird.home.z), 'Say hello', () => way.bird(g, W, K), 2.4); if (g.done.has('s:bird')) W.bird.state = 'gone', (W.bird.root.visible = false);
  { const w = W.wicks[4]; if (g.done.has('s:candle')) W.flames.set(w.i, 0.85); small('candle', V(w.p.x, 6.6, w.p.z), 'Light a candle', () => way.candle(g, W, K), 1.9); }
  small('bell', W.spots.bell.p, 'Ring the bell', () => way.bell(g, W, K), 2.2);
}
/** the climb itself: she slides, he slows down, he hitches her up again */
function carry(t: Teller, W: Sunstair) {
  const g = t.g, { boy, P } = K, ride = K.ride; let asked = false, late = 0, told = 0, pace = 1.15; void W;
  ride.onHitch = (b) => { if (b === 'dip') g.audio.sfx('cloth', { pos: P.pos, v: 0.4 }); if (b === 'up') { g.audio.sfx('breath', { pos: P.pos, v: 0.35, rate: 1.25 }); g.input.rumble(0.12, 0.3, 90); } if (b === 'land') { g.audio.step('stone', 1.6, P.pos); g.shake(0.10); boy.feel('resolve', 0.35, 0.3); } };
  const hoist = () => { if (!ride.hitch()) return; told++; asked = false; late = 0; g.hud.prompt(null); };
  g.on.push((dt) => {
    if (g.cut || !ride.on) return; const up = steep(P.pos.z), v = P.mover.speed; if (!ride.hitching) ride.sag = Math.min(1, ride.sag + dt * v * (up ? 0.062 : 0.026));
    pace = damp(pace, ride.hitching ? 0.35 : (up ? 1.12 : 1.28) * (1 - 0.42 * clamp((ride.sag - 0.45) / 0.55)), 6, dt); P.runV = P.dashV = pace; P.walkV = Math.min(0.8, pace); boy.breath = 1 + 1.6 * ride.sag + (up ? 0.5 : 0);
    if (ride.sag > 0.55 && !ride.hitching && !P.near && !P.locked) { if (!asked) { asked = true; g.hud.prompt('Hold her up', 'interact'); if (told < 1) boy.feel('pain', 0.35, 0.6); } if (g.input.pressed('interact')) hoist(); } else if (asked && (P.near || P.locked)) asked = false;
    if (ride.sag >= 1 && (late += dt) > 1.8) hoist();
  });
}
