/**
 * Description d'un lieu pour le rendu: ce que le moteur dessine, tiré des données du lieu
 * (`PlaceContent`) et de son état (`PlaceState`), sans rien nommer. Chaque élément posé devient un
 * « volume »: une emprise, une hauteur, un modèle demandé, et ce qu'il sait faire à l'écran
 * (cacher un personnage, réagir à la visée). Logique pure: testable sans WebGL.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { DeepReadonly } from '../../etat/monde';
import type { PlaceState } from '../../etat/lieu';
import type { FloorDef } from '../../donnees/schemas/lieu';
import { isPosed, objectsById, poseHeight } from '../../donnees/poses';
import { DOORS, doorSills, type Sill } from '../../donnees/seuils';
import type { OccluderBox } from '../occultation';
import { RENDER_SETTINGS } from '../reglages';
import { DECOR_MANIFEST } from './decors-manifeste';
import { clearOf, type Footprint } from './emprises';
import { tallFootprints } from './files';
import { groundModelOf } from './recoltes';
import { HARVEST_LOOK } from './reglages-recoltes';
import { roomStyle } from './reglages-pieces';
import { TILE_SETTINGS } from './reglages-tuiles';
import { placeGroundField } from './terrain-rendu';
import { lockVolumes } from './verrous';
import { propsOnTop } from '../../simulation/logement/pose';
import { poseRuleOf } from '../../simulation/logement/familles';
import type { Coat, PropDef } from '../../donnees/schemas/meuble';
import type { ClockPace } from '../../donnees/schemas/horloge';
import { DECO_VIEW } from '../deco/reglages';

/**
 * Forme simple d'un volume sans modèle. Les trois dernières sont celles d'une porte (`formes.ts`):
 * `door` encadrement et vantail, `mat` paillasson, `hatch` porte au sol (escalier, trappe).
 */
export type StandInShape = 'box' | 'ball' | 'post' | 'slab' | 'door' | 'mat' | 'hatch';

export interface SceneVolume {
  /** Identifiant d'instance: celui de la carte, d'un meuble posé (`pose-<n>`), ou fabriqué. */
  readonly id: string;
  /** Nœud du modèle 3D demandé, `null`: jamais de modèle (zone, objet au sol). */
  readonly model: string | null;
  /** Centre de l'emprise sur la carte (m, x est, y sud). */
  readonly x: number;
  readonly y: number;
  /** Emprise à la rotation 0 (façade au sud), en mètres. */
  readonly w: number;
  readonly h: number;
  /** Quarts de tour: 0 façade au sud, 1 à l'est, 2 au nord, 3 à l'ouest. */
  readonly rotation: 0 | 1 | 2 | 3;
  /**
   * Cap exact du modèle (radians autour de la verticale), à la place du quart de tour. L'emprise
   * reste celle du quart de tour: un modèle long ainsi tourné en sort (les obstacles de verrou
   * restent donc au quart de tour, `verrous.ts`).
   */
  readonly yaw?: number;
  /** Hauteur du bas du volume au-dessus du sol (un toit, un houppier), et hauteur du volume (m). */
  readonly base: number;
  readonly height: number;
  readonly shape: StandInShape;
  /** Couleur imposée de la forme simple; absente: teinte tirée de l'identifiant du modèle. */
  readonly color?: string;
  /**
   * Porte d'une pièce: hauteur où elle se coupe avec son mur quand il est devant la caméra (la
   * coupe du style de la pièce). Absente: la porte reste entière.
   */
  readonly cutHeight?: number;
  /** Horloge qui a sa marche à elle (`clock` du meuble); absente: l'heure du monde. */
  readonly clock?: ClockPace;
  /** Robe d'une bête (`coat` de sa fiche, `robes.ts`); absente: les teintes du modèle. */
  readonly coat?: Coat;
  /** Peut cacher un personnage: il s'efface quand il est entre la caméra et le joueur. */
  readonly occludes: boolean;
  /**
   * Volume qui ne remplit pas sa boîte (un portail ouvert): il ne s'efface que si le rayon du
   * personnage vers la caméra passe sous une de ses parties (`standingProfile`).
   */
  readonly hollow?: boolean;
  /** Peut être la cible de la touche d'action (son identifiant est celui de `PlayerState.aim`). */
  readonly aimable: boolean;
  /**
   * Point de la carte où se lit la hauteur du sol (relief); absent: le centre. Les cases d'un
   * potager se posent ainsi à la hauteur du potager, pas chacune à la sienne.
   */
  readonly foot?: { readonly x: number; readonly y: number };
  /** Forme provisoire commune à tous les volumes qui la demandent (`bundle`: ballot d'un objet au sol). */
  readonly standIn?: 'bundle';
  /** Échelle du modèle (un objet ramassé posé au sol); absente: 1. */
  readonly scale?: number;
  /**
   * Volume dynamique sans visée ni effacement, posé en instance avec ceux du même modèle (un
   * appel de dessin par modèle: les cases et les plants d'un potager).
   */
  readonly batch?: boolean;
  /**
   * La saison ne le touche pas (ni teinte, ni neige): une culture, dont la couleur dit l'état de
   * pousse au joueur.
   */
  readonly seasonless?: boolean;
  /**
   * Décor flottant (`placement.floats` de sa fiche): sur une case d'eau, son bas se pose à la
   * surface de l'eau, pas sur le fond.
   */
  readonly floats?: boolean;
}

