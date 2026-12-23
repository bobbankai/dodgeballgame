// Looks for a picture before a scene is written: one place, many cameras, one sheet.
// node tools/check/scout.cjs out=<file.jpg> place=l2 mood=autumn [rain=1 drift=maple eclipse=1 tower=.9] at=f3 shots='[[x,y,z, x,y,z, fov, 'do this first'], …]' [w=568 h=262 cols=3 q=medium port=5180]
// The last word of a shot is a line of js, for things that move: 'g.place.train(20)'.
const { chromium } = require('playwright'); const { open, args } = require('./scenes.cjs'); const o = Object.fromEntries(process.argv.slice(2).map(s => { const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)]; }));
(async () => {
  const b = await chromium.launch({ args: args(false) }), S = { place: o.place || 'l1', at: o.at || 'start', mood: o.mood || 'rain' }; for (const k of ['rain', 'eclipse', 'tower']) if (o[k]) S[k] = +o[k]; if (o.drift) S.drift = o.drift; o.w ||= 568; o.h ||= 262; o.q ||= 'medium';
  const p = await open(b, o.port || 5180, S, o), L = JSON.parse(o.shots.replace(/(^|[^\d])\.(\d)/g, '$10.$2')), pics = [];
  for (const [i, s] of L.entries()) {
    await p.evaluate(async s => { const st = flow.st, V = (x, y, z) => new THREE.Vector3(x, y, z); g.cine = true; g.player.fig.show(false); if (s[7]) (0, eval)(s[7]); g.cam.set(null); st.shot(V(s[0], s[1], s[2]), V(s[3], s[4], s[5]), { fov: s[6] || 36, now: true, t: 9 }); const F = window.__F ||= g.frame.bind(g); g.frame = () => {}; for (let k = 0; k < 7; k++) { F(1 / 30); await new Promise(r => setTimeout(r, 0)); } }, s);
    pics.push((await p.screenshot({ type: 'png' })).toString('base64')); process.stdout.write(i + ' ');
  }
  const q = await b.newPage({ viewport: { width: 400, height: 300 } }), C = +(o.cols || 3); const j = await q.evaluate(async ([pics, C, W, H]) => { const c = document.createElement('canvas'); c.width = W * C; c.height = H * Math.ceil(pics.length / C); const x = c.getContext('2d'); for (const [i, d] of pics.entries()) { const m = new Image(); m.src = 'data:image/png;base64,' + d; await m.decode(); x.drawImage(m, i % C * W, Math.floor(i / C) * H, W, H); x.fillStyle = '#000a'; x.fillRect(i % C * W, Math.floor(i / C) * H, 26, 20); x.fillStyle = '#fff'; x.font = '14px sans-serif'; x.fillText(i, i % C * W + 6, Math.floor(i / C) * H + 15); } return c.toDataURL('image/jpeg', .9).split(',')[1]; }, [pics, C, +o.w, +o.h]);
  require('fs').mkdirSync(require('path').dirname(o.out), { recursive: true }); require('fs').writeFileSync(o.out, Buffer.from(j, 'base64')); console.log(o.out); await b.close();
})();
