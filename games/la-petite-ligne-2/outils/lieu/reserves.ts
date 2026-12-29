/**
 * Meubles réservés au lot d'un autre lieu (`donnees-src/lieux/<lieu>/lot.json`, `series`): ils ne se
 * chargent qu'à l'arrivée là-bas. Cités par le plan d'un autre lieu, ils arrêteraient le jeu livré,
 * alors que les outils, qui lisent toutes les fiches, ne verraient rien.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { cheminInterieur, FICHIERS, type PlanSource } from './schema.ts';
import { PAQUET } from './source.ts';

function lire(fichier: string): Record<string, unknown> {
  return existsSync(fichier)
    ? (JSON.parse(readFileSync(fichier, 'utf8')) as Record<string, unknown>)
    : {};
}

/** Le lieu dont le lot réserve chaque série de meubles. */
function seriesReservees(paquet: string): Map<string, string> {
  const base = path.join(paquet, 'donnees-src', 'lieux');
  const lieux = existsSync(base) ? readdirSync(base) : [];
  return new Map(
    lieux.flatMap((lieu) => {
      const { series } = lire(path.join(base, lieu, 'lot.json'));
      return Array.isArray(series)
        ? series.map((serie): [string, string] => [String(serie), lieu])
        : [];
    }),
  );
}

export function fautesReserves(src: PlanSource, paquet: string = PAQUET): string[] {
  const reservees = seriesReservees(paquet);
  if (reservees.size === 0) return [];
  const proprietaire = new Map<string, string | undefined>();
  const de = (type: string): string | undefined => {
    if (!proprietaire.has(type)) {
      const { series } = lire(path.join(paquet, 'donnees', 'commun', 'meubles', `${type}.json`));
      proprietaire.set(type, typeof series === 'string' ? reservees.get(series) : undefined);
    }
    return proprietaire.get(type);
  };
  const poses = [
    ...src.mobilier.meubles.map((m) => ({ ...m, fichier: FICHIERS.mobilier.chemin })),
    ...Object.values(src.interieurs).flatMap((it) =>
      it.meubles.map((m) => ({ ...m, fichier: cheminInterieur(it.id) })),
    ),
  ];
  return poses.flatMap(({ id, type, fichier }) => {
    const lieu = type === null ? undefined : de(type);
    return lieu === undefined || lieu === src.lieu.id
      ? []
      : [
          `${fichier}: « ${id} »: « ${type ?? ''} » est réservé au lot de ${lieu} (donnees-src/lieux/${lieu}/lot.json): le jeu livré ne chargerait pas ce lieu`,
        ];
  });
}
