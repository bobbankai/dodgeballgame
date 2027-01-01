// One: The Dark Above.
import * as THREE from 'three/webgpu';
import type { Game } from '../game/game';
import type { Chapter, Teller } from './teller';
import { above, type Above } from '../world/above';
import { Skulk, skulks, stockSkulks } from '../foes/skulk';
import { Husk, husks, stockHusks } from '../foes/husk';
import { Snuffer, snuffers, stockSnuffers } from '../foes/snuffer';
import type { SunLamp } from '../world/lamp';
import { Giant } from '../chars/giant';
import { Crowd, soldiers } from '../chars/crowd';
import { person } from '../chars/cast';
import { MournerFight } from '../foes/mourner';
import { loadGlb } from '../core/assets';
import { readyLights } from '../game/lights';
import { daybreak } from '../cine/daybreak';
import * as scenes from '../cine/above';
import { beaten } from '../cine/laststand';
import { mourner as entrance } from '../cine/entrance';
import type { Foe as Target } from '../cine/context';
import { rad } from '../core/math';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z); let M: Giant;
/** the Mourner, ready to be put somewhere */ export const mourner = () => M;
export const ch1: Chapter = {
  id: 1, over: 'One', name: 'The Dark Above', points: ['wake', 'village', 'road', 'arena', 'climb'], starts: { wake: 'camp', village: 'tree', road: 'gateIn', arena: 'mouth', climb: 'arenaIn' },
  async load(g: Game) { const W = await above(g.stage, g.fx); g.world = W; g.stage.setMood(W.moods.day); await Promise.all([stockSkulks(4), stockHusks(2), readyLights(), person('hesper'), person('vigil'), person('vigil', 1), soldiers(), loadGlb('giants/mourner.glb').then((x) => { M = new Giant(x, { name: 'mourner', outline: 1.3, scars: true }); })]); stockSnuffers(2); g.spare = [M.root, M.lanterns!.mesh, new Crowd(await soldiers(), 1).group, ...(await Promise.all([person('hesper'), person('vigil'), person('vigil', 1)])).map((x) => x.root), ...skulks.map((s) => s.root), ...husks.map((h) => h.a.root), ...snuffers.map((s) => s.root)]; const s = W.spots.camp; g.hero.tp(s.p.clone(), s.yaw); g.rig.snap(rad(s.yaw)); },
  async run(t: Teller, at: string) {
    const g = t.g, W = g.world as Above, p = g.player, lamp = (id: string) => W.lamps.find((l) => l.id === id) as SunLamp, lit = (id: string) => lamp(id).lit; p.dark = 1; g.play(g.hero);
    const S = (x: number, z: number, delay = 0, howl = false) => new Skulk(g, x, z, { delay, howl }), H = (x: number, z: number, delay = 0) => new Husk(g, x, z, { delay }), N = (x: number, z: number, delay = 0) => new Snuffer(g, x, z, { delay, hunts: false });
    lost(t, W); quiet(t, W); void at;
    // ── the field ──
    if (t.before('wake')) {
      if (await t.scene('wake', () => scenes.wake(g, W), { yaw: rad(12) })) g.keep();
      t.music('surface'); t.goal('The dead sun|Follow the road', 'tree'); const x0 = p.pos.clone(); await t.tip('Walk', 'move', () => p.pos.distanceTo(x0) > 3); await t.past(-90); void t.talk('a04');
      await t.past(-69); void t.talk('a05'); t.goal('The dead sun|Light the lamp', 'lamp:field'); await g.until(() => lit('field')); void t.talk('a06'); await g.wait(1.1);
      if (g.once('fight:field')) { const L = lamp('field').p; const f = t.battle([() => [S(L.x + 7, L.z + 5), S(L.x - 6, L.z + 7, 0.7)], () => [S(L.x + 5, L.z + 8), S(L.x - 7, L.z + 2, 0.4), S(L.x + 1, L.z + 9, 1.1, true)]]); void t.tip('Cut', 'attack', () => p.state === 'swing'); await g.wait(5); void t.tip('Blink, just before they land', 'dodge', () => p.state === 'blink'); await f; await t.talk('a55'); }
      t.point('village');
    }
    // ── the drowned village: three lamps open the gate ──
    if (t.before('village')) {
      t.music('surface'); const G = ['pier', 'loft', 'well'] as const, dark = () => { const L = G.filter((k) => !lit(k)).map((k) => lamp(k).p).sort((a, b) => t.dist(a.x, a.z) - t.dist(b.x, b.z)); return L[0] ?? W.spots.gate.p; }; t.goal('The dead sun|Go through the village', dark); await t.past(-50); void t.talk('a54'); const waves: Record<string, (() => any[])[]> = { pier: [() => [S(-17, -7), S(-14, -18, 0.6)], () => [H(-15, -10), S(-24, -9, 1)]], loft: [() => [N(20, -5), S(16, -9, 0.5)], () => [H(17, -13), N(25, -5, 0.8)]], well: [() => [H(9, 9), S(16, 9, 0.6)], () => [S(8, 14), S(13, 7, 0.4), N(17, 10, 0.9)]] };
      for (const id of G) { const L = lamp(id).p; t.when('fight:' + id, () => t.dist(L.x, L.z) < 7.5, () => void t.battle(waves[id])); }
      t.when('a50', () => G.some((k) => !lit(k)) && t.nearSpot('gate', 13), () => { void t.talk('a50'); t.goal('The gate|Light the three lamps', dark); }); let n = G.filter(lit).length; const say = ['a51', 'a52', 'a53'] as const;
      while (n < 3) { await g.until(() => G.filter(lit).length > n); n = G.filter(lit).length; await t.talk(say[n - 1]); t.goal(n < 3 ? `The gate|${3 - n === 1 ? 'One lamp' : 'Two lamps'} still dark` : 'The gate|It thinks it is morning', n < 3 ? dark : 'gateIn'); }
      t.goal('The gate|It thinks it is morning', 'gateIn'); await g.until(() => !t.fights); W.gate.open(); g.audio.sfx('chain', { pos: W.spots.gate.p, v: 1 }); g.audio.sfx('rumble', { pos: W.spots.gate.p }); g.shake(0.6, W.spots.gate.p); await t.past(30.5); t.point('road');
    }
    if (t.before('road')) {
      W.gate.open(true); t.music('surface'); t.goal('The dead sun|Walk the pilgrim road', 'mouth'); t.when('a56', () => t.nearSpot('statue', 7), () => void t.talk('a56')); await t.past(35); if (g.once('fight:road')) { await t.battle([() => [H(1, 48), S(-5, 45, 0.5), S(5, 47, 0.9)], () => [H(-3, 50), H(3, 52, 0.7), S(0, 40, 1.4)]]); } void t.talk('a57'); await t.past(47); t.point('arena');
    }
    // ── what the road was for ──
    if (t.before('arena')) {
      const C = W.spots.arena.p, rings = ['ring0', 'ring1', 'ring2', 'ring3'].map(lamp); t.goal('The ring of stones|Go in', 'arenaIn'); if (!g.done.has('s:mourner')) await t.past(53);
      if (await t.scene('mourner', () => entrance(g, W, M), { yaw: Math.PI, blend: 0.9 })) { t.point('arena'); } else { M.addTo(g.stage.scene); const l = W.spots.lair; M.at(l.p.x, W.ground(l.p.x, l.p.z), l.p.z, 180); M.show(true); M.play('idle', { fade: 0 }); M.eye.value = 1; g.stage.setMood(W.moods.arena); if (p.pos.z < 58) p.tp(V(0, 0, 60), 0); }
      W.shut = true; t.calm = 'mourner'; g.audio.music('mourner', { fade: 1 }); t.glim.fear = 1; t.goal('The Mourner|It only bleeds in the light'); const F = g.add(new MournerFight(g, M, C, rings)); let told = 0; F.freeze(false); void g.wait(2.2).then(() => t.talk('a21')); void t.tip('Light a lamp', 'interact', () => rings.some((l) => l.lit), 30);
      F.onWord = (w) => { if (w === 'dark' && told++ < 3) g.hud.toast('It does not bleed in the dark'); if (w === 'down' && g.once('tip:down')) g.hud.toast('Now. The head'); if (w === 'crash' && g.once('tip:crash')) g.hud.toast('It ran into the light'); }; F.call = () => { for (const s of [-1, 1]) { const a = Math.atan2(p.pos.x - C.x, p.pos.z - C.z) + s * 0.9; g.add(S(C.x + Math.sin(a) * 19, C.z + Math.cos(a) * 19, 0.4 + (s + 1) * 0.3)); } };
      await new Promise<void>((ok) => { F.onBreak = ok; }); for (const f of g.foes) if (f !== F) f.remove(); g.foes = []; g.hud.boss(null); g.hud.objective(null); M.lanterns!.mesh.visible = true;
      await t.scene('stand', () => beaten(g, W, M, C), { blend: 0 }); /* room behind him for the picture at the end of it */ p.tp(V(0, W.ground(0, 66), 66), 0); M.at(0, W.ground(0, 82), 82, 180); const D = p.pos.distanceTo(M.pos), to: Target = { pos: M.pos.clone(), height: 14, mid: 11.2, dist: D, end: V(p.pos.x + 1.2, W.ground(p.pos.x + 1.2, p.pos.z + D + 20), p.pos.z + D + 20), update: (dt) => M.update(dt), giant: M, perch: [W.columns[2], W.columns[1]].map((k) => k.p.clone().setY(k.p.y + 4.6 * k.s)), at: (b) => { if (b === 'freeze') { /* it rears up to crush him, side on against the dead sun */ M.at(M.pos.x, M.pos.y, M.pos.z, 126); M.play('stomp', { fade: 0, at: 1.2 }); M.update(0.02); M.freeze = true; M.glow.haze.value = 0.28; } if (b === 'hit') { M.freeze = false; M.play('hit', { fade: 0 }); M.glow.haze.value = 0.6; } if (b === 'end') M.glow.haze.value = 1; } };
      g.hero.yaw = 0; p.actor.root.rotation.y = 0; await t.scene('daybreak', () => daybreak(g.ctx, to), { blend: 0 }); await t.scene('lanterns', () => scenes.lanterns(g, W, M), { blend: 0 }); await t.scene('ridge', () => scenes.ridge(g, W, M), { blend: 0 });
      M.remove(); W.shut = false; g.saves.mark({ lights: Math.max(1, g.data.lights) }); p.give(3); g.stage.setMood(W.moods.dawn); t.glim.fear = 0; t.point('climb');
    }
    // ── up, out of the ring, with something new in his hand ──
    W.shut = false; g.stage.setMood(W.moods.dawn); if (g.data.lights < 1) g.saves.mark({ lights: 1 }); t.music('surface'); t.goal('The ridge|Follow the lanterns up', 'ridge'); await t.past(112); if (g.once('fight:ridge')) { p.give(3); const f = t.battle([() => [H(-14, 128), S(-20, 124, 0.4), S(-9, 126, 0.8), S(-17, 130, 1.2)]]); void t.tip('Daybreak', 'light1', () => g.data.seen.includes('daybreak') && p.light < 2.5, 25); await f; }
    t.goal('The ridge|Down into the tunnel', 'tunnel'); await t.near('tunnel', 4);
  },
};
/** lanterns that remember */
function lost(t: Teller, W: Above) { const say: Record<string, any> = { m01: ['n02'], m02: ['n01'], m03: ['n05'], m05: ['n03'] }; for (const l of W.lost) { if (t.g.done.has(l.id)) { l.hide(); continue; } t.thing(l.id, l.p, 'Listen', async () => { l.light(); t.g.audio.sfx('lantern_rise', { pos: l.p }); t.p.locked = true; t.p.actor.look.at = l.p.clone().setY(l.p.y + 0.7); await t.talk(l.id as any, ...say[l.id]); l.rise(); t.p.locked = false; t.g.keep(); }); } }
/** small things that only happen if you are there */
function quiet(t: Teller, W: Above) { t.when('a08', () => t.nearSpot('curtains', 6), () => void t.talk('a08')); t.when('swing', () => t.nearSpot('swing', 5), () => { W.swing.push(0.9); t.g.audio.sfx('creak', { pos: W.spots.swing.p }); }); void V; }
