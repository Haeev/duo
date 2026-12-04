/**
 * Rendu encré: la pluie et la neige qui tombent (`precipitations` d'`ambiances.json`, appelées
 * par la météo). Comme les particules de l'air: un seul appel de dessin instancié, tout le
 * mouvement dans le nuanceur de sommets (rien à mettre à jour par image), un semis qui suit le
 * point visé en se repliant sur lui-même. Coût par point tenu au plus bas: un trait de pluie est
 * un quadrilatère fin couché le long de sa chute à l'écran (environ 1 x 15 points), un flocon un
 * losange de 3 à 4 points; aucune lecture de texture, aucune passe; la profondeur de la scène les
 * cache derrière les murs. Un trait se mêle une fois à ce qui est dessous (jamais de voile
 * plein écran); l'image du contour reste intacte (aucun trait autour).
 */
import {
  DoubleSide,
  Float32BufferAttribute,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NormalBlending,
  ShaderMaterial,
  Vector4,
} from 'three';
import type { Precipitation } from './ambiances';
import type { InkUniforms } from './matiere';
import { INK_SETTINGS } from './reglages';

/** Ton du bord d'un flocon (part de sa couleur): un liseré gris bleu qui le détache du blanc. */
const FLAKE_RIM = INK_SETTINGS.precipitation.flakeRim;

const VERTEX = /* glsl */ `
in vec4 aSeed;
uniform float uTime;
uniform vec2 uWind;
uniform vec2 uScreen;
uniform float uPixel;
// x vitesse de chute (m/s), y longueur du trait (m, 0: flocon), z épaisseur ou demi-taille
// (points), w part du vent.
uniform vec4 uFall;
// xy point visé, z côté du volume, w hauteur.
uniform vec4 uFallArea;
// x balancement d'un flocon (m), y pied du volume (m).
uniform vec4 uFallMore;
out vec2 vCorner;
out float vAlong;
void main() {
  float span = uFallArea.z;
  float height = uFallArea.w;
  float speed = uFall.x * (0.85 + aSeed.w * 0.3);
  // Repli autour du point visé: chaque particule garde sa colonne tant qu'elle est en vue.
  vec3 c;
  c.xz = uFallArea.xy + mod(aSeed.xz - uFallArea.xy + span * 0.5, span) - span * 0.5;
  // h: de 1 (haut du volume) à 0 (pied), puis elle renaît en haut.
  float h = fract(aSeed.y - uTime * speed / height);
  c.y = uFallMore.y + h * height;
  // Le vent la pousse depuis sa naissance; un flocon se balance en plus.
  vec2 push = uWind * uFall.w;
  c.xz += push * (1.0 - h) * height / speed;
  float phase = aSeed.w * 6.2832;
  c.x += sin(uTime * 1.3 + phase) * uFallMore.x;
  c.z += cos(uTime * 1.1 + phase * 1.7) * uFallMore.x;
  vec4 head = projectionMatrix * viewMatrix * vec4(c, 1.0);
  vec2 halfScreen = uScreen * 0.5;
  vec2 corner = position.xy;
  vec2 at;
  if (uFall.y > 0.0) {
    // Trait: de la queue (en haut, en arrière de la chute) à la tête, épaisseur en points.
    vec3 velocity = vec3(push.x, -speed, push.y);
    vec4 tail = projectionMatrix * viewMatrix * vec4(c - normalize(velocity) * uFall.y, 1.0);
    vec2 a = head.xy / head.w * halfScreen;
    vec2 b = tail.xy / tail.w * halfScreen;
    vec2 d = a - b;
    float len = length(d);
    vec2 t = len > 1e-3 ? d / len : vec2(0.0, -1.0);
    vec2 n = vec2(-t.y, t.x);
    at = mix(b, a, corner.y * 0.5 + 0.5) + n * corner.x * uFall.z * 0.5 * uPixel;
  } else {
    at = head.xy / head.w * halfScreen + corner * uFall.z * uPixel;
  }
  vCorner = corner;
  vAlong = corner.y * 0.5 + 0.5;
  gl_Position = vec4(at / halfScreen * head.w, head.z, head.w);
}
`;

const FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gAux;
in vec2 vCorner;
in float vAlong;
uniform vec3 uLit;
uniform vec4 uFall;
uniform vec4 uFallColor;
void main() {
  float amount;
  float tone = 1.0;
  if (uFall.y > 0.0) {
    // Trait: plein vers la tête, effilé vers la queue.
    amount = smoothstep(0.0, 0.6, vAlong);
  } else {
    // Flocon: losange à bord net, cerné d'un ton plus sombre pour se lire aussi sur la neige.
    float d = abs(vCorner.x) + abs(vCorner.y);
    amount = step(d, 1.0);
    tone = mix(1.0, ${FLAKE_RIM.toFixed(3)}, step(0.55, d));
  }
  if (amount <= 0.01) discard;
  // Éclairé par le ton clair de l'heure: bleu sombre la nuit, blanc le jour.
  gColor = vec4(clamp(uFallColor.rgb * uLit * tone, 0.0, 1.0), amount * uFallColor.a);
  // Alpha nul: l'image du contour garde ce qui est dessous.
  gAux = vec4(0.0);
}
`;

export interface Precipitations {
  readonly mesh: Mesh;
  /**
   * Ce qui tombe (`null`: rien), combien de particules, et le pied du volume (m). Recentre le
   * semis sur le point visé.
   */
  update(def: Precipitation | null, count: number, x: number, z: number, floor: number): void;
  /** Particules dessinées à la dernière mise à jour (mesure, tests). */
  count(): number;
  dispose(): void;
}

export function createPrecipitations(uniforms: InkUniforms, maxCount: number): Precipitations {
  const quad = new InstancedBufferGeometry();
  quad.setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  // Semis en unités (de 0 à 1), mis à l'échelle du volume dans le nuanceur: une seule graine sert
  // à toutes les précipitations. x et z sont multipliés par le côté du volume (`uFallArea.z`).
  const seeds = new Float32Array(maxCount * 4);
  const rnd = (n: number): number => {
    const s = Math.sin(n * 78.233 + 4.1) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let i = 0; i < maxCount; i += 1) {
    seeds[i * 4] = rnd(i * 4 + 1);
    seeds[i * 4 + 1] = rnd(i * 4 + 2);
    seeds[i * 4 + 2] = rnd(i * 4 + 3);
    seeds[i * 4 + 3] = rnd(i * 4 + 4);
  }
  const seedAttribute = new InstancedBufferAttribute(seeds, 4);
  quad.setAttribute('aSeed', seedAttribute);
  quad.instanceCount = 0;
  const own = {
    uFall: { value: new Vector4() },
    uFallColor: { value: new Vector4() },
    uFallArea: { value: new Vector4(0, 0, 26, 9) },
    uFallMore: { value: new Vector4() },
  };
  const material = new ShaderMaterial({
    uniforms: { ...uniforms, ...own },
    glslVersion: GLSL3,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    // Un trait couché le long de sa chute peut montrer son envers: les deux faces se dessinent.
    side: DoubleSide,
    blending: NormalBlending,
  });
  const mesh = new Mesh(quad, material);
  mesh.name = 'precipitations';
  mesh.frustumCulled = false;
  mesh.renderOrder = 9;
  mesh.visible = false;
  let shown = 0;
  let span = 0;
  return {
    mesh,
    update(def, count, x, z, floor) {
      shown = def === null ? 0 : Math.max(0, Math.min(maxCount, Math.round(count)));
      quad.instanceCount = shown;
      mesh.visible = shown > 0;
      if (def === null || shown === 0) return;
      if (def.span !== span) {
        // Les graines sont rangées en unités: on les met une fois à l'échelle du volume.
        span = def.span;
        for (let i = 0; i < maxCount; i += 1) {
          seeds[i * 4] = rnd(i * 4 + 1) * span;
          seeds[i * 4 + 2] = rnd(i * 4 + 3) * span;
        }
        seedAttribute.needsUpdate = true;
      }
      own.uFall.value.set(
        def.fall,
        def.shape === 'streak' ? Math.max(0.01, def.length) : 0,
        def.width,
        def.drift,
      );
      own.uFallColor.value.set(...def.color, def.opacity);
      own.uFallArea.value.set(x, z, def.span, def.height);
      own.uFallMore.value.set(def.shape === 'flake' ? def.sway : 0, floor, 0, 0);
    },
    count() {
      return shown;
    },
    dispose() {
      quad.dispose();
      material.dispose();
    },
  };
}
