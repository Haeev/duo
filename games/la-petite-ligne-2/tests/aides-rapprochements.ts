/**
 * Aides des tests des Rapprochements: une partie posée devant les pupitres, et de quoi y jouer par les
 * seules intentions. `solve` connaît la réponse (elle est dans la fiche): ces parties prouvent que
 * tout se joue, pas que l'énigme se comprend (cela se juge à l'aveugle, puis en séance).
 */
import { expect } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type {
  ArchiveCaseDef,
  ArchiveLinkDef,
  ArchiveRef,
} from '../src/donnees/schemas/rapprochements';
import type { ArchiveState } from '../src/etat/rapprochements';
import { aimOf } from '../src/simulation/briques/visee';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { bodyCollides } from '../src/simulation/noyau/grille';
import { currentBlockers } from '../src/simulation/noyau/obstacles';
import type { Sim } from '../src/simulation/noyau/pas';
import {
  archivesAt,
  archiveView,
  type ArchiveView,
} from '../src/simulation/rapprochements/lecture';
import { remember } from '../src/simulation/regles/memoire';
import { HAUTEFONTE } from './aides-hautefonte';
import { act, contextOf, wait } from './aides-l3';
import { brasserieAt } from './aides-midi';
import { visit } from './aides-visite';

export const LESSON = 'la-signature';
export const CASE = 'la-cote-17';
export const DESK_511 = 'c5-corb-table';
export const DESK_503 = 'c5-503';

export function caseDef(content: Content, id: string): ArchiveCaseDef {
  const def = archivesAt(content, HAUTEFONTE).cases[id];
  if (def === undefined) throw new Error(`dossier ${id} absent`);
  return def;
}

export function stateOf(sim: Sim, id: string): ArchiveState {
  const state = sim.world.places[HAUTEFONTE]?.archives?.[id];
  if (state === undefined) throw new Error(`dossier ${id} pas ouvert`);
  return state;
}

export function viewOf(sim: Sim, player: PlayerIndex): ArchiveView {
  const view = archiveView(sim, player);
  if (view === null) throw new Error(`joueur ${String(player)} pas au pupitre`);
  return view;
}

/** Hautefonte à 10 h, les faits donnés écrits, personne au pupitre. */
export function siegeWith(content: Content, facts: Readonly<Record<string, string>>): Sim {
  const sim = brasserieAt(content, 600);
  for (const [key, value] of Object.entries(facts)) remember(contextOf(sim), key, value, 'duo');
  return sim;
}

export const caseOpen = (content: Content): Sim =>
  siegeWith(content, { 'hautefonte.acte2.corbiere-consigne': 'fait' });

/**
 * Monte au cinquième par les escaliers (chez Corbière), puis va devant ce pupitre: la place libre
 * la plus proche d'où la touche d'action le vise. Sa table fait deux mètres: on la vise par un bout.
 */
export function goToDesk(sim: Sim, player: PlayerIndex, object: string): void {
  visit(sim, player, 'corbiere');
  const place = sim.content.places[HAUTEFONTE];
  const desk = place?.map.objects.find((o) => o.id === object);
  const blockers = currentBlockers(sim.content, sim.world);
  if (desk === undefined || blockers === null) throw new Error(`pupitre ${object}`);
  const { body } = sim.world.players[player];
  for (let ring = 0.6; ring <= 2; ring += 0.1)
    for (let a = 0; a < 48; a++) {
      const angle = (a * Math.PI) / 24;
      body.x = desk.x + Math.cos(angle) * ring;
      body.y = desk.y + Math.sin(angle) * ring;
      body.facing = angle + Math.PI;
      if (bodyCollides(blockers, body.x, body.y, sim.content.settings.movement.radius)) continue;
      if (aimOf(sim, player)?.id === object) return;
    }
  throw new Error(`aucune place libre devant ${object}`);
}

