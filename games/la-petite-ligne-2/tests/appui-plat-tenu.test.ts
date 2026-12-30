// Le plat tenu en main ne part jamais par surprise (KI01, KI02, KG06), et la fin de son propre geste
// se juge pareil des deux côtés (KI05). L'écran dit « rien à montrer » par `target: null`.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { eatPrompt } from '../src/interface/manger';
import { createHost } from '../src/reseau/hote';
import { createGuest } from '../src/reseau/invite';
import { createShownTarget } from '../src/entrees/cible-montree';
import { createControls } from '../src/entrees/commandes';
import type { GameView } from '../src/session';
import { startGesture } from '../src/simulation/noyau/gestes';
import { aimOf } from '../src/simulation/briques/visee';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput, type Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { MEMBERS } from './aides';
import { act, contextOf } from './aides-l3';
import { put } from './aides-noyau';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { ACT_3, aubruneAt, aubruneContent } from './aides-suites-aubrune';
import { atDoor, inTown, sansFoule, tramContent } from './aides-tram';

const content = aubruneContent();
const DEUX = [
  ['l’hôte', 0],
  ['l’invité', 1],
] as const;

function affame(sim: Sim, moi: 0 | 1, item: string): void {
  const me = sim.world.players[moi];
  me.toolbar[0] = { item, count: 2 };
  me.selected = 0;
  me.needs.hunger = 30;
}
const reste = (sim: Sim, moi: 0 | 1): number => sim.world.players[moi].toolbar[0]?.count ?? 0;

interface Banc {
  /** Un pas; `neuf`: ce joueur appuie à ce pas, par les vraies commandes. */
  pas(neuf?: boolean): void;
  readonly appuis: Intent[];
  readonly events: GameEvent[];
}
/** Hôte et invité à 40 ms l'un de l'autre; `moi` joue avec les vraies commandes et son écran. */
function banc(fiche: Content, sim: Sim, moi: 0 | 1): Banc {
  let now = 0;
  const link = createVirtualLink({ latencyMs: 40, jitterMs: 0, lossPercent: 0 }, 5, () => now);
  const host = createHost(sim, link.host, memoryLog(), 0);
  const guest = createGuest(fiche, link.guest, MEMBERS[1].id, { now: () => now });
  host.sendAll();
  const appuis: Intent[] = [];
  const events: GameEvent[] = [];
  const monde = (): ReturnType<GameView['world']> => (moi === 0 ? sim.world : guest.predicted());
  const view = {
    content: fiche,
    world: monde,
    localIndex: () => moi,
    aim: (who: 0 | 1) => {
      const world = monde();
      return world === null ? null : aimOf({ content: fiche, world }, who);
    },
    send: (intent: Intent) => {
      appuis.push(intent);
      if (moi === 0) host.queueLocal(intent);
      else guest.queueIntent(intent);
    },
  } as unknown as GameView;
  let presse = false;
  const controls = createControls({
    input: {
      isDown: () => false,
      wasPressed: (action: string) => action === 'act' && presse,
      pointer: { right: false, movementX: 0, wheel: 0 },
    } as never,
    view,
    now: () => now,
    shownTarget: createShownTarget(view),
  });
  let seq = 0;
  const b: Banc = {
    pas(neuf = false) {
      now += 1000 / SIM_HZ;
      link.deliver(now);
      presse = neuf;
      const input = controls.step();
      events.push(...host.step(moi === 0 ? input : idleInput(seq)));
      guest.step(moi === 1 ? input : idleInput(seq));
      seq += 1;
    },
    appuis,
    events,
  };
  for (let i = 0; i < SIM_HZ / 2; i++) b.pas();
  return b;
}
const attend = (b: Banc, secondes: number): void => {
  for (let i = 0; i < secondes * SIM_HZ; i++) b.pas();
};
const raisons = (events: readonly GameEvent[]): string[] =>
  events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []));

describe.each(DEUX)('KI01: la rame vient de partir, %s', (_nom, moi) => {
  let ville: Content;
  beforeAll(async () => {
    ville = await tramContent(sansFoule);
  });

  it('l’appui donné juste après son départ dit « Trop tard », le plat reste', () => {
    const sim = inTown(ville, 605);
    affame(sim, moi, 'tartine');
    atDoor(sim, moi);
    const b = banc(ville, sim, moi);
    const vue = (): string => sim.world.players[moi].aim ?? '';
    for (let i = 0; i < 120 * SIM_HZ && !vue().startsWith('tram-'); i++) b.pas();
    expect(vue()).toMatch(/^tram-/);
    // L'écran de ce joueur, jusqu'à ce que la portière s'efface.
    while (vue().startsWith('tram-')) b.pas();
    attend(b, moi === 0 ? 0 : 0.1);
    b.events.length = 0;
    b.pas(true);
    expect(b.appuis).toMatchObject([{ type: 'act', target: null }]);
    attend(b, 0.4);
    expect(raisons(b.events)).toEqual(['tram-gone']);
    expect(reste(sim, moi)).toBe(2);
  });
});

