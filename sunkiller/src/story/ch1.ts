// One: The Dark Above.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { Chapter, Teller } from './teller';
import { above, type Above } from '../world/above';
import { Skulk, skulks, stockSkulks } from '../foes/skulk';
import { Husk, husks, stockHusks } from '../foes/husk';
import { Snuffer, snuffers, stockSnuffers } from '../foes/snuffer';
import type { SunLamp } from '../world/lamp';
import { rad } from '../core/math';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const ch1: Chapter = {
  id: 1, over: 'One', name: 'The Dark Above', points: ['wake', 'village', 'road', 'arena', 'climb'],
  async load(g: Game) { const W = await above(g.stage, g.fx); g.world = W; g.stage.setMood(W.moods.day); await Promise.all([stockSkulks(4), stockHusks(2)]); stockSnuffers(2); g.spare = [...skulks.map((s) => s.root), ...husks.map((h) => h.a.root), ...snuffers.map((s) => s.root)]; const s = W.spots.camp; g.hero.tp(s.p.clone(), s.yaw); g.rig.snap(rad(s.yaw)); },
  async run(t: Teller, at: string) {
    const g = t.g, W = g.world as Above, p = g.player, lamp = (id: string) => W.lamps.find((l) => l.id === id) as SunLamp, lit = (id: string) => lamp(id).lit; p.dark = 1; g.play(g.hero);
    const S = (x: number, z: number, delay = 0, howl = false) => new Skulk(g, x, z, { delay, howl }), H = (x: number, z: number, delay = 0) => new Husk(g, x, z, { delay }), N = (x: number, z: number, delay = 0) => new Snuffer(g, x, z, { delay, hunts: false });
    lost(t, W); quiet(t, W); void at;
    // ── the field ──
    if (t.before('wake')) {
      if (!g.done.has('s:wake')) { g.hud.show(true); void g.hud.chapter('One', 'The Dark Above'); g.done.add('s:wake'); }
      t.music('surface'); t.goal('The dead sun|Follow the road'); const x0 = p.pos.clone(); await t.tip('Walk', 'interact', () => p.pos.distanceTo(x0) > 3); await t.past(-90); void t.talk('a04');
      await t.past(-69); void t.talk('a05'); t.goal('The dead sun|Light the lamp'); await g.until(() => lit('field')); await t.talk('a06');
      if (g.once('fight:field')) { const L = lamp('field').p; const f = t.battle([() => [S(L.x + 7, L.z + 5), S(L.x - 6, L.z + 7, 0.7)], () => [S(L.x + 5, L.z + 8), S(L.x - 7, L.z + 2, 0.4), S(L.x + 1, L.z + 9, 1.1, true)]]); void t.tip('Cut', 'attack', () => p.state === 'swing'); await g.wait(5); void t.tip('Blink, just before they land', 'dodge', () => p.state === 'blink'); await f; await t.talk('a55'); }
      t.point('village');
    }
    // ── the drowned village: three lamps open the gate ──
    if (t.before('village')) {
      t.music('surface'); t.goal('The dead sun|Go through the village'); await t.past(-50); void t.talk('a54'); const G = ['pier', 'loft', 'well'] as const, waves: Record<string, (() => any[])[]> = { pier: [() => [S(-17, -7), S(-14, -18, 0.6)], () => [H(-15, -10), S(-24, -9, 1)]], loft: [() => [N(20, -5), S(16, -9, 0.5)], () => [H(17, -13), N(25, -5, 0.8)]], well: [() => [H(9, 9), S(16, 9, 0.6)], () => [S(8, 14), S(13, 7, 0.4), N(17, 10, 0.9)]] };
      for (const id of G) { const L = lamp(id).p; t.when('fight:' + id, () => t.dist(L.x, L.z) < 7.5, () => void t.battle(waves[id])); }
      t.when('a50', () => t.nearSpot('gate', 13), () => { void t.talk('a50'); t.goal('The gate|Light the three lamps'); }); let n = G.filter(lit).length; const say = ['a51', 'a52', 'a53'] as const;
      while (n < 3) { await g.until(() => G.filter(lit).length > n); n = G.filter(lit).length; await t.talk(say[n - 1]); t.goal(n < 3 ? `The gate|${3 - n === 1 ? 'One lamp' : 'Two lamps'} still dark` : 'The gate|It thinks it is morning'); }
      await g.until(() => !t.fights); W.gate.open(); g.audio.sfx('chain', { pos: W.spots.gate.p, v: 1 }); g.audio.sfx('rumble', { pos: W.spots.gate.p }); g.shake(0.6, W.spots.gate.p); await t.past(30.5); t.point('road');
    }
    if (t.before('road')) {
      W.gate.open(true); t.music('surface'); t.goal('The dead sun|Walk the pilgrim road'); t.when('a56', () => t.nearSpot('statue', 7), () => void t.talk('a56')); await t.past(35); if (g.once('fight:road')) { await t.battle([() => [H(1, 48), S(-5, 45, 0.5), S(5, 47, 0.9)], () => [H(-3, 50), H(3, 52, 0.7), S(0, 40, 1.4)]]); } void t.talk('a57'); await t.past(47); t.point('arena');
    }
    if (t.before('arena')) { await t.talk('a09'); t.point('climb'); }
    await t.near('tunnel', 4);
  },
};
/** lanterns that remember */
function lost(t: Teller, W: Above) { const say: Record<string, any> = { m01: ['n02'], m02: ['n01'], m03: ['n05'], m05: ['n03'] }; for (const l of W.lost) { if (t.g.done.has(l.id)) { l.hide(); continue; } t.thing(l.id, l.p, 'Listen', async () => { l.light(); t.g.audio.sfx('lantern_rise', { pos: l.p }); t.p.locked = true; t.p.actor.look.at = l.p.clone().setY(l.p.y + 0.7); await t.talk(l.id as any, ...say[l.id]); l.rise(); t.p.locked = false; t.g.keep(); }); } }
/** small things that only happen if you are there */
function quiet(t: Teller, W: Above) { t.when('a08', () => t.nearSpot('curtains', 6), () => void t.talk('a08')); t.when('swing', () => t.nearSpot('swing', 5), () => { W.swing.push(0.9); t.g.audio.sfx('creak', { pos: W.spots.swing.p }); }); void V; }
