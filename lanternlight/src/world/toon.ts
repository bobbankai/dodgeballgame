// Cartoon materials and ink outlines. Outlines are inverted hulls: a copy of the mesh pushed
// out along its normals, drawn back-faces-only in dark ink. (Babylon's own outline renderer
// has no WGSL shader, so it would drag in the GLSL translator on WebGPU.)

import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';

export const INK = Color3.FromHexString('#1b1026');

export function hex(h: string): Color3 { return Color3.FromHexString(h); }

const cache = new Map<string, StandardMaterial>();

/** Flat-ish cartoon surface: no specular, shadows lifted so colours stay readable. */
export function toon(scene: Scene, color: string, lift = 0.28, key?: string): StandardMaterial {
  const k = key ?? `toon:${color}:${lift}`;
  const hit = cache.get(k);
  if (hit && hit.getScene() === scene) return hit;
  const m = new StandardMaterial(k, scene);
  const c = hex(color);
  m.diffuseColor = c;
  m.specularColor = Color3.Black();
  m.emissiveColor = c.scale(lift);
  cache.set(k, m);
  return m;
}

/** Self-lit (lantern paper, eyes, flames): picked up by the glow layer. */
export function glowing(scene: Scene, color: string, strength = 1, key?: string): StandardMaterial {
  const k = key ?? `glow:${color}:${strength}`;
  const hit = cache.get(k);
  if (hit && hit.getScene() === scene) return hit;
  const m = new StandardMaterial(k, scene);
  m.diffuseColor = Color3.Black();
  m.specularColor = Color3.Black();
  m.emissiveColor = hex(color).scale(strength);
  m.disableLighting = true;
  cache.set(k, m);
  return m;
}

let inkMat: StandardMaterial | null = null;
function ink(scene: Scene): StandardMaterial {
  if (inkMat && inkMat.getScene() === scene) return inkMat;
  const m = new StandardMaterial('ink', scene);
  m.diffuseColor = Color3.Black();
  m.specularColor = Color3.Black();
  m.emissiveColor = INK;
  m.disableLighting = true;
  m.backFaceCulling = true;
  m.cullBackFaces = false; // draw only the inside of the hull
  inkMat = m;
  return m;
}

/** Inverted-hull outline, pushed out along smooth normals. */
export function outline(mesh: Mesh, thickness = 0.02): Mesh {
  const scene = mesh.getScene();
  const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
  const nor = mesh.getVerticesData(VertexBuffer.NormalKind);
  const idx = mesh.getIndices();
  if (!pos || !nor || !idx) return mesh;
  const s = mesh.scaling;
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    // keep the ink an even width when the mesh is scaled unevenly
    out[i] = pos[i] + (nor[i] * thickness) / Math.abs(s.x || 1);
    out[i + 1] = pos[i + 1] + (nor[i + 1] * thickness) / Math.abs(s.y || 1);
    out[i + 2] = pos[i + 2] + (nor[i + 2] * thickness) / Math.abs(s.z || 1);
  }
  const vd = new VertexData();
  vd.positions = out;
  vd.normals = nor;
  vd.indices = idx;
  const o = new Mesh(`${mesh.name}:ink`, scene);
  vd.applyToMesh(o);
  o.parent = mesh;
  o.material = ink(scene);
  o.isPickable = false;
  return o;
}

/** Outline for hard-edged pieces (boxes): a slightly larger copy instead of a normal push. */
export function outlineBox(mesh: Mesh, w: number, h: number, d: number, t = 0.03): Mesh {
  const o = mesh.clone(`${mesh.name}:ink`, mesh, true, false) as Mesh;
  o.position.setAll(0);
  o.rotation.setAll(0);
  o.scaling.set((w + 2 * t) / w, (h + 2 * t) / h, (d + 2 * t) / d);
  o.material = ink(mesh.getScene());
  o.isPickable = false;
  return o;
}

/** A canvas-painted texture. */
export function painted(scene: Scene, name: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, mips = true): DynamicTexture {
  const t = new DynamicTexture(name, { width: w, height: h }, scene, mips);
  const g = t.getContext() as unknown as CanvasRenderingContext2D;
  draw(g, w, h);
  t.update(true, true);
  return t;
}
