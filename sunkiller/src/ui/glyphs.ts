// Every small drawing in the interface, as SVG: the buttons under the thumbs, keycaps, pad buttons, the eyes of the Cinema.
import type { Action } from '../game/types';

const svg = (body: string, cls = '', vb = '0 0 24 24') => `<svg class="g ${cls}" viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ray = (n: number, a: number, b: number, from = 0, to = 360, cx = 12, cy = 12) => { let s = ''; for (let i = 0; i < n; i++) { const t = ((from + ((to - from) * i) / (to - from >= 360 ? n : n - 1)) * Math.PI) / 180, x = Math.cos(t), y = -Math.sin(t); s += `M${(cx + x * a).toFixed(2)} ${(cy + y * a).toFixed(2)}L${(cx + x * b).toFixed(2)} ${(cy + y * b).toFixed(2)}`; } return s; };
const petal = (n: number, r: number, w: number, l: number, cx = 12, cy = 12) => { let s = ''; for (let i = 0; i < n; i++) s += `<path d="M${cx} ${cy - r}q${w} ${-l * 0.45} 0 ${-l}q${-w} ${l * 0.55} 0 ${l}z" transform="rotate(${(360 / n) * i} ${cx} ${cy})"/>`; return s; };

export const ICON = {
  /** one sweep of light */ attack: svg('<path d="M3.6 18.6C10.6 17.8 17.6 12.4 20.4 3.6 19.9 13.6 13 20.6 3.6 18.6Z" fill="currentColor" stroke-width=".7"/><path d="M4.2 13.2C9 12.4 13.4 9.2 15.8 4.6" opacity=".5"/>'),
  /** the lance */ heavy: svg(`<path d="M12 1.8 14.1 11 12 22.2 9.9 11Z" fill="currentColor" stroke-width=".7"/><path d="M6.2 8.4 8.4 10.4M17.8 8.4 15.6 10.4M5.4 14.4 8 13.6M18.6 14.4 16 13.6" opacity=".6"/>`),
  /** where he was, where he is */ dodge: svg('<path d="M14 4.6C19 8 19 16 14 19.4"/><path d="M9.6 6C13.2 9 13.2 15 9.6 18" opacity=".62"/><path d="M5.8 7.6C8.2 10 8.2 14 5.8 16.4" opacity=".32"/>'),
  lock: svg(`<circle cx="12" cy="12" r="6.2"/><path d="${ray(4, 4.2, 9.6)}"/><circle cx="12" cy="12" r=".9" fill="currentColor" stroke="none"/>`),
  interact: svg('<path d="M8.4 13V6.7a1.3 1.3 0 0 1 2.6 0V11.4M11 10.8V5.1a1.3 1.3 0 0 1 2.6 0v5.7M13.6 11V6a1.3 1.3 0 0 1 2.6 0v5.8M16.2 11.6V8.3a1.3 1.3 0 0 1 2.6 0v6.4c0 3.9-2.5 6.3-6 6.3-2.7 0-4.2-1-5.5-3.2L5 13.9c-.7-1.3.9-2.6 2-1.5l1.4 1.5"/>'),
  /** Daybreak: a line of dawn */ light1: svg(`<path d="M2.6 15.4H21.4"/><path d="M7.4 15.4a4.6 4.6 0 0 1 9.2 0Z" fill="currentColor" stroke-width=".7"/><path d="${ray(5, 6.7, 9.4, 22, 158, 12, 15.4)}"/><path d="M6.4 18.8H17.6" opacity=".4"/>`),
  /** Sunfall: a star coming down */ light2: svg('<circle cx="8.6" cy="15.4" r="4.1" fill="currentColor" stroke-width=".7"/><path d="M12.6 11.4 20.6 3.4M9.6 9.2 14.4 4.4M14.8 14.4 19.6 9.6"/>'),
  /** The Last Noon: a sunflower */ light3: svg(`<circle cx="12" cy="12" r="2.9" fill="currentColor" stroke-width=".7"/>${petal(10, 4.2, 2.1, 5.2)}`),
  /** Last Light: two that lean together */ light4: svg('<circle cx="9" cy="12.6" r="5"/><circle cx="16.2" cy="10" r="3"/><path d="M4 19.6H20" opacity=".5"/>'),
  pause: svg('<path d="M9 6.4V17.6M15 6.4V17.6" stroke-width="1.7"/>'),
  back: svg('<path d="M14.6 5.6 8.2 12 14.6 18.4"/>'),
  play: svg('<path d="M8.6 5.8 18 12 8.6 18.2Z"/>'),
  /** seen */ eye: svg('<path d="M1.6 12C5.8 6 10 4.4 12 4.4S18.2 6 22.4 12C18.2 18 14 19.6 12 19.6S5.8 18 1.6 12Z"/><circle cx="12" cy="12" r="4.4"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/>'),
  /** not yet */ lid: svg('<path d="M1.8 10.4C6 15.4 9.6 16.6 12 16.6S18 15.4 22.2 10.4"/><path d="M4.4 13 2.8 15M8.1 15.5 7 18M12 16.6V19.3M15.9 15.5 17 18M19.6 13 21.2 15"/>'),
  phone: svg('<rect x="3" y="7" width="18" height="10" rx="1.8"/><path d="M5.6 10.6V13.4"/><path d="M8 4.2C9.2 3.4 10.6 3 12 3 15 3 17 4.4 18 5.4M18.4 2.9 18.2 5.6 15.5 5.4" opacity=".6"/>'),
} as const;
export type IconName = keyof typeof ICON;

const mouse = (b: 'l' | 'r' | 'm' | 'move' | '') => svg(`<path d="M7 9.6a5 5 0 0 1 10 0v4.8a5 5 0 0 1-10 0Z"/><path d="M7 11H17M12 4.6V11" opacity=".55"/>${b === 'l' ? '<path d="M7 11V9.6a5 5 0 0 1 5-5V11Z" fill="currentColor" stroke="none"/>' : b === 'r' ? '<path d="M17 11V9.6a5 5 0 0 0-5-5V11Z" fill="currentColor" stroke="none"/>' : b === 'm' ? '<rect x="10.9" y="6.2" width="2.2" height="3.8" rx="1.1" fill="currentColor" stroke="none"/>' : b === 'move' ? '<path d="M4.4 9.4 2.4 12 4.4 14.6M19.6 9.4 21.6 12 19.6 14.6"/>' : ''}`, 'mouse');
const pad = (d: 'u' | 'd' | 'l' | 'r' | '') => { const P: Record<string, string> = { u: 'M9 9V4.6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V9L12 12Z', d: 'M9 15v4.4a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1V15L12 12Z', l: 'M9 9H4.6a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1H9L12 12Z', r: 'M15 9h4.4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H15L12 12Z' }; return svg(Object.keys(P).map((k) => `<path d="${P[k]}" ${k === d ? 'fill="currentColor"' : 'opacity=".45"'}/>`).join(''), 'dpad'); };
const stick = (s: 'L' | 'R', press = false) => svg(`<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="4.9" ${press ? 'fill="currentColor"' : ''}/>${press ? '' : `<path d="${ray(4, 7, 7.2)}"/>`}<text x="12" y="14.4" text-anchor="middle" font-size="6.4" font-family="Cinzel" font-weight="700" fill="${press ? '#0a090c' : 'currentColor'}" stroke="none">${s}</text>`, 'stick');
/** Sony's four shapes; letters are plain text */
const shape: Record<string, string> = { '✕': '<path d="M8 8 16 16M16 8 8 16"/>', '○': '<circle cx="12" cy="12" r="4.6"/>', '□': '<rect x="7.8" y="7.8" width="8.4" height="8.4"/>', '△': '<path d="M12 7 17 15.6H7Z"/>' };

/** what is drawn on a prompt */
export interface Glyph { shape: 'key' | 'round' | 'wide' | 'mouse' | 'dpad' | 'stick' | 'tap'; text: string }
/** a keycap, a pad button, a mouse, a fingertip */
export function cap(g: Glyph): string {
  if (g.shape === 'mouse') return `<span class="cap pic">${mouse(g.text as 'l')}</span>`;
  if (g.shape === 'dpad') return `<span class="cap pic">${pad(g.text as 'u')}</span>`;
  if (g.shape === 'stick') return `<span class="cap pic">${stick(g.text[0] as 'L', g.text.length > 1)}</span>`;
  if (g.shape === 'tap') return '<span class="cap tap"><i></i></span>';
  if (g.shape === 'round') return `<span class="cap round">${shape[g.text] ? svg(shape[g.text]) : `<b>${g.text}</b>`}</span>`;
  return `<span class="cap ${g.shape}${[...g.text].length > 1 ? ' long' : ''}"><b>${g.text}</b></span>`;
}

/** four beads in a ring, clockwise from the top: L I O R. Begin at the O and it says something else */
export const BEADS = ['L', 'I', 'O', 'R'] as const;
export const beadRing = (cls = '') => `<div class="beads ${cls}" aria-hidden="true"><svg viewBox="0 0 64 64" fill="none"><circle class="cord" cx="32" cy="32" r="21"/></svg>${BEADS.map((b, i) => `<span class="bead b${i}" data-b="${b}"><b>${b}</b></span>`).join('')}</div>`;

/** the names of the actions as a player would say them */
export const DEED: Record<Action, string> = { attack: 'Light blade', heavy: 'Light lance', dodge: 'Blink', lock: 'Lock on', interact: 'Use', light1: 'Daybreak', light2: 'Sunfall', light3: 'The Last Noon', pause: 'Pause', skip: 'Skip a scene', confirm: 'Choose', back: 'Back' };
