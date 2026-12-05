// Lanternlight: an original 4-lane rhythm duel. Rook trades verses with Wick, the lantern
// keeper of the night market. Babylon.js on WebGPU (WebGL 2 where WebGPU is missing).

import '@fontsource/lilita-one/400.css';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import './ui/style.css';
import { createEngine } from './engine';
import { App } from './app';
import { SONGS } from './music/songs';

async function boot(): Promise<void> {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // canvas-painted sprites need the display font loaded first
  try { await Promise.race([document.fonts.load('64px "Lilita One"'), new Promise((r) => setTimeout(r, 2500))]); } catch { /* fallback font */ }
  const { engine, backend } = await createEngine(canvas);
  const app = new App(engine, backend);
  await app.warm();
  app.run();
  document.getElementById('boot')?.remove();

  const q = new URLSearchParams(location.search);
  if (q.has('test')) (window as unknown as { __app: App }).__app = app;
  app.botDefault = q.has('bot');
  const songId = q.get('song');
  app.ui.title(() => {
    const def = SONGS.find((s) => s.id === songId);
    if (def) app.startFreeplay(def, Math.max(0, Math.min(2, Number(q.get('diff') ?? 2))));
    else { app.menuMusic('menu'); app.ui.mainMenu(); }
  });
  app.world.shot = 'title';
}

boot().catch((e) => {
  console.error(e);
  const b = document.getElementById('boot');
  if (b) {
    b.classList.add('error');
    const sub = b.querySelector('.boot-sub');
    if (sub) sub.textContent = `This browser could not start the game (${e instanceof Error ? e.message : String(e)}).`;
  }
});
