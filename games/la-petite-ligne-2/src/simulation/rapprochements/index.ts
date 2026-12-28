/**
 * Système « rapprochements »: l'enquête dans les archives, à deux pupitres (hautefonte/02,
 * section 6). L'hôte fait foi: les invités n'envoient que des intentions, et tout l'état tient dans
 * le lieu (`etat/rapprochements.ts`), donc la pause, la sauvegarde et la reconnexion n'ont rien à
 * savoir de plus. Un essai raté ne coûte rien et ne se compte pas.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ArchiveCaseDef, ArchiveLinkDef } from '../../donnees/schemas/rapprochements';
import type { ArchiveState, DeskIndex } from '../../etat/rapprochements';
import { SIM_HZ } from '../noyau/constantes';
import { stopPlayer } from '../noyau/deplacement';
import type { Intent } from '../noyau/entrees';
import type { GameSystem, SimContext } from '../noyau/systemes';
import { applyEffects } from '../regles/effets';
import { remember } from '../regles/memoire';
import type { ArchiveMiss } from './evenements';
import {
  archivesAt,
  caseKey,
  hintWait,
  judge,
  moveRefusal,
  nextRank,
  pendingLinks,
  seatOf,
  threadMemo,
} from './lecture';
import { ARCHIVES } from './reglages';
import { caseAtDesk, freeDesk, nearestPoint } from './visee';

const ticks = (seconds: number): number => Math.round(seconds * SIM_HZ);
const otherDesk = (desk: DeskIndex): DeskIndex => (desk === 0 ? 1 : 0);

interface Seated {
  readonly def: ArchiveCaseDef;
  readonly state: ArchiveState;
  readonly desk: DeskIndex;
}

/** `seatOf`, avec l'état modifiable. */
function seated(sim: SimContext, player: PlayerIndex): Seated | null {
  const seat = seatOf(sim, player);
  const state =
    seat === null ? undefined : sim.world.places[sim.world.common.place]?.archives?.[seat.def.id];
  return seat === null || state === undefined ? null : { def: seat.def, state, desk: seat.desk };
}

function refuse(sim: SimContext, player: PlayerIndex, reason: string): void {
  sim.emit({ type: 'refused', player, reason, target: null });
}

function newState(def: ArchiveCaseDef, tick: number): ArchiveState {
  const desk = { player: null, pick: null, ready: false, since: tick };
  return {
    desks: [{ ...desk }, { ...desk }],
    papers: def.pieces
      .filter((p) => p.arrives === 0)
      .map((p) => ({ id: p.piece, desk: p.desk, at: 'pile', until: tick })),
    links: [],
    naming: null,
    hint: { level: 0, since: tick, rescue: null },
  };
}

/** Ce que le Tableau retient du dossier, à l'ouverture puis à chaque rapprochement. */
function keepThreads(
  sim: SimContext,
  def: ArchiveCaseDef,
  links: ArchiveState['links'],
  rank: number,
): void {
  const key = `${caseKey(def.id)}.${ARCHIVES.memory.threads}`;
  remember(sim, key, threadMemo(rank, def, links), 'duo');
}

/** S'installer à ce meuble (touche d'action); le dossier s'ouvre au premier arrivé. */
export function takeDesk(sim: SimContext, player: PlayerIndex, object: string): void {
  const place = sim.world.places[sim.world.common.place];
  const def = caseAtDesk(sim, object);
  if (place === undefined || def === null) {
    refuse(sim, player, 'gone');
    return;
  }
  const desk = freeDesk(sim, def, object);
  if (desk === null) {
    refuse(sim, player, 'archive-desk-taken');
    return;
  }
  place.archives ??= {};
  const known = place.archives[def.id];
  const state = known ?? newState(def, sim.world.tick);
  if (known === undefined) {
    place.archives[def.id] = state;
    keepThreads(sim, def, state.links, 0);
  }
  Object.assign(state.desks[desk], { player, since: sim.world.tick });
  stopPlayer(sim, player);
  sim.touch('place');
  sim.emit({ type: 'archive_seated', case: def.id, player });
}

/** Quitte ce pupitre: les papiers et les choix restent, mais personne ne nomme plus à distance. */
function leaveDesk(state: ArchiveState, desk: DeskIndex): void {
  state.desks[desk].player = null;
  state.hint.rescue = null;
  if (state.naming === desk) state.naming = null;
}

