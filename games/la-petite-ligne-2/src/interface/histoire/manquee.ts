/** Ce qu'on lit quand une scène à heure s'abandonne: laquelle, pourquoi, et quand elle revient. */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { CalendarEventDef } from '../../donnees/schemas/temps';
import type { Farewell } from '../../donnees/schemas/vie-habitant';
import type { ReadonlyWorld } from '../../etat/monde';
import { isLeaving } from '../../simulation/habitants/depart';
import { trainFor } from '../../simulation/monde/marchepied';
import { evaluateAll } from '../../simulation/regles/conditions';
import { lastCallRuns, waitsUntil, wayBack } from '../../simulation/scenes/attente';
import { agreeFor } from '../../simulation/dialogues/accords';
import { fill } from '../textes';
import { hourText, returnOf, returnText, type SceneReturn } from '../../simulation/quetes/retour';
import { againKey } from './modele';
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
  const other = me === 0 ? 1 : 0;
  const texts = HISTOIRE_TEXTS.scene.pausedCall;
  const heldBy = way.kind === 'mine' ? way.heldBy : null;
  const holding = way.kind === 'mine' || way.kind === 'other' ? way.holding : null;
  const held = heldBy ?? holding;
  const back = returnOf(content, place, scene, world.common.day, world);
  let call: string = texts[way.kind];
  if (holding !== null)
    call =
      way.kind === 'other'
        ? texts.otherHeld
        : heldBy === null
          ? texts.mineHolding
          : texts.bothHolding;
  else if (heldBy !== null) call = texts.mineHeld;
  if (way.kind === 'after' && back !== null && back.date !== null) call = texts.afterFeast;
  // Une consigne finit déjà par son point, entre guillemets aussi.
  const stop = /\{consigne\}(\u00a0»)?$/u.test(call) ? '' : '.';
  return fill(call + stop + HISTOIRE_TEXTS.scene.pausedAgain[againKey(back)], {
    autre: (way.kind === 'after' ? way.current : held)?.title ?? '',
    titre: def.title,
    consigne:
      way.kind === 'mine' || way.kind === 'other'
        ? agreeFor(world, way.kind === 'mine' ? me : other, way.hint)
        : '',
    nom: world.players[other].name,
    retour: back === null ? '' : returnText(back),
    heure: hourText(waitsUntil({ world, content }, def)),
  });
}

/** Une scène à heure s'est arrêtée sans être finie: pourquoi, et quand elle revient après `day`. */
export function missedText(
  content: Content,
  placeId: string,
  sceneId: string,
  why: 'away' | 'late' = 'away',
  day = 1,
  world?: ReadonlyWorld,
): string {
  const scene = content.places[placeId]?.scenes[sceneId];
  const back = returnOf(content, placeId, sceneId, day, world);
  if (scene === undefined || back === null) return '';
  return fill(T[why], { titre: scene.title, suite: nextTime(back) });
}

/** La fête dont l'ouverture n'a jamais commencé, et quand elle revient; vide: aucune date. */
export function neverText(
  content: Content,
  placeId: string,
  sceneId: string,
  event: Pick<CalendarEventDef, 'name'>,
  day: number,
): string {
  const back = returnOf(content, placeId, sceneId, day);
  return back === null ? '' : fill(T.never, { nom: event.name, suite: nextTime(back) });
}

function nextTime(back: SceneReturn): string {
  const retour = returnText(back);
  return fill(back.opens ? T.opening : T.again, {
    retour,
    Retour: retour.charAt(0).toUpperCase() + retour.slice(1),
  });
}
