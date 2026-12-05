/**
 * Onomatopées au-dessus de la tête des habitants (« pff » quand un joueur sent mauvais). Rien
 * n'est envoyé sur le réseau: la simulation pose `emote` sur l'habitant, état déjà répliqué, donc
 * l'hôte et l'invité voient la même chose, et le signe s'éteint avec `emoteUntil`.
 *
 * Coût: un seul maillage de quads face à la caméra (`SIGN_SETTINGS.max`), un appel de dessin, une
 * petite texture de lettrage par onomatopée; caché quand personne n'en a. Tampons préalloués,
 * aucune allocation par image.
 */
import {
  BufferAttribute,
  CanvasTexture,
  CustomBlending,
  DataTexture,
  DynamicDrawUsage,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  type Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SrcAlphaFactor,
  type Texture,
  ZeroFactor,
} from 'three';
import { isOffstage } from '../../etat/habitants';
import type { ReadonlyWorld } from '../../etat/monde';
import { sharedFont } from '../police';
import { SIM_HZ } from '../../simulation/noyau/constantes';
import { VILLAGERS } from '../../simulation/habitants/reglages';
import { EMOTE_SIGNS, SIGN_SETTINGS, type SignSettings } from './reglages';

/** Ce que la couche lit de la scène du moteur. */
export interface SignStage {
  /** Hauteur du sol affiché (repère de la carte). */
  groundAt(x: number, y: number): number;
  /** Ce point est-il dans l'espace affiché (dehors, ou la pièce du joueur local) ? */
  visibleAt(x: number, y: number): boolean;
}

const VERTEX = /* glsl */ `
in vec4 aCenter;
in vec4 aLook;
out vec2 vUv;
out float vAlpha;
void main() {
  vUv = position.xy + 0.5;
  vAlpha = aLook.x;
  float c = cos(aLook.z);
  float s = sin(aLook.z);
  vec2 corner = mat2(c, s, -s, c) * (position.xy * vec2(2.0, 1.0)) * aCenter.w * aLook.y;
  vec4 view = modelViewMatrix * vec4(aCenter.xyz, 1.0);
  view.xy += corner;
  gl_Position = aLook.x > 0.001 ? projectionMatrix * view : vec4(0.0, 0.0, 2.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
#ifdef INK
layout(location = 1) out highp vec4 gAux;
#endif
in vec2 vUv;
in float vAlpha;
uniform sampler2D uMap;
void main() {
  vec4 t = texture(uMap, vUv);
  if (t.a < 0.02) discard;
  gColor = vec4(t.rgb, t.a * vAlpha);
#ifdef INK
  gAux = vec4(0.0);
#endif
}
`;

/**
 * Lettrage d'une onomatopée dans un canvas: gras, cerné d'encre, liseré clair. `ready`: la police
 * embarquée est chargée (sinon le repli).
 */
