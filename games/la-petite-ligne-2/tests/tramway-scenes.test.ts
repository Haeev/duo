// Une scène et un voyage: ce que l'un déclenche pendant que l'autre est à bord attend la descente. Sans
// lieu, elle se joue alors, même si son déclencheur ne vaut plus. Avec un lieu, on doit y être, et son
// étape aussi doit encore l'attendre. « Onze portes » veut les deux sur le palier, sans retenir son étape.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { Sim } from '../src/simulation/noyau/pas';
import { playableDialogues } from '../src/simulation/dialogues/conversation';
import { playerInterior } from '../src/simulation/lieux/portes';
import { recall, remember } from '../src/simulation/regles/memoire';
import { rideOf } from '../src/simulation/tramway/places';
import { act, contextOf, wait } from './aides-l3';
import { HAUTEFONTE, QUEST, storyFiles } from './aides-hautefonte';
import { atDoor, inTown, landingForOne, tramContent } from './aides-tram';

const KEY = 'essai.declencheur';
const SCENES = Object.keys(storyFiles()).flatMap((file) => {
  const id = /\/scenes\/([^/]+)\.json$/.exec(file)?.[1];
  return id === undefined ? [] : [id];
});
const BEFORE = 10 * 60 + 5;

let real: Content;
/** Le même jeu, où chaque scène part quand `KEY` dit son nom. */
let forced: Content;
/** Le même jeu, où « Onze portes » part pour un seul joueur sur le palier. */
let forOne: Content;
beforeAll(async () => {
  real = await tramContent();
  forOne = await tramContent(landingForOne);
  forced = await tramContent((files) => {
    for (const id of SCENES) {
      const file = files[`lieux/${HAUTEFONTE}/scenes/${id}.json`];
      if (file === undefined) throw new Error(id);
      const when = [{ type: 'remembered', key: KEY, equals: id }];
      file.trigger = { at: null, when, repeat: 'once' };
    }
  });
}, 120_000);

const riding = (sim: Sim): boolean => rideOf(sim.world.places[HAUTEFONTE], 0) !== null;
/** Le joueur 0 monte ou descend, devant la portière. */
function door(sim: Sim, aboard: boolean): void {
  if (aboard) atDoor(sim, 0);
  wait(sim, 0.1);
  act(sim, 0, { type: 'act' });
  expect(riding(sim)).toBe(aboard);
}
/** La scène se joue-t-elle, ou s'est-elle jouée ? */
const played = (sim: Sim, id: string): boolean =>
  sim.world.common.story?.scene?.id === id ||
  recall(sim.world, `scenes.${HAUTEFONTE}.${id}`) !== null;

