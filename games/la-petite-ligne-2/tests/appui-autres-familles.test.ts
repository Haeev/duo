// Suite de appui-par-famille: objet au sol, récolte, potager, siège, coffre et quilles. À travers le
// réseau, hôte et invité nomment la même proposition; un autre mot ne fait rien; le bon agit.
import { describe, expect, it } from 'vitest';
import { offerKey } from '../src/simulation/briques/types';
import { aimOf } from '../src/simulation/briques/visee';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { bodyCollides } from '../src/simulation/noyau/grille';
import { currentBlockers } from '../src/simulation/noyau/obstacles';
import type { Sim } from '../src/simulation/noyau/pas';
import { duo } from './aides-bulle-a-deux';
import { put } from './aides-noyau';
import { aubruneAt, aubruneContent } from './aides-suites-aubrune';

const content = aubruneContent();
const objets = content.places.aubrune?.map.objects ?? [];

function partie(): Sim {
  const sim = aubruneAt(content, {});
  const { story } = sim.world.common;
  if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
  sim.world.minutes = 15 * 60;
  for (const v of Object.values(sim.world.places.aubrune?.villagers ?? {})) v.body.x = -50;
  return sim;
}
function enMain(sim: Sim, item: string, count = 1): void {
  const moi = sim.world.players[1];
  moi.toolbar[0] = { item, count };
  moi.selected = 0;
}
/** Met l'invité au premier endroit libre d'où il vise ce meuble. */
function devant(sim: Sim, id: string): void {
  const o = objets.find((m) => m.id === id);
  if (o === undefined) throw new Error(`${id} absent`);
  const murs = currentBlockers(content, sim.world);
  for (let r = 0.7; r < 4; r += 0.3)
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      const [x, y] = [o.x + r * Math.cos(a), o.y + r * Math.sin(a)];
      if (murs === null || bodyCollides(murs, x, y, content.settings.movement.radius)) continue;
      put(sim, 1, x, y, a + Math.PI);
      if (aimOf(sim, 1)?.id === id) return;
    }
  throw new Error(`${id}: jamais visé`);
}
const refus = (events: readonly GameEvent[]): string[] =>
  events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []));

interface Famille {
  readonly nom: string;
  readonly mot: string;
  readonly prepare: (sim: Sim) => void;
  /** Ce que l'appui juste a fait. */
  readonly fait: (sim: Sim, events: readonly GameEvent[]) => boolean;
}
const geste = (sim: Sim): boolean => sim.world.players[1].gesture !== null;
const FAMILLES: readonly Famille[] = [
  {
    nom: 'un objet au sol',
    mot: 'Ramasser',
    prepare: (sim) => {
      put(sim, 1, 190.5, 106.5, 0);
      sim.world.places.aubrune?.ground.push({
        id: 901,
        stack: { item: 'buche', count: 1 },
        x: 191.2,
        y: 106.5,
      });
    },
    fait: geste,
  },
  {
    nom: 'une récolte',
    mot: 'Ramasser',
    prepare: (sim) => {
      devant(sim, 'caillou-greve-3');
    },
    fait: geste,
  },
  {
    nom: 'le potager, bêche en main',
    mot: 'Bêcher',
    prepare: (sim) => {
      enMain(sim, 'beche');
      devant(sim, 'potager');
    },
    fait: geste,
  },
  {
    nom: 'un siège',
    mot: 'S’asseoir',
    prepare: (sim) => {
      devant(sim, 'banc-place');
    },
    fait: (sim) => Object.keys(sim.world.places.aubrune?.objects['banc-place'] ?? {}).length > 0,
  },
  {
    nom: 'un coffre',
    mot: 'Ouvrir',
    prepare: (sim) => {
      devant(sim, 'poste-coffre');
    },
    fait: (_sim, events) => events.some((e) => e.type === 'brick_used'),
  },
  {
    nom: 'les quilles',
    mot: 'quilles',
    prepare: (sim) => {
      sim.world.progress.memory['aubrune.acte2.train'] = { v: true, by: 'duo', day: 1 };
      sim.world.players[1].money = 1000;
      devant(sim, 'tonneau-cafe');
    },
    fait: (_sim, events) => events.length > 0,
  },
];

describe('une proposition, deux machines (suite)', () => {
  it.each(FAMILLES)('$nom: « $mot » agit, un autre mot non', ({ mot, prepare, fait }) => {
    const sim = partie();
    prepare(sim);
    const d = duo(content, sim, 8);
    const aim = d.bulle();
    expect(offerKey(aim)).toMatch(new RegExp(`^${mot}`));
    const faux = d.appuie(aim, 'Cirer');
    expect(refus(faux)).toEqual(['late']);
    const events = d.appuie(aim);
    expect(refus(events).filter((r) => ['late', 'gone', 'too-far'].includes(r))).toEqual([]);
    expect(fait(sim, events)).toBe(true);
  });

  it('KF01: l’outil a changé dans la main, l’appui parti pour bêcher ne fait pas autre chose', () => {
    const sim = partie();
    enMain(sim, 'beche');
    devant(sim, 'potager');
    const d = duo(content, sim, 8);
    const becher = d.bulle();
    enMain(sim, 'arrosoir');
    const autre = aimOf(sim, 1);
    expect(autre === null ? null : offerKey(autre)).not.toBe(offerKey(becher));
    d.appuie(becher);
    expect(sim.world.players[1].gesture).toBeNull();
  });
});
