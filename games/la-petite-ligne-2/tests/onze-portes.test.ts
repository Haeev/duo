// « Onze portes », la scène du cinquième: elle ne se joue qu'à deux, chacun a sa moitié du compte, et la
// conclusion attend les deux réponses (GC04, GC05, GC06). Deux ouvertures: avant et après Corbière.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { StepCondition } from '../src/donnees/schemas/quete';
import { sceneCardModel } from '../src/interface/histoire/modele';
import type { Sim } from '../src/simulation/noyau/pas';
import { recall, remember } from '../src/simulation/regles/memoire';
import { act, contextOf, wait } from './aides-l3';
import { awaiting, countDoors, HAUTEFONTE, read } from './aides-hautefonte';
import { inTown, tramContent } from './aides-tram';

const BEFORE = 'onze-portes';
const AFTER = 'onze-portes-apres';
const STAIRS = 'hautefonte.acte1.escalier';

let content: Content;
beforeAll(async () => {
  content = await tramContent();
}, 60_000);

function goTo(sim: Sim, player: PlayerIndex, point: string): void {
  const at = content.places[HAUTEFONTE]?.map.points[point];
  if (at === undefined) throw new Error(point);
  Object.assign(sim.world.players[player].body, { x: at.x, y: at.y });
}
/** Les deux montent ensemble, l'étape à ce point-là. */
function upstairs(stairs: 'ouvert' | 'fait', seed?: number): Sim {
  const sim = inTown(content, 10 * 60);
  if (seed !== undefined) sim.world.seed = seed;
  remember(contextOf(sim), STAIRS, stairs, 'duo');
  for (const p of [0, 1] as const) goTo(sim, p, 'palier-cinquieme');
  wait(sim, 0.5);
  return sim;
}
const now = (sim: Sim): NonNullable<NonNullable<Sim['world']['common']['story']>['scene']> => {
  const run = sim.world.common.story?.scene;
  if (run === null || run === undefined) throw new Error('aucune scène');
  return run;
};
const texts = (id: string): string[] =>
  (content.places[HAUTEFONTE]?.scenes[id]?.beats ?? []).flatMap((b) =>
    b.do === 'say' ? [b.text] : [],
  );