export interface PlaceDescription {
  readonly id: string;
  /** Taille de la carte en cases de 1 m. */
  readonly width: number;
  readonly height: number;
  readonly volumes: readonly SceneVolume[];
  /** Sol déclaré par la carte (`sol.ts`); absent: la plaque d'essai. */
  readonly floor?: FloorDef;
}

type StandInSettings = typeof RENDER_SETTINGS.standIn;

/** Emprise au sol d'un volume une fois tourné (m). */
export function footprint(volume: Pick<SceneVolume, 'w' | 'h' | 'rotation'>): {
  w: number;
  h: number;
} {
  return volume.rotation % 2 === 0 ? { w: volume.w, h: volume.h } : { w: volume.h, h: volume.w };
}

/** Boîte du volume dans le repère Three.js (X est, Y haut, Z sud). */
export function boxOf(volume: SceneVolume): OccluderBox {
  const size = footprint(volume);
  const share = volume.shape === 'ball' ? RENDER_SETTINGS.occlusion.ballShare : 1;
  const w = (size.w * share) / 2;
  const h = (size.h * share) / 2;
  const middle = volume.base + volume.height / 2;
  const up = (volume.height * share) / 2;
  return {
    id: volume.id,
    min: { x: volume.x - w, y: middle - up, z: volume.y - h },
    max: { x: volume.x + w, y: middle + up, z: volume.y + h },
  };
}

type DoorLook = typeof TILE_SETTINGS.interior;

/**
 * Volumes de l'objet visible d'une porte, posés sur son seuil (`donnees/seuils.ts`) et tournés
 * vers la pièce où l'on arrive. Dans une pièce: l'encadrement et son vantail (la cible), plus un
 * paillasson qui marque le seuil au sol même quand la porte s'efface devant la caméra. Dehors: le
 * paillasson seul (le bâtiment porte déjà sa porte). Au sol: le cadre de l'escalier.
 */
export function doorVolumes(
  id: string,
  sill: Sill,
  indoor: boolean,
  look: DoorLook = TILE_SETTINGS.interior,
  /** Hauteur de coupe des murs de la pièce (son style); absente: porte jamais coupée. */
  cutHeight?: number,
): SceneVolume[] {
  const rotation = sill.ny > 0.5 ? 0 : sill.nx > 0.5 ? 1 : sill.ny < -0.5 ? 2 : 3;
  const plain = { model: null, rotation, base: 0 } as const;
  if (sill.kind === 'floor')
    return [
      {
        ...plain,
        id,
        x: sill.x,
        y: sill.y,
        w: look.hatch.size,
        h: look.hatch.size,
        height: look.hatch.height,
        shape: 'hatch',
        occludes: false,
        aimable: true,
      },
    ];
  const width = sill.halfWidth * 2;
  // Dedans, un paillasson posé devant la porte; dehors, une marche de pierre collée au seuil.
  const m = indoor ? look.mat : look.sill;
  const out = m.gap + m.depth / 2;
  const mat: SceneVolume = {
    ...plain,
    id: indoor ? `${id}-tapis` : id,
    x: sill.x + sill.nx * out,
    y: sill.y + sill.ny * out,
    w: width * 0.9,
    h: m.depth,
    height: m.height,
    shape: 'mat',
    ...(indoor ? {} : { color: look.sill.color }),
    occludes: false,
    aimable: !indoor,
  };
  if (!indoor) return [mat];
  const back = look.door.depth / 2;
  return [
    {
      ...plain,
      id,
      x: sill.x - sill.nx * back,
      y: sill.y - sill.ny * back,
      w: width + look.doorJamb * 2,
      h: look.door.depth,
      height: look.door.height,
      shape: 'door',
      ...(cutHeight === undefined ? {} : { cutHeight }),
      occludes: true,
      aimable: true,
    },
    mat,
  ];
}

