// An automatic player for tests. Paste into the page (test mode), then: `const b = __auto({skill}); await __until(cond, maxSec, b.each); b.log`
// It walks toward what the story points at, uses what it is offered, fights, blinks when something is about to land, and keeps time.
window.__auto = (o = {}) => {
  const g = __game, I = g.input, V = THREE.Vector3, q = [], skill = o.skill ?? 0.6, log = [], R = (x) => Math.round(x * 10) / 10; let hold = null, t = 0, key = '', kT = 0, stuckT = 0, side = 1, det = 0, dA = 0, deaths = 0, tries = 0, deadT = 0, lastUse = -9, atk = 0; const was = new V(), aim = new V();
  I.update = () => {}; I.pressed = (k) => { const i = q.indexOf(k); if (i < 0) return false; q.splice(i, 1); return true; }; I.down = (k) => hold === k; I.released = () => false; I.heldFor = () => 0;
  const press = (k) => { if (!q.includes(k)) q.push(k); };
  const go = (x, z, near = 0.6) => { const p = g.player, dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d < near) { I.move.set(0, 0); return d; } let a = Math.atan2(dx, dz); if (det > 0) a += dA; const wx = Math.sin(a), wz = Math.cos(a), c = Math.cos(p.view), s = Math.sin(p.view); I.move.set(-wx * c + wz * s, wx * s + wz * c); return d; };
  const danger = (f) => { const p = g.player, d = Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z), T = f.t; switch (f.name) {
    case 'The Mourner': return (f.st === 'sweep' && T > 1.33 && T < 1.5 && d < 16) || (f.st === 'stab' && T > 0.86 && T < 0.98 && d < 17) || (f.st === 'stomp' && T > 1.66 && T < 1.78 && d < 5) || (f.st === 'charge' && d < 9) || (f.ring && f.ring.t < 0.85 && !f.ring.hit && Math.abs(2 + 15 * (f.ring.t / 0.85) - Math.hypot(p.pos.x - f.ring.at.x, p.pos.z - f.ring.at.z)) < 2);
    default: return f.menace ? f.menace(p) : d < 4.2 && ((f.st === 'leap') || (f.st === 'bite' && T > 0.25) || (f.st === 'sweep' && T > 0.98 && T < 1.2) || (f.st === 'slam' && T > 1.2 && T < 1.32)); } };
  const lit = () => g.world.lamps.filter((l) => l.lit), ring = (f) => f.ringLamps ?? [];
  const boss = (f, d) => { const p = g.player; if (f.name === 'The Mourner') { const L = ring(f), on = L.filter((l) => l.lit).sort((a, b) => a.p.distanceTo(p.pos) - b.p.distanceTo(p.pos)); if (f.helpless) { f.aim(aim); if (go(aim.x, aim.z, 1.5) <= 1.7 && (atk += 1) % 9 === 0) press('attack'); return true; }
      if (!on.length) { const n = L.slice().sort((a, b) => a.p.distanceTo(p.pos) - b.p.distanceTo(p.pos))[0]; go(n.p.x, n.p.z, 0.9); return true; } f.aim(aim); const m = on[0], inside = Math.hypot(aim.x - m.p.x, aim.z - m.p.z) < m.radius + 1; if (inside && Math.hypot(aim.x - p.pos.x, aim.z - p.pos.z) < 12) { if (go(aim.x, aim.z, 1.5) <= 1.7 && (atk += 1) % 9 === 0) press('attack'); } else { const a = Math.atan2(f.pos.x - m.p.x, f.pos.z - m.p.z); go(m.p.x + Math.sin(a) * 3.4, m.p.z + Math.cos(a) * 3.4, 0.7); } return true; } return f.botPlan ? f.botPlan(p, go, press) : false; };
  const each = () => {
    const dt = 1 / 60, p = g.player, k = g.data.chapter + '.' + g.data.point; t += dt; if (k !== key) { if (key) log.push([key, R(t - kT)]); key = k; kT = t; }
    if (!p) return; if (g.cut) { I.move.set(0, 0); q.length = 0; if (o.skip && g.cut.skippable) g.cut.skip(); return; } if (!p.alive) { deadT += dt; I.move.set(0, 0); if (deadT > (o.wait ?? 5) && tries !== deaths + 1) { deaths++; tries = deaths; log.push(['died', R(t), k]); deadT = 0; void __flow.again(); } return; } deadT = 0;
    if (p.locked || g.asleep) { I.move.set(0, 0); return; } det -= dt; stuckT += dt; if (stuckT > 0.6) { if (I.move.length() > 0.5 && was.distanceTo(p.pos) < Math.min(0.5, p.runV * 0.22) && p.state === 'move') { det = 0.7 + Math.random() * 1.1; if (Math.random() < 0.35) side *= -1; dA = side * (0.9 + Math.random() * 1.0); } was.copy(p.pos); stuckT = 0; }
    const F = g.foes.filter((f) => f.alive && f.targetable).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos)); if (F.some(danger) && p.state !== 'blink' && Math.random() < skill * 0.35) press('dodge');
    if (p.near && !F.some((f) => !f.boss && f.pos.distanceTo(p.pos) < 5) && t - lastUse > 0.8) { lastUse = t; press('interact'); I.move.set(0, 0); return; }
    if (g.data.lights > 0 && F.length && p.light >= 1 && Math.random() < 0.01) press(g.data.lights > 1 && p.light >= 2 && Math.random() < 0.5 ? 'light2' : 'light1');
    const b = F.find((f) => f.boss), near = F.find((f) => !f.boss && f.pos.distanceTo(p.pos) < 16); if (near && !(b && b.helpless)) { near.aim(aim); const d = go(aim.x, aim.z, near.radius + 1.0); if (d < near.radius + 1.5 && (atk += 1) % 8 === 0) press('attack'); return; } if (b && boss(b, b.pos.distanceTo(p.pos))) return;
    if (F.length) { F[0].aim(aim); go(aim.x, aim.z, F[0].radius + 1.0); return; } const w = g.way && g.way(); if (w) go(w.x, w.z, 0.35); else I.move.set(0, 0);
  };
  return { each, log, press, go, get t() { return R(t); }, get deaths() { return deaths; }, get now() { return [key, R(t - kT)]; } };
};
