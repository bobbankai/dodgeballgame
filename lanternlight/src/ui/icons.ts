// Health-bar icons and dialogue portraits for the original cast, painted on a canvas.

const INK = '#1b1026';

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d') as CanvasRenderingContext2D];
}

function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, stroke = 0, rot = 0): void {
  g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  g.fillStyle = fill; g.fill();
  if (stroke) { g.lineWidth = stroke; g.strokeStyle = INK; g.stroke(); }
}

/** Rook: yellow hood, teal fringe, big eyes. `losing` = worried, with a sweat drop. */
export function rookIcon(losing: boolean, size = 150): string {
  const [c, g] = canvas(size);
  const s = size / 150;
  g.scale(s, s);
  g.lineJoin = 'round';
  ellipse(g, 75, 78, 62, 60, '#ffc93c', 7);                // hood
  ellipse(g, 75, 82, 46, 44, '#e9a91c');                   // hood rim shade
  ellipse(g, 75, 86, 40, 38, '#f6c7a1', 6);                // face
  for (const x of [58, 75, 92]) ellipse(g, x, 52, 13, 10, '#233a6e');   // fringe
  for (const sx of [-1, 1]) {
    const x = 75 + sx * 15;
    ellipse(g, x, 86, 8, losing ? 9 : 11, '#ffffff', 3);
    ellipse(g, x + (losing ? 0 : -1), losing ? 89 : 87, 4.5, losing ? 5 : 7, INK);
    ellipse(g, x + 2, 83, 1.8, 1.8, '#ffffff');
    ellipse(g, 75 + sx * 28, 100, 6, 4, '#ff8aa0');
    // brows
    g.beginPath();
    g.moveTo(x - 8, losing ? 72 + sx * -2 : 72); g.lineTo(x + 8, losing ? 72 + sx * 3 : 70);
    g.lineWidth = 4; g.strokeStyle = INK; g.lineCap = 'round'; g.stroke();
  }
  g.beginPath();
  if (losing) { g.moveTo(66, 108); g.quadraticCurveTo(75, 101, 84, 108); }
  else { g.moveTo(66, 104); g.quadraticCurveTo(75, 114, 84, 104); }
  g.lineWidth = 4; g.strokeStyle = '#6b1830'; g.stroke();
  // goggles on the hood
  for (const sx of [-1, 1]) ellipse(g, 75 + sx * 16, 28, 11, 8, '#7ff3ff', 4);
  if (losing) {
    g.beginPath(); g.moveTo(118, 70); g.quadraticCurveTo(126, 84, 118, 88); g.quadraticCurveTo(110, 84, 118, 70);
    g.fillStyle = '#9fe8ff'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
  }
  return c.toDataURL();
}

/** Wick: a red paper lantern with a brass handle, light shining through his eyes. `losing` = guttering. */
export function wickIcon(losing: boolean, size = 150): string {
  const [c, g] = canvas(size);
  const s = size / 150;
  g.scale(s, s);
  g.lineJoin = 'round';
  if (!losing) {
    const halo = g.createRadialGradient(75, 88, 10, 75, 88, 72);
    halo.addColorStop(0, 'rgba(255,140,70,0.6)'); halo.addColorStop(1, 'rgba(255,140,70,0)');
    g.fillStyle = halo; g.fillRect(0, 0, 150, 150);
  }
  const shape = () => {
    g.beginPath();
    g.moveTo(54, 40);
    g.bezierCurveTo(26, 52, 26, 112, 54, 126);
    g.lineTo(96, 126);
    g.bezierCurveTo(124, 112, 124, 52, 96, 40);
    g.closePath();
  };
  const grd = g.createRadialGradient(75, 84, 6, 75, 84, 56);
  grd.addColorStop(0, losing ? '#b0603a' : '#ffb070');
  grd.addColorStop(0.55, losing ? '#7a2a22' : '#ff5a3a');
  grd.addColorStop(1, losing ? '#4a1a18' : '#b3202a');
  shape(); g.fillStyle = grd; g.fill();
  g.save(); shape(); g.clip();
  g.strokeStyle = 'rgba(110,15,20,0.5)'; g.lineWidth = 3;
  for (const y of [58, 72, 86, 100, 114]) { g.beginPath(); g.moveTo(20, y); g.lineTo(130, y); g.stroke(); }
  g.restore();
  shape(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke();
  // gold caps, brass handle, red tassel
  g.fillStyle = '#e0a943'; g.lineWidth = 5;
  g.fillRect(50, 34, 50, 10); g.strokeRect(50, 34, 50, 10);
  g.fillRect(50, 122, 50, 10); g.strokeRect(50, 122, 50, 10);
  g.beginPath(); g.arc(75, 30, 14, Math.PI, 0); g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
  g.lineWidth = 4; g.strokeStyle = '#e0a943'; g.stroke();
  g.fillStyle = '#c8324f'; g.fillRect(71, 132, 8, 14); g.lineWidth = 3; g.strokeStyle = INK; g.strokeRect(71, 132, 8, 14);
  // glowing eyes and mouth, ink brows
  const glow = losing ? '#8a6a40' : '#ffe066';
  for (const sx of [-1, 1]) {
    ellipse(g, 75 + sx * 17, 80, 10, losing ? 4 : 6, glow, 0, sx * 0.3);
    g.beginPath(); g.moveTo(75 + sx * 8, losing ? 66 : 70); g.lineTo(75 + sx * 28, losing ? 70 : 64);
    g.lineWidth = 5; g.strokeStyle = INK; g.lineCap = 'round'; g.stroke();
  }
  g.beginPath();
  if (losing) { g.moveTo(64, 104); g.quadraticCurveTo(75, 97, 86, 104); g.lineWidth = 5; g.strokeStyle = INK; g.stroke(); }
  else { ellipse(g, 75, 102, 11, 3.5, glow); }
  return c.toDataURL();
}

/** Moth, for dialogue: a fluffy round face with big dark eyes and feathery antennae. */
export function mothIcon(size = 150): string {
  const [c, g] = canvas(size);
  const s = size / 150;
  g.scale(s, s);
  g.lineJoin = 'round';
  for (const sx of [-1, 1]) {
    g.beginPath(); g.moveTo(75 + sx * 10, 50); g.quadraticCurveTo(75 + sx * 22, 20, 75 + sx * 44, 18);
    g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
    ellipse(g, 75 + sx * 46, 20, 8, 16, '#c9a46a', 3, sx * -0.8);
    ellipse(g, 75 + sx * 46, 98, 30, 22, '#d7b6ff', 5, sx * 0.5);
  }
  ellipse(g, 75, 88, 46, 42, '#f4ecdc', 6);
  for (const sx of [-1, 1]) {
    ellipse(g, 75 + sx * 18, 84, 14, 16, INK);
    ellipse(g, 75 + sx * 18 + 5, 78, 4, 4, '#ffffff');
  }
  g.beginPath(); g.moveTo(68, 108); g.quadraticCurveTo(75, 114, 82, 108);
  g.lineWidth = 3.5; g.strokeStyle = INK; g.stroke();
  return c.toDataURL();
}
