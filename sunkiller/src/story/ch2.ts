// Two: Hearthdeep. The city under the mountain: a million lamps, and a poster with his face on it at every corner.
import type { Game } from '../game/game';
import type { Chapter, Teller } from './teller';
import { hearthdeep, type Hearthdeep } from '../world/hearthdeep';
import { person, type Extra } from '../chars/cast';
import { loadMore } from '../anim/clip';
import { clash } from '../cine/duel';
import { rad } from '../core/math';

let H: Extra;
/** Hesper, for whoever films this */ export const hesper = () => H;
export const ch2: Chapter = {
  id: 2, over: 'Two', name: 'Hearthdeep', points: ['ledge', 'duel'], starts: { ledge: 'ledge', duel: 'duel' },
  async load(g: Game) {
    const [W, h] = await Promise.all([hearthdeep(g.stage, g.fx), person('hesper'), loadMore('duel')]); g.world = W; g.stage.setMood(W.moods.city); H = h; h.addTo(g.stage.scene); h.show(false); W.guest = () => g.player.pos; const s = W.spots.ledge; g.hero.tp(s.p.clone(), s.yaw); g.rig.snap(rad(s.yaw)); g.spare = [h.root];
  },
  async run(t: Teller, at: string) {
    const g = t.g, W = g.world as Hearthdeep; g.play(g.hero); void at;
    if (t.before('duel')) { t.music('hearthdeep'); await t.past(58); t.point('duel'); }
    await t.scene('clash', () => clash(g, W, H), { blend: 0 });
  },
};