/** Retire un choix validé: rien ne se nomme plus tant que les deux ne sont pas prêts. */
function unready(state: ArchiveState, desk: DeskIndex): void {
  // L'autre pupitre, s'il attendait, attend encore: seul celui qui renonce se dédit.
  state.desks[desk].ready = false;
  state.naming = null;
}

function clearPicks(state: ArchiveState): void {
  for (const desk of state.desks) Object.assign(desk, { pick: null, ready: false });
  state.naming = null;
}

function movePaper(
  sim: SimContext,
  player: PlayerIndex,
  seat: Seated,
  piece: string,
  to: 'open' | 'pile' | 'tube',
): void {
  const refusal = moveRefusal(sim, seat, piece, to);
  const paper = seat.state.papers.find((p) => p.id === piece);
  if (refusal !== null || paper === undefined) {
    refuse(sim, player, refusal ?? 'gone');
    return;
  }
  const mine = seat.state.desks[seat.desk];
  if (to !== 'open' && mine.pick?.piece === piece) {
    unready(seat.state, seat.desk);
    mine.pick = null;
  }
  paper.at = to;
  if (to !== 'tube') return;
  paper.desk = otherDesk(seat.desk);
  paper.until = sim.world.tick + ticks(seat.def.carrier.seconds);
  sim.emit({ type: 'archive_sent', case: seat.def.id, player });
}

function pickField(
  sim: SimContext,
  player: PlayerIndex,
  seat: Seated,
  piece: string,
  field: string | null,
): void {
  const paper = seat.state.papers.find((p) => p.id === piece);
  const def = archivesAt(sim.content, sim.world.common.place).pieces[piece];
  if (
    paper?.desk !== seat.desk ||
    paper.at !== 'open' ||
    (field !== null && def?.fields.some((f) => f.id === field) !== true)
  ) {
    refuse(sim, player, 'gone');
    return;
  }
  const mine = seat.state.desks[seat.desk];
  const again = mine.pick?.piece === piece && mine.pick.field === field;
  unready(seat.state, seat.desk);
  mine.pick = again ? null : { piece, field };
}

function miss(sim: SimContext, def: ArchiveCaseDef, why: ArchiveMiss, aside: number): void {
  const line = why === 'aside' ? aside : sim.random.int(0, def.margins[why].length);
  sim.emit({ type: 'archive_missed', case: def.id, why, line });
}

/** Un rapprochement établi: papiers suivants, ou conclusion du dossier. */
function establish(
  sim: SimContext,
  actor: PlayerIndex,
  { def, state }: Pick<Seated, 'def' | 'state'>,
  link: ArchiveLinkDef,
  way: number,
  helped: boolean,
): void {
  const { tick } = sim.world;
  state.links.push({ id: link.id, way });
  clearPicks(state);
  state.hint = { level: 0, since: tick, rescue: null };
  for (const desk of state.desks) desk.since = tick;
  sim.emit({ type: 'archive_linked', case: def.id, link: link.id, way, helped });
  if (state.links.length < def.links.length) {
    keepThreads(sim, def, state.links, 0);
    for (const p of def.pieces)
      if (p.arrives <= state.links.length && !state.papers.some((x) => x.id === p.piece))
        state.papers.push({
          id: p.piece,
          desk: p.desk,
          at: 'tube',
          until: tick + ticks(ARCHIVES.delivery),
        });
    return;
  }
  const place = sim.world.places[sim.world.common.place];
  if (place?.archives !== undefined) {
    Reflect.deleteProperty(place.archives, def.id);
    if (Object.keys(place.archives).length === 0) delete place.archives;
  }
  keepThreads(sim, def, state.links, nextRank(sim));
  remember(sim, caseKey(def.id), ARCHIVES.memory.done, 'duo');
  applyEffects(sim, actor, def.effects);
  sim.emit({ type: 'archive_closed', case: def.id });
}

/** L'indice suivant; au-delà du dernier, l'archiviste s'en charge si les deux présents le veulent. */
function askHint(
  sim: SimContext,
  player: PlayerIndex,
  seat: Seated,
  shown: { readonly links: number; readonly level: number },
): void {
  const { def, state, desk } = seat;
  const link = pendingLinks(def, state)[0];
  const { level, since, rescue } = state.hint;
  // Demande périmée: l'écran montrait un autre rapprochement ou un autre niveau.
  if (link === undefined || shown.links !== state.links.length || shown.level !== level) return;
  if (level > 0 && sim.world.tick < since + ticks(hintWait(level))) {
    refuse(sim, player, 'archive-hint-later');
    return;
  }
  if (level < ARCHIVES.hint.levels) {
    state.hint = { level: level + 1, since: sim.world.tick, rescue: null };
    sim.emit({ type: 'archive_hinted', case: def.id, level: level + 1 });
    return;
  }
  const other = otherDesk(desk);
  if (state.desks[other].player === null || rescue === other) {
    establish(sim, player, seat, link, 0, true);
    return;
  }
  if (rescue === desk) return;
  state.hint.rescue = desk;
  sim.emit({ type: 'archive_rescue', case: def.id, player });
}