function drawLettering(
  canvas: HTMLCanvasElement,
  text: string,
  settings: SignSettings,
  ready: boolean,
): void {
  const g = canvas.getContext('2d');
  if (g === null) return;
  const { family, fallback, weight } = settings.font;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.font = `${String(weight)} ${String(settings.fontSize)}px ${ready ? `"${family}", ` : ''}${fallback}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.strokeStyle = settings.inkColor;
  g.lineWidth = 12;
  g.strokeText(text, 64, 34);
  g.fillStyle = settings.fillColor;
  g.fillText(text, 64, 34);
}

export class SignLayer {
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly center: InstancedBufferAttribute;
  private readonly look: InstancedBufferAttribute;
  private readonly textures = new Map<string, Texture>();
  private readonly map: { value: Texture | null } = { value: null };
  private shownNow = 0;
  private shownEmote: string | null = null;

  constructor(
    root: Object3D,
    ink: boolean,
    private readonly settings: SignSettings = SIGN_SETTINGS,
  ) {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(
        new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]),
        3,
      ),
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.center = new InstancedBufferAttribute(new Float32Array(settings.max * 4), 4).setUsage(
      DynamicDrawUsage,
    );
    this.look = new InstancedBufferAttribute(new Float32Array(settings.max * 4), 4).setUsage(
      DynamicDrawUsage,
    );
    geometry.setAttribute('aCenter', this.center);
    geometry.setAttribute('aLook', this.look);
    geometry.instanceCount = 0;
    for (const [id, sign] of Object.entries(EMOTE_SIGNS))
      this.textures.set(id, this.letter(id, sign.text));
    this.map.value = this.textures.values().next().value ?? null;
    const material = new ShaderMaterial({
      uniforms: { uMap: this.map },
      defines: ink ? { INK: 1 } : {},
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: false,
      depthWrite: false,
      depthTest: false,
      // Mêlé à l'image sans trait d'encre ajouté: le cerne est dans le lettrage.
      blending: CustomBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'onomatopees-des-habitants';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = settings.renderOrder;
    this.mesh.visible = false;
    root.add(this.mesh);
  }

  private readonly canvases = new Map<string, HTMLCanvasElement>();
  private disposed = false;

  /** Texture d'une onomatopée; redessinée quand la police embarquée est prête. */
  private letter(id: string, text: string): Texture {
    if (typeof document === 'undefined') return new DataTexture(new Uint8Array(4), 1, 1);
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    drawLettering(canvas, text, this.settings, false);
    this.canvases.set(id, canvas);
    const texture = new CanvasTexture(canvas);
    texture.minFilter = LinearFilter;
    texture.generateMipmaps = false;
    void sharedFont(this.settings.font.family).then((loaded) => {
      if (this.disposed || !loaded) return;
      drawLettering(canvas, text, this.settings, true);
      texture.needsUpdate = true;
    });
    return texture;
  }

  /** Signes affichés et si le lot est dessiné. Tests et mesures. */
  stats(): { shown: number; drawn: boolean; emote: string | null } {
    return { shown: this.shownNow, drawn: this.mesh.visible, emote: this.shownEmote };
  }

  update(world: ReadonlyWorld | null, stage: SignStage | null): void {
    const c = this.center.array as Float32Array;
    const l = this.look.array as Float32Array;
    let n = 0;
    this.shownEmote = null;
    const place = world === null ? undefined : world.places[world.common.place];
    if (world !== null && stage !== null && place !== undefined) {
      const pop = this.settings.popSeconds;
      const fade = this.settings.fadeSeconds;
      for (const villager of Object.values(place.villagers)) {
        if (n >= this.settings.max) break;
        const life = villager.life;
        if (life === undefined || life.emote === null || isOffstage(life.presence)) continue;
        const sign = EMOTE_SIGNS[life.emote];
        const left = (life.emoteUntil - world.tick) / SIM_HZ;
        if (sign === undefined || left <= 0) continue;
        const { x, y } = villager.body;
        if (!stage.visibleAt(x, y)) continue;
        const age = VILLAGERS.emoteSeconds - left;
        // Jaillit (un léger dépassement), tient, s'efface.
        const grow = Math.min(1, Math.max(0, age) / pop);
        const scale = grow < 1 ? 0.6 + 0.55 * Math.sin(grow * Math.PI * 0.5) : 1;
        c[n * 4] = x;
        c[n * 4 + 1] = stage.groundAt(x, y) + this.settings.height;
        c[n * 4 + 2] = y;
        c[n * 4 + 3] = this.settings.size;
        l[n * 4] = Math.min(1, left / fade);
        l[n * 4 + 1] = scale;
        l[n * 4 + 2] = sign.tilt;
        this.shownEmote = life.emote;
        n += 1;
      }
    }
    this.shownNow = n;
    this.mesh.geometry.instanceCount = n;
    if (n > 0) {
      // Une seule onomatopée dessinée pour l'instant: une deuxième demandera un atlas.
      this.map.value = this.textures.get(this.shownEmote ?? '') ?? this.map.value;
      this.center.needsUpdate = true;
      this.look.needsUpdate = true;
    }
    this.mesh.visible = n > 0;
  }

  dispose(): void {
    this.disposed = true;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    for (const texture of this.textures.values()) texture.dispose();
    this.textures.clear();
  }
}
