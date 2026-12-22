// node tools/check/side.cjs out=v/side who=kaito,husk,yoroi what=fall|break|<clip> [n=14] [step=3] [ang=90] [w=420 h=280] [port=5180]
// Films what a fight does to a body, from the side, where a wrong pose cannot hide: `fall` (thrown, landing, getting up), `break` (guard broken, until it stands again), or any clip by name.
const { chromium } = require('playwright'), fs = require('fs'); const o = Object.fromEntries(process.argv.slice(2).map(s => { const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)]; }));
(async () => { fs.mkdirSync(o.out, { recursive: true }); const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: +(o.w || 420), height: +(o.h || 280) } });
  p.on('pageerror', e => console.log('ERR', String(e.stack || e).slice(0, 500))); p.on('console', m => /slip:|no clip/.test(m.text()) && console.log(m.text().slice(0, 300)));
  await p.goto(`http://localhost:${o.port || 5180}/?test&quality=low&gl`); await p.waitForFunction(() => window.ready || window.fail, null, { timeout: 90000 });
  for (const who of (o.who || 'kaito').split(',')) {
    await p.evaluate(async ([who, what]) => {
      const c = flow.c, h = window.hud; g.clearFoes(); h.close(); h.show(false); await c.look({ place: 'l4', mood: 'field', rain: 0, drift: '', eclipse: 0, tower: 0, amb: null, music: null }); c.at('f2'); const P = g.player; g.cine = false; g.combat = true; P.armed = true; P.max = P.hp = 1000;
      let A = P; const f = P.fwd(new THREE.Vector3()).clone(); if (who !== 'kaito') { P.inv = 999; A = await g.spawn(who, P.pos.clone().addScaledVector(f, 1.7)); A.hp = A.max = 5000; } run(1.2, null, 1 / 30); if (A !== P) { A.noAI = true; A.cd = 99; } else P.inv = 0; window.A = A;
      const d = A === P ? f.clone().negate() : A.pos.clone().sub(P.pos).setY(0).normalize(), src = A === P ? { pos: P.pos.clone().addScaledVector(f, 2), fig: null } : P;
      if (what === 'fall') A.hurt({ src, dmg: 5, post: 0, dir: d, kb: A === P ? 11 : 6, lift: 6.8, unblock: true, at: A.mid() }); else if (what === 'break' && A.crack) { A.post = 0; A.crack(); } else { A.set('pose'); A.play(what, { fade: .05 }); }
    }, [who, o.what || 'fall']);
    for (let i = 0, s = 0; s < +(o.n || 14); i++) {
      const r = await p.evaluate(ang => { g.dry = true; g.frame(1 / 30); g.dry = false; const A = window.A, c = g.camera, y0 = g.place.height(A.pos.x, A.pos.z), k = A.fig.root.scale.y, a = A.yaw + ang * Math.PI / 180; c.position.set(A.pos.x + Math.sin(a) * 4.3 * k, y0 + 1.1 * k, A.pos.z + Math.cos(a) * 4.3 * k); c.lookAt(A.pos.x, y0 + k, A.pos.z); c.fov = 42; c.updateProjectionMatrix(); c.updateMatrixWorld(); return `${A.state} ${A.anim.name || ''} ${(A.anim.cur?.t || 0).toFixed(2)} s, head ${(A.fig.at('head').y - y0).toFixed(2)} m, feet ${(A.pos.y - y0).toFixed(2)} m`; }, +(o.ang || 90));
      if (i % +(o.step || 3)) continue; await p.evaluate(() => new Promise(q => requestAnimationFrame(() => { g.pipe.render(g.focusP.copy(window.A.pos)); q(); }))); await p.screenshot({ path: `${o.out}/${who}_${String(s).padStart(2, '0')}.png` }); console.log(who, s++, r);
    }
  }
  await b.close(); })();
