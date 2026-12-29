/**
 * Les assiettes d'un service: sur les tables et au passe-plat, et dans les mains de qui les porte.
 * Formes simples construites en code (matériau des formes provisoires, aucun programme de plus),
 * réserve fixe créée à la première image d'un service, cachée hors service. Lu dans `serviceView`:
 * la cuisine ne dessine jamais ce qui est sur les tables.
 */
import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  type Object3D,
  SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import { serviceOf, serviceView } from '../../simulation/service/lecture';
import { inkTag } from '../encre/conversion';
import { LAYER } from '../encre/couches';
import type { MapBounds } from '../camera';
import { RENDER_SETTINGS } from '../reglages';
import { serviceBounds } from './cadre';

export const PLATE_LOOK = {
  radius: 0.17,
  height: 0.03,
  china: '#f4ecd8',
  food: '#c9803a',
  used: '#b9ab8e',
  /** La cloche de l'assiette oubliée: étain, et son bouton. */
  bell: '#a9a499',
  knob: '#6f6a62',
  /** Une assiette de plus que de couverts, du passe-plat et des mains: jamais à court. */
  pool: 16,
  /** Hauteur des mains (m) et distance devant le corps. */
  hand: { height: 1.02, reach: 0.34 },
  /** Hauteur d'un plateau qui ne dit pas la sienne (m). */
  fallbackTop: 0.75,
  /** Écart entre deux assiettes au passe-plat (m). */
  spacing: 0.36,
} as const;

type Kind = 'full' | 'empty' | 'used' | 'bell';
const KINDS: readonly Kind[] = ['full', 'empty', 'used', 'bell'];

function painted(geometry: BufferGeometry, hex: string): BufferGeometry {
  const plain = geometry.index === null ? geometry : geometry.toNonIndexed();
  if (plain !== geometry) geometry.dispose();
  plain.deleteAttribute('uv');
  const c = new Color(hex);
  const count = plain.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
  plain.setAttribute('color', new BufferAttribute(colors, 3));
  return plain;
}

function plateGeometry(kind: Kind): BufferGeometry {
  const p = PLATE_LOOK;
  const dish = new CylinderGeometry(p.radius, p.radius * 0.7, p.height, 18);
  dish.translate(0, p.height / 2, 0);
  const parts = [painted(dish, p.china)];
  if (kind === 'bell') {
    const dome = new SphereGeometry(p.radius * 0.86, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.translate(0, p.height, 0);
    const knob = new SphereGeometry(p.radius * 0.16, 8, 6);
    knob.translate(0, p.height + p.radius * 0.96, 0);
    parts.push(painted(dome, p.bell), painted(knob, p.knob));
  } else if (kind !== 'empty') {
    const food = new SphereGeometry(p.radius * (kind === 'full' ? 0.58 : 0.4), 12, 8);
    food.scale(1, kind === 'full' ? 0.55 : 0.12, 0.8);
    food.translate(0, p.height, 0);
    parts.push(painted(food, kind === 'full' ? p.food : p.used));
  }
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

export class ServiceLayer {
  readonly root = new Group();
  private readonly plates: { readonly node: Mesh; kind: Kind }[] = [];
  private readonly shapes = new Map<Kind, BufferGeometry>();
  private used = 0;

  constructor(
    private readonly content: Content,
    private readonly material: Material,
    private readonly inked: boolean,
  ) {
    this.root.name = 'service';
    this.root.visible = false;
  }

  private build(): void {
    for (const kind of KINDS) {
      const geometry = plateGeometry(kind);
      if (this.inked) inkTag(geometry, { layer: LAYER.plain });
      this.shapes.set(kind, geometry);
    }
    for (let i = 0; i < PLATE_LOOK.pool; i++) {
      const node = new Mesh(this.shapes.get('empty'), this.material);
      node.castShadow = true;
      this.plates.push({ node, kind: 'empty' });
      this.root.add(node);
    }
  }

  private put(kind: Kind, x: number, height: number, y: number): void {
    const plate = this.plates[this.used];
    const shape = this.shapes.get(kind);
    if (plate === undefined || shape === undefined) return;
    this.used += 1;
    if (plate.kind !== kind) {
      plate.node.geometry = shape;
      plate.kind = kind;
    }
    plate.node.position.set(x, height, y);
    plate.node.visible = true;
  }

  /** `at`: pieds affichés d'un joueur. */
  update(
    world: ReadonlyWorld,
    local: PlayerIndex,
    at: (player: PlayerIndex) => { readonly x: number; readonly y: number } | null,
  ): void {
    const look = { content: this.content, world };
    const view = serviceView(look, local);
    const def = serviceOf(look)?.def;
    this.root.visible = view !== null;
    if (view === null || def === undefined) return;
    if (this.plates.length === 0) this.build();
    this.used = 0;
    const objects = this.content.places[world.common.place]?.map.objects ?? [];
    const topOf = (id: string): { x: number; y: number; top: number } | null => {
      const object = objects.find((o) => o.id === id);
      if (object === undefined) return null;
      const top = this.content.props[object.type]?.top ?? PLATE_LOOK.fallbackTop;
      return { x: object.x, y: object.y, top };
    };
    if (view.post === 'salle')
      for (const table of view.tables) {
        const place = topOf(table.object);
        if (place === null || table.state === 'bare') continue;
        const seat = objects.find((o) => o.id === def.room.tables[table.number - 1]?.seat);
        const x = seat?.x ?? place.x;
        const y = place.y + Math.sign((seat?.y ?? place.y) - place.y) * 0.2;
        const kind: Kind =
          table.state === 'dirty' ? 'used' : table.client?.state === 'eating' ? 'full' : 'empty';
        this.put(kind, x, place.top, y);
      }
    const pass = topOf(def.room.pass);
    if (pass !== null)
      [...view.pass.map(() => 'full' as const), ...(view.bell ? ['bell' as const] : [])].forEach(
        (kind, i) => {
          const p = PLATE_LOOK.spacing;
          this.put(
            kind,
            pass.x + ((i % 2) - 0.5) * p,
            pass.top,
            pass.y + (Math.floor(i / 2) - 0.5) * p,
          );
        },
      );
    const feet = view.carry === null ? null : at(local);
    if (feet !== null) {
      const { facing } = world.players[local].body;
      const { hand } = PLATE_LOOK;
      this.put(
        view.carry?.what === 'plate' ? 'full' : view.carry?.what === 'bell' ? 'bell' : 'used',
        feet.x + Math.cos(facing) * hand.reach,
        hand.height,
        feet.y + Math.sin(facing) * hand.reach,
      );
    }
    for (let i = this.used; i < this.plates.length; i++) {
      const node: Object3D | undefined = this.plates[i]?.node;
      if (node !== undefined) node.visible = false;
    }
  }

  /** Les bornes de la vue dans la pièce d'un service (`cadre.ts`), `null`: ce n'en est pas une. */
  frame(
    place: string,
    room: string | null,
    bounds: MapBounds,
    view: { readonly width: number; readonly yaw: number; readonly pitch: number },
  ): MapBounds | null {
    const services = this.content.places[place]?.services ?? {};
    if (room === null || !Object.values(services).some((s) => s.interior === room)) return null;
    return serviceBounds(bounds, view, RENDER_SETTINGS.camera.edgeMargin);
  }

  dispose(): void {
    for (const shape of this.shapes.values()) shape.dispose();
    this.shapes.clear();
    this.plates.length = 0;
    this.root.clear();
    this.root.removeFromParent();
  }
}
