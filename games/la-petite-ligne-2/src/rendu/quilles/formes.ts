/**
 * Formes simples des quilles, construites en code derrière les noms de modèles prévus
 * (`planche-de-quilles`, `butee-de-quilles`, `tronc-des-quilles`, `quille-cheminot`,
 * `quille-chef-de-gare`, `boule-de-buis`). Dès que l'artiste livre un GLB du même nom au manifeste
 * des décors, le chargeur le prend à la place: rien à changer ici ni ailleurs.
 *
 * Repère d'un meuble (comme les formes provisoires): origine au centre de l'emprise, au sol, x
 * vers l'est et +z vers la façade (le sud à la rotation 0). Quille et boule: origine au pied
 * (au point bas de la boule), axe vertical. Couleurs par sommet.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  SphereGeometry,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Mesures et couleurs des formes (m). */
export const SKITTLES_LOOK = {
  oak: '#b08a5a',
  oakDark: '#7d5c3a',
  chalk: '#efe9dc',
  iron: '#3d3b3c',
  cream: '#efe4cc',
  capBlue: '#3c5a8a',
  capRed: '#b8392f',
  band: '#f3efe6',
  box: '#8a6a45',
  buis: '#d8b26a',
  flag: '#c5443d',
  pole: '#5a4632',
  /** Planche: dessus à 5 cm, 1 m de large, liteaux des rigoles à 0,7 m de l'axe. */
  plankTop: 0.05,
  plankHalf: 0.5,
  railAt: 0.68,
  railWidth: 0.05,
  railHeight: 0.07,
  /** Butée: planche en travers, 25 cm de haut. */
  buttHeight: 0.25,
  buttThick: 0.12,
  buttHalf: 0.75,
} as const;

function paint(geometry: BufferGeometry, hex: string): BufferGeometry {
  const color = new Color(hex);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  if (geometry.hasAttribute('uv')) geometry.deleteAttribute('uv');
  return geometry;
}

function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  hex: string,
): BufferGeometry {
  return paint(new BoxGeometry(w, h, d).translate(x, y + h / 2, z), hex);
}

function merged(parts: BufferGeometry[]): BufferGeometry {
  const nonIndexed = parts.map((part) => (part.index === null ? part : part.toNonIndexed()));
  const geometry = mergeGeometries(nonIndexed);
  for (const part of [...parts, ...nonIndexed]) part.dispose();
  return geometry;
}

/**
 * La planche: 5,6 m de chêne, ligne de lancer à la craie et joint, deux liteaux qui bordent les
 * rigoles. `from` et `to`: bouts de la planche le long de x dans le repère du meuble (m),
 * `line` et `joint`: leurs positions le long de x.
 */
export function boardGeometry(
  from: number,
  to: number,
  line: number,
  joint: number,
): BufferGeometry {
  const t = SKITTLES_LOOK;
  const length = to - from;
  const middle = (from + to) / 2;
  const parts = [
    box(length, t.plankTop, t.plankHalf * 2, middle, 0, 0, t.oak),
    box(0.05, 0.004, t.plankHalf * 2, line, t.plankTop, 0, t.chalk),
    box(0.02, 0.003, t.plankHalf * 2, joint, t.plankTop, 0, t.oakDark),
  ];
  for (const side of [-1, 1])
    parts.push(box(length, t.railHeight, t.railWidth, middle, 0, side * t.railAt, t.oakDark));
  return merged(parts);
}

/** La butée: planche en travers sur deux piquets, face vers +x (vers le lanceur) à `face`. */
export function buttGeometry(face: number): BufferGeometry {
  const t = SKITTLES_LOOK;
  const x = face - t.buttThick / 2;
  return merged([
    box(t.buttThick, t.buttHeight, t.buttHalf * 2, x, 0, 0, t.oakDark),
    box(0.06, t.buttHeight + 0.08, 0.06, x - 0.08, 0, -t.buttHalf + 0.05, t.oakDark),
    box(0.06, t.buttHeight + 0.08, 0.06, x - 0.08, 0, t.buttHalf - 0.05, t.oakDark),
  ]);
}

