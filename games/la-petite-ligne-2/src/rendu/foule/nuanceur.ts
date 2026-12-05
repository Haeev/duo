/**
 * Ce que le matériau encré ajoute pour la foule (ADR 0026): la marche des passants, calculée par
 * sommet dans le nuanceur (aucun squelette, aucun mélangeur), et leurs trois teintes par instance.
 * Le même code de pose sert à la passe d'ombre: l'ombre d'un passant marche avec lui.
 *
 * Attributs du maillage de la foule (`silhouette.ts`, `couche.ts`):
 * - `aCrowdPart` (par sommet): x le morceau (`CROWD_PART`), y la hauteur de son pivot (hanche,
 *   épaule). Absent (tout autre maillage): 0, rien ne bouge.
 * - `aCrowdStep` (par instance): x phase du cycle de marche (0 à 1), y ampleur (0 debout, 1 en
 *   marche), z chapeau (1 coiffé, 0: ses sommets se replient sur un point, rien n'est dessiné).
 * - `aCrowdLook` (par instance, rendu seulement): manteau, jambes, chapeau et peau, chacun une
 *   couleur sRGB rangée dans un nombre (`packRgb`).
 */
import { CROWD_LOOK } from './reglages';

/** Numéros des morceaux d'un passant (attribut `aCrowdPart.x`). */
export const CROWD_PART = {
  torso: 1,
  leftLeg: 2,
  rightLeg: 3,
  leftArm: 4,
  rightArm: 5,
  head: 6,
  hat: 7,
} as const;

/** Une couleur `#rrggbb` rangée dans un seul nombre (exact en flottant de 32 bits). */
export function packRgb(color: string): number {
  return Number.parseInt(color.slice(1), 16);
}

const f = (value: number): string => value.toFixed(4);

/** Pose d'un sommet de passant: déclarations et fonctions (passe de scène et passe d'ombre). */
export const CROWD_POSE_GLSL = /* glsl */ `
in vec2 aCrowdPart;
in vec4 aCrowdStep;
float crowdAngle(float part, vec4 step) {
  float swing = sin(step.x * 6.2831853) * step.y;
  if (part > 1.5 && part < 2.5) return swing * ${f(CROWD_LOOK.swing.legs)};
  if (part > 2.5 && part < 3.5) return -swing * ${f(CROWD_LOOK.swing.legs)};
  if (part > 3.5 && part < 4.5) return -swing * ${f(CROWD_LOOK.swing.arms)};
  if (part > 4.5 && part < 5.5) return swing * ${f(CROWD_LOOK.swing.arms)};
  return 0.0;
}
vec3 crowdPose(vec3 p, vec2 part, vec4 step) {
  if (part.x < 0.5) return p;
  // Chapeau absent: ses sommets se replient sur un point (triangles vides, aucun point dessiné).
  if (part.x > 6.5 && step.z < 0.5) return vec3(0.0, part.y, 0.0);
  float a = crowdAngle(part.x, step);
  float c = cos(a);
  float s = sin(a);
  float y = p.y - part.y;
  p = vec3(p.x, part.y + y * c - p.z * s, y * s + p.z * c);
  // Jambes écartées, le corps descend d'autant: le pied d'appui reste au sol.
  float spread = abs(sin(step.x * 6.2831853) * step.y) * ${f(CROWD_LOOK.swing.legs)};
  p.y -= ${f(CROWD_LOOK.body.hip)} * (1.0 - cos(spread));
  return p;
}
vec3 crowdNormal(vec3 n, vec2 part, vec4 step) {
  if (part.x < 0.5) return n;
  float a = crowdAngle(part.x, step);
  float c = cos(a);
  float s = sin(a);
  return vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
}
`;

/** Teintes d'un passant (passe de scène): linéaires, comme les couleurs de sommets. */
export const CROWD_TINT_GLSL = /* glsl */ `
in vec4 aCrowdLook;
vec3 crowdRgb(float packed) {
  float v = floor(packed + 0.5);
  float r = floor(v / 65536.0);
  float g = floor((v - r * 65536.0) / 256.0);
  float b = v - r * 65536.0 - g * 256.0;
  vec3 c = vec3(r, g, b) / 255.0;
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
vec3 crowdTint(float part, vec4 look) {
  if (part > 5.5 && part < 6.5) return crowdRgb(look.w);
  if (part > 6.5) return crowdRgb(look.z);
  if (part > 1.5 && part < 3.5) return crowdRgb(look.y);
  return crowdRgb(look.x);
}
`;
