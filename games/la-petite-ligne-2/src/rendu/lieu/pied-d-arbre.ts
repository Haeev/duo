/**
 * Le pied d'un arbre planté dans un sol pavé: un carré de terre bordé de pavés sur la place d'un
 * bourg, une grille de fonte sur un trottoir de ville. Déduit des arbres posés et de la nature du
 * sol, sans rien au plan: un arbre ajouté sur un pavé a son pied. Pas de pied dans l'herbe, ni sur
 * la chaussée, ni là où le plan pose déjà une grille.
 */
import type { BufferGeometry } from 'three';
import { DECOR_MANIFEST } from './decors-manifeste';
import type { SceneVolume } from './description';
import { GeometryBuilder } from './geometrie';
import { type FootStyle, TREE_FEET } from './reglages-tuiles';
import { type BoxItem, type GroundField, hash01 } from './terrain-rendu';

/** Un pied: son milieu (celui du tronc) et ses côtés (m). */
export interface TreeFoot {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly style: FootStyle;
}

type Posed = Pick<SceneVolume, 'model' | 'x' | 'y'>;

/** Les pieds d'un lieu, d'après ses volumes posés et la nature du sol. */
export function treeFeet(
  volumes: readonly Posed[],
  field: Pick<GroundField, 'width' | 'height' | 'names' | 'cells'>,
  settings = TREE_FEET,
): TreeFoot[] {
  const { width, height, names, cells } = field;
  const natureAt = (x: number, y: number): string =>
    x < 0 || y < 0 || x >= width || y >= height
      ? ''
      : (names[cells[Math.floor(y) * width + Math.floor(x)] ?? -1] ?? '');
  const familyOf = (model: string | null): string | undefined =>
    DECOR_MANIFEST.models[model ?? '']?.family;
  const grates = volumes.filter(({ model }) => model === settings.grate);
  const feet: TreeFoot[] = [];
  for (const tree of volumes) {
    const { x, y } = tree;
    if (familyOf(tree.model) !== 'arbre') continue;
    const nature = natureAt(x, y);
    const style = settings.byNature[nature];
    if (style === undefined) continue;
    if (grates.some((g) => Math.hypot(g.x - x, g.y - y) < style.side / 2)) continue;
    /** Demi-côté le long d'un axe: s'arrête avant la chaussée, le tronc restant au milieu. */
    const half = (dx: number, dy: number): number => {
      for (let at = 0; at < style.side / 2 + settings.clear; at += settings.step)
        for (const side of [-1, 1])
          if (natureAt(x + dx * side * at, y + dy * side * at) !== nature)
            return Math.max(style.least / 2, at - settings.clear);
      return style.side / 2;
    };
    feet.push({ x, z: y, w: half(1, 0) * 2, d: half(0, 1) * 2, style });
  }
  return feet;
}

/** Les boîtes d'un pied sur un sol à la hauteur `ground`: la terre, puis ses pavés ou sa fonte. */
export function footBoxes(foot: TreeFoot, ground: number): BoxItem[] {
  const { x, z, w, d, style } = foot;
  const { rim, earth, bury } = style;
  const flat = { yaw: 0, base: ground - bury };
  const out: BoxItem[] = [
    { ...flat, x, z, w: w - rim.width, d: d - rim.width, h: earth.top + bury, ...earth.look },
  ];
  // Le tour: deux côtés pleins, les deux autres entre eux, chacun en morceaux de `rim.length`.
  for (const [along, inner, isX] of [
    [w, d - rim.width, true],
    [d - rim.width * 2, w - rim.width, false],
  ] as const) {
    const count = Math.max(1, Math.round(along / rim.length));
    const size = along / count;
    for (const side of [-1, 1])
      for (let i = 0; i < count; i++) {
        const at = (i + 0.5) * size - along / 2;
        const across = (side * inner) / 2;
        const uneven = hash01(i + side * 7, (isX ? 3 : 11) + Math.floor(x), 61) * rim.uneven;
        out.push({
          ...flat,
          x: x + (isX ? at : across),
          z: z + (isX ? across : at),
          w: (isX ? size : rim.width) - rim.joint,
          d: (isX ? rim.width : size) - rim.joint,
          h: rim.top + uneven + bury,
          ...rim.look,
        });
      }
  }
  const { bars } = style;
  if (bars === undefined) return out;
  // La fonte: des barreaux de part et d'autre du tronc, en travers du grand côté.
  const long = w >= d;
  const length = (long ? w : d) - rim.width * 2;
  const reach = (long ? d : w) - rim.width * 2;
  const count = Math.max(2, Math.round(length / bars.step));
  for (let i = 1; i < count; i++) {
    const at = (i * length) / count - length / 2;
    const cut = Math.abs(at) < bars.hole / 2 + bars.width;
    for (const side of cut ? [-1, 1] : [0]) {
      const size = cut ? (reach - bars.hole) / 2 - bars.width : reach;
      if (size < bars.width) continue;
      const across = side * (reach / 2 - size / 2);
      out.push({
        ...flat,
        x: x + (long ? at : across),
        z: z + (long ? across : at),
        w: long ? bars.width : size,
        d: long ? size : bars.width,
        h: rim.top - bars.drop + bury,
        ...rim.look,
      });
    }
  }
  // La couronne qui borde le trou du tronc.
  for (const side of [-1, 1])
    for (const isX of [true, false]) {
      const across = (side * (bars.hole + bars.width)) / 2;
      const size = bars.hole + (isX ? bars.width * 2 : 0);
      out.push({
        ...flat,
        x: x + (isX ? 0 : across),
        z: z + (isX ? across : 0),
        w: isX ? size : bars.width,
        d: isX ? bars.width : size,
        h: rim.top - bars.drop / 2 + bury,
        ...rim.look,
      });
    }
  return out;
}

/** Les pieds d'une tuile, d'un seul maillage; `null` s'il n'y en a pas. */
export function footGeometry(
  feet: readonly TreeFoot[],
  rect: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number },
  heightAt: (x: number, z: number) => number,
): BufferGeometry | null {
  const builder = new GeometryBuilder();
  for (const foot of feet) {
    if (foot.x < rect.x0 || foot.x >= rect.x1 || foot.z < rect.y0 || foot.z >= rect.y1) continue;
    for (const box of footBoxes(foot, heightAt(foot.x, foot.z))) builder.box(box);
  }
  return builder.build();
}
