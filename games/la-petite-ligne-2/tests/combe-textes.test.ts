// Les huit textes à lire de Combe-Veilleuse (textes-a-lire.md), sur la vraie carte: un joueur se
// place devant le meuble, le jeu ouvre la carte de lecture, au bon titre et au bon texte.
import { beforeAll, describe, expect, it } from 'vitest';
import { readCard } from '../src/interface/rue/modele';
import { aimOf } from '../src/simulation/briques/visee';
import { idleInput } from '../src/simulation/noyau/entrees';
import { createPlaceState } from '../src/simulation/noyau/monde';
import { step } from '../src/simulation/noyau/pas';
import { newSim } from './aides';
import { buildCombe, COMBE, type Combe } from './aides-combe';
import { put } from './aides-noyau';

/** Meuble posé, sa fiche, le verbe, le titre, les lignes du texte (`~`: une espace insécable). */
const CARDS: readonly (readonly [string, string, string, string, readonly string[]])[] = [
  [
    'quai-horaire',
    'combe-horaire-du-quai',
    "Lire l'horaire",
    'Horaire des trains',
    [
      'Compagnie de la Petite Ligne',
      'Combe-Veilleuse, départs',
      '',
      '7~h~05~: Aubrune, Hautefonte',
      '12~h~40~: Aubrune',
      '17~h~50~: Aubrune, Hautefonte',
      '',
      'Se présenter cinq minutes avant.',
      '',
      'Une bande de papier, collée de travers~:',
      '« SERVICE SUSPENDU LE 14 OCTOBRE 1987 »',
    ],
  ],
  [
    'porte-panneau',
    'combe-tableau-des-habitants',
    'Lire les plaques',
    'Nos habitants',
    [
      'Trente et un emplacements.',
      "Quatre plaques d'émail encore vissées~:",
      '',
      '« ARNAUD, facteur »',
      '« BASTIDE, tabac »',
      "Deux autres, illisibles~: l'émail a sauté.",
      '',
      'Partout ailleurs, des trous de vis.',
    ],
  ],
  [
    'poste-panneau',
    'combe-affiche-reunion',
    "Lire l'affiche",
    'Réunion publique',
    [
      'Commune de Combe-Veilleuse',
      '',
      'LE BRUIT DE NUIT',
      '',
      'Vendredi 6 septembre 1991, 20~h~30,',
      'salle des Tilleuls.',
      'Plusieurs plaintes ont été reçues.',
      'La docteure Maury donnera son avis.',
      '',
      'Merci de venir reposés.',
    ],
  ],
  [
    'placette-panneau',
    'combe-avis-de-la-placette',
    'Lire les avis',
    'Avis de la commune',
    [
      'M. Gouin allume les veilleuses de la',
      'Grand-Rue à 20~h~30. Prière de ne pas',
      'les souffler en passant.',
      '',
      'Punaisé dans un coin, à la main~:',
      '« Réunion sur le bruit, vendredi.',
      "L'affiche est à la poste. »",
    ],
  ],
  [
    'cour-boite',
    'combe-boite-de-la-gare',
    'Regarder la boîte',
    'Boîte de la gare',
    [
      'DERNIÈRE LEVÉE~: 14~H',
      'Le courrier part par le train.',
      '',
      "Coincé dans la fente, le coin d'une carte postale dépasse.",
    ],
  ],
  [
    'poste-boite',
    'combe-boite-de-la-poste',
    'Regarder la boîte',
    'Boîte de la poste',
    [
      'Une étiquette jaunie~:',
      '« Levée le mardi et le vendredi. »',
      '',
      'Les deux jours sont barrés, du même trait.',
    ],
  ],
  [
    'porte-borne',
    'combe-borne-de-la-porte-basse',
    'Lire la borne',
    'Borne',
    ['5', '', 'Aucun nom de village.', 'Ici, tout le monde savait lequel.'],
  ],
  [
    'fete-affiche',
    'combe-affiche-du-bal',
    "Lire l'affiche",
    'Bal de clôture',
    [
      'BAL DE CLÔTURE',
      '',
      'Kiosque des Tilleuls, 14 octobre 1987.',
      "La Lyre de Combe jouera jusqu'à la dernière valse.",
      '',
      'Apportez vos chaises.',
    ],
  ],
];

let combe: Combe;
beforeAll(async () => {
  combe = await buildCombe();
});

describe('les textes à lire de Combe-Veilleuse', () => {
  it.each(CARDS)('%s', (id, sheet, verb, title, lines) => {
    const { content, place } = combe;
    const object = place.map.objects.find((o) => o.id === id);
    if (object === undefined) throw new Error(`${id} n'est pas posé`);
    expect(object.type).toBe(sheet);
    const sim = newSim(content);
    const { world } = sim;
    world.places[COMBE] = createPlaceState(content, place);
    world.common.place = COMBE;
    world.common.phase = 'day';
    world.common.travel = null;
    // Devant la façade: au sud (rotation 0) ou à l'est (1), tourné vers le meuble.
    const east = object.rotation === 1;
    put(
      sim,
      0,
      object.x + (east ? 1 : 0),
      object.y + (east ? 0 : 1),
      east ? Math.PI : -Math.PI / 2,
    );
    put(sim, 1, 73, 209, 0);
    expect(aimOf(sim, 0)).toMatchObject({ id, verb, refusal: null });
    step(sim, [idleInput(0), idleInput(0)], [{ player: 0, intent: { type: 'act' } }]);
    const opened = sim.events.find((e) => e.type === 'read_opened');
    if (opened?.type !== 'read_opened') throw new Error('rien ne s’ouvre');
    expect(readCard(content, opened.prop, opened.variant)).toEqual({
      title,
      text: lines.join('\n').replaceAll('~', '\u00a0'),
    });
  });
});
