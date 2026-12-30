/**
 * La foule d'ambiance à l'écran (ADR 0026): tous les passants d'un lieu dans une seule
 * `InstancedMesh`, donc un appel de dessin par passe (scène, ombre du soleil; les maillages
 * instanciés ne portent pas l'ombre de la lampe). Où ils sont: `simulation/foule/` (fonction pure
 * de l'heure, la même chez l'hôte et l'invité). Ici: l'heure lissée d'une image à l'autre, le pas
 * de côté devant les personnages (`evitement.ts`), la pose et les teintes de chaque instance. Les
 * clients assis aux terrasses (`simulation/foule/terrasses.ts`) sont des instances comme les autres.
 *
 * Le calcul des passants arrive avec le lieu (`simulation/foule/porte.ts`, ADR 0031): cette couche ne
 * se crée que dans un lieu entier, donc après lui.
 *
 * Un lieu sans `foule.json` ne crée pas cette couche: aucun programme, aucun appel, aucun coût.
 * Rien n'est alloué par image.
 */
import {
  type BufferGeometry,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
} from 'three';
import type { Content, PlaceContent } from '../../donnees/charger';
import type { ReadonlyWorld } from '../../etat/monde';
import type { CrowdPlan, CrowdRect, CrowdWalker } from '../../simulation/foule';
import { crowdSystem } from '../../simulation/foule/porte';
import type { SeatYields, TerracePlan } from '../../simulation/foule/terrasses';
import { MINUTES_PER_DAY } from '../../simulation/noyau/constantes';
import { tram } from '../../simulation/tramway/porte';
import type { InkKit } from '../encre';
import { ShownClock } from '../horloge-affichee';
import type { CrowdObstacle } from './evitement';
import { packRgb } from './nuanceur';
import { CrowdPlacer, type CrowdHold } from './placement';
import { CROWD_LOOK, type CrowdLook } from './reglages';
import { CrowdAhead } from './avance';
import { crowdSilhouette } from './silhouette';

export interface CrowdStats {
  /** Passants dessinés à cette image. */
  shown: number;
  /** Triangles soumis par passe (passants dessinés fois la silhouette). */
  triangles: number;
}

/** Vue courante, en coordonnées de la carte: milieu et rayon (m). */
export interface CrowdView {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

type Point = { readonly x: number; readonly y: number } | null;

/** Un client délogé s'oublie après ce temps (minutes de jeu): bien plus qu'une visite au café. */
const YIELD_MEMORY = 240;

/** L'heure du jeu en minutes depuis le début de la partie. */
function minutesOf(world: ReadonlyWorld): number {
  return world.common.day * MINUTES_PER_DAY + world.minutes;
}

export class CrowdLayer {
  readonly mesh: InstancedMesh;
  readonly stats: CrowdStats = { shown: 0, triangles: 0 };
  private readonly engine: NonNullable<ReturnType<typeof crowdSystem.now>>;
  private plan: CrowdPlan | null = null;
  private terraces: TerracePlan | null = null;
  private yields: SeatYields | null = null;
  private readonly walkers: CrowdWalker[] = [];
  /** Passants gardés (indices dans `walkers`, du plus proche au plus loin) et leur distance. */
  private readonly order: Int32Array;
  private readonly gap: Float64Array;
  private readonly rect: CrowdRect = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  private readonly placer: CrowdPlacer;
  private readonly obstacles: CrowdObstacle[];
  private readonly steps: InstancedBufferAttribute;
  private readonly looks: InstancedBufferAttribute;
  private readonly geometry: BufferGeometry;
  private readonly material: Material;
  private readonly triangles: number;
  private readonly palette: {
    readonly coats: readonly number[];
    readonly legs: readonly number[];
    readonly hats: readonly number[];
    readonly skins: readonly number[];
  };
  /** Heure affichée des passants, en minutes depuis le début de la partie (continue à minuit). */
  private readonly clock: ShownClock;
  /** Ce qu'elle a d'avance sur l'heure du jeu, qu'une scène fige. */
  private readonly ahead: CrowdAhead;

