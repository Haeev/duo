/**
 * Rentrer chez soi et en ressortir (poste `indoors`: un bâtiment de la carte sans intérieur
 * visitable). Arrivé devant sa porte, l'habitant rentre: présence `inside`, corps hors de la carte
 * comme un absent (ni dessiné, ni visable, ni à son comptoir). Il ressort sur le pas de la même
 * porte quand sa ligne de planning change, quand il repart par le train, ou quand une scène le
 * fait venir. Partagé par le système des habitants et le lecteur de scènes.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { VillagerLife } from '../../donnees/schemas/vie-habitant';
import type { VillagerLifeState } from '../../etat/habitants';
import type { VillagerState } from '../../etat/lieu';
import { doorstepOf } from './planning';
import { VILLAGERS } from './reglages';

/** Le bâtiment où le fait rentrer cette ligne de planning, `null` pour tout autre poste. */
export function indoorsOf(life: VillagerLife, entry: number): string | null {
  const at = life.schedule[entry]?.at;
  return at !== undefined && 'indoors' in at ? at.indoors : null;
}

/** Il passe sa porte: rentré, porte close, hors de la carte. */
export function goInside(villager: VillagerState, state: VillagerLifeState): void {
  state.presence = 'inside';
  state.pose = 'stand';
  state.seat = null;
  state.gesture = null;
  state.gaze = null;
  villager.body.x = VILLAGERS.offstage.x;
  villager.body.y = VILLAGERS.offstage.y;
  villager.body.speed = 0;
}

/**
 * Il ressort sur le pas de la porte où il était rentré (bâtiment de sa ligne en cours), puis le
 * planning ou la scène le mène. `false` s'il n'était pas rentré.
 */
export function stepOut(
  place: PlaceContent,
  life: VillagerLife | undefined,
  villager: VillagerState,
  state: VillagerLifeState,
): boolean {
  if (state.presence !== 'inside') return false;
  const building = life === undefined ? null : indoorsOf(life, state.entry);
  const step = building === null ? null : doorstepOf(place, building);
  // Ligne sans bâtiment (planning changé par une mise à jour du jeu): il ressort de chez lui
  // (`home`) plutôt que de rester hors de la carte.
  const home = life === undefined ? undefined : place.map.points[life.home];
  const fallback =
    step ??
    (life === undefined ? null : doorstepOf(place, life.home)) ??
    (home === undefined ? null : { x: home.x, y: home.y, facing: villager.body.facing - Math.PI });
  state.presence = 'here';
  if (fallback !== null) {
    villager.body.x = fallback.x;
    villager.body.y = fallback.y;
    villager.body.facing = fallback.facing + Math.PI;
  }
  return true;
}
