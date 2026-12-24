// The door. Builds the parts, joins them, and lets the frames through.
import * as THREE from 'three/webgpu';
import { Game } from './game/game';
import { Input } from './game/input';
import { Flow } from './game/flow';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';
import { GameAudio } from './audio/audio';
import { injectStyle } from './ui/style';
import { lendPictures } from './ui/eclipse';
import { loadLibrary } from './anim/clip';
import { silhouette, G } from './render/globals';
import { look } from './render/stage';
import { BOOK, backdrop, playScene } from './story/book';
import type { Settings } from './game/types';

const Q = new URLSearchParams(location.search), TEST = Q.has('test'), W: any = window;
const sorry = (e: unknown) => { console.error(e instanceof Error ? e.stack : e); const s = document.getElementById('sorry')!; s.style.display = 'grid'; s.innerHTML = '<p><b>The light would not catch.</b></p><p>This game needs WebGPU or WebGL 2. Try a current version of Chrome, Edge, Safari or Firefox, with hardware acceleration on.</p>'; W.__failed = true; };
async function main() {
  const host = document.getElementById('stage')!; injectStyle(); lendPictures(); const g = new Game(), input = new Input(host), hud = new Hud(input), audio = new GameAudio();
  const set = (p: Partial<Settings>) => { const s = { ...g.data.settings, ...p }; g.saves.mark({ settings: s }); apply(s, p); };
  const apply = (s: Settings, p: Partial<Settings> = s) => { audio.set(s); hud.subs = s.subs; input.allowRumble = s.rumble; if (p.quality) { g.stage.setQuality(s.quality === 'auto' ? guess() : s.quality); size(); } };
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900, guess = () => (Q.get('q') as any) ?? (phone ? 'medium' : 'high');
  if (TEST) g.stage.offscreen = true; const menu = new Menu(input, { data: () => g.data, set, where: () => g.saves.where, audio }); menu.veil.shut(); menu.loading(0.02, 'Seven years without a morning');
  const size = () => g.stage.resize(innerWidth, innerHeight); await g.init(host, { input, hud, menu, audio }, { quality: g.data.settings.quality === 'auto' ? guess() : g.data.settings.quality, gl: Q.has('gl') });
  addEventListener('resize', size); size(); g.saves.live = () => g.run(); menu.loading(0.15); await Promise.all([loadLibrary(), audio.load()]); menu.loading(0.5); await g.cast(); menu.loading(0.8); apply(g.data.settings, {}); audio.onLine = (id, _who, name, text, dur) => hud.sub(id ? name : null, id ? text : undefined, dur + 0.4); input.onMode = () => hud.show(hud.on);
  const wake = () => void audio.unlock(); for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, wake, { passive: true }); document.addEventListener('visibilitychange', () => { const h = document.visibilityState === 'hidden'; audio.sleep(h); if (h) input.flush(); if (h && !g.asleep && !g.paused && !g.cut && g.player.alive && !g.saves.idle) g.pause(); });
  const flow = new Flow(g, menu, BOOK, { quick: TEST, backdrop }); flow.onScene = (id) => playScene(g, id);
  if (TEST) {
    // stepped by hand: __step(seconds) runs the world, __grab() photographs it
    Object.assign(W, { __game: g, __flow: flow, THREE, __G: G, __sil: silhouette, __look: look, __menu: menu, __hud: hud }); let busy = false; menu.veil.clear(); W.__grab = () => g.stage.grab(); /** lay the picture under the glass, for a photograph of the whole page */ W.__photo = async () => { const i = (W.__img ??= Object.assign(document.createElement('img'), { style: 'position:fixed;inset:0;width:100%;height:100%' })) as HTMLImageElement; i.src = await g.stage.grab(); await i.decode(); host.append(i); };
    W.__step = async (sec: number, dt = 1 / 60, each?: () => void) => { const n = Math.round(sec / dt); for (let i = 0; i < n; i++) { g.frame(dt); each?.(); if (i % 6 === 5) await new Promise((r) => setTimeout(r)); else await Promise.resolve(); } };
    /** run until something is true, at most `max` seconds */ W.__until = async (f: () => boolean, max = 60, each?: () => void) => { let t = 0; while (t < max && !f()) { await W.__step(0.1, 1 / 60, each); t += 0.1; } return f() ? Math.round(t * 10) / 10 : 'timed out'; };
    const at = Q.get('at'); if (at) { const [c, p] = at.split('.'); g.data.lights = +(Q.get('lights') ?? 0); void flow.begin(+c, p ?? ''); while (g.asleep && !busy) await new Promise((r) => setTimeout(r, 30)); } else { menu.loading(null); menu.veil.clear(); if (Q.has('title')) void flow.title(); } W.__ready = true; void busy; return;
  }
  let last = performance.now(); const loop = (now: number) => { requestAnimationFrame(loop); const real = Math.min(0.25, (now - last) / 1000); last = now; try { if (g.frame(real)) { g.render(); g.pace(real); } } catch (e) { console.error(e); } }; requestAnimationFrame(loop);
  // a new version of the page is ready: hand the place over instead of throwing him out
  const hot = W.claude?.hot; try { hot?.snapshot?.(() => { g.saves.leave(); return { v: 1 }; }); } catch { /* not on that host */ }
  void flow.title(); W.__ready = true;
}
main().catch(sorry);
