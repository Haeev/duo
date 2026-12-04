// L'Atelier, outil C2: le catalogue des meubles. L'index versionné est à jour, le contrôle des
// fiches attrape une fiche factice fausse et se tait sur une fiche juste, l'assise lue sous Node
// est celle du rendu, et la salle d'exposition de la page se charge avec les données du jeu. Les
// planches elles-mêmes se rendent dans Chromium (`pnpm atelier catalogue`), hors de la suite.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  controlerEntree,
  type DonneesCatalogue,
  entreeDe,
  entreesCatalogue,
  filtrer,
  INDEX,
  indexMarkdown,
  lireDonneesCatalogue,
  lireFicheCatalogue,
  planches,
} from '../outils/atelier/catalogue';
import { showroom } from '../src/atelier/catalogue';
import { loadContent } from '../src/donnees/charger';
import { decorSeats } from '../src/rendu/lieu/decors-manifeste';
import { gameDataFiles } from './aides';

const donnees = lireDonneesCatalogue();
const entrees = entreesCatalogue(donnees);

/** Les données du catalogue avec une fiche et un modèle factices de plus. */
function avec(
  id: string,
  fiche: unknown,
  modele: DonneesCatalogue['modeles'][string],
): DonneesCatalogue {
  return {
    ...donnees,
    fiches: new Map([...donnees.fiches, [id, lireFicheCatalogue(id, fiche)]]),
    modeles: { ...donnees.modeles, [`modele-${id}`]: modele },
  };
}

function regles(id: string, d: DonneesCatalogue): string[] {
  return controlerEntree(entreeDe(id, d), d.mesures).map((c) => c.regle);
}

describe('atelier: catalogue des meubles', () => {
  it('l’index versionné est à jour (pnpm atelier catalogue --index)', () => {
    expect(readFileSync(INDEX, 'utf8')).toBe(indexMarkdown(entrees));
    expect(entrees.length).toBe(donnees.fiches.size);
  });

  it('le contrôle attrape une fiche fausse à l’œil', () => {
    // Une table qui se déclare siège, un baquet de 2 m, un plateau plus grand et plus haut que
    // le modèle, un modèle qui déborde de sa case.
    const d = avec(
      'baquet-factice',
      {
        name: 'Baquet factice',
        model: 'modele-baquet-factice',
        size: { w: 1, h: 1 },
        solid: true,
        top: 1.2,
        bricks: [{ brick: 'sit', seats: 1, restPerMinute: 1 }],
        placement: { family: 'table', tabletop: { width: 2.4, depth: 0.9 } },
      },
      { w: 2, d: 0.8, h: 0.9 },
    );
    expect(regles('baquet-factice', d)).toEqual([
      'deborde-emprise',
      'assise-hauteur',
      'assise-famille',
      'plateau-trop-haut',
      'plateau-trop-grand',
      'taille-nom',
    ]);
    const sans = avec(
      'seau-factice',
      { name: 'Seau', model: 'absent', size: { w: 1, h: 1 }, solid: false, bricks: [] },
      { w: 0.3, d: 0.3, h: 0.4 },
    );
    expect(regles('seau-factice', sans)).toEqual(['sans-modele']);
  });

  it('la famille « posé au sol » refuse le trop haut, le trop bas, le trop large et le déplaçable', () => {
    // Décision du client (2026-12-04): de 3 à 20 cm de haut, jamais déplaçable par le joueur.
    const plancher = (id: string, placeable: boolean, modele: { w: number; d: number; h: number }) =>
      avec(
        id,
        {
          name: 'Plancher factice',
          model: `modele-${id}`,
          size: { w: 5, h: 2 },
          solid: false,
          placeable,
          bricks: [],
          placement: { family: 'pose-au-sol' },
        },
        modele,
      );
    const juste = { w: 4.8, d: 1.4, h: 0.07 };
    expect(regles('plancher-juste', plancher('plancher-juste', false, juste))).toEqual([]);
    expect(regles('plancher-mobile', plancher('plancher-mobile', true, juste))).toEqual([
      'fixe-deplacable',
    ]);
    for (const [id, modele] of [
      ['plancher-haut', { ...juste, h: 0.3 }],
      ['plancher-bas', { ...juste, h: 0.01 }],
      ['plancher-large', { w: 5, d: 4.5, h: 0.07 }],
    ] as const)
      expect(regles(id, plancher(id, false, modele)), id).toContain('taille-famille');
  });

  it('le contrôle se tait sur une fiche juste', () => {
    const d = avec(
      'tabouret-factice',
      {
        name: 'Tabouret factice',
        model: 'modele-tabouret-factice',
        size: { w: 1, h: 1 },
        solid: true,
        bricks: [{ brick: 'sit', seats: 1, restPerMinute: 1 }],
        placement: { family: 'siege' },
      },
      { w: 0.35, d: 0.35, h: 0.46 },
    );
    expect(regles('tabouret-factice', d)).toEqual([]);
  });

  it('l’assise lue sous Node est celle que le rendu donne au personnage', () => {
    const seats = decorSeats();
    for (const e of entrees) {
      const fiche = donnees.fiches.get(e.type);
      if (e.assise === null || fiche?.assise?.height !== undefined) continue;
      const rendu = seats[e.modele];
      if (rendu === undefined) continue;
      expect(e.assise.hauteur, e.type).toBeCloseTo(rendu.height, 2);
      expect(e.assise.avant, e.type).toBeCloseTo(rendu.front, 2);
    }
  });

  it('filtre et range par famille, puis par paquets', () => {
    const sieges = filtrer(entrees, { famille: 'siege' });
    expect(sieges.every((e) => e.famille === 'siege')).toBe(true);
    expect(filtrer(entrees, { cherche: 'TABOURET' }).length).toBeGreaterThan(0);
    expect(() => filtrer(entrees, { types: ['nulle-part'] })).toThrow();
    const feuilles = planches(entrees, 12);
    expect(feuilles.every((f) => f.entrees.length <= 12)).toBe(true);
    expect(feuilles.reduce((n, f) => n + f.entrees.length, 0)).toBe(entrees.length);
  });

  it('la salle d’exposition de la page se charge avec toutes les fiches', () => {
    const files = gameDataFiles();
    const show = showroom(entrees.slice(0, 24), files);
    const content = loadContent({ ...files, ...show.files });
    const place = content.places['atelier-catalogue'];
    expect(place?.map.objects.length).toBe(24);
    // Les fiches du jeu restent entières: la salle expose des copies.
    expect(content.props['comptoir-cafe']?.bricks.length).toBe(
      loadContent(files).props['comptoir-cafe']?.bricks.length,
    );
  });
});