/**
 * Volumes fixes d'un lieu: ses zones bloquées et les meubles de sa carte. `extras`: volumes
 * ajoutés par l'appelant (page de démonstration, futur format des murs et des toits).
 */
export function describePlace(
  content: Content,
  place: PlaceContent,
  extras: readonly SceneVolume[] = [],
  settings: StandInSettings = RENDER_SETTINGS.standIn,
  /** Faux pour un grand lieu: haies, berges et murs montrent déjà ses zones pleines. */
  slabs = true,
): PlaceDescription {
  const volumes: SceneVolume[] = [];
  // Objets visibles des portes: dessinés sur leur seuil, en porte, tant qu'aucun modèle n'est livré.
  const sills = doorSills(place.map, DOORS.width);
  const doorOf = new Map<string, Sill>();
  for (const [id, door] of Object.entries(place.map.doors ?? {})) {
    const sill = sills[id];
    if (door.object !== undefined && sill !== undefined) doorOf.set(door.object, sill);
  }
  const roomAt = (x: number, y: number): (typeof place.interiors)[number] | undefined =>
    place.interiors.find(
      (r) => x >= r.at.x && y >= r.at.y && x < r.at.x + r.width && y < r.at.y + r.height,
    );
  (slabs ? place.map.blocked : []).forEach((rect, index) => {
    volumes.push({
      id: `zone-${String(index)}`,
      model: null,
      x: rect.x + rect.w / 2,
      y: rect.y + rect.h / 2,
      w: rect.w,
      h: rect.h,
      rotation: 0,
      base: 0,
      height: settings.blockedHeight,
      shape: 'slab',
      occludes: false,
      aimable: false,
    });
  });
  const byId = objectsById(place.map.objects);
  // Obstacles des verrous: leur modèle livré remplace les tronçons de repli de la carte.
  const locked = lockVolumes(place);
  for (const object of place.map.objects) {
    const prop = content.props[object.type];
    // Les données sont contrôlées au chargement: un type inconnu n'arrive pas jusqu'ici.
    if (prop === undefined || locked.replaced.has(object.id)) continue;
    const sill = doorOf.get(object.id);
    if (sill !== undefined && DECOR_MANIFEST.models[prop.model] === undefined) {
      const room = roomAt(sill.x + sill.nx * 0.3, sill.y + sill.ny * 0.3);
      const cut = room === undefined ? undefined : roomStyle(room.style).cut;
      volumes.push(...doorVolumes(object.id, sill, room !== undefined, undefined, cut));
      continue;
    }
    volumes.push({
      id: object.id,
      model: prop.model,
      x: object.x,
      y: object.y,
      w: prop.size.w,
      h: prop.size.h,
      rotation: object.rotation,
      base:
        hungBase(prop, roomAt(object.x, object.y)?.style) ??
        poseHeight(content.props, byId, object) ??
        0,
      // Hauteur du modèle livré quand il y en a un: une paroi de 2,15 m doit s'effacer devant
      // le joueur qu'elle cache, pas seulement sur 0,9 m.
      height: DECOR_MANIFEST.models[prop.model]?.size.h ?? settings.propHeight,
      shape: 'box',
      ...(prop.clock === undefined ? {} : { clock: prop.clock }),
      ...(prop.coat === undefined ? {} : { coat: prop.coat }),
      // Une lampe sur son fût ne cache personne: effacée, elle éteindrait sa lanterne à l'écran.
      // Un objet posé sur un meuble (champ `on`) est du décor: il ne cache personne et ne se vise
      // pas, la cible de la touche d'action reste celle de son porteur.
      // Un tronçon d'obstacle de verrou non plus: on bute contre lui, il reste toujours visible.
      // Un être vivant non plus (`neverFades`): une vache ne devient pas un fantôme.
      occludes:
        !isPosed(object) &&
        !locked.pieces.has(object.id) &&
        DECOR_MANIFEST.models[prop.model]?.light === undefined &&
        !slenderModel(prop.model) &&
        prop.neverFades !== true,
      aimable: !isPosed(object),
      ...(floats(prop) ? { floats: true } : {}),
    });
  }
  volumes.push(...locked.volumes, ...extras);
  const { width, height, floor } = place.map;
  return { id: place.def.id, width, height, volumes, ...(floor === undefined ? {} : { floor }) };
}

