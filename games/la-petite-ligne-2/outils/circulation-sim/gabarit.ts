/**
 * Le gabarit d'une voiture le long de sa file: ce que le lieu pose sur son chemin, solide ou non. Une
 * voiture ne traverse ni un tronc ni un seau de fleurs; la file se dessine sur la chaussée, mais un
 * meuble peut y déborder.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import type { PlaceContent } from '../../src/donnees/charger.ts';
import { chargerContexte } from '../lieu/source.ts';
import { pointDe, type Tour } from './plan.ts';

/** Mètres libres au moins entre le flanc d'une voiture et un objet: la caisse balance, le cheval aussi. */
export const JEU = 0.3;
/** Pas de relevé le long de la file (m). */
const PAS_DU_RELEVE = 0.25;

/** En dessous de cette hauteur (m), on roule dessus: bouche d'égout, caniveau. */
const PLAT = 0.2;

/** Demi-largeur (m) sous 2,3 m, un fiacre en fait 2,18: au-dessus, les bras passent sur lui. */
const FUTS: ReadonlyMap<string, number> = new Map([['triple-candelabra', 0.28]]);

const Taille = v.object({ w: v.number(), d: v.number(), h: v.number() });
const Manifeste = v.object({
  models: v.record(v.string(), v.object({ family: v.optional(v.string()), size: Taille })),
});

function tailles(): v.InferOutput<typeof Manifeste>['models'] {
  const url = new URL('../../assets/commun/decors/decors.json', import.meta.url);
  return v.parse(Manifeste, JSON.parse(readFileSync(fileURLToPath(url), 'utf8'))).models;
}

export interface Obstacle {
  readonly id: string;
  readonly type: string;
  readonly tour: string;
  /** Mètres libres au plus serré, négatif: la voiture passe dedans. */
  readonly libre: number;
  readonly solide: boolean;
  /** Présent sous condition seulement (heure, étape). */
  readonly condition: boolean;
  readonly x: number;
  readonly y: number;
}

/** Les objets de la carte trop près d'une file, le plus serré d'abord. */
export function obstacles(place: PlaceContent, tours: readonly Tour[], jeu = JEU): Obstacle[] {
  const { meubles } = chargerContexte('hautefonte');
  const modeles = tailles();
  const trouves = new Map<string, Obstacle>();
  const point = { x: 0, y: 0 };
  for (const objet of place.map.objects) {
    const fiche = meubles.get(objet.type);
    if (fiche === undefined) continue;
    const tourne = objet.rotation % 2 === 1;
    // Ce qu'on voit, pas la case: une fontaine déborde de la sienne. Un arbre compte son tronc.
    const modele = modeles[fiche.model];
    if (modele !== undefined && modele.size.h < PLAT) continue;
    const vu = modele === undefined || modele.family === 'arbre' ? undefined : modele.size;
    const fut = FUTS.get(fiche.model);
    const large = fut === undefined ? (vu?.w ?? fiche.w) : fut * 2;
    const profond = fut === undefined ? (vu?.d ?? fiche.h) : fut * 2;
    const w = (tourne ? profond : large) / 2;
    const h = (tourne ? large : profond) / 2;
    for (const tour of tours) {
      let libre = Infinity;
      const loin = tour.longueur / 2 + Math.hypot(w, h) + jeu;
      for (let s = 0; s < tour.tour; s += PAS_DU_RELEVE) {
        pointDe(tour, s, point);
        const { x, y } = point;
        if (Math.hypot(objet.x - x, objet.y - y) > loin) continue;
        pointDe(tour, s + 0.5, point);
        const ax = point.x;
        const ay = point.y;
        pointDe(tour, s - 0.5, point);
        const l = Math.hypot(ax - point.x, ay - point.y) || 1;
        const ux = (ax - point.x) / l;
        const uy = (ay - point.y) / l;
        const dx = objet.x - x;
        const dy = objet.y - y;
        // Deux rectangles, celui de l'objet droit sur la grille: l'écart sur le meilleur des quatre axes.
        const c = Math.abs(ux);
        const t = Math.abs(uy);
        const { longueur, largeur } = tour;
        libre = Math.min(
          libre,
          Math.max(
            Math.abs(dx * ux + dy * uy) - longueur / 2 - (w * c + h * t),
            Math.abs(dy * ux - dx * uy) - largeur / 2 - (w * t + h * c),
            Math.abs(dx) - w - (longueur * c + largeur * t) / 2,
            Math.abs(dy) - h - (longueur * t + largeur * c) / 2,
          ),
        );
      }
      if (libre >= jeu) continue;
      const { id, type, x, y } = objet;
      const condition = 'when' in objet;
      const o = { id, type, tour: tour.id, libre, solide: fiche.solid, condition, x, y };
      trouves.set(`${id} ${tour.id}`, o);
    }
  }
  return [...trouves.values()].sort((a, b) => a.libre - b.libre);
}
