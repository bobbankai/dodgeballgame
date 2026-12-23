// Run before the page: the browser then has only what Safari on an iPhone 14 Pro has (A16). Without `float32-filterable` three.js binds float pictures without a sampler, which once cost us every lit surface.
// Every shader handed over is kept in WGSL, so that `limits.py` can hold it against what Safari takes.
if (window.GPUAdapter) {
  const has = Object.getOwnPropertyDescriptor(GPUAdapter.prototype, 'features').get, lacks = new Set(['float32-filterable', 'texture-compression-bc', 'texture-compression-bc-sliced-3d', 'subgroups', 'timestamp-query', 'chromium-experimental-timestamp-query-inside-passes']);
  Object.defineProperty(GPUAdapter.prototype, 'features', { get() { return new Set([...has.call(this)].filter(f => !lacks.has(f))); } });
  window.WGSL = {}; const make = GPUDevice.prototype.createShaderModule; GPUDevice.prototype.createShaderModule = function (d) { WGSL[d.code] = d.label || '?'; return make.call(this, d); };
}
// The older road, WebGL, as the same chip has it (WebKit, ANGLE's DisplayMtl.mm and mtl_common.h): float pictures without smoothing, and no block of values over 16 KB. A program that asks for more is not drawn there, so each one is measured.
if (window.WebGL2RenderingContext) {
  const G = WebGL2RenderingContext.prototype, lacks = new Set(['OES_texture_float_linear', 'EXT_float_blend', 'WEBGL_multisampled_render_to_texture', 'OVR_multiview2', 'WEBGL_render_shared_exponent', 'WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb', 'EXT_texture_compression_bptc', 'EXT_texture_compression_rgtc']), most = { [0x8A30]: 16384, [0x8D57]: 4, [0x8B4D]: 32 };
  const ext = G.getExtension, list = G.getSupportedExtensions, get = G.getParameter, use = G.useProgram, met = new WeakSet(), M = window.GLP = { programs: 0, block: 0, over: [] };
  G.getExtension = function (n) { return lacks.has(n) ? null : ext.call(this, n); }; G.getSupportedExtensions = function () { return list.call(this).filter(n => !lacks.has(n)); }; G.getParameter = function (p) { const v = get.call(this, p); return p in most ? Math.min(v, most[p]) : v; };
  G.useProgram = function (p) { if (p && !met.has(p)) { met.add(p); M.programs++; const n = this.getProgramParameter(p, this.ACTIVE_UNIFORM_BLOCKS) || 0; for (let i = 0; i < n; i++) { const s = this.getActiveUniformBlockParameter(p, i, this.UNIFORM_BLOCK_DATA_SIZE); M.block = Math.max(M.block, s); if (s > 16384) M.over.push(this.getActiveUniformBlockName(p, i) + ' ' + s); } if (n > 24) M.over.push(n + ' blocks'); } return use.call(this, p); };
}
