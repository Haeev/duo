// Contrôles de textes de l'audit d'Aubrune (lot G): les répliques du quotidien suivent l'histoire
// déjà jouée (C07), les accords au joueur passent par la balise (C08), et les faits racontés ne se
// contredisent plus (C47 à C51).
import { describe, expect, it } from 'vitest';
import type { PlaceContent } from '../src/donnees/charger';
import { resolveAgreement } from '../src/simulation/dialogues/accords';
import type { Sim } from '../src/simulation/noyau/pas';
import { evaluateAll } from '../src/simulation/regles/conditions';
import { remember } from '../src/simulation/regles/memoire';
import { contentWith, contextOf, wait } from './aides-l3';
import { dataFiles, newSim } from './aides';

type Json = Record<string, unknown>;

const AUBRUNE = 'aubrune';

const content = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Json };
  settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
});

function aubrune(): PlaceContent {
  const place = content.places[AUBRUNE];
  if (place === undefined) throw new Error('Aubrune absent');
  return place;
}

/** La première réplique entendue à partir de ce nœud, dans l'état donné. */
function lineFrom(sim: Sim, dialogueId: string, start: string): string {
  const dialogue = aubrune().dialogues.find((d) => d.id === dialogueId);
  if (dialogue === undefined) throw new Error(`dialogue ${dialogueId} absent`);
  const ctx = { world: sim.world, content, actor: 0 as const };
  let id: string | null = start === '' ? dialogue.start : start;
  while (id !== null) {
    const node: (typeof dialogue.nodes)[string] | undefined = dialogue.nodes[id];
    if (node === undefined) break;
    if (node.kind === 'line') return node.text;
    if (node.kind === 'branch')
      id = node.cases.find((c) => evaluateAll(ctx, c.when))?.next ?? node.otherwise;
    else if (node.kind === 'effects') id = node.next;
    else break;
  }
  throw new Error(`${dialogueId}: pas de réplique depuis ${start}`);
}

function heard(
  dialogue: string,
  start: string,
  facts: Readonly<Record<string, string | number | boolean>>,
  minutes = 600,
): string {
  const sim = newSim(content);
  wait(sim, 0.2);
  for (const [key, value] of Object.entries(facts)) remember(contextOf(sim), key, value, 'duo');
  sim.world.minutes = minutes;
  return lineFrom(sim, dialogue, start);
}

describe('le quotidien suit l’histoire (C07)', () => {
  // [dialogue, nœud de départ, tour, fait d'histoire, ce que la réplique ne doit plus dire]
  const CASES: readonly (readonly [string, string, number, string, string])[] = [
    ['ambroise-quotidien', 'tour', 4, 'aubrune.halte.pendule', 'ne lui dis pas bonjour'],
    ['ambroise-quotidien', 'heure', 2, 'aubrune.halte.pendule', 'Sauf une'],
    ['berthe-quotidien', 'tour', 2, 'aubrune.fantome.demasque', 'farine disparaît'],
    ['berthe-quotidien', 'tour', 2, 'aubrune.fantome.fini', 'farine disparaît'],
    ['barnabe-quotidien', 'tour', 2, 'aubrune.fantome.fini', 'Je ne sais pas de quoi tu parles'],
    ['mado-secret-fers', '', 0, 'aubrune.acte3.train2', 'dans le haut pays, à la saison'],
  ];

  it.each(CASES)('%s (%s, tour %i): après « %s »', (dialogue, start, tour, fact, stale) => {
    const villager = dialogue.split('-')[0] ?? '';
    const facts = { [`aubrune.tour.${villager}`]: tour };
    expect(heard(dialogue, start, facts)).toContain(stale);
    const after = heard(dialogue, start, { ...facts, [fact]: true });
    expect(after).not.toContain(stale);
    expect(after.length).toBeLessThanOrEqual(150);
  });

  it('Léon ne dit savoir lire l’heure qu’après la leçon', () => {
    const facts = { 'aubrune.tour.leon': 1 };
    expect(heard('leon-quotidien', 'tour', facts)).not.toContain('Je sais lire l’heure');
    expect(heard('leon-quotidien', 'tour', facts)).not.toContain("Je sais lire l'heure");
    expect(heard('leon-quotidien', 'tour', { ...facts, 'aubrune.acte3.pari': 'fait' })).toContain(
      "Je sais lire l'heure",
    );
  });
});

/** Toutes les chaînes d'un fichier de données. */
function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value !== null && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
}

function textsOf(path: string): string[] {
  const file = (dataFiles() as Json)[path];
  if (file === undefined) throw new Error(`fichier ${path} absent`);
  return strings(file);
}

const dialogue = (id: string): string => `lieux/aubrune/dialogues/${id}.json`;

/**
 * Accord au joueur écrit hors balise: « tu », « toi » ou « te voilà » suivi de près d'un adjectif ou
 * d'un participe qui change avec le genre. Liste de mots, pas de grammaire: elle signale.
 */
