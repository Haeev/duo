/**
 * Ce qui s'atteint à pied depuis l'arrivée du joueur, sans seconde recherche de chemin: le
 * remplissage du jeu (`lieux/zones.ts`, `fillReach`: les cases du dehors rejointes depuis le point
 * d'arrivée, verrous dans un état donné) et la suite de portes entre pièces
 * (`lieux/traversee.ts`, `doorChain`). Dans un intérieur, on suppose que l'on rejoint tout depuis
 * sa porte: c'est ce que vérifie le contrôle de cohérence (`pnpm coherence`, règle `recoin`).
 */
import type { PlaceContent } from '../../src/donnees/charger.ts';
import { areaAt, doorChain } from '../../src/simulation/lieux/traversee.ts';
import { lockCount, locksOf } from '../../src/simulation/lieux/verrous.ts';
import { fillReach } from '../../src/simulation/lieux/zones.ts';
import type { TramLink } from '../../src/simulation/tramway/liaisons.ts';

/** Rayon (cases) autour d'une cible posée sur une case pleine (un comptoir, un arbre). */
const AUTOUR = 2;

export type Atteinte = 'oui' | 'verrou' | 'non';

export class Acces {
  private readonly masques = new Map<string, Uint8Array>();
  private readonly arrivee: { x: number; y: number } | null;

  /** `liaisons`: les quais que le tramway du lieu relie (vide sans tramway). */
  constructor(
    readonly place: PlaceContent,
    private readonly liaisons: readonly TramLink[],
  ) {
    this.arrivee = place.map.points[place.def.station.arrival] ?? null;
  }

  /** Les verrous de la carte, dans l'ordre du fichier. */
  verrous(): readonly string[] {
    return locksOf(this.place).map(([id]) => id);
  }

  /** `lignes`: celles que l'histoire doit encore ouvrir comptent aussi. */
  private masque(ouverts: ReadonlySet<string>, lignes: boolean): Uint8Array {
    const cle = `${lignes ? 'toutes ' : ''}${[...ouverts].sort().join(',')}`;
    let m = this.masques.get(cle);
    if (m === undefined) {
      const etats = new Uint8Array(lockCount(this.place));
      locksOf(this.place).forEach(([id], i) => {
        etats[i] = ouverts.has(id) ? 1 : 0;
      });
      m = new Uint8Array(this.place.map.width * this.place.map.height);
      fillReach(
        this.place,
        etats,
        m,
        this.liaisons.filter((l) => lignes || l.lines.some((line) => line.open.length === 0)),
      );
      this.masques.set(cle, m);
    }
    return m;
  }

  private caseAtteinte(m: Uint8Array, x: number, y: number): boolean {
    const { width, height } = this.place.map;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    for (let dy = -AUTOUR; dy <= AUTOUR; dy++)
      for (let dx = -AUTOUR; dx <= AUTOUR; dx++) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        if (m[ny * width + nx] === 1) return true;
      }
    return false;
  }

  /** Atteint-on (x, y) à pied ou en tramway depuis l'arrivée, ces verrous ouverts ? */
  atteint(x: number, y: number, ouverts: ReadonlySet<string>, lignes = false): boolean {
    if (this.arrivee === null) return false;
    const m = this.masque(ouverts, lignes);
    if (areaAt(this.place, x, y) === '') return this.caseAtteinte(m, x, y);
    const chaine = doorChain(this.place, this.arrivee.x, this.arrivee.y, x, y);
    if (chaine === null) return false;
    const premiere = chaine[0];
    if (premiere === undefined) return this.caseAtteinte(m, x, y);
    return this.caseAtteinte(m, premiere.fromX, premiere.fromY);
  }

  /** `oui` avec ces verrous, `verrou` seulement une fois tous ouverts (lignes de tram comprises), `non` jamais. */
  juger(x: number, y: number, ouverts: ReadonlySet<string>): Atteinte {
    if (this.atteint(x, y, ouverts)) return 'oui';
    return this.atteint(x, y, new Set(this.verrous()), true) ? 'verrou' : 'non';
  }
}