/**
 * Bas d'un objet pendu au plafond (appui `ceiling` de sa famille de pose: une corde de cloche, un
 * lustre): le haut de son modèle touche le plafond de la pièce où il est, quelle que soit sa
 * hauteur. `null`: il n'est pas pendu, ou pas de modèle livré pour le mesurer.
 */
export function hungBase(prop: PropDef, roomStyleId: string | undefined): number | null {
  if (prop.placement === undefined || poseRuleOf(prop).appui !== 'ceiling') return null;
  const top = DECOR_MANIFEST.models[prop.model]?.size.h;
  return top === undefined ? null : Math.max(0, roomStyle(roomStyleId).height - top);
}

/** Décor flottant (`placement.floats`): posé sur l'eau, il se dessine à sa surface. */
export function floats(prop: PropDef): boolean {
  return prop.placement !== undefined && poseRuleOf(prop).flotte;
}

/**
 * Hauteur où se pose le bas d'un volume (m): le sol affiché sous son pied, ou, pour un décor
 * flottant sur une case d'eau, la surface de l'eau de cette case.
 */
export function groundOfVolume(
  volume: SceneVolume,
  heightAt: ((x: number, y: number) => number) | null,
  waterAt: ((x: number, y: number) => number | null) | null,
): number {
  const foot = volume.foot ?? volume;
  const water = volume.floats === true ? (waterAt?.(foot.x, foot.y) ?? null) : null;
  return water ?? heightAt?.(foot.x, foot.y) ?? 0;
}

/**
 * Un poteau (fût mince, plaque ou bras en haut) ne s'efface jamais devant le joueur: voir
 * `RENDER_SETTINGS.occlusion.slender`.
 */
export function slenderModel(
  model: string,
  settings: typeof RENDER_SETTINGS.occlusion.slender = RENDER_SETTINGS.occlusion.slender,
): boolean {
  return settings.includes(model);
}

/**
 * Emprises des meubles sous lesquels un objet au sol disparaîtrait: ceux de la carte et ceux que
 * les joueurs ont posés, s'ils sont plus hauts que `ground.hideHeight` (un potager, un tapis ne
 * cachent rien). L'emprise est celle du modèle livré quand elle est plus étroite que les cases.
 */
export function hidingFootprints(
  content: Content,
  place: PlaceContent | undefined,
  state: DeepReadonly<PlaceState>,
  settings: StandInSettings = RENDER_SETTINGS.standIn,
): Footprint[] {
  const out: Footprint[] = [];
  const add = (type: string, x: number, y: number, rotation: number): void => {
    const prop = content.props[type];
    if (prop === undefined) return;
    const model = DECOR_MANIFEST.models[prop.model]?.size;
    if ((model?.h ?? settings.propHeight) < HARVEST_LOOK.ground.hideHeight) return;
    const w = Math.min(prop.size.w, model?.w ?? prop.size.w);
    const h = Math.min(prop.size.h, model?.d ?? prop.size.h);
    const size = footprint({ w, h, rotation: (rotation % 4) as 0 | 1 | 2 | 3 });
    out.push({ x0: x - size.w / 2, z0: y - size.h / 2, x1: x + size.w / 2, z1: y + size.h / 2 });
  };
  for (const object of place?.map.objects ?? [])
    add(object.type, object.x, object.y, object.rotation);
  for (const placed of state.placed) add(placed.type, placed.x, placed.y, placed.rotation);
  // Haies, talus et repères livrés d'un grand lieu: on n'y laisse rien disparaître non plus.
  const map = place?.map;
  if (map !== undefined)
    out.push(...tallFootprints(map, () => placeGroundField(map), HARVEST_LOOK.ground.hideHeight));
  return out;
}