  constructor(
    private readonly place: PlaceContent,
    private readonly content: Content,
    ink: InkKit,
    private readonly heightAt: (x: number, y: number) => number,
    private readonly look: CrowdLook = CROWD_LOOK,
  ) {
    const engine = crowdSystem.now();
    if (engine === null) throw new Error('foule dessinée avant son moteur (`foule/porte.ts`)');
    this.engine = engine;
    const cap = place.crowd?.cap ?? 0;
    this.order = new Int32Array(look.gatherLimit);
    this.gap = new Float64Array(look.gatherLimit);
    this.geometry = crowdSilhouette(look);
    this.triangles = (this.geometry.getAttribute('position').count / 3) | 0;
    this.steps = new InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.looks = new InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.steps.setUsage(DynamicDrawUsage);
    this.looks.setUsage(DynamicDrawUsage);
    this.geometry.setAttribute('aCrowdStep', this.steps);
    this.geometry.setAttribute('aCrowdLook', this.looks);
    this.material = ink.material({ variant: 'crowd' });
    this.mesh = new InstancedMesh(this.geometry, this.material, cap);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.name = 'foule';
    this.mesh.count = 0;
    // Les instances bougent à chaque image: pas de sphère englobante figée, la recherche des
    // passants se borne déjà à la vue.
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.placer = new CrowdPlacer(cap, look.avoid);
    this.clock = new ShownClock(60 / content.settings.clock.secondsPerHour);
    this.ahead = new CrowdAhead(content.settings.clock.secondsPerHour / 60);
    this.obstacles = Array.from({ length: look.avoid.maxObstacles }, () => ({ x: 0, y: 0 }));
    const p = look.palette;
    this.palette = {
      coats: p.coats.map(packRgb),
      legs: p.legs.map(packRgb),
      hats: p.hats.map(packRgb),
      skins: p.skins.map(packRgb),
    };
  }

  /** Lieu qui déclare une foule (`foule.json`). */
  static wanted(place: PlaceContent): boolean {
    return place.crowd !== null && Object.keys(place.crowd.corridors).length > 0;
  }

  /**
   * Range dans `order` les `cap` passants trouvés les plus proches du milieu de la vue (tous s'ils
   * sont moins nombreux), sans allocation: tri par insertion sur des tableaux préparés.
   */
  private nearest(found: number, view: CrowdView, cap: number): number {
    const order = this.order;
    const gap = this.gap;
    const n = Math.min(found, order.length);
    for (let i = 0; i < n; i++) {
      const w = this.walkers[i];
      gap[i] = w === undefined ? Infinity : (w.x - view.x) ** 2 + (w.y - view.y) ** 2;
      order[i] = i;
    }
    if (n <= cap) return n;
    for (let i = 1; i < n; i++) {
      const index = order[i] ?? 0;
      const d = gap[index] ?? 0;
      let j = i - 1;
      while (j >= 0 && (gap[order[j] ?? 0] ?? 0) > d) {
        order[j + 1] = order[j] ?? 0;
        j--;
      }
      order[j + 1] = index;
    }
    return cap;
  }

  /** Personnes à éviter: les deux joueurs affichés, puis les habitants proches de la vue. */
  private gather(world: ReadonlyWorld, players: readonly Point[]): number {
    let n = 0;
    const max = this.obstacles.length;
    for (const player of players) {
      const slot = this.obstacles[n];
      if (player === null || slot === undefined) continue;
      slot.x = player.x;
      slot.y = player.y;
      n++;
    }
    const villagers = world.places[this.place.def.id]?.villagers;
    if (villagers === undefined) return n;
    const r = this.rect;
    for (const id in villagers) {
      if (n >= max) break;
      const body = villagers[id]?.body;
      const slot = this.obstacles[n];
      if (body === undefined || slot === undefined) continue;
      if (body.x < r.minX || body.x > r.maxX || body.y < r.minY || body.y > r.maxY) continue;
      slot.x = body.x;
      slot.y = body.y;
      n++;
    }
    return n;
  }

  /**
   * Chaises de terrasse prises, lues de l'état partagé (la place tenue sur le meuble), et d'où
   * vient celui qui s'y pose: sa position affichée, encore à côté de la chaise à cette image.
   */
  private readSeats(
    terraces: TerracePlan,
    yields: SeatYields,
    world: ReadonlyWorld,
    players: readonly Point[],
  ): void {
    const place = world.places[this.place.def.id];
    let flat = 0;
    for (const table of terraces.tables)
      for (const seat of table.seats) {
        const holder = place?.objects[seat.object]?.sit?.[0] ?? null;
        yields.taken[flat] = holder === null ? 0 : 1;
        if (holder !== null) {
          const from = players[holder];
          yields.fromX[flat] = from?.x ?? seat.x;
          yields.fromY[flat] = from?.y ?? seat.y;
        }
        flat++;
      }
    if (place === undefined) return;
    for (const id in place.villagers) {
      const villager = place.villagers[id];
      const held = villager?.life?.pose === 'sit' ? villager.life.seat?.[0] : undefined;
      if (villager === undefined || held === undefined) continue;
      flat = 0;
      for (const table of terraces.tables)
        for (const seat of table.seats) {
          if (seat.object === held) {
            yields.taken[flat] = 1;
            yields.fromX[flat] = villager.body.x;
            yields.fromY[flat] = villager.body.y;
          }
          flat++;
        }
    }
  }

  /**
   * À chaque image, même quand la rue ne se voit pas: l'avance des passants se tient à jour. `world`:
   * l'état reçu, dont les pas et l'heure vont ensemble (celui de l'image a une heure interpolée).
   */
  follow(world: ReadonlyWorld): void {
    this.ahead.follow(world.tick, minutesOf(world));
  }

