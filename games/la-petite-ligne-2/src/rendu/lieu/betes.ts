/**
 * Les bêtes qui vivent sur place (`neverFades` de leur fiche): leur tête se baisse pour brouter et
 * se relève, leur queue se balance. Tout vient du manifeste des décors (`nodes` du modèle): une
 * partie à deux angles (`baissee`, `levee`) broute, une partie à débattement se balance. Aucune
 * bête nommée ici.
 *
 * La tête suit l'heure de l'état reçu: basse ou haute au même moment chez les deux joueurs, et le
 * mouvement se calcule image par image de chaque côté. La queue n'est qu'un frémissement, propre à
 * chaque machine. Aucune ressource à libérer: les objets sont ceux de la scène du lieu.
 */
import type { Object3D } from 'three';
import type { Content, PlaceContent } from '../../donnees/charger';
import type { BarrierObjects } from './barrieres';
import { DECOR_MANIFEST, type DecorManifest, type DecorNode, keyDraw } from './decors-manifeste';

export const BEAST_LOOK = {
  /** Durée d'une humeur, tête basse ou haute (minutes du jeu: une vingtaine de secondes). */
  moodMinutes: 10,
  /** Part du temps passée à brouter. */
  grazing: 0.7,
  /** Durée du geste, d'un angle à l'autre (s). */
  headSeconds: 1.6,
  /** Balancement de la queue: durée d'un aller et retour (s), part du débattement. */
  tailSeconds: 2.6,
  tailShare: 0.6,
} as const;

interface Part {
  readonly name: string;
  readonly node: DecorNode;
  /** Angle affiché (rad); `null`: pas encore posé. */
  angle: number | null;
  object: Object3D | null;
}

interface Beast {
  readonly id: string;
  readonly parts: readonly Part[];
  object: Object3D | null;
  /** Décalages de son humeur et de sa queue (0 à 1). */
  readonly shift: number;
  readonly wag: number;
  /** Humeur affichée, tirée une fois: rien n'est créé à chaque image. */
  mood: number | null;
  low: boolean;
}

/** Rang de l'humeur de cette bête; décalées l'une de l'autre, elles ne se relèvent pas d'un bloc. */
const moodAt = (shift: number, minutes: number): number =>
  Math.floor(minutes / BEAST_LOOK.moodMinutes + shift);

/** Tête basse à cette heure ? Chaque bête a son rythme, le même chez les deux joueurs. */
export function grazes(id: string, minutes: number): boolean {
  const mood = moodAt(keyDraw(id, 5), minutes);
  return keyDraw(`${id} ${String(mood)}`, 6) < BEAST_LOOK.grazing;
}

export class BeastLayer {
  private readonly beasts: Beast[] = [];
  private seconds = 0;

  constructor(content: Content, place: PlaceContent, manifest: DecorManifest = DECOR_MANIFEST) {
    for (const { id, type } of place.map.objects) {
      const prop = content.props[type];
      if (prop?.neverFades !== true) continue;
      // Une partie sans angle ni débattement (une oreille) est laissée au geste qui la bouge.
      const parts = Object.entries(manifest.models[prop.model]?.nodes ?? {})
        .filter(([, node]) => node.debattement !== undefined || node.baissee !== undefined)
        .map(([name, node]): Part => ({ name, node, angle: null, object: null }));
      if (parts.length === 0) continue;
      const [shift, wag] = [keyDraw(id, 5), keyDraw(id, 7)];
      this.beasts.push({ id, parts, object: null, shift, wag, mood: null, low: false });
    }
  }

  /** Nombre de bêtes animées du lieu (0: la couche est inutile). */
  get size(): number {
    return this.beasts.length;
  }

  /** Une image. `minutes`: l'heure de l'état reçu. */
  update(dt: number, minutes: number, objects: BarrierObjects): void {
    this.seconds += dt;
    for (const beast of this.beasts) {
      const object = objects.objectOf(beast.id);
      if (object !== beast.object) {
        beast.object = object;
        for (const part of beast.parts) part.object = object?.getObjectByName(part.name) ?? null;
      }
      const mood = moodAt(beast.shift, minutes);
      if (mood !== beast.mood) {
        beast.mood = mood;
        beast.low = grazes(beast.id, minutes);
      }
      for (const part of beast.parts) {
        const { node } = part;
        part.angle =
          node.debattement === undefined
            ? this.nod(part, beast.low, dt)
            : this.swing(beast.wag, node.debattement);
        if (part.object !== null) part.object.rotation[node.axe ?? 'x'] = part.angle;
      }
    }
  }

  /** Angle affiché d'une partie (rad), `null` si inconnue ou pas encore posée (contrôle). */
  angleOf(id: string, name: string): number | null {
    const beast = this.beasts.find((one) => one.id === id);
    return beast?.parts.find((part) => part.name === name)?.angle ?? null;
  }

  /** La tête va vers son angle à vitesse constante; à l'entrée du lieu, elle y est déjà. */
  private nod(part: Part, low: boolean, dt: number): number {
    const down = ((part.node.baissee ?? 0) * Math.PI) / 180;
    const up = ((part.node.levee ?? 0) * Math.PI) / 180;
    const target = low ? down : up;
    if (part.angle === null) return target;
    const step = (Math.abs(down - up) * dt) / BEAST_LOOK.headSeconds;
    const gap = target - part.angle;
    return Math.abs(gap) <= step ? target : part.angle + Math.sign(gap) * step;
  }

  private swing(wag: number, degrees: number): number {
    const turns = this.seconds / BEAST_LOOK.tailSeconds + wag;
    return ((degrees * Math.PI) / 180) * BEAST_LOOK.tailShare * Math.sin(2 * Math.PI * turns);
  }
}
