// Every download goes through here. An address changes when its file does, so an update never mixes with an old copy,
// and a dropped connection is waited out instead of breaking the story.
declare const __FILES__: Record<string, string>;
const files: Record<string, string> = typeof __FILES__ === 'undefined' ? {} : __FILES__;
const stamp = (p: string) => files[p] ? '?v=' + files[p] : ''; /** All of them may lie in a folder of their own (`FROM`, set by tools/wrap.mjs): then a new version arrives file by file while the old one goes on being played. */ const from = () => './' + ((globalThis as any).FROM || '');
export const at = (p: string) => from() + p + stamp(p);
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms)); let stuck = 0, note: HTMLElement | null = null;
const tell = () => { if (stuck > 0 && !note) { note = document.createElement('div'); note.id = 'net'; note.setAttribute('role', 'status'); note.textContent = 'The connection dropped. Trying again'; document.body.append(note); } else if (stuck <= 0 && note) { note.remove(); note = null; } };
const wake = () => new Promise<void>(r => { const f = () => { removeEventListener('online', f); r(); }; addEventListener('online', f); });
/** The bytes of a file. `soft` files (sound) give up after a few tries; the rest keep trying until the network is back. */
export function grab(p: string, soft = false): Promise<ArrayBuffer> { const e = early.get(p); if (e) { early.delete(p); /* a head start gives up sooner than the game itself may */ return soft ? e : e.catch(err => { if (err?.gone) throw err; return fetchAll(p, false); }); } return fetchAll(p, soft); }
const early = new Map<string, Promise<ArrayBuffer>>();
/** Start fetching what will be needed soon; whoever asks for it first gets the same download. */
export const warm = (...ps: string[]) => { for (const p of ps) if (!early.has(p)) { const q = fetchAll(p, true); early.set(p, q); q.catch(() => early.delete(p)); } };
/** The same, one after the other and after all that is on its way already: for what is needed later. */
export async function later(...ps: string[]) { for (const p of ps) { while (!had.has(p) && progress.waiting.size) await sleep(200); /* on a slow line the place to be seen next must not share it with somebody who comes in five minutes */ if (had.has(p)) continue; warm(p); await early.get(p)?.catch(() => {}); } }
const had = new Set<string>();
/** Some hosts only pass on text, sound and pictures. For those, tools/wrap.mjs puts every other file inside JSON, as base64 (a big
 *  one in several pieces, so that no single download is long), and sets WRAPPED, PARTS and SIZES (bytes to download for each file). */
const W = () => globalThis as any, wrapped = (p: string) => W().WRAPPED === true && /\.(bin|glb)$/.test(p);
/** What is being loaded, for the screen that waits: bytes in so far, and the files still on their way. */
export const progress = { got: 0, at: Date.now(), waiting: new Map<string, number>() };
export const size = (p: string): number => W().SIZES?.[p] ?? 0;
const unwrap = (s: string): Uint8Array<ArrayBuffer> => { const f = (Uint8Array as any).fromBase64; if (f) return f.call(Uint8Array, s); const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };
const unpack = (b: ArrayBuffer | Uint8Array<ArrayBuffer>) => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
/** What the build could make smaller starts with "WTZ1" (see vite.config.ts). */
const opened = async (b: ArrayBuffer) => b.byteLength > 4 && new DataView(b).getUint32(0) === 0x57545a31 ? unpack(new Uint8Array(b, 4)) : b;
/** One download that is never waited on for ever: if nothing arrives for a while it is dropped, and the caller asks again.
 *  A phone can leave a request hanging with no error at all. The patience doubles with each try, for slow connections. */
async function pull(url: string, n: number, init?: RequestInit): Promise<{ r: Response; b: Uint8Array<ArrayBuffer> }> {
  const c = new AbortController(), wait = Math.min(120000, 15000 * 2 ** n); let t = 0; const kick = () => { clearTimeout(t); t = setTimeout(() => c.abort(), wait) as any; };
  try {
    kick(); const r = await fetch(url, { ...init, signal: c.signal }); if (!r.ok) return { r, b: new Uint8Array(0) }; kick();
    if (!r.body?.getReader) { const b = new Uint8Array(await r.arrayBuffer()); progress.got += b.length; progress.at = Date.now(); return { r, b }; }
    const rd = r.body.getReader(), parts: Uint8Array[] = []; let len = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); len += value.length; progress.got += value.length; progress.at = Date.now(); kick(); }
    const b = new Uint8Array(len); let o = 0; for (const p of parts) { b.set(p, o); o += p.length; } return { r, b };
  } finally { clearTimeout(t); }
}
/** One file (or one piece of one), asked for until it comes. */
async function one(name: string, url: string, plain: string, soft: boolean, json: boolean): Promise<Uint8Array<ArrayBuffer>> {
  let told = false; const done = () => { if (told) { told = false; stuck--; tell(); } };
  for (let n = 0; ; n++) {
    try {
      let { r, b } = await pull(url, n, n > 1 ? { cache: 'reload' } : undefined); /* a host that will not take the stamp on an address still has the file */ if (!r.ok && r.status < 500 && url !== plain) ({ r, b } = await pull(plain, n, { cache: 'no-cache' }));
      if (!r.ok) throw Object.assign(new Error(name + ' ' + r.status), { gone: r.status < 500 && r.status !== 408 && r.status !== 429 }); const out = json ? unwrap(JSON.parse(new TextDecoder().decode(b)).base64) : b; done(); return out;
    } catch (e: any) { if (e?.gone || (soft && n >= 2)) { done(); throw e; } if (n >= 1 && !soft && !told) { told = true; stuck++; tell(); } await Promise.race([sleep(Math.min(8000, 400 * 2 ** n)), wake()]); }
  }
}
async function fetchAll(p: string, soft: boolean): Promise<ArrayBuffer> {
  had.add(p); const w = wrapped(p), v = stamp(p), home = from() + p, parts: number = (w && W().PARTS?.[p]) || 0; progress.waiting.set(p, (progress.waiting.get(p) || 0) + 1);
  try {
    let b: Uint8Array<ArrayBuffer>;
    if (parts) {
      const got: Uint8Array[] = new Array(parts); let next = 0; const worker = async () => { while (next < parts) { const i = next++, plain = `${home}.${i}.json`; got[i] = await one(p, plain + v, plain, soft, true); } }; await Promise.all(Array.from({ length: Math.min(4, parts) }, worker));
      b = new Uint8Array(got.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of got) { b.set(x, o); o += x.length; }
    } else { const plain = home + (w ? '.json' : ''); b = await one(p, plain + v, plain, soft, w); }
    return await opened(b.buffer);
  } finally { const n = progress.waiting.get(p)! - 1; if (n) progress.waiting.set(p, n); else progress.waiting.delete(p); progress.at = Date.now(); }
}
export const grabJson = async (p: string, soft = false) => JSON.parse(new TextDecoder().decode(await grab(p, soft)));
export const grabImage = async (p: string) => createImageBitmap(new Blob([await grab(p)], { type: p.endsWith('.jpg') ? 'image/jpeg' : 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
export const inflate = async (p: string) => new Uint8Array(await unpack(await grab(p)));