/** Jeu de la pose du mode déco (`containsPoint` de `simulation/logement/pose.ts`). */
const DECO_EPS = 1e-6;

/**
 * Hauteur où se pose un meuble du mode déco: au sol, ou sur le plateau du meuble qui le porte.
 * La règle de pose (`deco.surface`, `simulation/logement/pose.ts`) est la même: un objet de la
 * couche `top` a son centre dans l'emprise d'une surface, de la carte ou posée par un joueur. Le
 * plateau est le `top` de la fiche du porteur, sinon la hauteur de son modèle livré, sinon celle
 * de la forme simple; un porteur de la carte lui-même posé (`on`) ajoute sa propre hauteur.
 */
function decoBase(
  content: Content,
  state: DeepReadonly<PlaceState>,
  placed: { readonly id: string; readonly type: string; readonly x: number; readonly y: number },
  settings: StandInSettings,
  place: PlaceContent | undefined,
): number {
  const def = content.props[placed.type];
  if (def?.deco?.layer !== 'top') return 0;
  let best = 0;
  const consider = (
    carrier: {
      readonly id: string;
      readonly type: string;
      readonly x: number;
      readonly y: number;
      readonly rotation: number;
    },
    below: number,
  ): void => {
    if (carrier.id === placed.id) return;
    const prop = content.props[carrier.type];
    if (prop?.deco?.surface !== true) return;
    const size = footprint({ ...prop.size, rotation: (carrier.rotation % 4) as 0 | 1 | 2 | 3 });
    if (
      Math.abs(placed.x - carrier.x) > size.w / 2 + DECO_EPS ||
      Math.abs(placed.y - carrier.y) > size.h / 2 + DECO_EPS
    )
      return;
    const top = prop.top ?? DECOR_MANIFEST.models[prop.model]?.size.h ?? settings.propHeight;
    best = Math.max(best, below + top);
  };
  if (place !== undefined) {
    const byId = objectsById(place.map.objects);
    for (const object of place.map.objects)
      consider(object, poseHeight(content.props, byId, object) ?? 0);
  }
  for (const other of state.placed) consider(other, 0);
  return best;
}

/**
 * Un meuble tenu au mode déco, tel qu'on le dessine: le meuble posé qu'il déplace (`prop`), ou
 * `null` s'il sort de l'inventaire, à la place où le tient le joueur (celle de l'état, ou chez le
 * joueur local celle de sa souris, en avance sur l'état).
 */
export interface HeldDraw {
  readonly player: 0 | 1;
  readonly prop: string | null;
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: 0 | 1 | 2 | 3;
}

/**
 * Où dessiner les meubles posés que l'on tient, et ce qui est posé dessus (il les emporte, rotation
 * comprise, comme `moveWithTop` de la simulation à la pose).
 */
function carriedPoses(
  content: Content,
  state: DeepReadonly<PlaceState>,
  held: readonly HeldDraw[],
): Map<string, { x: number; y: number; rotation: 0 | 1 | 2 | 3 }> {
  const out = new Map<string, { x: number; y: number; rotation: 0 | 1 | 2 | 3 }>();
  for (const hold of held) {
    if (hold.prop === null) continue;
    const surface = state.placed.find((p) => p.id === hold.prop);
    if (surface === undefined) continue;
    out.set(surface.id, { x: hold.x, y: hold.y, rotation: hold.rotation });
    const turns = (hold.rotation - surface.rotation + 4) % 4;
    for (const top of propsOnTop(content, state, surface)) {
      let dx = top.x - surface.x;
      let dy = top.y - surface.y;
      for (let i = 0; i < turns; i++) [dx, dy] = [-dy, dx];
      out.set(top.id, {
        x: hold.x + dx,
        y: hold.y + dy,
        rotation: ((top.rotation + turns) % 4) as 0 | 1 | 2 | 3,
      });
    }
  }
  return out;
}

const noBounce = (): number => 0;

/** Empreinte des meubles tenus, sans allocation (s'ajoute à `dynamicSignature`). */
export function heldSignature(held: readonly HeldDraw[]): number {
  let sum = 0;
  for (const h of held)
    sum +=
      (h.player + 1) * 1009 +
      h.x * 3.7 +
      h.y * 5.3 +
      h.rotation * 0.71 +
      (h.prop === null ? 0.37 : h.prop.length * 0.13) +
      h.type.length * 0.29;
  return sum;
}

