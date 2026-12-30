/**
 * Sauvegarde: l'état complet (tous les lieux) en JSON, contrôlé et migré à la lecture.
 * Pendant la refonte, une sauvegarde d'une étape précédente est refusée poliment (décision du
 * client du 2026-11-10, ADR 0017), sans jamais être remplacée (ADR 0030).
 */
import type { LoadedSave, SaveSnapshot } from '@duo/sdk';
import type { Content } from '../donnees/charger';
import type { PlaceState } from '../etat/lieu';
import { DATA_SCHEMA, type WorldState } from '../etat/monde';
import type { Member } from '../simulation/noyau/monde';
import { bearsOthers } from './support';
import { packFacts, type PackedFacts } from './faits';
import { readSave, type LostService, type ReadFailure } from './format';
import { dropOutdatedServices, settleLostServices } from './service-perdu';
import { matchMembers, seatMembers, settleForResume } from './reprise';
import { storyProgress } from './seance';
import { fillText, SAVE_TEXTS } from './textes';

const LABEL_MAX = 40;

/** Ce que le salon de Duo montre d'une partie: où, quand, qui. */
export interface SaveSummary {
  readonly place: string;
  readonly day: number;
  readonly hours: number;
  readonly minutes: number;
  readonly players: readonly [string, string];
}

export function summaryOf(world: WorldState, content?: Content): SaveSummary {
  return {
    place: content?.places[world.common.place]?.def.name ?? '',
    day: world.common.day,
    hours: Math.floor(world.minutes / 60) % 24,
    minutes: Math.floor(world.minutes % 60),
    players: [world.players[0].name, world.players[1].name],
  };
}

/** Fiche du salon, 40 caractères au plus: les prénoms sautent d'abord, puis le nom du lieu se coupe. */
export function labelOf(summary: SaveSummary): string {
  const values = {
    place: summary.place,
    day: summary.day,
    hours: summary.hours,
    minutes: String(summary.minutes).padStart(2, '0'),
    players: summary.players.join(SAVE_TEXTS.playersJoin),
  };
  if (summary.place === '')
    return fillText(SAVE_TEXTS.labelWithoutPlace, values).slice(0, LABEL_MAX);
  const full = fillText(SAVE_TEXTS.labelWithPlayers, values);
  if (full.length <= LABEL_MAX) return full;
  const plain = fillText(SAVE_TEXTS.label, values);
  if (plain.length <= LABEL_MAX) return plain;
  const tail = fillText(SAVE_TEXTS.label, { ...values, place: '' });
  const room = LABEL_MAX - tail.length - 1;
  return `${summary.place.slice(0, Math.max(1, room))}…${tail}`.slice(0, LABEL_MAX);
}

/**
 * Instantané à enregistrer. Les données tiennent à l'état lui-même, sans copie profonde: le SDK les
 * sérialise tout de suite (avant le prochain pas). Sans contenu (essais), l'état
 * garde sa forme de jeu: aucun meuble omis, mémoire des faits entière.
 */
export function snapshotOf(world: WorldState, content?: Content): SaveSnapshot {
  // Avancement de l'histoire: la plateforme le reprend dans la fiche, l'historique et le score.
  const progress = content === undefined ? null : storyProgress(content, world);
  return {
    label: labelOf(summaryOf(world, content)),
    ...(progress === null ? {} : { progress }),
    dataSchema: DATA_SCHEMA,
    data: lighter(world, content),
  };
}

/** L'état tel qu'il s'écrit: la mémoire des faits y est compacte, sous `progress.facts`. */
type SavedWorld = Omit<WorldState, 'progress'> & {
  readonly progress: Omit<WorldState['progress'], 'memory'> & { readonly facts: PackedFacts };
};

/**
 * L'état moins ce qui ne tient qu'à la séance: qui est au noir en ce moment (`voyage/noir.ts`) et les
 * silences (musique, ambiance) et le thème annoncés, en heure de session (`ambiance/`); et moins les meubles de la carte sans état,
 * que la reprise refait (`withoutBareProps`). La mémoire des faits s'écrit compacte (`faits.ts`). Seuls les objets allégés sont recopiés.
 */
function lighter(world: WorldState, content: Content | undefined): WorldState | SavedWorld {
  const common = { ...world.common };
  delete common.dark;
  const places: WorldState['places'] = {};
  for (const [id, state] of Object.entries(world.places)) {
    const place = { ...state, objects: withoutBareProps(state.objects, id, content) };
    delete place.calm;
    delete place.theme;
    delete place.hush;
    places[id] = place;
  }
  if (content === undefined) return { ...world, common, places };
  const { memory, ...progress } = world.progress;
  return { ...world, common, places, progress: { ...progress, facts: packFacts(memory) } };
}

