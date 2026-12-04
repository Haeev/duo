// L'Atelier, outil E2: `pnpm atelier journee`. Les positions viennent du vrai système des plannings;
// chaque règle du diagnostic se déclenche sur un cas fautif fabriqué dans les données et se tait
// sur le cas sain. Aucun navigateur: quelques secondes.
import { describe, expect, it } from 'vitest';
import {
  acteComplet,
  calculerJournee,
  faitsDArrivee,
  plages,
  svgJournee,
  texteJournee,
  type Journee,
} from '../outils/atelier/journee';
import { loadContent, type Content, type PlaceContent } from '../src/donnees/charger';
import { gameDataFiles } from './aides';

type Json = Record<string, unknown>;

const LIEU = 'aubrune';
const HEURES = [6, 12, 21] as const;

function journee(content: Content, moment: Json = {}, pas = 120): Journee {
  const complet = {
    acte: acteComplet(content, LIEU),
    faits: faitsDArrivee(content, LIEU),
    ...moment,
  };
  return calculerJournee(content, LIEU, { moment: complet, pas, heures: HEURES });
}

/**
 * Le contenu du jeu chargé, puis retouché en mémoire: le chargeur refuserait ces défauts (c'est
 * son rôle), l'outil doit pourtant les voir si une donnée ou le moteur les produisait.
 */
function contenuRetouche(retouche: (place: PlaceContent) => void): Content {
  const c = loadContent(gameDataFiles());
  const place = c.places[LIEU];
  if (place === undefined) throw new Error('lieu absent');
  retouche(place);
  return c;
}

/** Un seul poste pour la journée entière (le planning reste sans trou). */
function poster(place: PlaceContent, id: string, point: string, activity: string): void {
  const life = place.villagers.find((v) => v.id === id)?.life;
  if (life === undefined) throw new Error(`habitant sans vie: ${id}`);
  life.schedule = [{ from: 0, to: 1440, at: { point }, activity, gesture: null }];
}

const content = loadContent(gameDataFiles());

describe('journée des habitants', () => {
  it('lit les positions du vrai planning: Odette tient son épicerie le jour, Marthe dort couchée la nuit', () => {
    const j = journee(content);
    expect(j.habitants).toHaveLength(content.places[LIEU]?.villagers.length ?? -1);
    const odette = j.habitants
      .find((h) => h.id === 'odette')
      ?.positions.find((p) => p.minutes === 720);
    expect(odette?.activite).toBe('tenir-l-epicerie');
    expect(odette?.interieur).not.toBeNull();
    const marthe = j.habitants
      .find((h) => h.id === 'marthe')
      ?.positions.find((p) => p.minutes === 0);
    expect(marthe?.pose).toBe('lie');
    expect(j.echantillons).toEqual(expect.arrayContaining([360, 720, 1260]));
  });

  it('range les positions en plages et écrit le tableau', () => {
    const j = journee(content);
    const odette = j.habitants.find((h) => h.id === 'odette');
    const p = odette === undefined ? [] : plages(odette, j.pas);
    expect(p[0]?.de).toBe(0);
    expect(p[p.length - 1]?.a).toBe(1440);
    expect(texteJournee(j)).toContain('tenir-l-epicerie');
  });

  it('dessine une planche par heure, avec le prénom de chacun', () => {
    const svg = svgJournee(content, journee(content));
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('Odette');
    expect(svg.match(/font-size="18"/g)?.length).toBe(HEURES.length);
  });

  it('signale ceux qui dorment debout et ceux qui attendent toute la journée', () => {
    const c = contenuRetouche((place) => {
      poster(place, 'achille', 'gr4', 'dormir');
      poster(place, 'rosalie', 'quai', 'attendre-le-depart');
    });
    const j = journee(c);
    expect(j.constats.some((x) => x.regle === 'dort-debout' && x.habitant === 'achille')).toBe(
      true,
    );
    expect(j.constats.some((x) => x.regle === 'sans-occupation' && x.habitant === 'rosalie')).toBe(
      true,
    );
    expect(j.constats.some((x) => x.regle === 'dort-debout' && x.habitant === 'marthe')).toBe(
      false,
    );
  });

  it('la nuit, personne ne dort debout: couché dans son lit ou rentré chez soi, porte close', () => {
    const j = journee(content);
    expect(j.constats.filter((x) => x.regle === 'dort-debout')).toEqual([]);
    const achille = j.habitants
      .find((h) => h.id === 'achille')
      ?.positions.find((p) => p.minutes === 0);
    expect(achille?.ici).toBe(false);
    expect(achille?.ou).toContain('porte close');
    expect(achille?.activite).toBe('dormir');
  });

  it('signale deux habitants sur la même case', () => {
    const c = contenuRetouche((place) => {
      poster(place, 'honorine', 'pl', 'attendre-ici');
      poster(place, 'odette', 'pl', 'attendre-ici');
    });
    const j = journee(c);
    expect(j.constats.some((x) => x.regle === 'meme-case' && x.habitant.includes('honorine'))).toBe(
      true,
    );
  });

  it('signale un habitant sur une case pleine', () => {
    const c = contenuRetouche((place) => {
      const mur = place.map.blocked[0];
      if (mur === undefined) throw new Error('carte sans zone bloquée');
      place.map.points.piege = { x: mur.x + 0.5, y: mur.y + 0.5 };
      poster(place, 'honorine', 'piege', 'attendre-ici');
    });
    const j = journee(c);
    expect(j.constats.some((x) => x.regle === 'case-pleine' && x.habitant === 'honorine')).toBe(
      true,
    );
  });

  it('signale un habitant dans un intérieur dont la porte est fermée, et se tait quand elle est ouverte', () => {
    const ferme = contenuRetouche((place) => {
      const porte = place.map.doors?.['porte-fournil'];
      if (porte === undefined) throw new Error('porte-fournil absente');
      porte.opens = [{ type: 'remembered', key: 'essai.jamais' }];
    });
    const dedans = (j: Journee): boolean =>
      j.constats.some((x) => x.regle === 'porte-fermee' && x.habitant === 'achille');
    expect(dedans(journee(ferme))).toBe(true);
    expect(dedans(journee(content))).toBe(false);
  });

  it('refuse un lieu inconnu et un pas absurde', () => {
    expect(() =>
      calculerJournee(content, 'nulle-part', { moment: {}, pas: 60, heures: [6] }),
    ).toThrow(/lieu inconnu/);
    expect(() => calculerJournee(content, LIEU, { moment: {}, pas: 1, heures: [6] })).toThrow(
      /--pas/,
    );
  });
});