/** S'installe à ce pupitre à la touche d'action. */
export function sitAt(sim: Sim, player: PlayerIndex, object: string): void {
  goToDesk(sim, player, object);
  expect(aimOf(sim, player)).toMatchObject({ id: object, action: 'archive', refusal: null });
  act(sim, player, { type: 'act' });
  expect(archiveView(sim, player)).not.toBeNull();
}

export function bothSeated(content: Content, first: PlayerIndex = 0): Sim {
  const sim = caseOpen(content);
  sitAt(sim, first, DESK_511);
  sitAt(sim, first === 0 ? 1 : 0, DESK_503);
  return sim;
}

type Send = (player: PlayerIndex, intent: Intent) => readonly GameEvent[];

/** Sort ce papier de la chemise ou du courrier (en posant l'autre s'il le faut) et y choisit `ref`. */
export function choose(
  view: () => ArchiveView,
  send: (intent: Intent) => void,
  ref: ArchiveRef,
): void {
  if (!view().open.some((p) => p.def.id === ref.piece)) {
    const extra = view().open.length >= 2 ? view().open[0]?.def.id : undefined;
    if (extra !== undefined) send({ type: 'archive_move', piece: extra, to: 'pile' });
    send({ type: 'archive_move', piece: ref.piece, to: 'open' });
  }
  const { pick } = view();
  if (pick?.piece !== ref.piece || pick.field !== ref.field)
    send({ type: 'archive_pick', piece: ref.piece, field: ref.field });
}

/** Un essai entier: chacun choisit, `leader` valide d'abord, l'autre nomme. */
export function attempt(
  sim: Sim,
  refs: readonly [ArchiveRef, ArchiveRef],
  relation: ArchiveLinkDef['relation'],
  leader: PlayerIndex = 0,
): GameEvent[] {
  const events: GameEvent[] = [];
  const send: Send = (player, intent) => {
    const got = act(sim, player, intent);
    events.push(...got);
    return got;
  };
  const last: PlayerIndex = leader === 0 ? 1 : 0;
  for (const p of [leader, last]) {
    const ref = refs[viewOf(sim, p).desk];
    choose(
      () => viewOf(sim, p),
      (intent) => send(p, intent),
      ref,
    );
  }
  if (!viewOf(sim, leader).ready) send(leader, { type: 'archive_confirm' });
  if (viewOf(sim, last).naming !== 'mine') send(last, { type: 'archive_confirm' });
  expect(viewOf(sim, last).naming).toBe('mine');
  send(last, { type: 'archive_relation', relation });
  return events;
}

/** Les deux côtés d'un rapprochement, rangés par pupitre. */
export function sidesOf(
  def: ArchiveCaseDef,
  link: ArchiveLinkDef,
  way = 0,
): [ArchiveRef, ArchiveRef] {
  const [a, b] = [link.ways[way]?.a, link.ways[way]?.b];
  if (a === undefined || b === undefined) throw new Error('rapprochement vide');
  return def.pieces.find((p) => p.piece === a.piece)?.desk === 0 ? [a, b] : [b, a];
}

/** Établit ce rapprochement comme un duo qui a compris. */
export function solve(sim: Sim, id: string, link: string, leader: PlayerIndex = 0): GameEvent[] {
  const def = caseDef(sim.content, id);
  const found = def.links.find((l) => l.id === link);
  if (found === undefined) throw new Error(`rapprochement ${link}`);
  wait(sim, 3);
  const events = attempt(sim, sidesOf(def, found), found.relation, leader);
  expect(events).toContainEqual({ type: 'archive_linked', case: id, link, way: 0, helped: false });
  return events;
}

/** Demande un indice, comme l'écran: avec ce qu'il montre. */
export function askHint(sim: Sim, player: PlayerIndex): GameEvent[] {
  const { threads, hint } = viewOf(sim, player);
  return act(sim, player, { type: 'archive_hint', links: threads.length, level: hint.level });
}