/**
 * Volumes qui changent en cours de partie: meubles posés par les joueurs et objets au sol.
 * `place`: le lieu, pour sortir un objet au sol de l'emprise d'un meuble (sous un banc, on ne le
 * verrait plus); la place de l'état ne change pas, seule celle de l'affichage glisse au bord.
 */
export function describeDynamic(
  content: Content,
  state: DeepReadonly<PlaceState>,
  settings: StandInSettings = RENDER_SETTINGS.standIn,
  place?: PlaceContent,
  held: readonly HeldDraw[] = [],
  /** Hauteur (m) du rebond d'un meuble qui vient d'être posé (`rendu/deco/pose-fx.ts`). */
  bounce: (id: string) => number = noBounce,
): SceneVolume[] {
  const volumes: SceneVolume[] = [];
  const hiding = state.ground.length === 0 ? [] : hidingFootprints(content, place, state, settings);
  const moved = carriedPoses(content, state, held);
  for (const placed of state.placed) {
    const prop = content.props[placed.type];
    if (prop === undefined) continue;
    const at = moved.get(placed.id);
    const base = decoBase(content, state, placed, settings, place);
    volumes.push({
      id: placed.id,
      model: prop.model,
      x: at?.x ?? placed.x,
      y: at?.y ?? placed.y,
      w: prop.size.w,
      h: prop.size.h,
      rotation: at?.rotation ?? placed.rotation,
      // Une lampe posée sur la table se dessine sur son plateau, et sa lumière part de là
      // (`encre/lumieres.ts` lit `base`). Un meuble tenu au mode déco se soulève.
      base: base + (at === undefined ? 0 : DECO_VIEW.lift) + bounce(placed.id),
      height: settings.propHeight,
      shape: 'box',
      // Posé sur un meuble, comme un objet de carte posé (`on`): du décor qui ne cache personne.
      occludes: base === 0 && at === undefined,
      aimable: true,
    });
  }
  // Un meuble sorti de l'inventaire et pas encore posé: il n'est que dans la main.
  for (const hold of held) {
    if (hold.prop !== null) continue;
    const prop = content.props[hold.type];
    if (prop === undefined) continue;
    volumes.push({
      id: `tenu-${String(hold.player)}`,
      model: prop.model,
      x: hold.x,
      y: hold.y,
      w: prop.size.w,
      h: prop.size.h,
      rotation: hold.rotation,
      base: DECO_VIEW.lift,
      height: settings.propHeight,
      shape: 'box',
      occludes: false,
      aimable: false,
    });
  }
  const bundle = HARVEST_LOOK.ground.bundle;
  for (const item of state.ground) {
    // Le modèle de ce qu'on a ramassé (une pierre, des branches), sinon un ballot: jamais un cube.
    const model = groundModelOf(content, item.stack.item);
    const size = model === null ? undefined : DECOR_MANIFEST.models[model]?.size;
    const k = HARVEST_LOOK.ground.modelScale;
    const w = size === undefined ? bundle.w : size.w * k;
    const h = size === undefined ? bundle.d : size.d * k;
    const shown = clearOf(item.x, item.y, Math.max(w, h) / 2, HARVEST_LOOK.ground.clearGap, hiding);
    volumes.push({
      id: `sol-${String(item.id)}`,
      model,
      x: shown.x,
      y: shown.z,
      w,
      h,
      rotation: 0,
      base: 0,
      height: size === undefined ? bundle.h : size.h * k,
      shape: 'box',
      color: settings.itemColor,
      occludes: false,
      aimable: false,
      ...(model === null ? { standIn: 'bundle' as const } : { scale: k }),
    });
  }
  return volumes;
}

/**
 * Empreinte de ce qui change dans l'état d'un lieu, sans allocation: le moteur ne refait les
 * volumes dynamiques que quand elle change (l'hôte modifie l'état en place, on ne peut pas
 * comparer des références).
 */
export function dynamicSignature(state: DeepReadonly<PlaceState>): number {
  let sum = state.nextPlacedId * 31 + state.nextGroundId * 17 + state.placed.length * 7;
  sum += state.ground.length * 3;
  for (const placed of state.placed) sum += placed.x * 1.3 + placed.y * 2.7 + placed.rotation;
  for (const item of state.ground) sum += item.x * 1.1 + item.y * 2.3 + item.stack.count;
  return sum;
}
