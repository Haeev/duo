/** Qui tient quel rôle d'une scène en cours, et à qui s'adresse une réplique. */
import type { PlayerIndex } from '../../donnees/schemas/communs';

function other(player: PlayerIndex): PlayerIndex {
  return player === 0 ? 1 : 0;
}

/** Ce qu'il faut d'une scène en cours pour savoir qui tient quel rôle. */
export interface RoleHolder {
  readonly roleA: PlayerIndex;
}

/** Le joueur qui tient un rôle, `null`: l'un ou l'autre. */
export function playerOfRole(run: RoleHolder, role: 'a' | 'b' | 'any'): PlayerIndex | null {
  if (role === 'any') return null;
  return role === 'a' ? run.roleA : other(run.roleA);
}

/** Joueurs à qui s'adresse une réplique. */
export function audienceOf(run: RoleHolder, to: 'both' | 'a' | 'b'): readonly PlayerIndex[] {
  if (to === 'both') return [0, 1];
  const p = playerOfRole(run, to);
  return p === null ? [0, 1] : [p];
}
