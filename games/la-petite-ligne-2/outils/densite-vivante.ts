/**
 * Ce que la mesure de densité d'Hautefonte ne peut pas lire dans le plan, et que le jeu calcule: les
 * vitrines de chaque façade et les clients assis en terrasse à chaque heure mesurée
 * (`dessiner_plan.py`, section 13, qui lit `vivant-densite.json`). Les mêmes fonctions que le rendu:
 * ce qui est relevé est ce que l'on voit. `tests/densite-vivante.test.ts` refuse un relevé périmé;
 * `pnpm densite:vivante` le refait.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { PropSchema } from '../src/donnees/schemas/meuble.ts';
import { charger } from './circulation-sim/simuler.ts';
import { prepareCrowd, type CrowdWalker } from '../src/simulation/foule/index.ts';
import { prepareTerraces, terraceGuests } from '../src/simulation/foule/terrasses.ts';
import { SHOP_KINDS, shopHints } from '../src/rendu/lieu/devantures.ts';
import { cityShape } from '../src/rendu/lieu/immeubles-ville.ts';
import { CITY_SETTINGS } from '../src/rendu/lieu/reglages-immeubles.ts';
import { TILE_SETTINGS } from '../src/rendu/lieu/reglages-tuiles.ts';

const PAQUET = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Les heures de la mesure (cahier 12-densite, 1.4), un mardi. */
const HEURES = [420, 495, 735, 900, 1080, 1155, 1245, 1320, 1350] as const;
const HEURES_DU_DIMANCHE = [600, 900, 1155] as const;
const [MARDI, DIMANCHE] = [9, 14];
/** Clients: plusieurs parties, et l'on garde celle qui en assied le moins. */
const GRAINES = [7, 101, 202] as const;
const SECONDES_PAR_HEURE = 125;
/** Recul du trottoir devant la façade où l'on compte la vitrine (m). */
const RECUL = 0.7;

type Clients = Readonly<Record<string, readonly { x: number; y: number }[]>>;

export interface Vivant {
  readonly vitrines: readonly { id: string; genre: string; x: number; y: number }[];
  readonly clients: Clients;
  readonly dimanche: Clients;
}

const arrondi = (m: number): number => Math.round(m * 10) / 10;

export async function releverVivant(): Promise<Vivant> {
  const place = await charger();

  const vitrines: { id: string; genre: string; x: number; y: number }[] = [];
  const hints = shopHints(place.map);
  const poses: Parameters<typeof cityShape>[8] = [];
  for (const [id, b] of Object.entries(place.map.buildings ?? {})) {
    const forme = 'form' in b ? b.form : undefined;
    if (forme === undefined || !('levels' in forme)) continue;
    const porte = b.door ?? null;
    const volume = cityShape(
      ...[id, b.rect, porte, forme, CITY_SETTINGS, TILE_SETTINGS, [], hints, poses],
    );
    for (const q of volume.facades ?? []) {
      // Les faces sud et ouest seulement: les autres tournent le dos à la caméra (cahier 1.2, règle 5).
      if (!(q.nz > 0.5 || q.nx < -0.5)) continue;
      const travees = q.bays ?? [];
      travees.forEach((code, i) => {
        const genre = SHOP_KINDS[code - 1]?.id;
        if (genre === undefined) return;
        const u = (i + 0.5) / travees.length;
        vitrines.push({
          id: `${id}-${q.nz > 0.5 ? 's' : 'o'}-${String(i)}`,
          genre,
          x: arrondi(q.x0 + (q.x1 - q.x0) * u + q.nx * RECUL),
          y: arrondi(q.z0 + (q.z1 - q.z0) * u + q.nz * RECUL),
        });
      });
    }
  }

  const fiches = path.join(PAQUET, 'donnees', 'commun', 'meubles');
  const props = Object.fromEntries(
    readdirSync(fiches)
      .filter((nom) => nom.endsWith('.json'))
      .map((nom) => {
        const fiche = v.parse(PropSchema, JSON.parse(readFileSync(path.join(fiches, nom), 'utf8')));
        return [fiche.id, fiche];
      }),
  );
  const partout = { minX: -1e4, minY: -1e4, maxX: 1e4, maxY: 1e4 };
  const clients: Record<string, { x: number; y: number }[]> = {};
  const dimanche: typeof clients = {};
  for (const graine of GRAINES) {
    const foule = prepareCrowd(place, graine, SECONDES_PAR_HEURE);
    if (foule === null) throw new Error('lieu sans foule');
    const terrasses = prepareTerraces(
      ...[foule, place.map, place.crowdSolids],
      props,
      undefined,
      place.crowd?.terraces,
    );
    for (const [jour, heure, ou] of [
      ...HEURES.map((h) => [MARDI, h, clients] as const),
      ...HEURES_DU_DIMANCHE.map((h) => [DIMANCHE, h, dimanche] as const),
    ]) {
      const vus: CrowdWalker[] = [];
      const n = terraceGuests(terrasses, jour * 1440 + heure, partout, vus);
      const assis = vus
        .slice(0, n)
        .filter((w) => (w.sitting ?? 0) > 0.5)
        .map((w) => ({ x: arrondi(w.x), y: arrondi(w.y) }))
        .sort((a, b) => a.x - b.x || a.y - b.y);
      const avant = ou[String(heure)];
      if (avant === undefined || assis.length < avant.length) ou[String(heure)] = assis;
    }
  }
  return { vitrines, clients, dimanche };
}
