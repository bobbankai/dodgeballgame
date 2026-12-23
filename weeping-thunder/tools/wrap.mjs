// The built game, for a host that only passes on text, sound and pictures (a page shared from claude.ai): every model, place
// and voice file goes inside a JSON file, as base64, with a line that says what it is. node tools/wrap.mjs <dist> <out> [folder]
// With a folder (one the page does not have yet, such as v2) everything the game downloads goes in there. So a new version can be sent in several parts
// beside the one being played, and the last part, with index.html, changes over at once.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs'; import { dirname } from 'node:path';
const [src, out, folder] = process.argv.slice(2), own = folder ? folder.replace(/\/*$/, '/') : ''; rmSync(out, { recursive: true, force: true }); const kind = p => p.startsWith('chars/') ? 'a character: glTF model with its textures' : p.startsWith('env/') ? 'a place: meshes, ground and lamps' : p.startsWith('anims/') ? 'motion clips' : 'recorded voices or sound effects';
const PIECE = 1_200_000, parts = {}, sizes = {}; let page = '';
for (const f of readdirSync(src, { recursive: true, withFileTypes: true })) {
  if (!f.isFile()) continue; const p = `${f.parentPath}/${f.name}`.replace(/\\/g, '/').slice(src.replace(/\/$/, '').length + 1), to = `${out}/${p === 'index.html' || p.startsWith('assets/') ? '' : own}${p}`; mkdirSync(dirname(to), { recursive: true });
  if (/\.(bin|glb)$/.test(p)) {
    const b = readFileSync(`${src}/${p}`), packed = b.toString('latin1', 0, 4) === 'WTZ1' ? 'zlib after the four letters WTZ1' : 'none', n = Math.ceil(b.length / PIECE) || 1; sizes[p] = 0;
    for (let i = 0; i < n; i++) { const piece = n > 1 ? b.subarray(i * PIECE, (i + 1) * PIECE) : b, text = JSON.stringify({ about: `Weeping Thunder, ${p}${n > 1 ? `, piece ${i + 1} of ${n}` : ''}: ${kind(p)}`, packed, base64: piece.toString('base64') }); writeFileSync(n > 1 ? `${to}.${i}.json` : `${to}.json`, text); sizes[p] += Buffer.byteLength(text); }
    if (n > 1) parts[p] = n;
  }
  else if (p === 'index.html') page = readFileSync(`${src}/${p}`, 'utf8');
  else { copyFileSync(`${src}/${p}`, to); sizes[p] = readFileSync(`${src}/${p}`).length; }
}
if (!page.includes('<script type="module"')) throw new Error('no module script in index.html');
writeFileSync(`${out}/index.html`, page.replace('<script type="module"', () => `<script>WRAPPED = true; ${own ? `FROM = ${JSON.stringify(own)}; ` : ''}PARTS = ${JSON.stringify(parts)}; SIZES = ${JSON.stringify(sizes)}</script>\n  <script type="module"`));
