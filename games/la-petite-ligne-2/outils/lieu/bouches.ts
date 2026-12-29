/**
 * Les bouches d'un plan composé: par où l'on passe du dehors au dehors en traversant des pièces. Les
 * pièces reliées par des escaliers forment un groupe; ses bouches sont les passages de ses pièces et la
 * case devant la porte de leur bâtiment. En atteindre une mène aux autres. Un escalier ou une porte que
 * garde une condition (`opens`) compte comme ouvert; la fabrication (`galeriesGardees`,
 * assembler.ts) le refuse dans une galerie, sauf des heures: ce qui la ferme, c'est le `verrou` d'un passage.
 */
export interface Bouche {
  readonly x: number;
  readonly y: number;
  readonly verrou: string | null;
}

/** Des pièces reliées entre elles, et leurs bouches (deux au moins: on les traverse). */
export interface Galerie {
  readonly pieces: readonly string[];
  readonly bouches: readonly Bouche[];
}

interface Piece {
  readonly id: string;
  readonly batiment?: string | null | undefined;
  readonly porte?: unknown;
  readonly escaliers?: readonly { readonly vers: string }[] | undefined;
  readonly passages?:
    | readonly {
        readonly dehors: { readonly x: number; readonly y: number };
        readonly verrou?: string | undefined;
      }[]
    | undefined;
}
interface Batiment {
  readonly id: string;
  readonly porte: readonly [number, number] | null;
  readonly gabarit?: { readonly facade_porte?: string | undefined } | undefined;
}

/** Du seuil d'une façade à la case où l'on se tient devant. */
export const PAS_DE_PORTE: Readonly<Record<string, readonly [number, number]>> = {
  sud: [0, 0.5],
  nord: [0, -0.5],
  est: [0.5, 0],
  ouest: [-0.5, 0],
};

export function galeriesDuPlan(
  pieces: readonly Piece[],
  batiments: readonly Batiment[],
): readonly Galerie[] {
  const parId = new Map(pieces.map((p) => [p.id, p]));
  const voisines = new Map<string, string[]>(pieces.map((p) => [p.id, []]));
  for (const p of pieces)
    for (const { vers } of p.escaliers ?? []) {
      voisines.get(p.id)?.push(vers);
      voisines.get(vers)?.push(p.id);
    }
  const vues = new Set<string>();
  const galeries: Galerie[] = [];
  for (const { id } of pieces) {
    if (vues.has(id)) continue;
    vues.add(id);
    const bouches: Bouche[] = [];
    const pile = [id];
    const groupe: string[] = [];
    for (let k = pile.pop(); k !== undefined; k = pile.pop()) {
      const piece = parId.get(k);
      if (piece === undefined) continue;
      groupe.push(k);
      for (const p of piece.passages ?? [])
        bouches.push({ x: p.dehors.x, y: p.dehors.y, verrou: p.verrou ?? null });
      const b = batiments.find((item) => item.id === piece.batiment);
      const seuil = b?.porte ?? null;
      const pas = PAS_DE_PORTE[b?.gabarit?.facade_porte ?? ''];
      if (Boolean(piece.porte) && seuil !== null && pas !== undefined)
        bouches.push({ x: seuil[0] + pas[0], y: seuil[1] + pas[1], verrou: null });
      for (const v of voisines.get(k) ?? [])
        if (!vues.has(v)) {
          vues.add(v);
          pile.push(v);
        }
    }
    // Deux pièces derrière la même porte de bâtiment n'ont qu'une bouche.
    const cases = new Set(bouches.map((b) => `${Math.trunc(b.x)},${Math.trunc(b.y)}`));
    if (cases.size > 1) galeries.push({ pieces: groupe, bouches });
  }
  return galeries;
}
