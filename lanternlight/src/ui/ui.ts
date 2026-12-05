// The HTML layer: title and menus (keyboard, mouse and touch), the in-song bars and score,
// the touch hitbox, dialogue, pause, game over and results.

import type { App } from '../app';
import type { Play, PlayResult } from '../game/play';
import { grade } from '../game/play';
import { DIFFICULTIES, SONGS, type Dialogue } from '../music/songs';
import { bestFor, options, resetScores, saveOptions, weekBest } from '../save';
import { mothIcon, rookIcon, wickIcon } from './icons';
import { LANE_COLORS } from '../hud/textures';
import { buildChart, chartStats } from '../music/chart';
import { compose } from '../music/compose';

interface Item {
  label: string;
  value?: () => string;
  select?: () => void;
  adjust?: (d: number) => void;
  hint?: string;
}

interface MenuSpec {
  title?: string;
  sub?: string;
  items: Item[];
  back?: () => void;
  cls?: string;
  header?: HTMLElement;
  footer?: HTMLElement;
  index?: number;
  onMove?: (i: number) => void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

const fmtTime = (s: number): string => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

export class UI {
  readonly root: HTMLElement;
  readonly hitbox: HTMLElement;
  private readonly layer: HTMLElement;
  private readonly hud: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly plyFill: HTMLElement;
  private readonly iconOpp: HTMLImageElement;
  private readonly iconPly: HTMLImageElement;
  private readonly scoreEl: HTMLElement;
  private readonly timeFill: HTMLElement;
  private readonly timeText: HTMLElement;
  private readonly botEl: HTMLElement;
  private readonly icons = { rook: rookIcon(false), rookLose: rookIcon(true), wick: wickIcon(false), wickLose: wickIcon(true), moth: mothIcon() };
  private keyHandler: ((e: KeyboardEvent) => void) | null = null;
  private iconScale = 1;
  private lastTimeText = '';
  private songName = '';
  touch = false;

