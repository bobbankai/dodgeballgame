import type * as THREE from 'three/webgpu';
import type { Stage } from '../render/stage';
import type { Fx } from '../vfx/fx';
import type { Actor } from '../chars/actor';
import type { Giant } from '../chars/giant';
import type { Blade } from '../chars/blade';
import type { Title, TitleOpts } from './title';
import type { Cut, Voice } from './cut';
import type { LookKey } from '../render/post';

/** lens knobs a cutscene borrows and must hand back */
export const CINE_KEYS: LookKey[] = ['letterbox', 'vol', 'god', 'cutOff', 'cutGlow', 'cutW', 'cutX', 'cutA', 'cutY', 'cutGap', 'lines', 'linesR', 'thresh', 'flash', 'flashCol', 'impact', 'radial', 'zoom', 'ca', 'aperture', 'fade', 'fadeCol', 'mono', 'wobble', 'vignette'];
/** what every cutscene is handed */
export interface Ctx { stage: Stage; fx: Fx; snd: Voice | null; lior: Actor; blade: Blade; title: Title; hud?: (on: boolean) => void; trackTitle?: (c: Cut, t: number, o: TitleOpts, dur: number) => void; ground?: (x: number, z: number) => number; /** the place itself, for the moments when there is only him */ place?: THREE.Object3D; /** the little light that follows him */ glim?: { k: number } | null }
/** whatever an ability is aimed at. `at` lets it react to the beats of the scene */
export interface Foe { pos: THREE.Vector3; height?: number; /** how high the cut goes through it (0.6 of its height unless told) */ mid?: number; dist?: number; /** where he may come to rest behind it */ end?: THREE.Vector3; update?: (dt: number) => void; at?: (beat: 'freeze' | 'hit' | 'lift' | 'end' | 'shadow' | 'burn') => void; /** the giant itself, when the scene may move it as it likes */ giant?: Giant; /** high places round about where somebody could stand for a moment */ perch?: THREE.Vector3[] }
/** a name wiped across the lower third */
export const trackTitle = (title: Title) => (c: Cut, t: number, o: TitleOpts, dur: number) => { c.at(t, () => { title.set(o, 0, -0.42, 1.35); }).tween(t, t + 0.34, (u) => title.show(u), 'out').tween(t + dur - 0.2, t + dur, (u) => title.show(1, u), 'in').at(t + dur, () => title.hide()); };
