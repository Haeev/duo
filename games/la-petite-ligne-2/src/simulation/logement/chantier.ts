/**
 * Chantier d'une pièce: l'objet visible (brique `worksite`, une ardoise de devis) devant lequel
 * les joueurs apportent, paient et travaillent. La pièce le nomme (`site` dans sa fiche): le
 * moteur ne connaît ni maison ni ardoise. La touche d'action ouvre l'écran de chantier
 * (`worksite_opened`); les gestes restent les intentions `housing_supply`, `housing_pay` et
 * `housing_work` (`index.ts`). Lectures pures: l'hôte, l'invité et l'interface jugent pareil.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { Brick } from '../../donnees/schemas/briques';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { HousingDef, RoomDef, StageDef } from '../../donnees/schemas/logement';
import type { HousingState, RoomProgress } from '../../etat/logement';
import type { DeepReadonly } from '../../etat/monde';
import type { BrickBehaviour, Look } from '../briques/types';
import { bodyCollides, isBlockedCell, type Blockers } from '../noyau/grille';
import { footprintOf } from '../noyau/obstacles';
import { evaluateAll } from '../regles/conditions';
import { HOUSING_TUNING } from './reglages';

export type WorksiteBrick = Extract<Brick, { brick: 'worksite' }>;

export interface SiteRef {
  readonly housing: HousingDef;
  readonly room: RoomDef;
}

/** La pièce dont cet objet de la carte porte le chantier, `null`: aucune. */
export function siteRoom(place: PlaceContent, object: string): SiteRef | null {
  for (const housing of Object.values(place.housings))
    for (const room of housing.rooms) if (room.site === object) return { housing, room };
  return null;
}

/**
 * À portée de la pièce pour y apporter, payer ou travailler: près de son sol, ou près de son
 * chantier quand il se tient ailleurs (le pied de l'escalier d'un étage pas encore bâti).
 */
export function nearRoom(
  look: Look,
  place: PlaceContent,
  room: RoomDef,
  x: number,
  y: number,
): boolean {
  const a = room.area;
  const r = HOUSING_TUNING.reach;
  if (x >= a.x - r && x <= a.x + a.w + r && y >= a.y - r && y <= a.y + a.h + r) return true;
  if (room.site === undefined) return false;
  const site = place.map.objects.find((o) => o.id === room.site);
  const def = site === undefined ? undefined : look.content.props[site.type];
  if (site === undefined || def === undefined) return false;
  const size = footprintOf(def, site.rotation);
  const nx = Math.max(site.x - size.w / 2, Math.min(x, site.x + size.w / 2));
  const ny = Math.max(site.y - size.h / 2, Math.min(y, site.y + size.h / 2));
  return Math.hypot(x - nx, y - ny) <= r;
}

/** Où se tient qui travaille à un chantier (lieu, m), et vers où il regarde. */
export interface WorkStand {
  /** Place de travail, devant l'ouvrage. */
  x: number;
  y: number;
  /** Cap tourné vers l'ouvrage (0 vers l'est, PI/2 vers le sud). */
  facing: number;
  /** Point d'abord, juste devant l'emprise, d'où l'on avance droit vers la place de travail. */
  approachX: number;
  approachY: number;
  /** Direction de la façade (vers qui travaille). */
  frontX: number;
  frontY: number;
  /** Centre de l'objet, demi-largeur de son emprise en travers de la façade et demi-profondeur. */
  siteX: number;
  siteY: number;
  halfAcross: number;
  halfAlong: number;
}

/**
 * Le point (x, y) est-il devant l'ouvrage, au moins à `along` du centre le long de la façade et pas
 * plus loin de côté que l'emprise ? De là, on rejoint la place de travail en ligne droite.
 */
export function inFrontOf(stand: WorkStand, x: number, y: number, along: number): boolean {
  const rx = x - stand.siteX;
  const ry = y - stand.siteY;
  const a = rx * stand.frontX + ry * stand.frontY;
  const c = -rx * stand.frontY + ry * stand.frontX;
  return a >= along && Math.abs(c) <= stand.halfAcross;
}

// Façade d'un objet selon sa rotation: 0 au sud, 1 à l'est, 2 au nord, 3 à l'ouest.
const FRONT_X = [0, 1, 0, -1] as const;
const FRONT_Y = [1, 0, -1, 0] as const;

/**
 * Place de travail d'une pièce, devant son chantier: le long de la façade de l'objet (sa rotation),
 * à `stand` de son centre (brique `worksite`, sinon les réglages), là où le geste du marteau touche
 * l'ouvrage; `side` (-1, 0, 1) décale d'un côté quand les deux joueurs y travaillent. Rien n'est
 * propre à un logement: chaque chantier a sa place et sa face par sa position et sa rotation.
 * Faux si la pièce n'a pas de chantier posé.
 */
