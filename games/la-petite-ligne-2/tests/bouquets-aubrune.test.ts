// KJ04: la violette et la capucine de la planche du cantonnier s'offrent, et ne se vendent jamais.
import { describe, expect, it } from 'vitest';
import { basePrice } from '../src/simulation/commerces/prix';
import { REQUESTS, requestKey } from '../src/simulation/demandes/reglages';
import { drawRequest } from '../src/simulation/demandes/index';
import { todaysRequest } from '../src/simulation/demandes/lecture';
import { bondOf } from '../src/simulation/dialogues/amitie';
import { startTalk, talkView } from '../src/simulation/dialogues/conversation';
import type { Sim } from '../src/simulation/noyau/pas';
import { recall } from '../src/simulation/regles/memoire';
import { addItem, countItem } from '../src/simulation/sac/inventaire';
import { gameContent } from './aides';
import { afterStory, dayAt } from './aides-fetes';
import { openHautefonte } from './aides-hautefonte';
import { act, contentWith, contextOf } from './aides-l3';

const content = gameContent();
const aubrune = content.places.aubrune;
const PLANCHE = 'jardin-planche-1';

describe.each([
  ['violette', 'marthe-violettes', 'spring', 'fete-des-barrieres-fleuries'],
  ['capucine', 'lucie-capucines', 'summer', 'nuit-des-lumignons'],
] as const)('%s', (fleur, demande, saison, fete) => {
  it('aucun marchand, d’Aubrune ni d’Hautefonte, n’en donne un prix', async () => {
    const tout = await openHautefonte();
    const marchands = Object.values(tout.places).flatMap((lieu) => Object.values(lieu.shops));
    expect(marchands.length).toBeGreaterThan(10);
    // Le vrai calcul du prix: un marchand achète un objet précis, ou toute une famille.
    const acheteurs = marchands.filter((s) => basePrice(tout, s, fleur) !== null);
    expect(acheteurs.map((s) => s.id)).toEqual([]);
  }, 30_000);

  it('une cueillette suffit à la demande, à sa saison, la grille du tunnel ouverte, sans argent', () => {
    const fiche = aubrune?.requests?.list.find((r) => r.id === demande);
    if (fiche === undefined) throw new Error(`${demande} absente`);
    expect(fiche.when).toEqual([
      { type: 'season_is', seasons: [saison] },
      { type: 'remembered', key: 'aubrune.verrou.v8', equals: true },
      { type: 'not', condition: { type: 'event_is', events: [fete], when: 'today' } },
      {
        type: 'any',
        conditions: [
          { type: 'not', condition: { type: 'harvested', objects: [PLANCHE] } },
          { type: 'item_owned', items: [fleur], count: 3 },
        ],
      },
    ]);
    expect(fiche.reward.money).toBe(0);
    const butin = content.resources['planche-du-cantonnier']?.loot.find(
      (l) => l.item === fleur && l.seasons.includes(saison),
    );
    expect(butin?.min).toBeGreaterThanOrEqual(fiche.count);
  });
});

/** Aubrune où cette demande sort chaque jour où elle le peut. */
function seule(demande: string): ReturnType<typeof contentWith> {
  return contentWith((files) => {
    const start = files['commun/reglages.json'] as { start: Record<string, unknown> };
    start.start = { ...start.start, place: 'aubrune', minute: 600 };
    for (const path of Object.keys(files))
      if (path.startsWith('lieux/aubrune/demandes/') && !path.endsWith(`/${demande}.json`))
        Reflect.deleteProperty(files, path);
    Object.assign(files['lieux/aubrune/demandes.json'] ?? {}, { chance: 1, repeatAfterDays: 2 });
  });
}

