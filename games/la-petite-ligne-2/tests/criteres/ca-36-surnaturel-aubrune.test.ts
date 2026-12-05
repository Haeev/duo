// CA-36 (cahier 0.4.2, arbitrage du client du 5 décembre 2026): jusqu'au dénouement de l'acte 3,
// aucun fantôme ni esprit n'apparaît à Aubrune. Le MOT « fantôme » reste permis pour une rumeur que
// l'histoire dément: la suite « Le fantôme du moulin » (`quetes/le-fantome-du-moulin.json`)
// s'ouvre à l'étape `registre-plein` de l'acte 3, donc avant le dénouement (`depart`); le « géant
// pâle » est Barnabé Tixier, apprenti boulanger timide, démasqué à la fin de la suite.
//
// Le test garde deux choses distinctes:
//  1. aucune VRAIE apparition: aucune entité, scène, habitant, véhicule, bâtiment, intérieur,
//     événement ni commerce ne porte un identifiant ou un type de fantôme ou d'esprit (seuls les
//     identifiants de la rumeur, listés plus bas, sont admis, et les clés `aubrune.fantome.*` de
//     sa mémoire);
//  2. le mot dans les textes montrés au joueur: seulement dans les répliques de la liste
//     TOLERATED_TEXTS (par fichier, avec le nombre d'occurrences). Une nouvelle réplique, ou une
//     occurrence de plus, fait échouer le test: elle oblige à relire et à justifier la liste.
import { describe, expect, it } from 'vitest';
import { dataWhere, nodes, type Json } from './outils';

const FORBIDDEN = /fant[oô]me|spectre|\besprits?\b|revenants?\b/i;

const files = dataWhere(
  (p) =>
    p.startsWith('lieux/aubrune/') &&
    p !== 'lieux/aubrune/carte.json' &&
    p !== 'lieux/aubrune/plan.json',
);

/** Dossiers où vivent les entités: aucun mot interdit n'y est admis, même dans un identifiant. */
const ENTITY_DIRS = /^lieux\/aubrune\/(?!quetes\/|dialogues\/|scenes\/)/;

/** Champs qui nomment ou relient du contenu (jamais montrés au joueur). */
const IDENTIFIER_FIELDS = new Set(['key', 'id', 'next', 'dialogue', 'quest', 'step']);

/** Identifiants et fichiers de la rumeur du moulin (démentie par l'histoire), admis tels quels. */
const RUMOR_IDS = new Set([
  'le-fantome-du-moulin',
  'berthe-fantome',
  'berthe-souvenir-fantome',
  'fantome',
  'n3-fantome-1',
]);
const RUMOR_FILES = new Set([
  'lieux/aubrune/quetes/le-fantome-du-moulin.json',
  'lieux/aubrune/dialogues/berthe-fantome.json',
  'lieux/aubrune/dialogues/berthe-souvenir-fantome.json',
]);
const RUMOR_KEY_PREFIX = 'aubrune.fantome.';

/**
 * Répliques tolérées (texte montré au joueur), par fichier, avec le nombre d'occurrences.
 * Rumeur démentie par la suite du moulin (la forme est Barnabé, un apprenti en chair et en os):
 *  - scenes/le-geant-pale, scenes/la-tete-haute, quetes/le-fantome-du-moulin (titre et objectif),
 *    dialogues/berthe-fantome, berthe-brioche, berthe-souvenir-fantome, jeanne-geant, leon-geant.
 * Hors rumeur, figures de style ou négations (« il n'y a pas de fantômes ici »), sans apparition:
 *  - dialogues/solange-souvenir-veille (« un spectre », dit pour rire à la joueuse),
 *    lucie-quotidien (Jeanne « fabrique des fantômes »: des photographies),
 *    leon-fete-lumignons et jeanne-fete-lumignons (ils disent qu'il n'y en a pas).
 */
const TOLERATED_TEXTS: Readonly<Record<string, number>> = {
  'lieux/aubrune/scenes/le-geant-pale.json': 2,
  'lieux/aubrune/scenes/la-tete-haute.json': 1,
  'lieux/aubrune/quetes/le-fantome-du-moulin.json': 2,
  'lieux/aubrune/dialogues/berthe-fantome.json': 2,
  'lieux/aubrune/dialogues/berthe-brioche.json': 1,
  'lieux/aubrune/dialogues/berthe-souvenir-fantome.json': 1,
  'lieux/aubrune/dialogues/jeanne-geant.json': 2,
  'lieux/aubrune/dialogues/leon-geant.json': 1,
  'lieux/aubrune/dialogues/solange-souvenir-veille.json': 1,
  'lieux/aubrune/dialogues/lucie-quotidien.json': 1,
  'lieux/aubrune/dialogues/leon-fete-lumignons.json': 1,
  'lieux/aubrune/dialogues/jeanne-fete-lumignons.json': 1,
};

interface Hit {
  readonly file: string;
  readonly where: string;
  readonly value: string;
  readonly identifier: boolean;
}

