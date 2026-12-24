// The eclipse: the one ornament of this interface. A corona drawn once and reused everywhere (loading, title, doors, the
// Cinema's shelf), and the Veil: a black sheet over the whole picture with a hole of light in it that opens like an eye.
import { clamp, ease, lerp, noise2, sstep } from '../core/math';
import { calm, h, onFrame } from './dom';

/** where the edge of the sun lies in the picture of the corona, as a part of its half size */
export const RIM = 0.3;
const pics: Record<string, HTMLCanvasElement> = {};
/** streamers of light round a hole. `cool` is the dead sun, the other one is his */
export function corona(cool = false, size = 320): HTMLCanvasElement {
  const key = `${cool}${size}`; if (pics[key]) return pics[key];
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!, im = g.createImageData(size, size), d = im.data, H = size / 2;
  const hot = cool ? [240, 246, 255] : [255, 248, 228], mid = cool ? [150, 176, 226] : [246, 184, 88], far = cool ? [70, 88, 140] : [206, 96, 30];
  for (let y = 0, o = 0; y < size; y++) for (let x = 0; x < size; x++, o += 4) {
    const dx = (x + 0.5 - H) / H, dy = (y + 0.5 - H) / H, r = Math.hypot(dx, dy); if (r >= 1 || r < RIM - 3 / H) continue;
    const ux = dx / r, uy = dy / r, k = Math.max(0, (r - RIM) / (1 - RIM));
    const a = noise2(ux * 3.1 + 40, uy * 3.1 + 40), b = noise2(ux * 9.5 + 9, uy * 9.5 + 70), f = noise2(ux * 27 + 3, uy * 27 + 19), w = noise2(ux * 6 + r * 3 + 5, uy * 6 - r * 3 + 5);
    const ray = clamp(a * a * 0.9 + b * b * 0.75 * (0.4 + a) + f * 0.3 * b), side = 0.78 + 0.34 * (ux * 0.62 - uy * 0.78);
    const near = Math.exp(-k * 21), body = Math.exp(-k * (3.4 + (1 - ray) * 12)) * (0.12 + 1.15 * ray) * (0.62 + 0.6 * w);
    const v = clamp((near * 0.95 + body * 0.86) * side) * Math.pow(1 - k, 1.35) * sstep(RIM - 2 / H, RIM + 0.6 / H, r);
    const q = sstep(0, 0.16, k), p = sstep(0.12, 0.75, k); for (let i = 0; i < 3; i++) d[o + i] = lerp(lerp(hot[i], mid[i], q), far[i], p); d[o + 3] = v * 255;
  }
  g.putImageData(im, 0, 0); return (pics[key] = c);
}
/** a soft point of light with a faint cross, for anything small that burns */
export function spark(size = 96): HTMLCanvasElement {
  const key = `s${size}`; if (pics[key]) return pics[key];
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!, H = size / 2, r = g.createRadialGradient(H, H, 0, H, H, H);
  r.addColorStop(0, 'rgba(255,252,240,1)'); r.addColorStop(0.09, 'rgba(255,236,186,.95)'); r.addColorStop(0.24, 'rgba(246,178,76,.42)'); r.addColorStop(0.55, 'rgba(220,110,36,.1)'); r.addColorStop(1, 'rgba(200,80,20,0)');
  g.fillStyle = r; g.fillRect(0, 0, size, size); return (pics[key] = c);
}
/** hands the pictures to the style sheet */
export function lendPictures() { const s = document.documentElement.style; s.setProperty('--corona', `url(${corona().toDataURL()})`); s.setProperty('--corona-cool', `url(${corona(true).toDataURL()})`); }

/** an eclipse as an element, as wide as the text it stands in (1em). `gem` is the last point of sun on its edge */
export const eclipse = (cls = '') => `<i class="ecl ${cls}" aria-hidden="true"><i class="cor"></i><i class="disc"></i><i class="gem"></i></i>`;

