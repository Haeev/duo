/**
 * Reprise: ce qu'on remet d'aplomb quand une partie rechargée repart, et la règle de l'invité
 * différent de celui de la sauvegarde.
 */
import type { Content } from '../donnees/charger';
import type { WorldState } from '../etat/monde';
import { initialBrickStates } from '../etat/briques';
import { createRandom } from '@duo/sdk/sim';
import { MINUTES_PER_DAY, SIM_DT } from '../simulation/noyau/constantes';
import { idleInput } from '../simulation/noyau/entrees';
import { interruptPlayers, type SimContext } from '../simulation/noyau/systemes';
import type { Member } from '../simulation/noyau/monde';
import { creditOldWork } from '../simulation/quetes/auteurs';
import { restVehicles } from '../simulation/vehicules/etat';
import { completeTrip } from '../simulation/voyage/index';
import { knowsHands } from './format';
import { fillText, SAVE_TEXTS } from './textes';

export type MemberMatch =
  | { readonly kind: 'same' }
  | {
      readonly kind: 'replaced';
      readonly slot: 0 | 1;
      readonly member: Member;
      readonly previous: string;
    }
  | { readonly kind: 'other-duo' };

/**
 * Règle de l'invité différent (proposée, à valider par le client): la sauvegarde appartient à un
 * duo. Si les deux joueurs actuels y figurent (dans n'importe quel rôle), rien à faire. Si un seul y
 * figure, l'autre prend la place du personnage absent: position, sac, argent, besoins, quêtes et
 * amitiés restent, l'apparence est à refaire (nouvelle personne). Si aucun n'y figure, la
 * sauvegarde est refusée (autre duo).
 */
export function matchMembers(world: WorldState, members: readonly [Member, Member]): MemberMatch {
  const saved = [world.players[0].member, world.players[1].member];
  const present = members.map((m) => saved.includes(m.id));
  if (present[0] && present[1] && members[0].id !== members[1].id) return { kind: 'same' };
  if (present[0] === present[1]) return { kind: 'other-duo' };
  const newcomer = present[0] ? members[1] : members[0];
  const stays = present[0] ? members[0] : members[1];
  const slot: 0 | 1 = world.players[0].member === stays.id ? 1 : 0;
  return { kind: 'replaced', slot, member: newcomer, previous: world.players[slot].name };
}

/**
 * Applique la règle ci-dessus. Le pseudo de Duo ne nomme qu'un personnage pas encore créé: un
 * personnage composé garde le prénom choisi dans l'éditeur (photo, miroir), à chaque reprise.
 */
export function seatMembers(
  world: WorldState,
  members: readonly [Member, Member],
  match: MemberMatch,
): string | null {
  for (const player of world.players) {
    const current = members.find((m) => m.id === player.member);
    if (current !== undefined && player.look === null) player.name = current.name.slice(0, 40);
  }
  if (match.kind !== 'replaced') return null;
  const player = world.players[match.slot];
  player.member = match.member.id;
  player.name = match.member.name.slice(0, 40);
  player.look = null;
  player.gender = null;
  const text = player.name === match.previous ? SAVE_TEXTS.newComputer : SAVE_TEXTS.replacedGuest;
  return fillText(text, { name: player.name, previous: match.previous });
}

/** Les cases sauvegardées, dans la longueur voulue (cases ajoutées vides, cases en trop perdues). */
function refit<T>(kept: readonly T[] | undefined, wanted: readonly T[]): T[] {
  return wanted.map((empty, i) => kept?.[i] ?? empty);
}

/**
 * Donne leur état de départ aux objets de la carte que la sauvegarde ne connaît pas (meubles
 * ajoutés au lieu depuis) et aux briques ajoutées à un objet connu. Sans cela un banc neuf n'a
 * aucune place et répond « place prise » pour toujours dans une partie reprise.
 */
function completeMapObjects(content: Content, world: WorldState): void {
  for (const [id, state] of Object.entries(world.places)) {
    for (const object of content.places[id]?.map.objects ?? []) {
      const prop = content.props[object.type];
      if (prop === undefined) continue;
      const initial = initialBrickStates(prop.bricks);
      const saved = state.objects[object.id];
      const merged = { ...initial, ...saved };
      // Le nombre de places a pu changer depuis la sauvegarde: on recale la longueur sur la donnée.
      if (initial.sit !== undefined) merged.sit = refit(saved?.sit, initial.sit);
      if (initial.sleep !== undefined) merged.sleep = refit(saved?.sleep, initial.sleep);
      // Un rangement ne rétrécit jamais à la reprise: ce qui y était rangé appartient aux joueurs.
      if (initial.store !== undefined && (saved?.store?.length ?? 0) < initial.store.length)
        merged.store = refit(saved?.store, initial.store);
      state.objects[object.id] = merged;
    }
  }
}

/**
 * Ce qui n'a pas de sens après un rechargement: gestes et dialogues en cours, cible visée, voyage
 * interrompu, place tenue à bord d'un véhicule de voie, et ce que chaque système déclare lui-même
 * (`GameSystem.interrupt`, cause `reload`). Le trajet en train se termine comme à l'arrivée en
 * gare (`completeTrip`); un départ sur le marchepied s'annule.
 */
export function settleForResume(content: Content, world: WorldState): void {
  const { common } = world;
  // Personne n'écoute encore: les événements (aube franchie à bord, par exemple) se perdent.
  const idle = idleInput(0);
  const sim: SimContext = {
    world,
    content,
    dt: SIM_DT,
    random: createRandom(world.rng),
    inputs: [idle, idle],
    emit: () => undefined,
    touch: () => undefined,
  };
  // Le trajet en cours se termine par la même règle qu'à l'arrivée en gare (heure, jour, nuit à
  // bord, lieu desservi); sur le marchepied, le départ s'annule.
  if (common.phase === 'travel') completeTrip(sim);
  common.phase = 'day';
  common.travel = null;
  for (const player of world.players) {
    player.gesture = null;
    player.talk = null;
    player.aim = null;
  }
  for (const villager of Object.values(world.places[common.place]?.villagers ?? {}))
    villager.talkingWith = null;
  completeMapObjects(content, world);
  if (!knowsHands(world)) creditOldWork(world, content);
  // Un véhicule de voie reste où il était (rangé ou posé), à l'arrêt, les joueurs descendus.
  restVehicles(world);
  // Règle des coupures: chaque système rend ce qu'un joueur tenait et qui demandait une interface
  // ouverte (ligne à l'eau, meuble en main).
  interruptPlayers(sim, 'reload');
  // Le schéma admet 1440 (minuit pile): ramené sur le cadran comme le fait `addMinutes`.
  world.minutes %= MINUTES_PER_DAY;
}