export function workStand(
  look: Look,
  place: PlaceContent,
  room: RoomDef,
  side: -1 | 0 | 1,
  radius: number,
  out: WorkStand,
): boolean {
  if (room.site === undefined) return false;
  const site = place.map.objects.find((o) => o.id === room.site);
  const def = site === undefined ? undefined : look.content.props[site.type];
  if (site === undefined || def === undefined) return false;
  const brick = def.bricks.find((b): b is WorksiteBrick => b.brick === 'worksite');
  const tuning = HOUSING_TUNING.workStand;
  const stand = brick?.stand ?? tuning.distance;
  const fx = FRONT_X[site.rotation];
  const fy = FRONT_Y[site.rotation];
  const size = footprintOf(def, site.rotation);
  const half = fx !== 0 ? size.w / 2 : size.h / 2;
  const lateral = side * tuning.side;
  // Le côté: perpendiculaire à la façade (-fy, fx).
  const lx = -fy * lateral;
  const ly = fx * lateral;
  out.x = site.x + fx * stand + lx;
  out.y = site.y + fy * stand + ly;
  const away = Math.max(stand, half + radius + tuning.margin);
  out.approachX = site.x + fx * away + lx;
  out.approachY = site.y + fy * away + ly;
  out.facing = Math.atan2(-fy, -fx);
  out.frontX = fx;
  out.frontY = fy;
  out.siteX = site.x;
  out.siteY = site.y;
  out.halfAcross = fx !== 0 ? size.h / 2 : size.w / 2;
  out.halfAlong = half;
  return true;
}

/**
 * La place de travail tient-elle ? Au point d'abord, le corps ne touche rien; à la place, il ne
 * touche rien d'autre que l'emprise du chantier lui-même (qu'il mord exprès pour que le marteau porte).
 */
export function standFree(b: Blockers, stand: WorkStand, radius: number): boolean {
  if (bodyCollides(b, stand.approachX, stand.approachY, radius)) return false;
  // Emprise du chantier: demi-largeur en travers de la façade, demi-profondeur le long.
  const hx = stand.frontX !== 0 ? stand.halfAlong : stand.halfAcross;
  const hy = stand.frontX !== 0 ? stand.halfAcross : stand.halfAlong;
  const own = (cx: number, cy: number): boolean =>
    cx + 0.5 > stand.siteX - hx &&
    cx + 0.5 < stand.siteX + hx &&
    cy + 0.5 > stand.siteY - hy &&
    cy + 0.5 < stand.siteY + hy;
  const { x, y } = stand;
  for (let cy = Math.floor(y - radius); cy <= Math.floor(y + radius); cy++)
    for (let cx = Math.floor(x - radius); cx <= Math.floor(x + radius); cx++) {
      if (own(cx, cy) || !isBlockedCell(b, cx, cy)) continue;
      const dx = x - Math.max(cx, Math.min(x, cx + 1));
      const dy = y - Math.max(cy, Math.min(y, cy + 1));
      if (dx * dx + dy * dy < radius * radius) return false;
    }
  return true;
}

/** L'étape en cours d'une pièce et son avancement, `null`: pièce finie ou sans étape. */
export function currentStage(
  room: RoomDef,
  state: DeepReadonly<HousingState> | undefined,
): { stage: StageDef; index: number; progress: DeepReadonly<RoomProgress> } | null {
  const progress = state?.rooms[room.id];
  if (progress === undefined || progress.state === 'restored') return null;
  const stage = room.stages[progress.stage];
  return stage === undefined ? null : { stage, index: progress.stage, progress };
}

/** Tout ce que l'étape demande avant le travail est-il là (matériaux, argent) ? */
export function stageReady(stage: StageDef, progress: DeepReadonly<RoomProgress>): boolean {
  return (
    stage.materials.every((m) => (progress.delivered[m.item] ?? 0) >= m.count) &&
    progress.paid >= stage.cost
  );
}

/** Refus pour commencer ou poursuivre l'étape en cours d'une pièce, `null`: on peut. */
export function stageRefusal(
  look: Look,
  player: PlayerIndex,
  place: PlaceContent,
  state: DeepReadonly<HousingState> | undefined,
  room: RoomDef,
): string | null {
  const current = currentStage(room, state);
  if (current === null) return 'room-done';
  if (room.requires.some((r) => state?.rooms[r]?.state !== 'restored')) return 'room-needs-other';
  if (!evaluateAll({ world: look.world, content: look.content, actor: player }, current.stage.when))
    return 'room-story-not-yet';
  const { x, y } = look.world.players[player].body;
  if (!nearRoom(look, place, room, x, y)) return 'too-far';
  return null;
}

function refOf(look: Look, object: string): (SiteRef & { place: PlaceContent }) | null {
  const place = look.content.places[look.world.common.place];
  const ref = place === undefined ? null : siteRoom(place, object);
  return place === undefined || ref === null ? null : { ...ref, place };
}

export const worksiteBehaviour: BrickBehaviour<WorksiteBrick> = {
  verb: 'Restaurer',
  verbOf(look, _player, target) {
    return refOf(look, target.id)?.room.start === 'absent' ? 'Bâtir' : 'Restaurer';
  },
  // Sans pièce qui le nomme, ou pièce finie: l'objet n'offre plus rien.
  inert(look, _player, target) {
    const ref = refOf(look, target.id);
    if (ref === null) return true;
    const state = look.world.places[look.world.common.place]?.housing?.[ref.housing.id];
    return (state?.rooms[ref.room.id]?.state ?? ref.room.start) === 'restored';
  },
  // L'écran s'ouvre toujours: c'est lui qui dit ce qui manque (autre pièce, devis, matériaux).
  refuse() {
    return null;
  },
  use(sim, player, target) {
    const ref = refOf(sim, target.id);
    if (ref === null) return;
    sim.emit({
      type: 'worksite_opened',
      player,
      target: target.id,
      housing: ref.housing.id,
      room: ref.room.id,
    });
  },
};
