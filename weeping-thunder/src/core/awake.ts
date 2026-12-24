// A phone dims and locks after half a minute without a touch, which is shorter than some scenes. While there is something to watch it is asked not to.
/** `busy`: whether anything is going on. Browsers that know nothing of this, and pages that may not ask, simply go on as before. */
export function stayAwake(busy: () => boolean) {
  const W = (navigator as any).wakeLock; if (!W) return; let lock: any = null, asked = false, idle = 0; const ask = () => { if (lock || asked || document.hidden || !busy()) return; asked = true; W.request('screen').then((l: any) => { lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); }, () => 0).then(() => { asked = false; }); };
  for (const e of ['click', 'touchend', 'keydown']) addEventListener(e, ask, { passive: true }); document.addEventListener('visibilitychange', ask); setInterval(() => { if (busy()) { idle = 0; ask(); } else if (lock && ++idle > 12) { idle = 0; void lock.release().catch(() => 0); } }, 5000);
}