const AGREEING = [
  'prêts?',
  'seuls?',
  'arrivée?s?',
  'resté',
  'parti',
  'contente?s?',
  'sûr',
  'forte?',
  'beau',
  'belle',
  'gentil',
  'grande?',
  'apprentie?',
  'nouveau',
  'nette?',
  'dure?',
  'fatiguée?',
  'invitée?',
  'obligée?',
  'douée?',
  'sérieux',
  'malin',
  'poli',
  'tombée?',
  'montée?',
  'assise?',
  'trempée?',
  'mouillée?',
  'venue?s?',
].join('|');
const UNTAGGED = new RegExp(
  String.raw`(?<!\p{L})(?:tu (?:n')?(?:es|étais|seras)|t'es|te voilà|toi(?:,)? tu es|vous (?:êtes|voilà))(?!\p{L})(?:\s+(?:pas|plus|juste|si|très|bien|tout|toute|trop|un peu))*\s+(?:${AGREEING})(?!\p{L})`,
  'giu',
);

// Relevé à la main (relecture du 28 décembre), accords au duo que la liste de mots ne voit pas,
// dans des fichiers hors du lot G, encore à baliser en [[duo:féminin|masculin]] (sous
// donnees/lieux/): aubrune/courses/course-du-portail.json (chacun); aubrune/jeux/repliques/
// quilles-de-la-halte.json (chacun); aubrune/dialogues/armand-secret-redactions.json (tous les
// deux), honorine-souvenir-cadeau.json (soupirants), marthe-souvenir-averse.json (contents),
// odette-secret-couverts.json (descendus), anatole-souvenir-voyage.json et anatole-souvenir-
// pluie.json (voyageurs), anatole-absence.json (le voyageur absent); aubrune/quetes/
// ceux-qui-partent.json (« Quand vous serez prêts »); aubrune/scenes/firmin-en-pantoufles.json
// (venus) et en-voiture.json (voyageurs); aubrune/dialogues/barnabe-souvenir-ami.json (je t'ai mis); train-de-nuit/quetes/terminus.json (tous les deux,
// chacun); essai-gare et essai-halte (tous les deux, voyageurs).
/** Complément « t' » avant le verbe: « je t'ai mis » s'accorde aussi (« mise »). */
const OBJECT_FIRST = /je t'ai mis(?! une?\p{Zs})(?!\p{L})[^.!?]*(?:chanson|liste|photo)/giu;

/**
 * Restes connus, hors des fichiers du lot G (à retirer d'ici quand ils seront balisés), écrits
 * « fichier: tournure ».
 */
const KNOWN: readonly string[] = [
  'lieux/aubrune/scenes/firmin-en-pantoufles.json: Vous êtes venus',
  "lieux/aubrune/dialogues/barnabe-souvenir-ami.json: Je t'ai mis dans ma chanson",
];

describe('accords au joueur (C08)', () => {
  it.each([
    ['odette-souvenir-pluie', 'dure à lire', 'dur à lire'],
    ['achille-absence', 'plus nette', 'plus net que'],
    ['achille-absence', "t'avoir rêvée", "t'avoir rêvé."],
    ['achille-don-pain-perdu', 'pas apprentie,', 'pas apprenti,'],
    ['colette-souvenir-tenue', 'juste belle', 'juste beau'],
  ])('%s s’accorde au féminin et au masculin', (id, feminine, masculine) => {
    const texts = textsOf(dialogue(id));
    const f = texts.map((t) => resolveAgreement(t, 'f', ['f', 'm'])).join(' ');
    const m = texts.map((t) => resolveAgreement(t, 'm', ['f', 'm'])).join(' ');
    expect(f).toContain(feminine);
    expect(m).toContain(masculine);
  });

  it('aucune réplique d’Aubrune n’accorde le joueur hors balise', () => {
    const found: string[] = [];
    for (const [path, file] of Object.entries(dataFiles() as Json)) {
      if (!path.startsWith('lieux/aubrune/')) continue;
      for (const text of strings(file))
        for (const match of [...text.matchAll(UNTAGGED), ...text.matchAll(OBJECT_FIRST)])
          found.push(`${path}: ${match[0]}`);
    }
    expect(found.filter((f) => !KNOWN.includes(f))).toEqual([]);
  });
});

describe('les textes ne se contredisent pas (C47 à C51)', () => {
  const all = (id: string): string => textsOf(dialogue(id)).join(' ');

  it('pas d’euros dans le courrier de 1987 (C47)', () => {
    for (const id of [
      'marthe-dette',
      'honorine-interets',
      'honorine-interets-merci',
      'honorine-interets-sinon-confiture',
    ])
      expect(all(id), id).not.toMatch(/euro/i);
    expect(all('marthe-dette')).toContain('quatre francs vingt');
  });

  it('Paulin signe après le gué (C48)', () => {
    expect(all('paulin-fete-premier-train')).not.toContain('signé le registre en arrivant');
  });

  it('Achille ne pétrit pas depuis ses huit ans (C49)', () => {
    for (const id of ['achille-souvenir-tenue', 'achille-fete-premier-train'])
      expect(all(id), id).not.toMatch(/trente ans/i);
  });

  it('Rosalie siffle l’air du carnet: deux coups et un long (C50)', () => {
    expect(all('rosalie-don-sifflet')).toContain('Deux coups et un long');
    expect(
      strings((dataFiles() as Json)['commun/carnet/air-sifflet-du-samedi.json']).join(' '),
    ).toContain('Deux coups de sifflet, une note longue');
  });

  it('Armand compte en années (C51)', () => {
    expect(all('armand-quotidien')).not.toContain("millions d'ans");
  });
});
