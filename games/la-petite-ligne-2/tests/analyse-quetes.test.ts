// Analyse statique des quêtes (`pnpm analyser quetes`): chaque règle se déclenche sur son cas
// fautif et se tait sur le cas sain. Données factices ajoutées à la gare d'essai (départ des tests).
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent, type Content } from '../src/donnees/charger';
import { analyserQuetes, type Constat } from '../outils/analyse';
import { chargerReglages } from '../outils/analyse/donnees';
import type { Regle } from '../outils/analyse/regles';
import { dataFiles } from './aides';

type Json = Record<string, unknown>;

const LIEU = 'essai-gare';
const CHEFFE = 'cheffe-de-gare';

function etape(id: string, done: Json[], plus: Json = {}): Json {
  return {
    id,
    objective: `Étape factice ${id}.`,
    doneText: `Étape factice ${id} finie.`,
    target: null,
    done,
    together: false,
    onStart: [],
    onDone: [],
    ...plus,
  };
}

function quete(id: string, kind: 'main' | 'side', steps: Json[]): Json {
  return {
    schema: 1,
    id,
    kind,
    title: `Essai ${id}`,
    giver: CHEFFE,
    requires: [],
    chapters: [{ id: 'unique', title: 'Unique', steps }],
  };
}

function ligne(texte: string, next: string | null, speaker = CHEFFE): Json {
  return { kind: 'line', speaker, text: texte, emote: null, next };
}

function dialogue(
  id: string,
  villager: string,
  priority: number,
  plus: { when?: Json[]; once?: 'duo' | null; start?: string; nodes?: Json } = {},
): Json {
  return {
    schema: 1,
    id,
    villager,
    priority,
    when: plus.when ?? [],
    once: plus.once ?? null,
    start: plus.start ?? 'fin',
    nodes: plus.nodes ?? { fin: ligne('Bonjour.', null, villager) },
  };
}

/** Un choix dont la sortie `non` finit le dialogue (`ferme`) ou passe aussi par `fin`. */
function porte(id: string, priority: number, ferme: boolean): Json {
  return dialogue(id, CHEFFE, priority, {
    once: 'duo',
    start: 'choix',
    nodes: {
      choix: {
        kind: 'choice',
        options: [
          { id: 'oui', text: 'Oui.', when: [], effects: [], next: 'fin' },
          { id: 'non', text: 'Non.', when: [], effects: [], next: ferme ? null : 'fin' },
        ],
      },
      fin: ligne('Entendu.', null),
    },
  });
}

const vrai = (cle: string, equals: unknown): Json => ({ type: 'remembered', key: cle, equals });
const sac = (item: string): Json => ({ type: 'item_in_bag', item, count: 1 });
const don = (item: string): Json => ({ type: 'give_item', item, count: 1 });

const QUETES: Json[] = [
  // Planche: vendue seulement à Aubrune, hors d'atteinte depuis la gare d'essai.
  quete('ko-obtenable', 'side', [etape('planche', [sac('planche')])]),
  // Le défaut des ronces: on arrache au printemps, mais les mûres ne viennent qu'en été et en automne.
  quete('ko-saison', 'main', [etape('arracher', [sac('mures')])]),
  // Coquelicot: printemps et été; ouverte au printemps, l'étape pourrait tomber en automne.
  quete('ko-saison-variable', 'side', [etape('cueillir', [sac('coquelicot')])]),
  // Le point de fouille demande une bêche, que rien ne donne ni ne vend ici.
  quete('ko-outil', 'side', [
    etape('fouiller', [{ type: 'harvested', objects: ['point-de-fouille'] }]),
  ]),
  // Le repère mène au tas de bois, l'étape se fait au guichet.
  quete('ko-cible', 'side', [
    etape('guichet', [{ type: 'reach', point: 'guichet', who: 'one' }], {
      target: { point: 'bois' },
    }),
  ]),
  // `d-masque` passe toujours avant `d-cache`: Odilon ne dit jamais ce que l'étape attend.
  quete('ko-habitant', 'side', [
    etape('odilon', [{ type: 'talked', dialogue: 'd-cache', node: 'fin' }]),
  ]),
  // Six objets d'un coup, cinq cases de barre et aucun sac assuré (objets sans lien avec les autres
  // cas: un don devient une source).
  quete('ko-place', 'side', [
    etape('cadeaux', [sac('pomme')], {
      onDone: ['pomme', 'pain', 'buche', 'pierre', 'ficelle', 'graines-carotte'].map(don),
    }),
  ]),
  // `d-porte` se joue une fois: la sortie `non` le clôt sans passer par `fin`.
  quete('ko-porte-fermee', 'side', [
    etape('choisir', [{ type: 'talked', dialogue: 'd-porte', node: 'fin' }]),
  ]),
  // La ligne d'objectif, et elle seule, envoie vers un point emmuré ou un habitant qui s'y tient.
  quete('ko-cible-ligne', 'side', [
    etape('pomme', [sac('pomme')], {
      objectives: [{ when: [sac('pomme')], text: 'Va au mur.', target: { point: 'guichet' } }],
    }),
  ]),
  quete('ko-habitant-ligne', 'side', [
    etape('pomme', [sac('pomme')], {
      objectives: [{ when: [sac('pomme')], text: 'Va le voir.', target: { villager: 'odilon' } }],
    }),
  ]),
  quete('ko-a-deux', 'side', [etape('ensemble', [sac('pomme')], { together: true })]),
  // Son `doneText` est retiré une fois les données chargées: le chargement le réclame.
  quete('ko-avis-muet', 'side', [etape('taire', [sac('pomme')])]),
  // Le cas sain de chaque règle, en une suite.
  quete('saine', 'main', [
    etape('pomme', [sac('pomme')], { onDone: [don('pomme')] }),
    etape('guichet', [{ type: 'reach', point: 'guichet', who: 'one' }], {
      target: { point: 'guichet' },
    }),
    etape('livrer', [{ type: 'deliver', item: 'pomme', count: 1, villager: CHEFFE }], {
      target: { villager: CHEFFE },
    }),
    etape('parler', [{ type: 'talked', dialogue: 'd-ok', node: 'fin' }]),
    etape('choisir', [{ type: 'talked', dialogue: 'd-porte-ok', node: 'fin' }]),
    etape('couper', [{ type: 'harvested', objects: ['chene'] }]),
  ]),
];

