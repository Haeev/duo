/**
 * Robes des bêtes (`coat` d'une fiche de meuble): un seul modèle livré, des teintes remplacées par
 * exemplaire. La géométrie est recopiée une fois par robe et partagée par les bêtes qui la portent;
 * le modèle de la source n'est jamais touché. Aucune bête nommée ici: tout vient de la fiche.
 */
import { type BufferGeometry, Color, type Object3D } from 'three';
import type { Coat } from '../../donnees/schemas/meuble';
import { isMesh } from '../fondu';
import type { ResourceTracker } from '../ressources';

const seen = new Color();

/** Remplace, sommet par sommet, chaque teinte du modèle que la robe nomme. */
export function repaint(geometry: BufferGeometry, coat: Coat): BufferGeometry {
  const color = geometry.getAttribute('color');
  const paints = new Map(
    Object.entries(coat).map(([from, to]) => [from.slice(1).toLowerCase(), new Color(to)]),
  );
  for (let i = 0; i < color.count; i++) {
    const paint = paints.get(seen.fromBufferAttribute(color, i).getHexString());
    if (paint !== undefined) color.setXYZ(i, paint.r, paint.g, paint.b);
  }
  return geometry;
}

/** Les robes d'un lieu, libérées avec lui. */
export class Coats {
  private readonly made = new Map<string, BufferGeometry>();

  constructor(private readonly tracker: ResourceTracker) {}

  /** Habille un exemplaire: toutes ses parties, la tête et la queue comprises. */
  dress(object: Object3D, coat: Coat): void {
    const key = JSON.stringify(coat);
    object.traverse((child) => {
      if (!isMesh(child) || !child.geometry.hasAttribute('color')) return;
      const id = `${child.geometry.uuid} ${key}`;
      let geometry = this.made.get(id);
      if (geometry === undefined) {
        geometry = this.tracker.track(repaint(child.geometry.clone(), coat));
        this.made.set(id, geometry);
      }
      child.geometry = geometry;
    });
  }
}
