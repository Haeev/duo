/**
 * La mémoire d'une session de l'Atelier quand sa page est rechargée: l'espace ouvert et ses témoins.
 * Un lieu qui ne s'ouvre plus (copie entière périmée, `outils/lieu/entiers.ts`) ne fait pas échouer
 * la commande suivante, qui en vise peut-être un autre; et rien n'est oublié: une fois le lieu
 * refabriqué, la page se recharge et le rouvre, témoins compris.
 */
import type { WitnessOptions } from '../../src/atelier/types';

export interface PageRouverte {
  ouvrir(espace: string): Promise<unknown>;
  temoin(options: WitnessOptions): Promise<unknown>;
}

/** Rouvre l'espace et ses témoins; rend le refus de la page, `null` si tout est là. */
export async function rouvrir(
  page: PageRouverte,
  espace: string | null,
  temoins: Iterable<WitnessOptions>,
): Promise<string | null> {
  if (espace === null) return null;
  try {
    await page.ouvrir(espace);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  for (const temoin of temoins) await page.temoin(temoin);
  return null;
}
