/**
 * Passages plus larges qu'une case (`largeur` d'un passage, `width` de sa porte), mesurés sur la
 * grille de chaque côté: dehors sur la carte, dedans sur la pièce. L'ouverture tient dans le mur qui
 * la porte, et rien ne la barre: ni mur ni meuble solide devant elle, ni autre porte dans sa largeur.
 * Les seuils sont des données (`donnees-src/pose/passages.json`). Le jeu en refait une partie au
 * chargement (`src/donnees/valider.ts`); ici, l'auteur le sait en fabriquant.
 */
import { readFileSync } from 'node:fs';
import * as v from 'valibot';
import { doorSill, DOORS, wallTest } from '../../src/donnees/seuils.ts';

interface Porte {
  readonly x: number;
  readonly y: number;
  readonly facing: 0 | 1 | 2 | 3;
  readonly width?: number;
}
/** Emprise au sol d'un meuble solide (m). */
export interface Solide {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
interface Grille {
  readonly width: number;
  readonly height: number;
  readonly blocked: { x: number; y: number; w: number; h: number }[];
  readonly doors: Readonly<Record<string, Porte>>;
  readonly solids?: readonly Solide[];
}

const Metres = v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(10));
const REGLES = v.parse(
  v.strictObject({ schema: v.literal(1), dit: v.string(), devant: Metres, meme_mur: Metres }),
  JSON.parse(
    readFileSync(new URL('../../donnees-src/pose/passages.json', import.meta.url), 'utf8'),
  ),
);

const fr = (n: number): string => String(n).replace('.', ',');
/** Marge des comparaisons de nombres à virgule, pas un réglage. */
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
    /** La case à la place `k` le long du mur, `rang` cases devant le seuil (-1: dans le mur). */
    const caseA = (k: number, rang: number): [number, number] => {
      const pas = rang < 0 ? rang + 0.5 : rang - 0.5;
      return nx === 0 ? [k, Math.floor(seuil.y + ny * pas)] : [Math.floor(seuil.x + nx * pas), k];
    };
    let mur = true;
    let libre = true;
    const genes = new Set<string>();
    for (let k = Math.floor(debut + JEU); k < fin - JEU; k++) {
      if (!plein(...caseA(k, -1))) mur = false;
      // Une case entamée par le bord de l'ouverture peut porter son montant.
      if (k < debut - JEU || k + 1 > fin + JEU) continue;
      for (let rang = 1; rang <= REGLES.devant; rang++) {
        const [cx, cy] = caseA(k, rang);
        if (plein(cx, cy)) libre = false;
        for (const s of grille.solids ?? [])
          if (
            s.x < cx + 1 - JEU &&
            s.x + s.w > cx + JEU &&
            s.y < cy + 1 - JEU &&
            s.y + s.h > cy + JEU
          )
            genes.add(s.id);
      }
    }
    if (!mur) dire('plus que le mur qui la porte');
    if (!libre) dire('une case pleine barre son ouverture');
    for (const gene of genes) dire(`« ${gene} » barre son ouverture`);
    for (const [autre, voisine] of portes) {
      if (autre === id) continue;
      const s = doorSill(plein, voisine, DOORS.width);
      const [ecart, le] = nx === 0 ? [s.y - seuil.y, s.x] : [s.x - seuil.x, s.y];
      const recouvre = le + s.halfWidth > debut + JEU && le - s.halfWidth < fin - JEU;
      if (Math.abs(ecart) < REGLES.meme_mur && recouvre)
        dire(`la porte « ${autre} » s'ouvre dans sa largeur`);
    }
  }
  return fautes;
}
