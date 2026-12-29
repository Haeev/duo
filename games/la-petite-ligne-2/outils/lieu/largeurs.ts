/**
 * Passages plus larges qu'une case (`largeur` d'un passage, `width` de sa porte), mesurés sur la
 * grille de chaque côté: dehors sur la carte, dedans sur la pièce. L'ouverture tient dans le mur qui
 * la porte, et rien ne la barre: ni case pleine devant elle, ni autre porte dans sa largeur. Le jeu
 * en refait une partie au chargement (`src/donnees/valider.ts`); ici, l'auteur le sait en fabriquant.
 */
import { doorSill, DOORS, wallTest } from '../../src/donnees/seuils.ts';

interface Porte {
  readonly x: number;
  readonly y: number;
  readonly facing: 0 | 1 | 2 | 3;
  readonly width?: number;
}
interface Grille {
  readonly width: number;
  readonly height: number;
  readonly blocked: { x: number; y: number; w: number; h: number }[];
  readonly doors: Readonly<Record<string, Porte>>;
}

const fr = (n: number): string => String(n).replace('.', ',');
const JEU = 1e-6;

export function fautesLargeurs(fichier: string, grille: Grille): string[] {
  const fautes: string[] = [];
  const plein = wallTest(grille);
  const portes = Object.entries(grille.doors);
  for (const [id, porte] of portes) {
    if (porte.width === undefined) continue;
    const seuil = doorSill(plein, porte, DOORS.width);
    // Au sol (une trappe), aucun mur ne porte l'ouverture.
    if (seuil.kind === 'floor') continue;
    const dire = (faute: string): void => {
      fautes.push(`${fichier}: passage « ${id} », large de ${fr(porte.width ?? 0)} m: ${faute}`);
    };
    const { nx, ny } = seuil;
    /** Place le long du mur, et cases du mur et du devant à cette place. */
    const milieu = nx === 0 ? seuil.x : seuil.y;
    const [debut, fin] = [milieu - seuil.halfWidth, milieu + seuil.halfWidth];
    const enTravers = (k: number, sens: 1 | -1): boolean =>
      nx === 0
        ? plein(k, Math.floor(seuil.y + ny * 0.5 * sens))
        : plein(Math.floor(seuil.x + nx * 0.5 * sens), k);
    let mur = true;
    let libre = true;
    for (let k = Math.floor(debut + JEU); k < fin - JEU; k++) {
      if (!enTravers(k, -1)) mur = false;
      // Une case entamée par le bord de l'ouverture peut porter son montant.
      if (k >= debut - JEU && k + 1 <= fin + JEU && enTravers(k, 1)) libre = false;
    }
    if (!mur) dire('plus que le mur qui la porte');
    if (!libre) dire('une case pleine barre son ouverture');
    for (const [autre, voisine] of portes) {
      if (autre === id) continue;
      const s = doorSill(plein, voisine, DOORS.width);
      const [ecart, le] = nx === 0 ? [s.y - seuil.y, s.x] : [s.x - seuil.x, s.y];
      if (Math.abs(ecart) < 1 && le > debut - 0.5 + JEU && le < fin + 0.5 - JEU)
        dire(`la porte « ${autre} » s'ouvre dans sa largeur`);
    }
  }
  return fautes;
}
