// The built game, for a host that only passes on text, sound and pictures (a page shared from claude.ai): every model, place
// and voice file goes inside a JSON file, as base64, with a line that says what it is. node tools/wrap.mjs <dist> <out>
import { readdirSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs'; import { dirname } from 'node:path';
const [src, out] = process.argv.slice(2); rmSync(out, { recursive: true, force: true }); const kind = p => p.startsWith('chars/') ? 'a character: glTF model with its textures' : p.startsWith('env/') ? 'a place: meshes, ground and lamps' : p.startsWith('anims/') ? 'motion clips' : 'recorded voices or sound effects';
for (const f of readdirSync(src, { recursive: true, withFileTypes: true })) {
  if (!f.isFile()) continue; const p = `${f.parentPath}/${f.name}`.replace(/\\/g, '/').slice(src.replace(/\/$/, '').length + 1), to = `${out}/${p}`; mkdirSync(dirname(to), { recursive: true });
  if (/\.(bin|glb)$/.test(p)) { const b = readFileSync(`${src}/${p}`); writeFileSync(to + '.json', JSON.stringify({ about: `Weeping Thunder, ${p}: ${kind(p)}`, packed: b.toString('latin1', 0, 4) === 'WTZ1' ? 'zlib after the four letters WTZ1' : 'none', base64: b.toString('base64') })); }
  else if (p === 'index.html') { const h = readFileSync(`${src}/${p}`, 'utf8'); if (!h.includes('<script type="module"')) throw new Error('no module script in index.html'); writeFileSync(to, h.replace('<script type="module"', '<script>WRAPPED = true</script>\n  <script type="module"')); }
  else copyFileSync(`${src}/${p}`, to);
}
