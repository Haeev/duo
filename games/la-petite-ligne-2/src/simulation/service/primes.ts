/**
 * Les primes d'un service et leur partage: une seule formule pour la fermeture (`moteur.ts`) et pour
 * un service qui ne peut plus reprendre (`sauvegarde/service-perdu.ts`).
 */
import type { ServiceDef } from '../../donnees/schemas/service';
import type { ServiceState } from '../../etat/service';
import { SERVICE } from './reglages';

/** En centimes. `prime`: celle du patron, que l'appelant donne. */
export interface Primes {
  readonly calm: number;
  readonly tidy: number;
  readonly hands: number;
  readonly prime: number;
  readonly bonus: number;
}

/** `prime`: 0 sans service réussi. `bonus`: toutes les primes ensemble. */
export function primesOf(
  def: Pick<ServiceDef, 'calm'>,
  { tally, tidied }: Pick<ServiceState, 'tally' | 'tidied'>,
  prime = 0,
): Primes {
  const calm = Math.floor(tally.calm / def.calm.every) * def.calm.cents;
  const tidy = tidied * SERVICE.closing.cents;
  const both = tally.by.every((b) => b.served > 0 && b.dishes > 0);
  const hands = both ? SERVICE.swap.hands : 0;
  return { calm, tidy, hands, prime, bonus: calm + tidy + hands + prime };
}

/** Moitié chacun, le centime impair au premier joueur. */
export function halves(cents: number): [number, number] {
  const half = Math.floor(cents / 2);
  return [cents - half, half];
}