/** the black sheet with an eye in it */
export class Veil {
  el = h<HTMLCanvasElement>('veil', '', 'canvas', { 'aria-hidden': 'true' }); private g = this.el.getContext('2d')!; private w = 0; private hh = 0; private stop: (() => void) | null = null; private spin = 0;
  /** radius of the eye, as a part of the half diagonal */ r = 0; /** how much of the world shows inside it */ see = 0; /** brightness of its edge */ rim = 0; /** 0 = no sheet at all */ on = 0;
  constructor(root: HTMLElement) { root.append(this.el); this.el.style.display = 'none'; }
  private size() { const k = Math.min(1, 860 / Math.max(innerWidth, innerHeight)), w = Math.max(2, Math.round(innerWidth * k)), q = Math.max(2, Math.round(innerHeight * k)); if (w !== this.w || q !== this.hh) { this.el.width = this.w = w; this.el.height = this.hh = q; } }
  draw() {
    this.el.style.display = this.on > 0.001 ? '' : 'none'; if (this.on <= 0.001) return;
    this.size(); const g = this.g, w = this.w, q = this.hh, x = w / 2, y = q / 2, R = this.r * Math.hypot(x, y); this.el.style.opacity = String(this.on);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#030304'; g.fillRect(0, 0, w, q); if (R < 0.5) return;
    if (this.rim > 0.002) { const c = corona(), s = (R / RIM) * 2; g.globalAlpha = clamp(this.rim); g.save(); g.translate(x, y); g.rotate(this.spin); g.drawImage(c, -s / 2, -s / 2, s, s); g.restore(); g.globalAlpha = 1; }
    if (this.see > 0.002) { g.globalCompositeOperation = 'destination-out'; const e = g.createRadialGradient(x, y, 0, x, y, R); e.addColorStop(0, `rgba(0,0,0,${this.see})`); e.addColorStop(clamp(1 - 5 / R, 0.4, 0.995), `rgba(0,0,0,${this.see})`); e.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e; g.fillRect(0, 0, w, q); }
    if (this.rim > 0.002) { g.globalCompositeOperation = 'source-over'; g.globalAlpha = clamp(this.rim * 1.2); g.strokeStyle = '#fff0cc'; g.lineWidth = Math.max(1, R * 0.006 + 0.6); g.beginPath(); g.arc(x, y, Math.max(0, R - 1), 0, 7); g.stroke(); g.globalAlpha = 1; }
  }
  /** everything black at once */ shut() { this.stop?.(); this.stop = null; this.r = 0; this.see = 0; this.rim = 0; this.on = 1; this.draw(); }
  /** gone at once */ clear() { this.stop?.(); this.stop = null; this.on = 0; this.draw(); }
  private run(dur: number, f: (u: number) => void) { this.stop?.(); return new Promise<void>((done) => { let t = 0; f(0); this.draw(); const end = onFrame((dt) => { t += dt; this.spin += dt * 0.05; const u = clamp(t / dur); f(u); this.draw(); if (u >= 1) { this.stop = null; done(); return false; } }); this.stop = () => { end(); done(); }; }); }
  /** a ring of light in the dark, waiting */ async ring(r: number, dur = 1.4) { this.on = 1; this.see = 0; this.r = r; await this.run(dur, (u) => { this.rim = 0.62 * ease('io', u); }); }
  /** the world appears inside the ring, then the ring passes the edges of the picture */
  async open(dur = 1.9) {
    if (calm()) { this.r = 0; await this.run(0.6, (u) => { this.on = 1 - u; }); return this.clear(); }
    const r0 = this.r, m0 = this.rim; this.on = 1; await this.run(dur, (u) => { this.see = ease('io', clamp(u / 0.42)); this.r = r0 + (1.5 - r0) * ease('in3', clamp((u - 0.04) / 0.96)) + 0.04 * ease('out', clamp(u / 0.3)) * (1 - u); this.rim = lerp(m0, 0.95, ease('out', clamp(u / 0.3))) * (1 - ease('in', clamp((u - 0.62) / 0.38))); }); this.clear();
  }
  /** the dark closes in from the edges until the last of the light goes out */
  async close(dur = 1.7) {
    if (calm()) { this.r = 0; this.see = 0; this.rim = 0; await this.run(0.7, (u) => { this.on = u; }); return this.shut(); }
    this.on = 1; await this.run(dur, (u) => { this.see = 1 - ease('in', clamp((u - 0.86) / 0.14)); this.r = lerp(1.16, 0.006, ease('out3', u)); this.rim = 0.9 * ease('out', clamp(u / 0.35)) * (1 - ease('in', clamp((u - 0.8) / 0.2))); }); this.shut();
  }
}
