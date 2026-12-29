/**
 * Le contrôle d'un lieu: ni son plan ni ses logements ne citent un meuble réservé au lot d'un autre
 * (la règle: `citations.ts`, la même que celle de la fabrication du jeu).
 */
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { citationsDe, lire, meublesReserves } from './citations.ts';
import { cheminInterieur, FICHIERS, type PlanSource } from './schema.ts';
import { PAQUET } from './source.ts';

/** Un plan et ses logements citent-ils un meuble réservé à un autre lieu ? Une faute par citation. */
export function fautesReserves(src: PlanSource, paquet: string = PAQUET): string[] {
  const reserves = meublesReserves(paquet);
  for (const [meuble, lieu] of reserves) if (lieu === src.lieu.id) reserves.delete(meuble);
  if (reserves.size === 0) return [];
  const logements = path.join(paquet, 'donnees', 'lieux', src.lieu.id, 'logements');
  const { arbres, ressources, type_ressource } = src.nature;
  const natures = new Set(ressources.map((r) => r.nature));
  const lus: readonly (readonly [string, unknown])[] = [
    [FICHIERS.mobilier.chemin, src.mobilier],
    // Les essences et les modèles de la végétation ne sont pas des meubles.
    [
      FICHIERS.nature.chemin,
      [arbres, Object.entries(type_ressource).map(([n, type]) => (natures.has(n) ? type : null))],
    ],
    ...Object.values(src.interieurs).map((it) => [cheminInterieur(it.id), it] as const),
    ...(existsSync(logements) ? readdirSync(logements).sort() : [])
      .filter((nom) => nom.endsWith('.json'))
      .map((nom) => [`logements/${nom}`, lire(path.join(logements, nom))] as const),
  ];
  return lus.flatMap(([fichier, contenu]) =>
    citationsDe(contenu, reserves).map(({ meuble, par }) => {
      const lieu = reserves.get(meuble) ?? '';
      return `${fichier}: ${par === null ? '' : `« ${par} »: `}« ${meuble} » est réservé au lot de ${lieu} (donnees-src/lieux/${lieu}/lot.json): le jeu livré ne chargerait pas ce lieu`;
    }),
  );
}
