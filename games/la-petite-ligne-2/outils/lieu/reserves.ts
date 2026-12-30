/**
 * Le contrôle d'un lieu: ni son plan, ni ses logements, ni les autres sources d'un lieu à lots ne citent un meuble ou une ressource réservés
 * au lot d'un autre (la règle: `citations.ts`, la même que celle de la fabrication du jeu).
 */
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import {
  citationsDe,
  direQuoiFaire,
  horsDe,
  lireJson,
  reservesDuPaquet,
  sourcesHorsPlan,
} from './citations.ts';
import { cheminInterieur, FICHIERS, type CleFichier, type PlanSource } from './schema.ts';
import { PAQUET } from './source.ts';

/** Un plan et ses logements citent-ils ce qui est réservé ailleurs ? Une faute par citation. */
export function fautesReserves(src: PlanSource, paquet: string = PAQUET): string[] {
  const fautes: string[] = [];
  const toutes = reservesDuPaquet(paquet, (faute) => fautes.push(faute));
  const reserves = horsDe(toutes, src.lieu.id);
  if (reserves.meuble.size === 0 && reserves.ressource.size === 0) return fautes;
  const logements = path.join(paquet, 'donnees', 'lieux', src.lieu.id, 'logements');
  const lus: readonly (readonly [string, () => unknown])[] = [
    ...(Object.keys(FICHIERS) as CleFichier[]).map(
      (cle) => [FICHIERS[cle].chemin, () => src[cle]] as const,
    ),
    ...Object.values(src.interieurs).map((it) => [cheminInterieur(it.id), () => it] as const),
    ...(existsSync(logements) ? readdirSync(logements).sort() : [])
      .filter((nom) => nom.endsWith('.json'))
      .map((nom) => [`logements/${nom}`, () => lireJson(path.join(logements, nom))] as const),
    ...sourcesHorsPlan(paquet, src.lieu.id).map(
      (nom) =>
        [nom, () => lireJson(path.join(paquet, 'donnees-src', 'lieux', src.lieu.id, nom))] as const,
    ),
  ];
  for (const [fichier, lire] of lus)
    try {
      for (const citation of citationsDe(lire(), reserves)) {
        const { genre, id, lieu, par, chemin } = citation;
        const nom =
          genre === 'meuble' ? `« ${id} » est réservé` : `ressource « ${id} » est réservée`;
        fautes.push(
          `${fichier}: ${par === null ? '' : `« ${par} »: `}${nom} au lot de ${lieu} (en « ${chemin} »): le jeu livré ne chargerait pas ce lieu. ${direQuoiFaire(citation)}`,
        );
      }
    } catch (error) {
      fautes.push(error instanceof Error ? error.message : String(error));
    }
  return fautes;
}
