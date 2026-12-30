/**
 * Ce qui roule dans l'image: six cadres à la caméra du jeu, voitures et vraies rames du tram. Une
 * ville où rien ne bouge pendant une minute n'est pas une métropole.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Content, PlaceContent } from '../../src/donnees/charger.ts';
import type { PassagesOf } from '../../src/simulation/foule/passages.ts';
import type { RamePose } from '../../src/simulation/tramway/rames.ts';
import { dossierPlan } from '../lieu/source.ts';
import type { Voiture } from './voitures.ts';

export interface Cadre {
  readonly nom: string;
  readonly x: number;
  readonly y: number;
}

export const CADRES: readonly Cadre[] = [
  // La place est piétonne au milieu, par choix du plan: les fiacres tiennent son bord ouest.
  { nom: 'place, station', x: 109, y: 362 },
  { nom: 'place, milieu', x: 121, y: 364 },
  { nom: 'Lampisterie', x: 121, y: 400 },
  // Entre la chaussée et les deux voies: là où l'on attend le tram.
  { nom: 'boulevard', x: 199, y: 372 },
  { nom: 'Terminus', x: 155, y: 418 },
  { nom: 'Compagnie', x: 89, y: 380 },
];

/** Largeur de vue par défaut du jeu (m), et sa plongée à cette largeur (`src/rendu/reglages.ts`). */
const LARGEUR = 14;
const PLONGEE = ((28 + (7 * (14 - 8)) / 20) * Math.PI) / 180;
const HAUTEUR = (LARGEUR * 9) / 16 / Math.sin(PLONGEE);

/** Un point du sol est-il dans l'image, au lacet de départ (45 degrés) ? */
function dans(cadre: Cadre, x: number, y: number): boolean {
  const dx = x - cadre.x;
  const dy = y - cadre.y;
  return (
    Math.abs(dx + dy) * Math.SQRT1_2 < LARGEUR / 2 && Math.abs(dx - dy) * Math.SQRT1_2 < HAUTEUR / 2
  );
}

export type Rames = (minute: number) => readonly RamePose[];

/** Les vraies rames, calculées de l'heure comme dans le jeu, et leurs portes pour la foule. */
export async function lireRames(
  place: PlaceContent,
  secondesParHeure: number,
): Promise<{ rames: Rames; passages: PassagesOf }> {
  const [{ networkOfSheets, TramSheetSchema }, { ramePoses }, { crowdPassages }, v] =
    await Promise.all([
      import('../../src/simulation/tramway/fiches.ts'),
      import('../../src/simulation/tramway/rames.ts'),
      import('../../src/simulation/tramway/foule.ts'),
      import('valibot'),
    ]);
  const dossier = path.join(path.dirname(dossierPlan(place.def.id)), 'tramway');
  const fiches = readdirSync(dossier)
    .filter((nom) => nom.endsWith('.json'))
    .map((nom) =>
      v.parse(TramSheetSchema, JSON.parse(readFileSync(path.join(dossier, nom), 'utf8'))),
    );
  const reseau = networkOfSheets(fiches);
  // Les rames ne lisent du jeu que le lieu, son réseau et la durée d'une heure.
  const contenu = {
    places: { [place.def.id]: place },
    time: { trams: { [place.def.id]: reseau } },
    settings: { clock: { secondsPerHour: secondesParHeure } },
  } as unknown as Content;
  const rames: RamePose[] = [];
  return {
    rames(minute) {
      const n = ramePoses(contenu, place.def.id, minute % 1440, rames);
      return rames.slice(0, n);
    },
    passages: crowdPassages(contenu, place.def.id),
  };
}

export interface Vue {
  /** Secondes regardées, avec un véhicule qui roule, avec une voiture qui roule. */
  total: number;
  roule: number;
  voiture: number;
  /** Le plus long temps sans rien qui roule (s), et celui en cours. */
  vide: number;
  cours: number;
}

export const vueVierge = (): Vue => ({ total: 0, roule: 0, voiture: 0, vide: 0, cours: 0 });

export function regarder(
  cadre: Cadre,
  vue: Vue,
  voitures: readonly Voiture[],
  rames: readonly RamePose[],
  dt: number,
): void {
  const voiture = voitures.some((o) => {
    if (o.repos || o.v < 0.05) return false;
    const demi = o.tour.longueur / 2;
    return [-demi, 0, demi].some((k) => dans(cadre, o.x + o.ux * k, o.y + o.uy * k));
  });
  const tram = rames.some(
    (r) =>
      r.moving &&
      r.vehicles.some((c) =>
        [c.front, c.front / 2, 0, -c.back / 2, -c.back].some((k) =>
          dans(cadre, c.x + Math.sin(c.yaw) * k, c.y + Math.cos(c.yaw) * k),
        ),
      ),
  );
  vue.total += dt;
  if (voiture) vue.voiture += dt;
  if (voiture || tram) {
    vue.roule += dt;
    vue.cours = 0;
  } else {
    vue.cours += dt;
    vue.vide = Math.max(vue.vide, vue.cours);
  }
}