function scan(): Hit[] {
  const hits: Hit[] = [];
  for (const [file, content] of files) {
    for (const { path, node } of nodes(content)) {
      if (typeof node !== 'string' || path.endsWith('/pourquoi')) continue;
      if (!FORBIDDEN.test(node)) continue;
      const last = path.split('/').pop() ?? '';
      hits.push({
        file,
        where: path,
        value: node.slice(0, 70),
        identifier: IDENTIFIER_FIELDS.has(last),
      });
    }
    if (FORBIDDEN.test(file))
      hits.push({ file, where: '(nom de fichier)', value: file, identifier: true });
  }
  return hits;
}

const isRumorIdentifier = (h: Hit): boolean =>
  h.value.startsWith(RUMOR_KEY_PREFIX) || RUMOR_IDS.has(h.value) || RUMOR_FILES.has(h.file);

const show = (hits: Hit[]): string[] => hits.map((h) => `${h.file} ${h.where} | ${h.value}`);

/** Compte des occurrences en texte montré, par fichier. */
function textCounts(hits: readonly Hit[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const h of hits) if (!h.identifier) counts[h.file] = (counts[h.file] ?? 0) + 1;
  return counts;
}

describe('CA-36: pas de fantôme ni d’esprit à Aubrune avant le dénouement', () => {
  it('la suite « Le fantôme du moulin » s’ouvre à l’acte 3, avant le dénouement (constat)', () => {
    const quests = dataWhere((p) => p.startsWith('lieux/aubrune/quetes/'));
    const ghost = quests.find(([p]) => p.endsWith('le-fantome-du-moulin.json'))?.[1] as Json;
    const main = quests.find(([p]) => p.endsWith('ceux-qui-partent.json'))?.[1] as {
      chapters: { steps: { id: string }[] }[];
    };
    const steps = main.chapters.flatMap((c) => c.steps.map((s) => s.id));
    const requires = (ghost.requires as { quest: string; step: string }[])[0];
    expect(requires?.quest).toBe('ceux-qui-partent');
    expect(steps.indexOf(requires?.step ?? '')).toBeGreaterThan(-1);
    expect(steps.indexOf(requires?.step ?? '')).toBeLessThan(steps.indexOf('depart'));
  });

  it('aucune entité, scène ou habitant de type fantôme ou esprit: seuls les identifiants de la rumeur sont admis', () => {
    const hits = scan().filter((h) => h.identifier);
    expect(hits.length).toBeGreaterThan(10);
    // Une vraie apparition serait un habitant, un véhicule, un bâtiment, un intérieur, un
    // événement ou un commerce: aucun mot interdit hors des clés de mémoire `aubrune.fantome.*`.
    const inEntities = hits.filter((h) => ENTITY_DIRS.test(h.file) && !isRumorIdentifier(h));
    expect(show(inEntities)).toEqual([]);
    // Dans les suites, dialogues et scènes: seuls les identifiants de la rumeur.
    expect(show(hits.filter((h) => !isRumorIdentifier(h)))).toEqual([]);
  });

  it('le mot n’apparaît dans les textes montrés que dans les répliques tolérées (liste commentée)', () => {
    expect(textCounts(scan())).toEqual(TOLERATED_TEXTS);
  });

  it('le garde-fou attrape une apparition factice et une réplique de trop', () => {
    const fakeEntity: Hit = {
      file: 'lieux/aubrune/habitants/fantome-de-la-gare.json',
      where: '(nom de fichier)',
      value: 'lieux/aubrune/habitants/fantome-de-la-gare.json',
      identifier: true,
    };
    expect(ENTITY_DIRS.test(fakeEntity.file) && !isRumorIdentifier(fakeEntity)).toBe(true);
    const extra: Hit = {
      file: 'lieux/aubrune/dialogues/paulin-quotidien.json',
      where: '/nodes/x/text',
      value: 'Un fantôme',
      identifier: false,
    };
    expect(textCounts([...scan(), extra])).not.toEqual(TOLERATED_TEXTS);
  });

  it('la rumeur est démentie: la suite du moulin se conclut par le démasquage et l’explication', () => {
    const questFile = files.find(([p]) => p === 'lieux/aubrune/quetes/le-fantome-du-moulin.json');
    const quest = questFile?.[1] as {
      chapters: { steps: { id: string; onDone: Json[] }[] }[];
    };
    const allSteps = quest.chapters.flatMap((c) => c.steps);
    const last = allSteps[allSteps.length - 1];
    expect(last?.id).toBe('brioche');
    expect((last?.onDone ?? []).map((e) => String(e.key))).toContain('aubrune.fantome.fini');
    // La scène qui démasque existe et inscrit le démasquage dans la mémoire.
    const unmask = files.find(([p]) => p === 'lieux/aubrune/scenes/la-main-dans-la-pate.json');
    const strings = [...nodes(unmask?.[1])]
      .map((v) => v.node)
      .filter((n): n is string => typeof n === 'string');
    expect(strings).toContain('aubrune.fantome.demasque');
    // La forme est un habitant réel (Barnabé), jamais une entité surnaturelle.
    expect(files.some(([p]) => p === 'lieux/aubrune/habitants/barnabe.json')).toBe(true);
  });
});
