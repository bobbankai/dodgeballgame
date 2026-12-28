// Makes the lighter versions of every scenery piece that are drawn far away. Only the triangle lists change, the points are shared,
// so the file is small. Run by tools/world/lod.mjs whenever a .glb in public/world changes.
import { MeshoptSimplifier as M } from 'meshoptimizer';
import { PIECES, loadKit, type Geo } from '../src/world/kit';
import { loadGlb } from '../src/core/assets';
/** how far off (metres) each lighter version is first used, and so how wrong it may be: about two pixels */
const LEVELS = [{ ratio: 0.32, err: 0.045 }, { ratio: 0.09, err: 0.13 }];
(window as any).__lod = async () => {
  await M.ready; await loadKit('stone_a', 'stone_b', 'stone_c', 'houses', 'props', 'nature', 'rocks', 'walls'); const head: any = {}, parts: Uint16Array[] = []; let off = 0; const rows: any[] = [];
  const one = (g: Geo | null, leaf: boolean) => {
    if (!g) return null; const n = g.pos.length / 3, idx = Uint32Array.from(g.idx as any), att = new Float32Array(n * 6), out: [number, number][] = []; for (let i = 0; i < n; i++) { att.set(g.nor.subarray(i * 3, i * 3 + 3), i * 6); att.set([g.col[i * 4], g.col[i * 4 + 1], g.col[i * 4 + 2]], i * 6 + 3); }
    const A = [0.10, 0.10, 0.10, 0.22, 0.22, 0.22]; /* a wrong slope or colour counts like being this many metres out of place */ let last = idx;
    for (const L of LEVELS) { const want = Math.max(12, Math.floor((idx.length * L.ratio) / 3)) * 3; let [r] = M.simplifyWithAttributes(last, g.pos, 3, att, 6, A, null, want, L.err * (leaf ? 1.6 : 1), ['ErrorAbsolute', 'Prune', 'Permissive']); if (r.length > last.length * 0.8) r = last; const u = Uint16Array.from(r); out.push([off, u.length]); parts.push(u); off += u.length; last = r; }
    return { nv: n, ni: idx.length, lods: out };
  };
  for (const [name, p] of PIECES) { const s = one(p.solid, false), l = one(p.leaf, true); head[name] = { s, l }; rows.push([name, p.tris, ...[0, 1].map((k) => ((s?.lods[k][1] ?? 0) + (l?.lods[k][1] ?? 0)) / 3)]); }
  const all = new Uint16Array(off); let o = 0; for (const u of parts) { all.set(u, o); o += u.length; } let bin = ''; const by = new Uint8Array(all.buffer); for (let i = 0; i < by.length; i += 32768) bin += String.fromCharCode(...by.subarray(i, i + 32768)); return { head, data: btoa(bin), rows };
};
/** a person's own triangles, without the lighter versions the loader may have put behind them */ const own = (g: any) => Uint32Array.from(g.index.array.subarray(0, g.userData.runs ? g.userData.runs[0][1] : g.index.count));
/** people and creatures as they are drawn further off, in their shadows and in the speed picture. `err` metres for somebody of ordinary size */
const FAR = [{ body: 0.40, hair: 0.40, face: 1, err: 0.0035, slack: 0 }, { body: 0.13, hair: 0.12, face: 0.30, err: 0.014, slack: 1 }];
(window as any).__folk = async (files: string[]) => {
  await M.ready; const head: any = {}, parts: Uint16Array[] = []; let off = 0; const rows: any[] = [];
  for (const f of files) {
    const glb = await loadGlb(`${f}.glb`); let hi = 0; glb.scene.traverse((x: any) => { if (x.isMesh) { x.geometry.computeBoundingBox(); hi = Math.max(hi, x.geometry.boundingBox.max.y - x.geometry.boundingBox.min.y); } }); const unit = Math.min(6, Math.max(0.7, hi / 1.7)), sum = [0, 0, 0];
    glb.scene.traverse((x: any) => {
      if (!x.isMesh || /overlay|eyes|heart/.test(x.name)) return; const g = x.geometry, n = g.attributes.position.count, idx = own(g), pos = new Float32Array(n * 3), att = new Float32Array(n * 5), N = g.attributes.normal, U = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < n; i++) { pos.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3); att.set([N.getX(i), N.getY(i), N.getZ(i), U ? U.getX(i) : 0, U ? U.getY(i) : 0], i * 5); }
      const kind = x.name === 'hair' || x.name === 'rags' ? 'hair' : x.name === 'face' ? 'face' : 'body', out: [number, number][] = []; let last = idx; sum[0] += idx.length / 3;
      FAR.forEach((L, q) => { const k = L[kind]; if (k < 1) { const want = Math.floor((idx.length * k) / 3) * 3; const [r] = M.simplifyWithAttributes(idx, pos, 3, att, 5, [0.012 * unit, 0.012 * unit, 0.012 * unit, 0.05 * unit, 0.05 * unit], null, want, L.err * unit * (kind === 'hair' ? 1.7 : 1), L.slack ? ['ErrorAbsolute', 'Prune', 'Permissive'] : ['ErrorAbsolute', 'Prune']); if (r.length < last.length * 0.9) last = r; } sum[q + 1] += last.length / 3; if (last === idx) out.push([-1, idx.length]); else { const u = Uint16Array.from(last); out.push([off, u.length]); parts.push(u); off += u.length; } });
      head[`${f}/${x.name}`] = { nv: n, ni: idx.length, lods: out };
    }); rows.push([f, ...sum, +hi.toFixed(2)]);
  }
  const all = new Uint16Array(off); let o = 0; for (const u of parts) { all.set(u, o); o += u.length; } let bin = ''; const by = new Uint8Array(all.buffer); for (let i = 0; i < by.length; i += 32768) bin += String.fromCharCode(...by.subarray(i, i + 32768)); return { head, data: btoa(bin), rows };
};
/** the same for people in a crowd: how many triangles each part of them may keep */
const KEEP: Record<string, number> = { body: 1350, face: 420, hair: 520 }, OWN: Record<string, Record<string, number>> = { /* a hood and a mask: nobody sees what is under them */ vigil: { body: 2050, face: 60, hair: 40 } };
(window as any).__low = async (files: string[]) => {
  await M.ready; const head: any = {}, parts: Uint16Array[] = []; let off = 0; const rows: any[] = [];
  for (const f of files) {
    const glb = await loadGlb(`chars/${f}.glb`), e: any = (head[f] = {}); let full = 0, low = 0;
    glb.scene.traverse((x: any) => {
      if (!x.isMesh || !(x.name in KEEP)) return; const g = x.geometry, n = g.attributes.position.count, idx = own(g), pos = new Float32Array(n * 3), att = new Float32Array(n * 5), N = g.attributes.normal, U = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < n; i++) { pos.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3); att.set([N.getX(i), N.getY(i), N.getZ(i), U.getX(i), U.getY(i)], i * 5); }
      const face = x.name === 'face', A = face ? [0.004, 0.004, 0.004, 0.10, 0.10] : [0.012, 0.012, 0.012, 0.05, 0.05], want = Math.min(idx.length, (OWN[f] ?? KEEP)[x.name] * 3); let [r] = M.simplifyWithAttributes(idx, pos, 3, att, 5, A, null, want, 0.05, ['ErrorAbsolute', 'Prune', 'Permissive']); const u = Uint16Array.from(r); e[x.name] = [off, u.length]; parts.push(u); off += u.length; full += idx.length / 3; low += u.length / 3;
    }); rows.push([f, full, low]);
  }
  const all = new Uint16Array(off); let o = 0; for (const u of parts) { all.set(u, o); o += u.length; } let bin = ''; const by = new Uint8Array(all.buffer); for (let i = 0; i < by.length; i += 32768) bin += String.fromCharCode(...by.subarray(i, i + 32768)); return { head, data: btoa(bin), rows };
};
(window as any).__ready = true;
