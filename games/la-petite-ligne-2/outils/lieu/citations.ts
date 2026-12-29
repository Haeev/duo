/**
 * Meubles réservés au lot d'un lieu (`donnees-src/lieux/<lieu>/lot.json`, `series`): ils ne se
 * chargent qu'à l'arrivée là-bas. Cités ailleurs, ils arrêteraient le jeu livré, alors que les
 * outils, qui lisent toutes les fiches, ne verraient rien. UNE règle pour dire qu'un JSON cite un
 * meuble, lue par le contrôle d'un lieu (`reserves.ts`) et par la fabrication du jeu (`outils/lots-lieux.ts`).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export function lire(fichier: string): Record<string, unknown> {
  return existsSync(fichier)
    ? (JSON.parse(readFileSync(fichier, 'utf8')) as Record<string, unknown>)
    : {};
}

export interface Citation {
  readonly meuble: string;
  /** L'objet qui le cite (`id` le plus proche), `null`: aucun. */
  readonly par: string | null;
}

/**
 * Les meubles de `parmi` que ce JSON cite: posé, vendu, offert, fabriqué, en réserve (clé d'un
 * `stock`). Un champ `type` n'en nomme un que sur un objet posé, qui a une place ou un identifiant
 * (ailleurs: une condition, un événement); un champ `id` jamais.
 */
export function citationsDe(
  json: unknown,
  parmi: { has(meuble: string): boolean },
  par: string | null = null,
): Citation[] {
  if (typeof json === 'string') return parmi.has(json) ? [{ meuble: json, par }] : [];
  if (typeof json !== 'object' || json === null) return [];
  if (Array.isArray(json)) return json.flatMap((item) => citationsDe(item, parmi, par));
  const objet = json as Readonly<Record<string, unknown>>;
  const pose = 'id' in objet || ('x' in objet && 'y' in objet);
  const nom = typeof objet.id === 'string' ? objet.id : par;
  return Object.entries(objet).flatMap(([cle, valeur]) => [
    ...(parmi.has(cle) ? [{ meuble: cle, par: nom }] : []),
    ...(cle === 'id' || (cle === 'type' && !pose) ? [] : citationsDe(valeur, parmi, nom)),
  ]);
}

/** Le lieu dont le lot réserve chaque meuble, par identifiant de meuble. */
export function meublesReserves(paquet: string): Map<string, string> {
  const base = path.join(paquet, 'donnees-src', 'lieux');
  const series = new Map(
    (existsSync(base) ? readdirSync(base) : []).flatMap((lieu) => {
      const lot = lire(path.join(base, lieu, 'lot.json'));
      return Array.isArray(lot.series)
        ? lot.series.map((serie): [string, string] => [String(serie), lieu])
        : [];
    }),
  );
  const meubles = path.join(paquet, 'donnees', 'commun', 'meubles');
  const reserves = new Map<string, string>();
  if (series.size === 0 || !existsSync(meubles)) return reserves;
  for (const nom of readdirSync(meubles)) {
    if (!nom.endsWith('.json')) continue;
    const { series: serie } = lire(path.join(meubles, nom));
    const lieu = typeof serie === 'string' ? series.get(serie) : undefined;
    if (lieu !== undefined) reserves.set(nom.slice(0, -'.json'.length), lieu);
  }
  return reserves;
}