/** Passe de l'autre côté de la même table (joueur seul). */
function changeSide(sim: SimContext, player: PlayerIndex, seat: Seated): void {
  const other = otherDesk(seat.desk);
  const { def, state } = seat;
  if (def.desks[0].object !== def.desks[1].object || state.desks[other].player !== null) {
    refuse(sim, player, 'archive-desk-taken');
    return;
  }
  leaveDesk(state, seat.desk);
  Object.assign(state.desks[other], { player, since: sim.world.tick });
}

/** Le joueur s'éloigne, parle ou prend le train: sa place se libère, ses papiers restent. */
function stepSeats(sim: SimContext): void {
  const { world } = sim;
  const states = world.places[world.common.place]?.archives;
  if (states === undefined) return;
  const cases = archivesAt(sim.content, world.common.place).cases;
  for (const [id, state] of Object.entries(states)) {
    const def = cases[id];
    if (def === undefined) continue;
    for (const desk of [0, 1] as const) {
      const { player } = state.desks[desk];
      if (player === null) continue;
      const at = nearestPoint(sim, player, def.desks[desk].object);
      const there =
        world.common.phase === 'day' &&
        world.players[player].talk === null &&
        at !== null &&
        at.distance <= ARCHIVES.leaveDistance;
      if (there) continue;
      leaveDesk(state, desk);
      sim.touch('place');
    }
  }
}

type ArchiveIntent = Extract<Intent, { type: `archive_${string}` }>;

function isArchiveIntent(intent: Intent): intent is ArchiveIntent {
  return intent.type.startsWith('archive_');
}

export const archiveSystem: GameSystem = {
  id: 'rapprochements',
  step: stepSeats,
  intent(sim, player, intent) {
    if (!isArchiveIntent(intent)) return;
    const seat = seated(sim, player);
    if (seat === null) return;
    const { def, state, desk } = seat;
    const mine = state.desks[desk];
    mine.since = sim.world.tick;
    sim.touch('place');
    switch (intent.type) {
      case 'archive_move':
        movePaper(sim, player, seat, intent.piece, intent.to);
        return;
      case 'archive_pick':
        pickField(sim, player, seat, intent.piece, intent.field);
        return;
      case 'archive_confirm':
        if (mine.pick === null) refuse(sim, player, 'archive-no-pick');
        else if (state.naming === null && state.desks[otherDesk(desk)].ready) {
          if (!mine.ready) state.naming = desk;
        } else if (!mine.ready && state.naming === null) {
          mine.ready = true;
          sim.emit({ type: 'archive_ready', case: def.id, player });
        }
        return;
      case 'archive_relation': {
        const theirs = state.desks[otherDesk(desk)].pick;
        if (state.naming !== desk || mine.pick === null || theirs === null) return;
        const { pieces } = archivesAt(sim.content, sim.world.common.place);
        const verdict = judge(
          def,
          pieces,
          state.links.map((l) => l.id),
          mine.pick,
          theirs,
          intent.relation,
        );
        if ('link' in verdict) {
          establish(sim, player, seat, verdict.link, verdict.way, false);
          return;
        }
        // Les choix restent posés. Bons papiers, mauvais mot: il n'y a que le mot à reprendre. Sinon
        // chacun revoit le sien, sauf au pupitre vide (joueur seul), qui attend toujours.
        if (verdict.why !== 'relation') {
          state.naming = null;
          for (const d of state.desks) if (d.player !== null) d.ready = false;
        }
        miss(sim, def, verdict.why, verdict.aside ?? 0);
        return;
      }
      case 'archive_cancel':
        if (state.naming === desk) state.naming = null;
        else unready(state, desk);
        return;
      case 'archive_hint':
        askHint(sim, player, seat, intent);
        return;
      case 'archive_side':
        changeSide(sim, player, seat);
        return;
      case 'archive_leave':
        leaveDesk(state, desk);
    }
  },
};
