/**
 * Ce que le terrain en étages cache à la caméra (ADR 0028, critère 6): un rayon part de chaque
 * case où l'on marche, à hauteur de buste, vers la caméra du jeu; s'il passe sous le sol ou sous un
 * mur, le personnage est caché. Un bâtiment ou un arbre s'efface devant le joueur, pas le terrain:
 * lui seul compte ici.
 */
import { wallSurface } from '../../src/donnees/schemas/altitude-champ.ts';
import type { NatureEtage, ReliefEtages } from './etages.ts';

export interface CameraEtages {
  /** Plongée (degrés) à une largeur de vue: celle du jeu (`CameraRig.pose`). */
  readonly plongee: (largeurVue: number) => number;
  readonly lacets: readonly number[];
  readonly largeurs: readonly number[];
}

/** Plongée du rendu encré: de 35 degrés à 6 m de large à 50 degrés dès 18 m (ADR 0027). */
export function plongeeDuJeu(largeurVue: number): number {
  const t = Math.min(1, Math.max(0, (largeurVue - 6) / 12));
  return 35 + 15 * (1 - (1 - t) * (1 - t));
}

export const VUES_DU_JEU: CameraEtages = {
  plongee: plongeeDuJeu,
  lacets: [0, 45, 90, 135, 180, 225, 270, 315],
  largeurs: [8, 18, 28],
};

export interface CaseCachee {
  readonly x: number;
  readonly y: number;
  readonly lacet: number;
  readonly largeur: number;
}

/** Hauteur du buste (m), celle des contrôles du plan (`plan.md`, section 9). */
const BUSTE = 1.2;
const PAS = 0.25;

/** Le dessus du terrain en un point (m), parapets compris. */
export function dessusDuTerrain(
  relief: ReliefEtages,
  largeur: number,
  hauteur: number,
): (x: number, y: number) => number {
  const { valeurs, altitude } = relief;
  const coin = (x: number, y: number): number =>
    (valeurs[Math.min(hauteur - 1, y) * largeur + Math.min(largeur - 1, x)] ?? 0) / 1000;
  /** Parapet de chaque case de mur (m). */
  const murs = new Map<number, number>();
  for (const mur of altitude.walls ?? [])
    for (const [x0, y, n] of mur.rows)
      for (let x = x0; x < x0 + n; x++) murs.set(y * largeur + x, mur.parapet);
  return (x, y) => {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= largeur || cy >= hauteur) return Number.NEGATIVE_INFINITY;
    const fx = x - cx;
    const fy = y - cy;
    const coins = [coin(cx, cy), coin(cx + 1, cy), coin(cx, cy + 1), coin(cx + 1, cy + 1)] as const;
    const parapet = murs.get(cy * largeur + cx);
    if (parapet !== undefined) return parapet + wallSurface(coins, fx, fy);
    const [no, ne, so, se] = coins;
    return (no * (1 - fx) + ne * fx) * (1 - fy) + (so * (1 - fx) + se * fx) * fy;
  };
}

/** Cases du rectangle où un personnage est caché par le terrain, pour chaque vue. */
export function casesCachees(
  relief: ReliefEtages,
  taille: { readonly largeur: number; readonly hauteur: number },
  /** Case où l'on marche vraiment (murs et bâtiments de la carte ôtés). */
  praticable: (x: number, y: number, nature: NatureEtage) => boolean,
  camera: CameraEtages = VUES_DU_JEU,
  /** Hauteur du personnage visée (m). */
  vise: number = BUSTE,
): CaseCachee[] {
  const { largeur, hauteur } = taille;
  const dessus = dessusDuTerrain(relief, largeur, hauteur);
  let sommet = 0;
  for (const h of relief.valeurs) sommet = Math.max(sommet, h / 1000 + 1.2);
  const cachees: CaseCachee[] = [];
  const plongees = new Map(camera.largeurs.map((w) => [camera.plongee(w), w]));
  for (let y = 0; y < hauteur; y++)
    for (let x = 0; x < largeur; x++) {
      if (!praticable(x, y, relief.natures[y * largeur + x] ?? 'talus')) continue;
      const depart = dessus(x + 0.5, y + 0.5) + vise;
      for (const lacet of camera.lacets) {
        // Du personnage vers la caméra: à l'opposé de ce qu'elle regarde (0: le nord).
        const a = (lacet * Math.PI) / 180;
        const [ux, uy] = [-Math.sin(a), Math.cos(a)];
        for (const [plongee, w] of plongees) {
          const monte = Math.tan((plongee * Math.PI) / 180);
          for (let d = PAS; depart + d * monte < sommet; d += PAS)
            if (dessus(x + 0.5 + ux * d, y + 0.5 + uy * d) > depart + d * monte) {
              cachees.push({ x, y, lacet, largeur: w });
              break;
            }
        }
      }
    }
  return cachees;
}
