// L'Atelier, outil E2: `pnpm atelier graphe quetes`. Le graphe relie les suites par ce qui les
// ouvre, chaque étape dit ce qu'elle demande et débloque, les jours viennent de l'analyse E1.
// Un exemplaire factice ajouté aux données apparaît sans autre changement. Quelques secondes.
import { describe, expect, it } from 'vitest';
import {
  construireGraphe,
  markdownGraphe,
  svgEtapes,
  svgSuites,
  texteGraphe,
} from '../outils/atelier/graphe';
import { chargerReglages } from '../outils/analyse/donnees';
import { loadContent } from '../src/donnees/charger';
import { gameDataFiles } from './aides';

const HORIZON = chargerReglages().horizon.jours;
const content = loadContent(gameDataFiles());
const g = construireGraphe(content, 'aubrune', HORIZON);

describe('graphe des quêtes', () => {
  it('relie les suites principales et donne leurs jours au plus tôt', () => {
    const suite = (id: string) => g.suites.find((s) => s.id === id);
    expect(g.suites).toHaveLength(Object.keys(content.places.aubrune?.quests ?? {}).length);
    expect(suite('la-minute-d-ecart')?.ouvertures.map((o) => o.quete)).toContain(
      'le-train-de-5h12',
    );
    expect(suite('le-train-de-5h12')?.ouvre).toContain('la-minute-d-ecart');
    expect(suite('ceux-qui-partent')?.ouverte).toBeGreaterThanOrEqual(1);
    expect(suite('la-nuit-des-lumignons')?.ouvertures[0]?.sorte).toBe('evenement');
  });

  it('dit ce que chaque étape demande et débloque', () => {
    const etape = g.suites
      .find((s) => s.id === 'le-train-de-5h12')
      ?.chapitres.flatMap((c) => c.etapes)
      .find((e) => e.id === 'abattre');
    expect(etape?.demande.join()).toContain('remettre 6 buche à basile');
    expect(etape?.debloque.join()).toContain('donne 8 planche');
    expect(etape?.apres.length).toBeGreaterThan(0);
  });

  it('écrit le texte, le Markdown et les deux SVG', () => {
    expect(texteGraphe(g)).toContain('la-minute-d-ecart');
    expect(markdownGraphe(g)).toContain('| Étape | Après | Demande | Débloque |');
    expect(svgSuites(g)).toContain('Ceux qui partent');
    expect(svgEtapes(g, 'le-train-de-5h12')).toContain('potager');
    expect(() => svgEtapes(g, 'nulle')).toThrow(/suite inconnue/);
  });

  it('prend une suite factice ajoutée aux données', () => {
    const files = gameDataFiles();
    files['lieux/aubrune/quetes/la-factice.json'] = {
      schema: 1,
      id: 'la-factice',
      kind: 'side',
      title: 'La factice',
      giver: null,
      requires: [{ type: 'quest_step', quest: 'la-baronne' }],
      chapters: [
        {
          id: 'unique',
          title: 'Unique',
          steps: [
            {
              id: 'ensemble',
              objective: 'Retrouvez-vous.',
              target: null,
              done: [{ type: 'together' }],
              together: true,
              onStart: [],
              onDone: [],
            },
          ],
        },
      ],
    };
    const autre = construireGraphe(loadContent(files), 'aubrune', HORIZON);
    expect(autre.suites.find((s) => s.id === 'la-factice')?.ouvertures[0]?.quete).toBe(
      'la-baronne',
    );
  });

  it('refuse un lieu inconnu', () => {
    expect(() => construireGraphe(content, 'nulle-part', HORIZON)).toThrow(/lieu inconnu/);
  });
});