describe('un déclencheur vu pendant un voyage', () => {
  it.each(SCENES)('%s: attend dans la file, et se joue à la descente', (id) => {
    const sim = inTown(forced, BEFORE);
    door(sim, true);
    remember(contextOf(sim), KEY, id, 'duo');
    wait(sim, 1.5);
    expect(played(sim, id)).toBe(false);
    expect(sim.world.common.story?.queue).toEqual([id]);
    // L'étape passe: plus rien ne la déclencherait.
    remember(contextOf(sim), KEY, 'passé', 'duo');
    // Deux joueurs côte à côte: certaines scènes les veulent ensemble.
    wait(sim, 1);
    door(sim, false);
    const { x, y } = sim.world.players[0].body;
    Object.assign(sim.world.players[1].body, { x: x + 0.8, y });
    wait(sim, 1.5);
    expect(played(sim, id)).toBe(true);
    expect(sim.world.common.story?.queue).not.toContain(id);
  });

  describe('« Onze portes » veut les deux sur le palier', () => {
    const ID = 'onze-portes';
    const goTo = (sim: Sim, player: 0 | 1, point: string): void => {
      const at = real.places[HAUTEFONTE]?.map.points[point];
      if (at === undefined) throw new Error(point);
      Object.assign(sim.world.players[player].body, { x: at.x - player * 0.8, y: at.y });
    };
    const steps = (sim: Sim): readonly string[] => sim.world.progress.quests[QUEST]?.passed ?? [];
    /** L'étape « escalier » ouverte, le joueur 0 en tram, le joueur 1 sur le palier. */
    const waiting = (): Sim => {
      const sim = inTown(real, BEFORE);
      const quest = sim.world.progress.quests[QUEST];
      if (quest === undefined) throw new Error('suite');
      Object.assign(quest, {
        chapter: 'quatre-visas',
        step: 'escalier',
        passed: ['arrivee', 'kiosque', 'guichet', 'visas'],
      });
      door(sim, true);
      remember(contextOf(sim), 'hautefonte.acte1.escalier', 'ouvert', 'duo');
      goTo(sim, 1, 'palier-cinquieme');
      wait(sim, 1.5);
      expect(played(sim, ID)).toBe(false);
      return sim;
    };

    it('l’autre descendu à la gare, rien ne part; elle commence quand il arrive sur le palier (RC06)', () => {
      const sim = waiting();
      door(sim, false);
      wait(sim, 2);
      expect(played(sim, ID)).toBe(false);
      // Au pied de l'escalier non plus: le hall est tout près sur la carte, pas dans l'immeuble.
      const { map } = real.places[HAUTEFONTE] ?? {};
      const stairs = map?.doors?.['siege-esc-siege-cinquieme'];
      const landing = map?.points['palier-cinquieme'];
      if (stairs === undefined || landing === undefined) throw new Error('escalier');
      for (const y of [stairs.y, landing.y]) {
        Object.assign(sim.world.players[0].body, { x: stairs.x, y });
        wait(sim, 1.5);
        expect(played(sim, ID)).toBe(false);
      }
      goTo(sim, 0, 'palier-cinquieme');
      wait(sim, 0.5);
      expect(sim.world.common.story?.scene?.id).toBe(ID);
    });

    it('la visite à Corbière franchit l’étape sans elle, et elle se joue quand même ensuite', () => {
      const sim = waiting();
      remember(contextOf(sim), 'hautefonte.acte1.corbiere-visite', 'fait', 'duo');
      wait(sim, 1);
      expect(steps(sim)).toContain('escalier');
      expect(recall(sim.world, 'hautefonte.acte1.escalier')?.v).toBe('fait');
      door(sim, false);
      goTo(sim, 0, 'palier-cinquieme');
      wait(sim, 0.5);
      expect(sim.world.common.story?.scene?.id).toBe(ID);
    });

    it('le jour où l’étape qui trouve le bureau 512 existe, la scène doit être bornée par elle', () => {
      const place = real.places[HAUTEFONTE];
      const found = Object.values(place?.quests ?? {}).some((quest) =>
        quest.chapters.some((c) => c.steps.some((s) => s.id === 'fenetre-en-trop')),
      );
      const when = JSON.stringify(place?.scenes[ID]?.trigger?.when ?? []);
      expect(when.includes('fenetre-en-trop')).toBe(found);
    });
  });

  describe('une scène à lieu pour un seul (« Onze portes » d’exemple): l’un au cinquième, l’autre en tram', () => {
    const STAIRS = 'hautefonte.acte1.escalier';
    const ID = 'onze-portes';
    const queued = (sim: Sim): boolean => sim.world.common.story?.queue.includes(ID) === true;
    const goTo = (sim: Sim, point: string): void => {
      const at = real.places[HAUTEFONTE]?.map.points[point];
      if (at === undefined) throw new Error(point);
      Object.assign(sim.world.players[1].body, { x: at.x, y: at.y });
    };
    /** Le joueur 1 est passé sur le palier pendant que le joueur 0 roule: la scène est en file. */
    const waiting = (): Sim => {
      const sim = inTown(forOne, BEFORE);
      door(sim, true);
      remember(contextOf(sim), STAIRS, 'ouvert', 'duo');
      goTo(sim, 'palier-cinquieme');
      wait(sim, 1.5);
      expect(played(sim, ID)).toBe(false);
      expect(queued(sim)).toBe(true);
      return sim;
    };

    it('resté sur le palier: elle se joue à la descente, et le rôle des portes est à lui', () => {
      const sim = waiting();
      door(sim, false);
      wait(sim, 1.5);
      expect(sim.world.common.story?.scene).toMatchObject({ id: ID, roleA: 1 });
    });

    it('sans voyage non plus, le rôle des portes ne va pas à celui qui est dans la rue', () => {
      const sim = inTown(forOne, BEFORE);
      remember(contextOf(sim), STAIRS, 'ouvert', 'duo');
      goTo(sim, 'palier-cinquieme');
      wait(sim, 1.5);
      expect(sim.world.common.story?.scene).toMatchObject({ id: ID, roleA: 1 });
    });

    it('parti avant la descente: elle attend son retour, sans retenir les autres', () => {
      const sim = waiting();
      goTo(sim, 'arret-gare');
      door(sim, false);
      wait(sim, 1.5);
      expect(played(sim, ID)).toBe(false);
      expect(queued(sim)).toBe(true);
      // Une autre scène, mise en file après elle, passe devant.
      const { story } = sim.world.common;
      story?.queue.push('quatre-visas');
      wait(sim, 0.5);
      expect(played(sim, 'quatre-visas')).toBe(true);
      expect(queued(sim)).toBe(true);
      if (story !== undefined) story.scene = null;
      goTo(sim, 'palier-cinquieme');
      wait(sim, 0.5);
      expect(played(sim, ID)).toBe(true);
    });

    it('la visite déjà faite: son introduction ne se joue plus, ni en bas ni là-haut', () => {
      const sim = waiting();
      remember(contextOf(sim), STAIRS, 'fait', 'duo');
      door(sim, false);
      wait(sim, 1.5);
      expect(played(sim, ID)).toBe(false);
      expect(queued(sim)).toBe(false);
      goTo(sim, 'palier-cinquieme');
      wait(sim, 1.5);
      expect(played(sim, ID)).toBe(false);
    });
  });

  it('« Un service sans vous »: demandé pendant que l’autre roule, il attend les deux dans la salle (RA03)', () => {
    const sim = inTown(real, BEFORE);
    const ID = 'leonce-sans-vous';
    const room = real.places[HAUTEFONTE]?.map.points['salle-brasserie'];
    if (room === undefined) throw new Error('salle');
    const enter = (player: 0 | 1): void => {
      // Chacun dans un coin opposé de la salle (16 x 14 m), à un pas des murs.
      const [dx, dy] = player === 0 ? [-8, -7.5] : [6, 4.5];
      Object.assign(sim.world.players[player].body, { x: room.x + dx, y: room.y + dy });
    };
    const quest = sim.world.progress.quests[QUEST];
    if (quest === undefined) throw new Error('suite');
    Object.assign(quest, {
      chapter: 'quatre-visas',
      step: 'visa-brasserie',
      passed: ['arrivee', 'kiosque', 'guichet', 'visas', 'escalier'],
    });
    door(sim, true);
    enter(1);
    remember(contextOf(sim), 'hautefonte.acte1.visa-brasserie', 'ouvert', 'duo');
    remember(contextOf(sim), 'hautefonte.acte1.leonce-variante', 'demande', 'duo');
    wait(sim, 1.5);
    expect(played(sim, ID)).toBe(false);
    // Seul, il en parle à Léonce: il lui faut les deux.
    expect(playableDialogues(sim, 1, 'leonce')[0]?.id).toBe('leonce-visa-a-deux');
    // L'autre descend, loin de la brasserie: rien ne se joue dans la rue, et le visa n'est pas donné.
    door(sim, false);
    wait(sim, 2);
    expect(played(sim, ID)).toBe(false);
    expect(recall(sim.world, 'hautefonte.acte1.leonce-visa')).toBeNull();
    enter(0);
    for (const p of [0, 1] as const) expect(playerInterior(sim, p)).toBe('brasserie');
    wait(sim, 1.5);
    expect(sim.world.common.story?.scene?.id).toBe(ID);
  });
});