  /**
   * Une image: les passants de la vue à l'heure de `world` (lissée), écartés des personnages
   * affichés (`players`: pieds des deux joueurs, `null` s'ils ne sont pas posés).
   */
  update(
    dt: number,
    world: ReadonlyWorld,
    view: CrowdView,
    players: readonly Point[],
    hold: CrowdHold | null = null,
  ): void {
    if (this.plan?.seed !== world.seed) {
      this.plan = this.engine.prepareCrowd(
        this.place,
        world.seed,
        this.content.settings.clock.secondsPerHour,
        undefined,
        tram.now()?.crowdPassages(this.content, this.place.def.id),
      );
      this.terraces =
        this.plan === null
          ? null
          : this.engine.prepareTerraces(
              this.plan,
              this.place.map,
              this.place.crowdSolids,
              this.content.props,
              undefined,
              this.place.crowd?.terraces,
            );
      this.yields =
        this.terraces === null ? null : new this.engine.SeatYields(this.terraces.seatCount);
    }
    const plan = this.plan;
    if (plan === null) return;
    const { ahead } = this;
    const walking = this.clock.advance(dt, minutesOf(world) + ahead.minutesAhead);
    // Les terrasses ouvrent, se remplissent et ferment à l'heure du jeu.
    const time = ahead.gameAt(walking);
    const reach = view.radius + this.look.viewMargin;
    const rect = this.rect;
    rect.minX = view.x - reach;
    rect.maxX = view.x + reach;
    rect.minY = view.y - reach;
    rect.maxY = view.y + reach;
    // Plus de passants que le plafond dans le rectangle (vue zoomée en arrière): on garde les plus
    // proches du milieu de la vue, jamais un couloir entier coupé par l'ordre de la recherche.
    const limit = this.look.gatherLimit;
    let found = this.engine.crowdAtTime(plan, walking, rect, this.walkers, limit, ahead);
    if (this.terraces !== null && this.yields !== null) {
      this.readSeats(this.terraces, this.yields, world, players);
      this.yields.prune(time, YIELD_MEMORY);
      found = this.engine.terraceGuests(
        this.terraces,
        time,
        rect,
        this.walkers,
        found,
        limit,
        this.yields,
      );
    }
    const near = this.nearest(found, view, this.mesh.instanceMatrix.count);
    const people = this.gather(world, players);
    const count = this.placer.place(
      this.walkers,
      this.order,
      near,
      this.obstacles,
      people,
      plan.settings.stride,
      dt,
      hold,
    );
    const matrices = this.mesh.instanceMatrix.array;
    const steps = this.steps.array;
    const looks = this.looks.array;
    const build = this.look.build;
    const palette = this.palette;
    let shown = 0;
    for (let i = 0; i < count; i++) {
      const w = this.placer.shown[i];
      if (w === undefined) continue;
      const sitting = w.sitting ?? 0;
      const { x, y } = w;
      const shape = this.engine.mixHash(w.look ^ 0x5bd1e995);
      const wide = build.width[0] + ((shape & 255) / 255) * (build.width[1] - build.width[0]);
      const tall =
        build.height[0] + (((shape >>> 8) & 255) / 255) * (build.height[1] - build.height[0]);
      // Matrice colonne par colonne: rotation de `yaw` autour de y, corpulence, place au sol.
      const c = Math.cos(w.yaw);
      const s = Math.sin(w.yaw);
      const m = shown * 16;
      matrices[m] = c * wide;
      matrices[m + 1] = 0;
      matrices[m + 2] = -s * wide;
      matrices[m + 3] = 0;
      matrices[m + 4] = 0;
      matrices[m + 5] = tall;
      matrices[m + 6] = 0;
      matrices[m + 7] = 0;
      matrices[m + 8] = s * wide;
      matrices[m + 9] = 0;
      matrices[m + 10] = c * wide;
      matrices[m + 11] = 0;
      matrices[m + 12] = x;
      matrices[m + 13] = this.heightAt(x, y);
      matrices[m + 14] = y;
      matrices[m + 15] = 1;
      const k = shown * 4;
      steps[k] = w.cycle;
      // Ampleur du pas: 0 devant une vitrine ou à l'arrêt du tram, le pied d'appui au sol.
      steps[k + 1] = w.moving ?? 1;
      steps[k + 2] = ((shape >>> 16) & 255) / 256 < this.look.hatShare ? 1 : 0;
      steps[k + 3] = sitting;
      looks[k] = palette.coats[w.look % palette.coats.length] ?? 0;
      looks[k + 1] = palette.legs[(w.look >>> 8) % palette.legs.length] ?? 0;
      looks[k + 2] = palette.hats[(w.look >>> 16) % palette.hats.length] ?? 0;
      looks[k + 3] = palette.skins[(w.look >>> 24) % palette.skins.length] ?? 0;
      shown++;
    }
    this.mesh.count = shown;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.steps.needsUpdate = true;
    this.looks.needsUpdate = true;
    this.stats.shown = shown;
    this.stats.triangles = shown * this.triangles;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