const DIALOGUES: Json[] = [
  dialogue('d-masque', 'odilon', 50),
  dialogue('d-cache', 'odilon', 5),
  dialogue('d-ok', CHEFFE, 1),
  porte('d-porte', 3, true),
  porte('d-porte-ok', 4, false),
  // Fait que personne n'écrit, contre un fait écrit par la suite d'essai. Le chargement le refuse
  // aussi (BS20): la condition s'ajoute donc une fois les données chargées.
  dialogue('d-orphelin', CHEFFE, 2),
  dialogue('d-fait-ok', CHEFFE, 2, { when: [vrai('essai-gare.sonnerie', 'finie')] }),
];

let constats: readonly Constat[] = [];

function de(regle: Regle, quete: string): readonly Constat[] {
  return constats.filter((c) => c.regle === regle && c.quete === quete);
}

/** Un point hors de la carte et un habitant qui s'y tient, visés par les seules lignes d'objectif. */
function murer(content: Content): void {
  const lieu = content.places[LIEU];
  const modele = lieu?.villagers.find((v) => v.id === 'odilon');
  if (lieu === undefined || modele === undefined) throw new Error(LIEU);
  Object.assign(lieu.map.points, { emmure: { x: -50, y: -50 } });
  const immobile = { ...modele, id: 'emmuree', stands: 'emmure' };
  Reflect.deleteProperty(immobile, 'life');
  (lieu.villagers as unknown[]).push(immobile);
  const viser = (quete: string, target: Json): void => {
    const ligne = lieu.quests[quete]?.chapters[0]?.steps[0]?.objectives?.[0];
    if (ligne === undefined) throw new Error(quete);
    Object.assign(ligne, { target });
  };
  viser('ko-cible-ligne', { point: 'emmure' });
  viser('ko-habitant-ligne', { villager: 'emmuree' });
}

beforeAll(() => {
  const files = dataFiles();
  for (const q of QUETES) files[`lieux/${LIEU}/quetes/${String(q.id)}.json`] = q;
  for (const d of DIALOGUES) files[`lieux/${LIEU}/dialogues/${String(d.id)}.json`] = d;
  const content = loadContent(files);
  content.places[LIEU]?.dialogues
    .find((d) => d.id === 'd-orphelin')
    ?.when.push({ type: 'remembered', key: 'essai-gare.analyse.inconnu', equals: true });
  const muette = content.places[LIEU]?.quests['ko-avis-muet']?.chapters[0]?.steps[0];
  if (muette !== undefined) Reflect.deleteProperty(muette, 'doneText');
  murer(content);
  constats = analyserQuetes(content, LIEU, null, chargerReglages()).constats;
});

describe('analyse des quêtes', () => {
  it.each([
    ['obtenable', 'ko-obtenable', 'erreur'],
    ['saison', 'ko-saison', 'erreur'],
    ['saison-variable', 'ko-saison-variable', 'alerte'],
    ['outil', 'ko-outil', 'alerte'],
    ['cible', 'ko-cible', 'alerte'],
    ['cible', 'ko-cible-ligne', 'alerte'],
    ['habitant', 'ko-habitant-ligne', 'alerte'],
    ['habitant', 'ko-habitant', 'alerte'],
    ['place', 'ko-place', 'alerte'],
    ['porte-fermee', 'ko-porte-fermee', 'alerte'],
    ['a-deux', 'ko-a-deux', 'info'],
    ['avis-muet', 'ko-avis-muet', 'alerte'],
  ] as const)('%s se déclenche sur %s', (regle, id, gravite) => {
    const trouves = de(regle, id);
    expect(trouves.length, JSON.stringify(constats.filter((c) => c.quete === id))).toBeGreaterThan(
      0,
    );
    expect(trouves[0]?.gravite).toBe(gravite);
    for (const c of trouves) {
      expect(c.quoi.length).toBeGreaterThan(0);
      expect(c.pourquoi.length).toBeGreaterThan(0);
      expect(c.comment.length).toBeGreaterThan(0);
    }
  });

  it('reproduit le défaut des ronces: aucune mûre au printemps, une attente chiffrée', () => {
    const [c] = de('saison', 'ko-saison');
    expect(c?.etape).toBe('arracher');
    expect(c?.quoi).toMatch(/attend 14 jour/);
    expect(c?.pourquoi).toMatch(/Ronces/);
  });

  it("dit un fait lu que rien n'écrit, et se tait sur un fait écrit", () => {
    const sujets = constats.filter((c) => c.regle === 'fait-orphelin').map((c) => c.sujet);
    expect(sujets).toContain('fait essai-gare.analyse.inconnu');
    expect(sujets).not.toContain('fait essai-gare.sonnerie');
  });

  it('se tait sur la suite saine', () => {
    expect(constats.filter((c) => c.quete === 'saine')).toEqual([]);
  });
});
