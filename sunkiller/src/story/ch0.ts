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
import { LADEN, type Kids } from '../cine/lastlight';
import { clamp, damp, rad } from '../core/math';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), steep = (z: number) => FLIGHTS.some(([a, b]) => z > a + 0.3 && z < b - 0.3); let K: Kids;
/** the two of them and the guard, for whoever films this */ export const kids = () => K;
export const ch0: Chapter = {
  id: 0, over: 'Prologue', name: 'Lastlight', points: ['climb', 'bench', 'gate', 'sun'], starts: { climb: 'start', bench: 'landing3', gate: 'landing5', sun: 'gateIn' },
  async load(g: Game) {
    const [W, boy, girl, guard] = await Promise.all([sunstair(g.stage, g.fx), person('liorc'), person('orli'), person('hespery')]); g.world = W; g.stage.setMood(W.moods.gold); for (const a of [boy, girl, guard]) a.addTo(g.stage.scene); guard.show(false);
    const P = K?.P ?? new Player(g, boy, { armed: false, run: 1.2, walk: 0.8, dash: 1.2 }), beads = K?.beads ?? new Bracelet(0.0282, 0.0118, 0.76); if (!K) beads.wear(girl.bone('handL'), 'L', 0.008, 0.002, 0.003); K = { boy, girl, guard, P, ride: new Ride(boy, girl), beads };
    boy.loco.fwd = LADEN; boy.loco.sway = 1.1; if (boy.hair) boy.hair.limit = 0.42; if (girl.hair) girl.hair.limit = 0.26; g.lior.show(false); g.play(P); P.view = 0; g.rig.far = 0.84; g.rig.lift = -0.17; const s = W.spots.start; P.tp(s.p.clone(), s.yaw); girl.settle(); g.rig.snap(rad(s.yaw)); g.spare = [guard.root];
    g.world.dispose = ((off) => function (this: any) { for (const a of [boy, girl, guard]) { a.remove(); a.anim.clear(); a.look.at = null; } K.ride.free(); boy.loco.fwd = ['WalkM', 'JogSoft', 'JogM', 'RunM', 'DashM']; boy.loco.sway = 0.75; off.call(this); })(W.dispose);
  },
  async run(t: Teller, at: string) {
    const g = t.g, W = g.world as Sunstair, { boy, girl, P, ride } = K; void at; g.play(P); g.hud.arm(false); t.cast = { liorc: boy, orli: girl, hespery: K.guard }; t.glim.on = false; carry(t, W);
    // ── up out of the clouds ──
    if (t.before('climb')) {
      if (await t.scene('climb', () => scenes.climb(g, W, K), { yaw: 0, blend: 1.4 })) g.keep();
      t.music('prologue'); t.goal('The sun|Carry her up', 'gate'); const z0 = P.pos.z; void t.tip('Walk', 'move', () => P.pos.z > z0 + 2, 8);
      await t.past(14.2); await t.talk('p40'); await t.past(28.5); await t.talk('p45', 'p46'); await t.past(42.4); t.point('bench');
    }
    if (t.before('bench')) { t.music('prologue'); t.goal('The sun|Carry her up', 'gate'); await t.past(63); await t.talk('p47', 'p48'); await t.past(70.2); await t.talk('p05', 'p06', 'p07', 'p08'); await t.past(77); t.point('gate'); }
    if (t.before('gate')) { t.goal('The sun|Go through the gate', 'summit'); await t.past(99); t.point('sun'); }
    t.goal('The sun|Almost', 'sun'); await t.near('sun', 2.2); g.play(g.hero); g.hud.arm(true);
  },
};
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
void V;
