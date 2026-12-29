/**
 * Du compte des triangles par matériau, le jeu ne retient que la braise: un modèle qui en a éclaire
 * (`burnsEmbers`). Les autres matériaux ne servent qu'au studio, et pèsent sur le démarrage.
 * Sans import: la fabrication (`outils/notes-de-production.ts`) s'en sert aussi.
 */
interface Sheet {
  readonly trianglesParMateriau?: Readonly<Record<string, number>> | undefined;
}

type Materials = Readonly<Record<string, { readonly kind?: string | undefined }>>;

/** La même fiche, son compte réduit à ses matériaux de braise; sans braise, sans le champ. */
export function emberSheet<T extends Sheet>(sheet: T, materials: Materials | undefined): T {
  const { trianglesParMateriau: counts, ...rest } = sheet;
  if (counts === undefined) return sheet;
  const embers = Object.entries(counts).filter(([name]) => materials?.[name]?.kind === 'ember');
  // Le reste est la fiche entière, ce champ facultatif en moins.
  return (
    embers.length === 0 ? rest : { ...rest, trianglesParMateriau: Object.fromEntries(embers) }
  ) as T;
}