  constructor(private readonly app: App) {
    this.root = document.getElementById('ui') as HTMLElement;
    this.root.innerHTML = '';

    this.hitbox = el('div', 'hitbox');
    for (let i = 0; i < 4; i++) {
      const c = el('div', 'col');
      c.style.setProperty('--c', LANE_COLORS[i]);
      c.append(el('span', `glyph g${i}`));
      this.hitbox.append(c);
    }
    this.root.append(this.hitbox);

    this.hud = el('div', 'hud hidden');
    const time = el('div', 'timebar');
    this.timeFill = el('div', 'fill');
    this.timeText = el('span', 'ttext');
    time.append(this.timeFill, this.timeText);
    const health = el('div', 'health');
    this.bar = el('div', 'bar');
    this.plyFill = el('div', 'pfill');
    this.bar.append(this.plyFill);
    this.iconOpp = el('img', 'icon opp');
    this.iconPly = el('img', 'icon ply');
    this.iconOpp.src = this.icons.wick; this.iconPly.src = this.icons.rook;
    this.iconOpp.alt = 'Wick'; this.iconPly.alt = 'Rook';
    health.append(this.bar, this.iconOpp, this.iconPly);
    this.scoreEl = el('div', 'score');
    this.botEl = el('div', 'bot hidden', 'BOTPLAY');
    const pauseBtn = el('button', 'pausebtn');
    pauseBtn.setAttribute('aria-label', 'Pause');
    pauseBtn.append(el('span'), el('span'));
    pauseBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); this.app.pause(); });
    this.hud.append(time, health, this.scoreEl, this.botEl, pauseBtn);
    this.root.append(this.hud);

    this.layer = el('div', 'layer');
    this.root.append(this.layer);

    const markTouch = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && !this.touch) { this.touch = true; this.refreshHitbox(); }
    };
    window.addEventListener('pointerdown', markTouch, { capture: true });
    this.touch = matchMedia('(pointer: coarse)').matches;
    window.addEventListener('keydown', (e) => {
      const h = this.keyHandler;
      if (!h) return;
      h(e);
      // a key a menu used is not also a game key
      if (e.defaultPrevented) e.stopImmediatePropagation();
    });
  }

  // ---------------------------------------------------------------- generic screens

  closeScreens(): void {
    this.layer.innerHTML = '';
    this.keyHandler = null;
  }

  private screen(cls: string): HTMLElement {
    this.closeScreens();
    const s = el('div', `screen ${cls}`);
    this.layer.append(s);
    return s;
  }

  private menu(spec: MenuSpec): HTMLElement {
    const s = this.screen(`menu ${spec.cls ?? ''}`);
    if (spec.header) s.append(spec.header);
    if (spec.title) s.append(el('h1', 'mtitle', spec.title));
    if (spec.sub) s.append(el('p', 'msub', spec.sub));
    const list = el('div', 'items');
    let idx = spec.index ?? 0;
    const rows: HTMLElement[] = [];
    const vals: (HTMLElement | null)[] = [];
    const synth = this.app.synth;
    const setSel = (i: number, sound = true) => {
      if (i === idx && rows[i]?.classList.contains('sel')) return;
      idx = (i + spec.items.length) % spec.items.length;
      rows.forEach((r, k) => r.classList.toggle('sel', k === idx));
      if (sound) synth.uiMove();
      rows[idx]?.scrollIntoView({ block: 'nearest' });
      spec.onMove?.(idx);
    };
    const refresh = () => spec.items.forEach((it, k) => { if (it.value && vals[k]) vals[k]!.textContent = it.value(); });
    const activate = (k: number) => {
      const it = spec.items[k];
      if (it.select) { synth.uiConfirm(); it.select(); }
      else if (it.adjust) { synth.uiMove(); it.adjust(1); refresh(); }
    };
    spec.items.forEach((it, k) => {
      const row = el('button', 'item');
      row.type = 'button';
      row.append(el('span', 'label', it.label));
      let val: HTMLElement | null = null;
      if (it.value) {
        const wrap = el('span', 'valwrap');
        const l = el('span', 'arrow', '‹');
        const r = el('span', 'arrow', '›');
        val = el('span', 'val', it.value());
        if (it.adjust) {
          l.addEventListener('click', (e) => { e.stopPropagation(); setSel(k, false); synth.uiMove(); it.adjust!(-1); refresh(); });
          r.addEventListener('click', (e) => { e.stopPropagation(); setSel(k, false); synth.uiMove(); it.adjust!(1); refresh(); });
          wrap.append(l, val, r);
        } else wrap.append(val);
        row.append(wrap);
      }
      if (it.hint) row.append(el('span', 'hint', it.hint));
      row.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') setSel(k); });
      row.addEventListener('click', () => { setSel(k, false); activate(k); });
      rows.push(row); vals.push(val);
      list.append(row);
    });
    s.append(list);
    if (spec.footer) s.append(spec.footer);
    if (spec.back) {
      const b = el('button', 'backbtn', '‹ Back');
      b.type = 'button';
      b.addEventListener('click', () => { synth.uiBack(); spec.back!(); });
      s.append(b);
    }
    setSel(idx, false);
    this.keyHandler = (e) => {
      const c = e.code;
      if (c === 'ArrowUp' || c === 'KeyW') { e.preventDefault(); setSel(idx - 1); }
      else if (c === 'ArrowDown' || c === 'KeyS') { e.preventDefault(); setSel(idx + 1); }
      else if ((c === 'ArrowLeft' || c === 'KeyA') && spec.items[idx].adjust) { e.preventDefault(); synth.uiMove(); spec.items[idx].adjust!(-1); refresh(); }
      else if ((c === 'ArrowRight' || c === 'KeyD') && spec.items[idx].adjust) { e.preventDefault(); synth.uiMove(); spec.items[idx].adjust!(1); refresh(); }
      else if (c === 'Enter' || c === 'Space' || c === 'NumpadEnter') { e.preventDefault(); if (!e.repeat) activate(idx); }
      else if ((c === 'Escape' || c === 'Backspace') && spec.back) { e.preventDefault(); synth.uiBack(); spec.back(); }
    };
    return s;
  }

  // ---------------------------------------------------------------- title & menus

  title(onStart: () => void): void {
    const s = this.screen('title');
    const logo = el('div', 'logo');
    'LANTERNLIGHT'.split('').forEach((ch, i) => {
      const sp = el('span', '', ch);
      sp.style.animationDelay = `${i * 0.12}s`;
      logo.append(sp);
    });
    s.append(logo, el('p', 'tag', 'A rhythm duel at the night market'));
    const start = el('button', 'start', this.touch ? 'Tap to start' : 'Press Enter to start');
    start.type = 'button';
    s.append(start);
    const foot = el('div', 'foot');
    foot.append(el('span', '', `Renderer: ${this.app.backend}`));
    const fs = el('button', 'smallbtn', 'Fullscreen');
    fs.type = 'button';
    fs.addEventListener('click', (e) => {
      e.stopPropagation();
      const d = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
      try {
        if (document.fullscreenElement) void document.exitFullscreen();
        else if (d.requestFullscreen) d.requestFullscreen().then(() => {
          const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
          o?.lock?.('landscape').catch(() => undefined);
        }).catch(() => undefined);
        else d.webkitRequestFullscreen?.();
      } catch { /* not allowed here */ }
    });
    foot.append(fs);
    s.append(foot);
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      void this.app.synth.resume().then(() => { this.app.synth.uiConfirm(); onStart(); });
    };
    s.addEventListener('click', go);
    this.keyHandler = (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); go(); } };
  }

  mainMenu(): void {
    this.app.world.shot = 'title';
    const foot = el('div', 'controls');
    foot.innerHTML = '';
    foot.append(el('span', '', this.touch ? 'Tap the four columns to hit arrows' : 'Arrows or WASD to play · Enter to pause'));
    this.menu({
      cls: 'main',
      header: this.logoSmall(),
      items: [
        { label: 'Story Mode', select: () => this.storyMenu() },
        { label: 'Freeplay', select: () => this.freeplay() },
        { label: 'Options', select: () => this.optionsMenu(() => this.mainMenu()) },
      ],
      footer: foot,
    });
  }

  private logoSmall(): HTMLElement {
    const l = el('div', 'logo small');
    'LANTERNLIGHT'.split('').forEach((ch, i) => { const sp = el('span', '', ch); sp.style.animationDelay = `${i * 0.12}s`; l.append(sp); });
    return l;
  }

  private diff = 1;

  storyMenu(): void {
    const card = el('div', 'week');
    card.append(el('div', 'wk', 'Week 1'), el('div', 'wtitle', 'The Night Market'));
    const tracks = el('ol', 'tracks');
    for (const s of SONGS) tracks.append(el('li', '', s.name));
    const best = el('div', 'wbest');
    const upd = () => { best.textContent = `Week best: ${weekBest(this.diff).toLocaleString()}`; };
    upd();
    const vs = el('div', 'vs');
    const a = el('img'); a.src = this.icons.wick; a.alt = 'Wick';
    const b = el('img'); b.src = this.icons.rook; b.alt = 'Rook';
    vs.append(a, el('span', '', 'vs'), b);
    card.append(vs, tracks, best);
    this.menu({
      cls: 'story',
      header: card,
      items: [
        { label: 'Start Week', select: () => this.app.startStory(this.diff) },
        { label: 'Difficulty', value: () => DIFFICULTIES[this.diff], adjust: (d) => { this.diff = (this.diff + d + 3) % 3; upd(); } },
      ],
      back: () => this.mainMenu(),
    });
  }

  freeplay(): void {
    const info = el('div', 'fpinfo');
    const show = (i: number) => {
      const s = SONGS[i];
      const b = bestFor(s.id, this.diff);
      const stats = chartStats(buildChart(compose(s), this.diff));
      info.innerHTML = '';
      info.append(
        el('div', 'fpname', s.name),
        el('div', 'fpblurb', s.blurb),
        el('div', 'fpstat', `${s.bpm} BPM · ${stats.player} notes · peak ${stats.peakNps} notes/s`),
        el('div', 'fpbest', b ? `Best ${b.score.toLocaleString()} · ${b.accuracy.toFixed(2)}% ${b.fc ? '· FC' : ''}` : 'Not played yet'),
      );
    };
    let cur = 0;
    const items: Item[] = SONGS.map((s, i) => ({
      label: s.name,
      value: () => DIFFICULTIES[this.diff],
      adjust: (d: number) => { this.diff = (this.diff + d + 3) % 3; show(i); },
      select: () => this.app.startFreeplay(s, this.diff),
    }));
    this.menu({
      cls: 'freeplay', title: 'Freeplay', items, back: () => this.mainMenu(),
      footer: info, index: cur,
      onMove: (i) => { cur = i; show(i); },
    });
    show(cur);
  }

  optionsMenu(back: () => void): void {
    const o = options;
    const onOff = (v: boolean) => (v ? 'On' : 'Off');
    const save = () => { saveOptions(); this.app.synth.applyVolumes(); this.app.resize(); this.refreshHitbox(); };
    let confirmReset = false;
    const items: Item[] = [
      { label: 'Downscroll', value: () => onOff(o.downscroll), adjust: () => { o.downscroll = !o.downscroll; save(); } },
      { label: 'Middlescroll', value: () => onOff(o.middlescroll), adjust: () => { o.middlescroll = !o.middlescroll; save(); } },
      { label: 'Ghost tapping', value: () => onOff(o.ghostTapping), adjust: () => { o.ghostTapping = !o.ghostTapping; save(); } },
      { label: 'Scroll speed', value: () => (o.scrollSpeed > 0 ? o.scrollSpeed.toFixed(1) : 'Song default'), adjust: (d) => {
        const v = o.scrollSpeed > 0 ? o.scrollSpeed + d * 0.1 : d > 0 ? 1.5 : 0;
        o.scrollSpeed = v < 1 ? 0 : Math.min(5, Math.round(v * 10) / 10); save();
      } },
      { label: 'Note offset', value: () => `${o.offset > 0 ? '+' : ''}${o.offset} ms`, adjust: (d) => { o.offset = Math.max(-300, Math.min(300, o.offset + d * 5)); save(); } },
      { label: 'Keys', value: () => (o.keys === 'wasd' ? 'Arrows + WASD' : 'Arrows + DFJK'), adjust: () => { o.keys = o.keys === 'wasd' ? 'dfjk' : 'wasd'; save(); } },
      { label: 'Music volume', value: () => `${Math.round(o.musicVolume * 100)}%`, adjust: (d) => { o.musicVolume = Math.max(0, Math.min(1, Math.round((o.musicVolume + d * 0.1) * 10) / 10)); save(); } },
      { label: 'Effects volume', value: () => `${Math.round(o.sfxVolume * 100)}%`, adjust: (d) => { o.sfxVolume = Math.max(0, Math.min(1, Math.round((o.sfxVolume + d * 0.1) * 10) / 10)); save(); } },
      { label: 'Touch column guides', value: () => onOff(o.showHitbox), adjust: () => { o.showHitbox = !o.showHitbox; save(); } },
      { label: 'Graphics', value: () => (o.quality === 'high' ? 'High' : 'Low (faster)'), adjust: () => {
        o.quality = o.quality === 'high' ? 'low' : 'high'; save(); this.app.world.setQuality(o.quality === 'low');
      } },
      { label: 'Flashing & camera bumps', value: () => onOff(o.flashing), adjust: () => { o.flashing = !o.flashing; save(); } },
      { label: 'Reset scores', value: () => (confirmReset ? 'Press again' : ''), adjust: () => {
        if (confirmReset) { resetScores(); confirmReset = false; } else confirmReset = true;
      } },
    ];
    this.menu({ cls: 'options', title: 'Options', items, back });
  }

  // ---------------------------------------------------------------- in-song HUD

  showHud(on: boolean, play: Play | null): void {
    this.hud.classList.toggle('hidden', !on);
    this.hud.classList.toggle('down', options.downscroll);
    this.botEl.classList.toggle('hidden', !play?.bot);
    this.songName = play ? `${play.def.name} · ${DIFFICULTIES[play.diff]}` : '';
    this.lastTimeText = '';
    this.refreshHitbox(on);
    // the column arrows show which column is which during the count-in, then fade away
    clearTimeout(this.introTimer);
    this.hitbox.classList.toggle('intro', on);
    if (on) this.introTimer = window.setTimeout(() => this.hitbox.classList.remove('intro'), 3500);
    if (play) { this.setScore(play); this.setHealth(play.health); }
  }
  private introTimer = 0;

  private hitboxOn = false;
  refreshHitbox(on = this.hitboxOn): void {
    this.hitboxOn = on;
    this.hitbox.classList.toggle('active', on);
    this.hitbox.classList.toggle('guides', on && this.touch && options.showHitbox);
  }

  setScore(p: Play): void {
    const acc = p.judged ? `${p.accuracy.toFixed(2)}%` : '?';
    const rank = p.judged ? ` [${grade(p.accuracy)}${p.misses === 0 ? ' · FC' : ''}]` : '';
    this.scoreEl.textContent = `Score: ${Math.round(p.score).toLocaleString()} · Misses: ${p.misses} · Accuracy: ${acc}${rank}`;
    this.botEl.classList.toggle('hidden', !p.bot);
  }

  setHealth(h: number): void {
    const f = Math.max(0, Math.min(1, h / 2));
    this.plyFill.style.width = `${f * 100}%`;
    const x = (1 - f) * 100;
    this.iconScale += (1 - this.iconScale) * 0.15;
    const sc = this.iconScale;
    this.iconOpp.style.left = `${x}%`;
    this.iconPly.style.left = `${x}%`;
    this.iconOpp.style.transform = `translate(-92%, -50%) scale(${sc})`;
    this.iconPly.style.transform = `translate(-8%, -50%) scale(${sc})`;
    const plyLose = f < 0.2, oppLose = f > 0.8;
    const ps = plyLose ? this.icons.rookLose : this.icons.rook;
    const os = oppLose ? this.icons.wickLose : this.icons.wick;
    if (this.iconPly.getAttribute('src') !== ps) this.iconPly.src = ps;
    if (this.iconOpp.getAttribute('src') !== os) this.iconOpp.src = os;
  }

  iconBump(): void { this.iconScale = options.flashing ? 1.18 : 1.05; }

  setTime(pos: number, dur: number): void {
    const f = Math.max(0, Math.min(1, pos / dur));
    this.timeFill.style.width = `${f * 100}%`;
    const t = `${this.songName} · ${fmtTime(pos < 0 ? dur : dur - pos)}`;
    if (t !== this.lastTimeText) { this.timeText.textContent = t; this.lastTimeText = t; }
  }

  // ---------------------------------------------------------------- pause, game over, results

  pauseMenu(p: Play): void {
    this.menu({
      cls: 'pause', title: 'Paused', sub: `${p.def.name} · ${DIFFICULTIES[p.diff]}`,
      items: [
        { label: 'Resume', select: () => this.app.resume() },
        { label: 'Restart song', select: () => void this.app.restart() },
        { label: 'Botplay', value: () => (p.bot ? 'On' : 'Off'), adjust: () => { p.bot = !p.bot; this.app.botDefault = p.bot; this.setScore(p); } },
        { label: 'Exit to menu', select: () => this.app.quitToMenu() },
      ],
      back: () => this.app.resume(),
    });
  }

  gameOver(): Promise<'retry' | 'quit'> {
    return new Promise((resolve) => {
      const done = (c: 'retry' | 'quit') => { this.closeScreens(); resolve(c); };
      setTimeout(() => {
        this.menu({
          cls: 'gameover', title: 'Snuffed out', sub: this.touch ? 'Tap Retry to light up again' : 'Press Enter to light up again',
          items: [
            { label: 'Retry', select: () => done('retry') },
            { label: 'Quit to menu', select: () => done('quit') },
          ],
        });
      }, 900);
    });
  }

  results(list: PlayResult[], week: boolean): Promise<void> {
    return new Promise((resolve) => {
      const total = list.reduce((a, r) => a + r.score, 0);
      const judged = list.reduce((a, r) => a + r.counts.blazing + r.counts.bright + r.counts.flicker + r.counts.snuffed, 0);
      const accSum = list.reduce((a, r) => a + r.accuracy * (r.counts.blazing + r.counts.bright + r.counts.flicker + r.counts.snuffed), 0);
      const acc = judged ? accSum / judged : 100;
      const sum = (k: keyof PlayResult['counts']) => list.reduce((a, r) => a + r.counts[k], 0);
      const misses = list.reduce((a, r) => a + r.misses, 0);
      const card = el('div', 'results');
      const g = el('div', `grade g${grade(acc).replace('+', 'p')}`, grade(acc));
      const head = el('div', 'rhead');
      head.append(el('div', 'rtitle', week ? 'Week cleared!' : `${list[0].song.name} cleared!`), el('div', 'rsub', DIFFICULTIES[list[0].diff]));
      const stats = el('div', 'rstats');
      const row = (k: string, v: string, cls = '') => { const r = el('div', `rrow ${cls}`); r.append(el('span', '', k), el('b', '', v)); stats.append(r); };
      row('Score', total.toLocaleString());
      row('Accuracy', `${acc.toFixed(2)}%`);
      row('Blazing', String(sum('blazing')), 'c-blazing');
      row('Bright', String(sum('bright')), 'c-bright');
      row('Flicker', String(sum('flicker')), 'c-flicker');
      row('Snuffed', String(sum('snuffed')), 'c-snuffed');
      row('Max combo', String(Math.max(...list.map((r) => r.maxCombo))));
      if (misses === 0) stats.append(el('div', 'fc', list.every((r) => r.pfc) ? 'Perfect full combo!' : 'Full combo!'));
      card.append(head, g, stats);
      this.menu({
        cls: 'resultsmenu', header: card,
        items: [{ label: 'Continue', select: () => { this.closeScreens(); resolve(); } }],
      });
    });
  }

  // ---------------------------------------------------------------- dialogue

  dialogue(lines: Dialogue[]): Promise<void> {
    return new Promise((resolve) => {
      if (!lines.length) { resolve(); return; }
      const s = this.screen('dialogue');
      const box = el('div', 'dbox');
      const port = el('img', 'portrait');
      const name = el('div', 'dname');
      const text = el('div', 'dtext');
      const more = el('div', 'dmore', '▼');
      box.append(port, name, text, more);
      const skip = el('button', 'smallbtn skip', 'Skip');
      skip.type = 'button';
      s.append(box, skip);
      let i = -1;
      let typed = 0;
      let timer = 0;
      const NAMES = { wick: 'Wick', rook: 'Rook', moth: 'Moth' };
      const finish = () => { window.clearInterval(timer); this.closeScreens(); resolve(); };
      const next = () => {
        const line = lines[i];
        if (line && typed < line.text.length) { typed = line.text.length; text.textContent = line.text; return; }
        i++;
        if (i >= lines.length) { finish(); return; }
        const l = lines[i];
        box.className = `dbox who-${l.who}`;
        port.src = l.who === 'wick' ? this.icons.wick : l.who === 'rook' ? this.icons.rook : this.icons.moth;
        name.textContent = NAMES[l.who];
        typed = 0;
        text.textContent = '';
        this.app.world.setFocus(l.who === 'wick' ? -1 : l.who === 'rook' ? 1 : 0);
        if (l.who === 'wick') this.app.world.wick.sing(Math.floor(Math.random() * 4), this.app.conductor.now(), 0.2);
        if (l.who === 'rook') this.app.world.rook.sing(Math.floor(Math.random() * 4), this.app.conductor.now(), 0.2);
        if (l.who === 'moth') this.app.world.moth.cheer(this.app.conductor.now());
      };
      timer = window.setInterval(() => {
        const l = lines[i];
        if (!l || typed >= l.text.length) return;
        typed = Math.min(l.text.length, typed + 1);
        text.textContent = l.text.slice(0, typed);
        if (typed % 3 === 1 && l.text[typed - 1] !== ' ') this.app.synth.chirp(l.who);
      }, 28);
      s.addEventListener('click', () => next());
      skip.addEventListener('click', (e) => { e.stopPropagation(); this.app.synth.uiBack(); finish(); });
      this.keyHandler = (e) => {
        if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); if (!e.repeat) next(); }
        else if (e.code === 'Escape') { e.preventDefault(); finish(); }
      };
      next();
    });
  }
}
