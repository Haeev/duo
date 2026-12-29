/** Ce qu'on lit quand une scène à heure s'abandonne: laquelle, pourquoi, et quand elle revient. */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Farewell } from '../../donnees/schemas/vie-habitant';
import type { ReadonlyWorld } from '../../etat/monde';
import { isLeaving } from '../../simulation/habitants/depart';
import { trainFor } from '../../simulation/monde/marchepied';
import { evaluateAll } from '../../simulation/regles/conditions';
import { lastCallRuns, wayBack } from '../../simulation/scenes/attente';
import { agreeFor } from '../../simulation/dialogues/accords';
import { fill } from '../textes';
import { againText, returnOf } from './retour';
import { HISTOIRE_TEXTS } from './textes';

const T = HISTOIRE_TEXTS.missed;

/** Un congé tel que l'hôte l'envoie. */
interface Farewelled {
  readonly villager: string;
  readonly farewell: 'train' | 'foot';
  readonly turn?: number;
}

/** La phrase de ce départ (`turn`); `world` absent: sans regarder leurs conditions. */
function pick(
  farewell: Farewell | undefined,
  content: Content,
  world: ReadonlyWorld | null,
  turn: number,
): string | undefined {
  if (farewell === undefined || typeof farewell === 'string') return farewell;
  const fit = farewell.filter(
    (f) => world === null || evaluateAll({ world, content, actor: null }, f.when ?? []),
  );
  return fit[turn % Math.max(1, fit.length)]?.says;
}

/** « Rosalie : « Je file. » »: ce que dit un habitant qui met fin à la conversation pour partir. */
export function farewellText(
  content: Content,
  placeId: string,
  id: string,
  how: 'train' | 'foot',
  world: ReadonlyWorld | null = null,
  turn = 0,
): string {
  const texts = HISTOIRE_TEXTS.farewell;
  const def = content.places[placeId]?.villagers.find((v) => v.id === id);
  if (def === undefined) return '';
  const own = how === 'train' ? def.life?.farewell : def.life?.leavesOnFoot?.says;
  return fill(texts.line, { nom: def.name, texte: pick(own, content, world, turn) ?? texts[how] });
}

/**
 * Le même congé, relu après coup (un écran le cachait): ses mots tant qu'ils sont vrais (sa rame est
 * là, ou il marche encore vers chez lui), sinon ce qui s'est passé.
 */
export function lateFarewellText(
  content: Content,
  world: ReadonlyWorld,
  event: Farewelled,
): string {
  const place = content.places[world.common.place];
  const def = place?.villagers.find((v) => v.id === event.villager);
  if (place === undefined || def === undefined) return '';
  const villager = world.places[world.common.place]?.villagers[event.villager];
  const fresh =
    event.farewell === 'train'
      ? trainFor({ content, world }, place) === 'here'
      : isLeaving(villager);
  return fresh
    ? farewellText(content, place.def.id, def.id, event.farewell, world, event.turn)
    : fill(HISTOIRE_TEXTS.farewell.gone[event.farewell], { nom: def.name });
}

/**
 * Le dernier appel d'une scène rangée de ce lieu, pour ce joueur; `null`: il ne court pas.
 */
export function pausedText(
  content: Content,
  world: ReadonlyWorld,
  me: PlayerIndex,
  scene: string,
): string | null {
  const { place, story } = world.common;
  const run = story?.paused?.find((r) => r.id === scene && r.place === place);
  const def = content.places[place]?.scenes[scene];
  if (run === undefined || def === undefined || !lastCallRuns({ world, content }, def, run))
    return null;
  const way = wayBack({ world, content }, def, run, me);
  const texts = HISTOIRE_TEXTS.scene.pausedCall;
  const held = way.kind === 'mine' ? way.heldBy : null;
  return fill(held === null ? texts[way.kind] : texts.mineHeld, {
    autre: held?.title ?? '',
    titre: def.title,
    consigne: way.kind === 'mine' ? agreeFor(world, me, way.hint) : '',
    nom: world.players[me === 0 ? 1 : 0].name,
    suite: againText(content, place, scene),
  });
}

export function missedText(
  content: Content,
  placeId: string,
  sceneId: string,
  why: 'away' | 'late' = 'away',
): string {
  const scene = content.places[placeId]?.scenes[sceneId];
  const back = returnOf(content, placeId, sceneId);
  if (scene === undefined || back === null) return '';
  const { hour, feast } = back;
  const values = { titre: scene.title, heure: hour, fete: feast ?? '' };
  if (why === 'late') return fill(feast === null ? T.lateHour : T.lateFeast, values);
  return fill(feast === null ? T.hour : T.feast, values);
}