describe.each([
  ['marthe-violettes', 'marthe', 'violette', 0, 13, 'oeuf', 2],
  ['lucie-capucines', 'lucie', 'capucine', 14, 13, 'ficelle', 1],
] as const)('la demande %s', (demande, habitant, fleur, debut, fete, don, nombre) => {
  const fiches = seule(demande);
  /** Au jour `n` de sa saison, la deuxième année, l'histoire finie; `cueillie`: jusqu'à quand. */
  function matin(n: number, cueillie: number | null = null): Sim {
    const sim = afterStory(fiches, []);
    // Trois jours plus tôt, le temps que chacun soit arrivé au bourg.
    dayAt(sim, 53 + debut + n, 600);
    sim.world.common.day = 56 + debut + n;
    sim.world.minutes = 600;
    if (sim.world.common.story !== undefined)
      Object.assign(sim.world.common.story, { scene: null, queue: [] });
    const lieu = sim.world.places.aubrune;
    if (lieu === undefined) throw new Error('Aubrune absente');
    lieu.objects[PLANCHE] = {
      ...lieu.objects[PLANCHE],
      harvest: { work: 0, back: cueillie === null ? null : sim.world.common.day + cueillie },
    };
    return sim;
  }
  const tire = (sim: Sim): string | null => {
    drawRequest(contextOf(sim), 'aubrune');
    return todaysRequest(sim.content, sim.world)?.request.id ?? null;
  };

  it('ne se tire pas un jour de fête', () => {
    const jours = Array.from({ length: 14 }, (_, i) => i + 1).filter(
      (n) => tire(matin(n)) === null,
    );
    expect(jours).toEqual([fete]);
  });

  it('attend que la planche porte ses fleurs, ou qu’un joueur les ait déjà', () => {
    expect(tire(matin(5, 0))).toBe(demande);
    expect(tire(matin(5, 1))).toBeNull();
    for (const p of [0, 1] as const) {
      const sim = matin(5, 1);
      expect(addItem(sim.content, sim.world.players[p], fleur, 2)).toBe(0);
      expect(tire(sim)).toBeNull();
      addItem(sim.content, sim.world.players[p], fleur, 1);
      expect(tire(sim)).toBe(demande);
    }
  });

  const parle = (sim: Sim, p: 0 | 1): void => {
    expect(startTalk(contextOf(sim), p, habitant)).toBe(true);
    for (let i = 0; i < 6 && talkView(sim.content, sim.world, p)?.options.length === 0; i++)
      act(sim, p, { type: 'talk_next' });
  };

  it.each([
    ['un joueur seul', 0],
    ['l’autre seul', 1],
  ] as const)('tirée puis honorée, %s: les fleurs partent, le don et le lien arrivent', (_n, p) => {
    const sim = matin(5);
    expect(tire(sim)).toBe(demande);
    const moi = sim.world.players[p];
    addItem(sim.content, moi, fleur, 3);
    const [avant, lien, argent] = [countItem(moi, don), bondOf(sim, habitant, p), moi.money];
    parle(sim, p);
    act(sim, p, { type: 'talk_choose', option: 'donner' });
    expect([countItem(moi, fleur), countItem(moi, don) - avant]).toEqual([0, nombre]);
    expect(bondOf(sim, habitant, p)).toBeGreaterThan(lien);
    expect(moi.money).toBe(argent);
    expect(recall(sim.world, requestKey('aubrune', 'etat'))?.v).toBe(REQUESTS.states.done);
  });

  it('à deux: un seul bouquet suffit, le second garde le sien et a sa réplique', () => {
    const sim = matin(5);
    expect(tire(sim)).toBe(demande);
    for (const p of [0, 1] as const) {
      addItem(sim.content, sim.world.players[p], fleur, 3);
      parle(sim, p);
    }
    for (const p of [0, 1] as const) act(sim, p, { type: 'talk_choose', option: 'donner' });
    expect(sim.world.players.map((j) => countItem(j, fleur))).toEqual([0, 3]);
    expect(talkView(sim.content, sim.world, 1)?.text).toMatch(/^Ta moitié vient de m'apporter/);
    expect(recall(sim.world, requestKey('aubrune', 'faites'))?.v).toBe(1);
  });
});
