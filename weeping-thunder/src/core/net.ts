// Every download goes through here. An address changes when its file does, so an update never mixes with an old copy,
// and a dropped connection is waited out instead of breaking the story.
declare const __FILES__: Record<string, string>;
const files: Record<string, string> = typeof __FILES__ === 'undefined' ? {} : __FILES__;
export const at = (p: string) => './' + p + (files[p] ? '?v=' + files[p] : '');
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms)); let stuck = 0, note: HTMLElement | null = null;
const tell = () => { if (stuck > 0 && !note) { note = document.createElement('div'); note.id = 'net'; note.setAttribute('role', 'status'); note.textContent = 'The connection dropped. Trying again'; document.body.append(note); } else if (stuck <= 0 && note) { note.remove(); note = null; } };
const wake = () => new Promise<void>(r => { const f = () => { removeEventListener('online', f); r(); }; addEventListener('online', f); });
/** The bytes of a file. `soft` files (sound) give up after a few tries; the rest keep trying until the network is back. */
export function grab(p: string, soft = false): Promise<ArrayBuffer> { const e = early.get(p); if (e) { early.delete(p); return e; } return fetchAll(p, soft); }
const early = new Map<string, Promise<ArrayBuffer>>();
/** Start fetching what will be needed soon; whoever asks for it first gets the same download. */
export const warm = (...ps: string[]) => { for (const p of ps) if (!early.has(p)) { const q = fetchAll(p, true); early.set(p, q); q.catch(() => early.delete(p)); } };
/** Some hosts only pass on text, sound and pictures. For those, tools/wrap.mjs puts every other file inside a JSON one, as base64, and sets this flag. */
const wrapped = (p: string) => (globalThis as any).WRAPPED === true && /\.(bin|glb)$/.test(p);
const unwrap = (s: string): ArrayBuffer => { const f = (Uint8Array as any).fromBase64; if (f) return f.call(Uint8Array, s).buffer; const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o.buffer; };
const unpack = (b: ArrayBuffer | Uint8Array<ArrayBuffer>) => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
/** What the build could make smaller starts with "WTZ1" (see vite.config.ts). */
const opened = async (b: ArrayBuffer) => b.byteLength > 4 && new DataView(b).getUint32(0) === 0x57545a31 ? unpack(new Uint8Array(b, 4)) : b;
async function fetchAll(p: string, soft: boolean): Promise<ArrayBuffer> {
  const w = wrapped(p), plain = './' + p + (w ? '.json' : ''), full = plain + at(p).slice(2 + p.length); let told = false; const done = () => { if (told) { told = false; stuck--; tell(); } };
  for (let n = 0; ; n++) {
    try {
      let r = await fetch(full, n > 1 ? { cache: 'reload' } : undefined); /* a host that will not take the stamp on an address still has the file */ if (!r.ok && r.status < 500 && full !== plain) r = await fetch(plain, { cache: 'no-cache' });
      if (!r.ok) throw Object.assign(new Error(p + ' ' + r.status), { gone: r.status < 500 && r.status !== 408 && r.status !== 429 }); const b = await opened(w ? unwrap((await r.json()).base64) : await r.arrayBuffer()); done(); return b;
    } catch (e: any) { if (e?.gone || (soft && n >= 2)) { done(); throw e; } if (n >= 1 && !soft && !told) { told = true; stuck++; tell(); } await Promise.race([sleep(Math.min(8000, 400 * 2 ** n)), wake()]); }
  }
}
export const grabJson = async (p: string, soft = false) => JSON.parse(new TextDecoder().decode(await grab(p, soft)));
export const grabImage = async (p: string) => createImageBitmap(new Blob([await grab(p)], { type: p.endsWith('.jpg') ? 'image/jpeg' : 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
export const inflate = async (p: string) => new Uint8Array(await unpack(await grab(p)));
