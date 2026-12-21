import type { Mood } from '../render/env';
export const MOODS: Record<string, Mood> = {
  day: { sun: [-140, 38], sunCol: 0xffe2b8, sunPow: 1.9, ambTop: 0x8fb4ff, ambBot: 0x6a5570, ambPow: .85, shade: 0x8a86d8, skyTop: 0x2f6fc4, skyMid: 0x8cc4ee, skyHor: 0xffe6c4, glow: 0xffc070, fog: 0xa9c4e6, fogSun: 0xffe0b0, fogDen: .012, cloud: .55, moss: .4 },
};
Object.assign(MOODS, {
  rain: { sun: [150, 52], sunCol: 0x9fb8ff, sunPow: .55, ambTop: 0x5a74c8, ambBot: 0x3a3358, ambPow: .62, shade: 0x7a7ad8, skyTop: 0x0c1430, skyMid: 0x1b2850, skyHor: 0x34406e, glow: 0x5a6ab0, stars: 0, cloud: .85, cloudLit: 0x4a5a90, cloudDark: 0x141c3a, fog: 0x2a3866, fogSun: 0x5468a8, fogDen: .021, fogFall: .06, fogStart: 6, rays: .5, fill: 0xb8c8ff, fillPow: .36, rim: 0xa8c4ff, rimPow: 1.6, wind: .7, wet: 1, puddle: 1, moss: .7, exposure: .95, lampK: 3 },
} as Record<string, Mood>);