/** Le tronc à fente et le plateau à trois boules (posés sur le tonneau: origine à son plateau). */
export function tillGeometry(): BufferGeometry {
  const t = SKITTLES_LOOK;
  const parts = [
    box(0.24, 0.16, 0.18, -0.13, 0, 0, t.box),
    box(0.12, 0.004, 0.02, -0.13, 0.16, 0, t.iron),
    box(0.3, 0.02, 0.26, 0.14, 0, 0, t.oakDark),
  ];
  for (const [x, z] of [
    [0.07, -0.06],
    [0.21, -0.06],
    [0.14, 0.07],
  ] as const)
    parts.push(paint(new SphereGeometry(0.06, 10, 8).translate(x, 0.08, z), t.buis));
  return merged(parts);
}

/** Une quille de 0,35 m peinte en cheminot: corps clair, casquette bleue (rouge à galon: le chef). */
export function pinGeometry(height: number, radius: number, chief: boolean): BufferGeometry {
  const t = SKITTLES_LOOK;
  const k = height / 0.35;
  const r = radius / 0.045;
  const profile = [
    [0, 0],
    [0.028, 0],
    [0.04, 0.06],
    [0.045, 0.13],
    [0.036, 0.2],
    [0.022, 0.245],
    [0.03, 0.27],
    [0, 0.27],
  ].map(([x, y]) => new Vector2((x ?? 0) * r, (y ?? 0) * k));
  const body = paint(new LatheGeometry(profile, 10), t.cream);
  const capHeight = 0.08 * k;
  const cap = paint(
    new CylinderGeometry(0.026 * r, 0.032 * r, capHeight, 10).translate(
      0,
      0.27 * k + capHeight / 2,
      0,
    ),
    chief ? t.capRed : t.capBlue,
  );
  const brim = paint(
    new CylinderGeometry(0.04 * r, 0.04 * r, 0.008, 10).translate(0, 0.27 * k + 0.004, 0),
    chief ? t.capRed : t.capBlue,
  );
  const parts = [body, cap, brim];
  if (chief)
    parts.push(
      paint(
        new CylinderGeometry(0.0285 * r, 0.0295 * r, 0.014, 10).translate(
          0,
          0.27 * k + capHeight * 0.45,
          0,
        ),
        t.band,
      ),
    );
  return merged(parts);
}

/** La boule de buis (origine au point bas). */
export function ballGeometry(radius: number): BufferGeometry {
  return paint(new SphereGeometry(radius, 14, 10).translate(0, radius, 0), SKITTLES_LOOK.buis);
}

/** Le fanion de la quille annoncée: une hampe et un drapeau (origine au pied de la hampe). */
export function flagGeometry(): BufferGeometry {
  const t = SKITTLES_LOOK;
  return merged([
    box(0.018, 0.45, 0.018, 0, 0, 0, t.pole),
    box(0.01, 0.11, 0.17, 0, 0.33, 0.085, t.flag),
  ]);
}

/**
 * Formes des meubles du jeu, par nom de modèle, pour la scène du lieu tant que le modèle n'est
 * pas livré. Leur géométrie tient compte de l'emprise de leur fiche: la planche (5 cases) se
 * prolonge d'une case à l'ouest sous le fond de piste, où la butée arrête la boule.
 */
export const SKITTLES_STAND_INS: Readonly<Record<string, () => BufferGeometry>> = {
  // Planche: de x 250,2 (butée) à 255,8 pour une emprise centrée en 253,5 (ligne en 255,6).
  'planche-de-quilles': () => boardGeometry(-3.3, 2.3, 2.1, -0.7),
  // Fond de piste: centré en 250,5, la face de la butée en 250,2.
  'butee-de-quilles': () => buttGeometry(-0.3),
  'tronc-des-quilles': () => tillGeometry(),
};