/**
 * Trois quarts des meubles de la carte n'ont rien à retenir (`{}`): `completeMapObjects` les refait
 * à la reprise. Un meuble qu'elle ne referait pas (posé, disparu de la carte, sans fiche) s'écrit.
 */
function withoutBareProps(
  objects: PlaceState['objects'],
  place: string,
  content: Content | undefined,
): PlaceState['objects'] {
  const remade = new Set<string>();
  for (const { id, type } of content?.places[place]?.map.objects ?? [])
    if (content?.props[type] !== undefined) remade.add(id);
  if (remade.size === 0) return objects;
  const kept: PlaceState['objects'] = {};
  for (const [id, states] of Object.entries(objects))
    if (!remade.has(id) || Object.keys(states).length > 0) kept[id] = states;
  return kept;
}

/** Message à montrer aux joueurs à la reprise: `info` (reprise avec une remarque) ou `refused` (partie neuve). */
export interface ResumeNotice {
  readonly kind: 'info' | 'refused';
  readonly message: string;
}

export type RestoreResult =
  | {
      readonly ok: true;
      readonly world: WorldState;
      readonly notice: ResumeNotice | null;
      /** Services en cours qui ne peuvent plus reprendre, retirés (pour le journal). */
      readonly lost: readonly LostService[];
    }
  | { readonly ok: false; readonly reason: string; readonly notice: ResumeNotice };

const REFUSAL_TEXT: Readonly<Record<ReadFailure | 'other-duo' | 'unknown-place', string>> = {
  'older-stage': SAVE_TEXTS.refused.olderStage,
  newer: SAVE_TEXTS.refused.newer,
  damaged: SAVE_TEXTS.refused.damaged,
  'other-duo': SAVE_TEXTS.refused.otherDuo,
  'unknown-place': SAVE_TEXTS.refused.unknownPlace,
};

function refusal(kind: keyof typeof REFUSAL_TEXT, reason: string): RestoreResult {
  return { ok: false, reason, notice: { kind: 'refused', message: REFUSAL_TEXT[kind] } };
}

/**
 * Les lieux dont une sauvegarde a besoin avant d'être reprise: celui où l'on joue et tous ceux où
 * l'on est allé (le carnet et les contrôles de reprise les lisent), dans l'ordre
 * des voyages: un lieu peut citer ceux d'avant. Vide si elle est illisible.
 */
export function savedPlaces(loaded: Pick<LoadedSave, 'dataSchema' | 'data'>): string[] {
  const read = readSave(loaded);
  if (!read.ok) return [];
  const { common, progress, places } = read.world;
  return [...progress.opened, ...Object.keys(places), common.place];
}

/**
 * Relit une sauvegarde pour ces deux joueurs. Ne lève jamais: un refus dit pourquoi (`reason`, pour
 * le journal) et ce qu'il faut dire aux joueurs (`notice`). Un seul joueur connu de la sauvegarde:
 * l'autre prend la place du personnage absent (voir `matchMembers`).
 */
export function restoreWorld(
  content: Content,
  loaded: Pick<LoadedSave, 'dataSchema' | 'data'>,
  members: readonly [Member, Member],
): RestoreResult {
  const read = readSave(loaded, undefined, undefined, undefined, (prop, placed) =>
    bearsOthers(content, prop, placed),
  );
  if (!read.ok) return refusal(read.kind, read.reason);
  const world = read.world;
  // Silences et thème d'une autre séance: leur heure ne veut plus rien dire, l'hôte dira les siens.
  for (const place of Object.values(world.places)) {
    delete place.calm;
    delete place.theme;
    delete place.hush;
  }
  const match = matchMembers(world, members);
  if (match.kind === 'other-duo') return refusal('other-duo', 'sauvegarde d’un autre duo');
  const place = world.common.place;
  // Jamais un refus pour un lot oublié: la partie serait perdue pour une faute du jeu.
  if (place in content.awaited) throw new Error(`reprise avant les lots de « ${place} »`);
  if (!(place in content.places) || !(place in world.places))
    return refusal('unknown-place', `lieu inconnu: ${place}`);
  const replaced = seatMembers(world, members, match);
  const lost = [...read.lost, ...dropOutdatedServices(content, world)];
  settleForResume(content, world);
  const said = [replaced, settleLostServices(content, world, lost)].filter((text) => text !== null);
  return {
    ok: true,
    world,
    notice: said.length === 0 ? null : { kind: 'info', message: said.join(' ') },
    lost,
  };
}
