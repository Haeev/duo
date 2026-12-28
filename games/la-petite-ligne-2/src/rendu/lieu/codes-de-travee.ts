/** Codes des travées marchandes d'un lot de façade, tels que le nuanceur les lit (`matiere.ts`). */

/** Code d'une travée qui n'est pas une boutique: porte d'immeuble. */
export const ENTRY_CODE = 0;
/** Travées d'un lot et genres au plus: quatre bits par travée dans un flottant exact (24 bits). */
export const SHOP_LIMITS = { bays: 6, kinds: 15 } as const;

/** Range les codes des travées d'un lot dans un nombre (4 bits chacun, la première en bas). */
export function packBays(codes: readonly number[]): number {
  let packed = 0;
  const last = codes[codes.length - 1] ?? ENTRY_CODE;
  // Les places libres répètent la dernière travée: un point au bord du lot lit la bonne case.
  for (let i = SHOP_LIMITS.bays - 1; i >= 0; i--) packed = packed * 16 + (codes[i] ?? last);
  return packed;
}
