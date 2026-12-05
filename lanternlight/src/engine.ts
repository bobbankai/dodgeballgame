// WebGPU first; WebGL 2 only where the browser has no WebGPU (older phones), so the game
// still plays everywhere. Every material used has a native WGSL shader, so WebGPU never needs
// the GLSL translator Babylon would otherwise fetch from its CDN.

import { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine';
import { Engine } from '@babylonjs/core/Engines/engine';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';

export type Backend = 'WebGPU' | 'WebGL 2';

export async function createEngine(canvas: HTMLCanvasElement): Promise<{ engine: AbstractEngine; backend: Backend }> {
  const forceGL = new URLSearchParams(location.search).has('webgl');
  if (!forceGL) {
    try {
      if (await WebGPUEngine.IsSupportedAsync) {
        const engine = new WebGPUEngine(canvas, {
          antialias: true,
          stencil: false,
          audioEngine: false,
          powerPreference: 'high-performance',
          // the browser's own canvas format (often bgra8unorm) presents without a conversion copy
          swapChainFormat: navigator.gpu.getPreferredCanvasFormat(),
        });
        await engine.initAsync();
        return { engine, backend: 'WebGPU' };
      }
    } catch (e) {
      console.warn('WebGPU unavailable, falling back to WebGL 2', e);
    }
  }
  const engine = new Engine(canvas, true, { audioEngine: false, stencil: false, powerPreference: 'high-performance' }, false);
  return { engine, backend: 'WebGL 2' };
}

/** Render at the device's pixel ratio, capped so phones keep their frame rate. */
export function fitResolution(engine: AbstractEngine, low: boolean): void {
  const dpr = window.devicePixelRatio || 1;
  const cap = low ? 1.25 : 2;
  engine.setHardwareScalingLevel(1 / Math.min(dpr, cap));
  engine.resize();
}