/** Les étapes de l'acte 3 avant « repas », qui attend un pot-au-feu. */
function avantLeRepas(): string[] {
  const etapes = content.places.aubrune?.quests[ACT_3]?.chapters.flatMap((c) => c.steps) ?? [];
  return etapes
    .slice(
      0,
      etapes.findIndex((e) => e.done.some((d) => d.type === 'deliver' && d.item === 'pot-au-feu')),
    )
    .map((e) => e.id);
}
/** À midi à Aubrune, sans scène, un plat en main, affamé. */
function midi(moi: 0 | 1, item: string, etapes: Parameters<typeof aubruneAt>[1] = {}): Sim {
  const sim = aubruneAt(content, etapes);
  const { story } = sim.world.common;
  if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
  sim.world.minutes = 720;
  affame(sim, moi, item);
  return sim;
}
/** Un coin de grève sans rien à viser. */
function nullePart(sim: Sim, moi: 0 | 1): void {
  for (let x = 330; x < 380; x++)
    for (let y = 60; y < 98; y++) {
      put(sim, moi, x + 0.5, y + 0.5, 0);
      if (
        [0, 1, 2, 3].every((q) => {
          sim.world.players[moi].body.facing = (q * Math.PI) / 2;
          return aimOf(sim, moi) === null;
        })
      )
        return;
    }
  throw new Error('partout quelque chose à viser');
}

describe.each([0, 1] as const)('KI02, KG06: `target: null`, joueur %i', (moi) => {
  const appuie = (sim: Sim): GameEvent[] =>
    act(sim, moi, { type: 'act', tick: sim.world.tick, target: null });
  const porte = content.places.aubrune?.map.doors?.['maison-rdc-porte'] ?? { x: 0, y: 0 };

  it('rien à viser alentour: le plat ordinaire se mange', () => {
    const sim = midi(moi, 'pain');
    nullePart(sim, moi);
    expect(appuie(sim)).toContainEqual({ type: 'ate', player: moi, item: 'pain' });
  });

  it('l’hôte voit déjà la porte: rien n’est mangé, la bulle clignote', () => {
    const sim = midi(moi, 'pain');
    put(sim, moi, porte.x - 0.4, porte.y, 0);
    expect(aimOf(sim, moi)).not.toBeNull();
    expect(raisons(appuie(sim))).toEqual(['late']);
    expect(reste(sim, moi)).toBe(2);
  });

  it.each([
    ['elle paraîtra au pas suivant', 1],
    ['elle vient de disparaître', -1],
  ])('en marche, %s: rien n’est mangé', (_nom, sens) => {
    const sim = midi(moi, 'pain');
    const pas = content.settings.movement.walkSpeed / SIM_HZ;
    /** Autour de la porte, un cap et une place d'où elle ne se vise qu'un pas plus loin (ou plus tôt). */
    const vise = (x: number, y: number, cap: number): boolean => {
      put(sim, moi, x, y, cap);
      return aimOf(sim, moi) !== null;
    };
    const place = [...Array(16).keys()].flatMap((k) => {
      const cap = (k * Math.PI) / 8;
      return [...Array(200).keys()].flatMap((i) => {
        const [x, y] = [porte.x - 0.2 - (i % 20) * 0.1, porte.y - 0.9 + Math.floor(i / 20) * 0.2];
        const voit = (n: number): boolean =>
          vise(x + n * pas * Math.cos(cap), y + n * pas * Math.sin(cap), cap);
        return !voit(0) && voit(sens) && !voit(-sens) ? [{ x, y, cap }] : [];
      });
    })[0];
    if (place === undefined) throw new Error('aucune place au bord de la bulle');
    put(sim, moi, place.x, place.y, place.cap);
    sim.world.players[moi].body.speed = content.settings.movement.walkSpeed;
    expect(raisons(appuie(sim))).toEqual(['late']);
    expect(reste(sim, moi)).toBe(2);
  });

  it('un plat qu’une étape attend ne se mange jamais à la touche, et rien ne l’annonce', () => {
    const sim = midi(moi, 'pot-au-feu', { [ACT_3]: avantLeRepas() });
    nullePart(sim, moi);
    expect(eatPrompt(content, sim.world, moi, 'Espace')).toBeNull();
    expect(raisons(appuie(sim))).toEqual(['quest-meal']);
    expect(reste(sim, moi)).toBe(2);
    // Sans l'étape, c'est un plat comme un autre.
    for (const q of Object.values(sim.world.progress.quests)) q.done = true;
    expect(appuie(sim)).toContainEqual({ type: 'ate', player: moi, item: 'pot-au-feu' });
  });
});

describe.each(DEUX)('KI05: appuyer pendant la fin de son geste, %s', (_nom, moi) => {
  it('se perd, où que tombe l’appui: ni plat mangé, ni autre action', () => {
    for (let avantFin = 1; avantFin <= 6; avantFin++) {
      const sim = midi(moi, 'pain');
      nullePart(sim, moi);
      const b = banc(content, sim, moi);
      const until = sim.world.tick + SIM_HZ;
      startGesture(contextOf(sim), moi, { clip: 'wave', target: null, until, long: false });
      while (sim.world.tick < until - avantFin) b.pas();
      b.pas(true);
      expect(b.appuis).toHaveLength(1);
      expect(b.appuis[0]).not.toHaveProperty('target');
      attend(b, 0.6);
      expect(sim.world.players[moi].gesture).toBeNull();
      expect(reste(sim, moi)).toBe(2);
    }
  });
});