describe('le compte des portes', () => {
  it('rien ne donne la réponse avant qu’on la trouve, titre compris', () => {
    for (const id of [BEFORE, AFTER]) {
      const scene = content.places[HAUTEFONTE]?.scenes[id];
      const asked = scene?.beats.findIndex((b) => b.do === 'await') ?? -1;
      expect(asked).toBeGreaterThan(0);
      const heard = [scene?.title ?? '', ...texts(id).slice(0, -1)].join(' ');
      expect(heard).not.toMatch(/onze|511/i);
      expect(texts(id).at(-1)).toMatch(/Onze portes.*511/);
    }
  });

  it('une réponse fausse relance d’un mot, sans punir; la conclusion attend les deux justes', () => {
    const sim = upstairs('ouvert');
    expect(now(sim).id).toBe(BEFORE);
    read(sim, awaiting(sim));
    const { beat, roleA: a } = now(sim);
    const b: PlayerIndex = a === 0 ? 1 : 0;
    const note = (p: PlayerIndex): string => sceneCardModel(sim.world, content, p)?.note ?? '';
    // Sans avoir marché, on ne répond pas: le compte se fait au bout du couloir.
    act(sim, a, { type: 'scene_choose', option: 1 });
    expect(now(sim).parts).toEqual([false, false]);
    goTo(sim, a, 'couloir-511');
    wait(sim, 0.1);
    act(sim, a, { type: 'scene_choose', option: 2 });
    expect(note(a)).toContain('n’est pas une porte'.replace('’', "'"));
    expect(note(b)).toContain('on compte un mur');
    act(sim, a, { type: 'scene_choose', option: 1 });
    wait(sim, 1);
    expect(now(sim)).toMatchObject({ beat, parts: [true, false] });
    act(sim, b, { type: 'scene_choose', option: 0 });
    expect(note(b)).toContain('Il reste un carré');
    expect(now(sim).beat).toBe(beat);
    act(sim, b, { type: 'scene_choose', option: 1 });
    expect(now(sim).beat).toBe(beat + 1);
    read(sim, () => sim.world.common.story?.scene === null);
    expect(recall(sim.world, `scenes.${HAUTEFONTE}.${BEFORE}`)).toBeDefined();
    // Une seule des deux ouvertures par partie.
    remember(contextOf(sim), STAIRS, 'fait', 'duo');
    for (const p of [0, 1] as const) goTo(sim, p, 'palier-cinquieme');
    wait(sim, 1.5);
    expect(sim.world.common.story?.scene ?? null).toBeNull();
  });

  it('devant le plan mural, celui qui le lit est à sa place pour répondre', () => {
    const { objects, points } = content.places[HAUTEFONTE]?.map ?? {};
    const plan = objects?.find((o) => o.type === 'plan-du-cinquieme');
    const landing = points?.['palier-cinquieme'];
    const part = content.places[HAUTEFONTE]?.scenes[BEFORE]?.beats
      .flatMap((b) => (b.do === 'await' ? b.parts : []))
      .find((p) => p.role === 'b');
    const reach = part?.done.find((c) => c.type === 'reach');
    if (plan === undefined || landing === undefined || reach === undefined) throw new Error('plan');
    // Un pas au sud du panneau, face à lui.
    const away = Math.hypot(plan.x - landing.x, plan.y + 1 - landing.y);
    expect(away).toBeLessThan(reach.radius ?? 0);
  });

  it('après Corbière: on repasse devant les portes, et le compte se joue pareil', () => {
    const sim = upstairs('fait');
    expect(now(sim).id).toBe(AFTER);
    expect(texts(AFTER)[0]).toContain('Vous repassez devant les portes');
    countDoors(sim);
    expect(recall(sim.world, `scenes.${HAUTEFONTE}.${AFTER}`)).toBeDefined();
    wait(sim, 1.5);
    expect(sim.world.common.story?.scene?.id).not.toBe(BEFORE);
  });

  it('laissée en plein compte pour voir Corbière, elle reprend: la seconde ne s’ajoute pas', () => {
    const sim = upstairs('ouvert');
    read(sim, awaiting(sim));
    remember(contextOf(sim), STAIRS, 'fait', 'duo');
    for (const p of [0, 1] as const) goTo(sim, p, 'arret-gare');
    wait(sim, 5);
    for (const p of [0, 1] as const) goTo(sim, p, 'palier-cinquieme');
    wait(sim, 2);
    const story = sim.world.common.story;
    expect(story?.scene?.id).toBe(BEFORE);
    expect([...(story?.queue ?? []), ...(story?.paused ?? []).map((r) => r.id)]).not.toContain(
      AFTER,
    );
  });

  it('« Aux portes » ne revient pas toujours à l’hôte: la graine tire, et le même tirage se refait', () => {
    const drawn = [1, 2, 3, 4].map((seed) => now(upstairs('ouvert', seed)).roleA);
    expect(new Set(drawn)).toEqual(new Set([0, 1]));
    expect(now(upstairs('ouvert', 1)).roleA).toBe(drawn[0]);
  });
});

describe('la fin du compte, quand l’acte 3 trouvera le bureau 512', () => {
  const FOUND = 'hautefonte.acte3.fenetre-en-trop';
  /** La scène s'arrête-t-elle dès que le fait est « fait » ? Nommer le fait ne suffit pas (T2). */
  const bounded = (when: readonly StepCondition[]): boolean =>
    when.some(
      (c) =>
        c.type === 'not' &&
        c.condition.type === 'remembered' &&
        c.condition.key === FOUND &&
        (c.condition.equals === undefined || c.condition.equals === 'fait'),
    );

  it('le contrôle exige la condition dans le bon sens', () => {
    const fact = { type: 'remembered', key: FOUND, equals: 'fait' } as const;
    expect(bounded([{ type: 'not', condition: fact }])).toBe(true);
    expect(bounded([fact])).toBe(false);
    expect(bounded([{ type: 'not', condition: { ...fact, equals: 'ouvert' } }])).toBe(false);
    expect(bounded([{ type: 'any', conditions: [{ type: 'not', condition: fact }] }])).toBe(false);
  });

  it('le jour où cette étape existe, les deux scènes sont bornées par elle', () => {
    const place = content.places[HAUTEFONTE];
    const exists = Object.values(place?.quests ?? {}).some((quest) =>
      quest.chapters.some((c) => c.steps.some((s) => s.id === 'fenetre-en-trop')),
    );
    for (const id of [BEFORE, AFTER])
      expect(bounded(place?.scenes[id]?.trigger?.when ?? []), id).toBe(exists);
  });
});
