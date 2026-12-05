/**
 * Ardoises de boutique, le dessin (rendu encré): la face `slate-face` du modèle reçoit une petite
 * image à elle, écrite à la craie (pictogramme de l'article, son nom, le signe du bonus, ou
 * « Fermé », ou rien), redessinée seulement quand ce qu'elle dit change (`ardoises.ts`).
 *
 * Coût: une image de 160 x 256 points par ardoise, un appel de dessin (celui de la face, déjà
 * là), et un programme de plus pour toutes les ardoises: le matériau encré commun avec une seule
 * lecture de texture, sur la face seule. Les autres matières ne lisent rien de plus.
 *
 * La face d'origine est cachée et doublée d'un maillage à ce matériau (même géométrie, même
 * place): le fondu et le liseré du volume (`Fadable`), qui relèvent les matériaux à la pose, n'y
 * touchent pas. Quand le lieu refait le volume (état, présence), l'ardoise se rebranche seule.
 */
import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  type Object3D,
  NoColorSpace,
} from 'three';
import type { Content } from '../../donnees/charger';
import type { ShopLook } from '../../simulation/commerces/prix';
import { InkMaterial, type InkUniforms } from '../encre/matiere';
import { isMesh } from '../fondu';
import fontUrl from '../../interface/polices/grandstander-latin-wght-normal.woff2?url';
import {
  shopSlates,
  slateStamp,
  slateWriting,
  type ShopSlate,
  type SlateWriting,
  writingKey,
} from './ardoises';
import { SLATE_SETTINGS, type SlateSettings } from './reglages-ardoises';

const PICTOS = import.meta.glob<string>('../../../assets/commun/interface/vignettes/*-96.png', {
  query: '?url',
  import: 'default',
  eager: true,
});

function pictoUrl(item: string): string | null {
  for (const [path, url] of Object.entries(PICTOS))
    if (path.endsWith(`/${item}-96.png`)) return url;
  return null;
}

const fontLoads = new Map<string, Promise<boolean>>();

/** La police est ajoutée au document une seule fois, quel que soit le nombre de lieux visités. */
function sharedFont(family: string): Promise<boolean> {
  const known = fontLoads.get(family);
  if (known !== undefined) return known;
  let load: Promise<boolean>;
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') {
    load = Promise.resolve(false);
  } else {
    const face = new FontFace(family, `url(${fontUrl})`, { weight: '100 900' });
    load = face.load().then(
      (loaded) => {
        document.fonts.add(loaded);
        return true;
      },
      // Police introuvable: la craie garde l'écriture de repli.
      () => false,
    );
  }
  fontLoads.set(family, load);
  return load;
}

/** Ce que le calque lit du lieu affiché: l'objet posé pour un identifiant de la carte. */
export interface SlateHost {
  objectOf(id: string): Object3D | null;
}

const VERTEX_ANCHOR = 'void main() {';
const FRAGMENT_ANCHOR = 'vec3 base = vColor;';

function once(source: string, anchor: string): boolean {
  return source.split(anchor).length === 2;
}

/**
 * Les nuanceurs du matériau encré, avec la craie: la couleur de la face devient celle de la
 * craie là où l'image en porte (sa part dans l'alpha), avant la lumière (ombre, nuit, lampes).
 * `null` si le nuanceur commun ne contient plus ses points d'accroche (le test le surveille).
 */
export function chalkShaders(
  vertex: string,
  fragment: string,
): { vertex: string; fragment: string } | null {
  if (!once(vertex, VERTEX_ANCHOR) || !once(fragment, VERTEX_ANCHOR)) return null;
  if (!once(fragment, FRAGMENT_ANCHOR)) return null;
  return {
    vertex: vertex.replace(VERTEX_ANCHOR, `out vec2 vSlateUv;\n${VERTEX_ANCHOR}\n  vSlateUv = uv;`),
    fragment: fragment
      .replace(VERTEX_ANCHOR, `in vec2 vSlateUv;\nuniform sampler2D uSlate;\n${VERTEX_ANCHOR}`)
      .replace(
        FRAGMENT_ANCHOR,
        `${FRAGMENT_ANCHOR}\n    vec4 chalk = texture(uSlate, vSlateUv);\n    base = mix(base, chalk.rgb, chalk.a);`,
      ),
  };
}

/** Grain stable d'un point (0 à 1): la craie accroche l'ardoise par endroits. */
function grainAt(x: number, y: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hexRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/**
 * La vignette d'un article passée à la craie: le trait d'encre devient la craie pleine, les
 * aplats un voile léger qui garde un peu de leur couleur (craies de couleur).
 */
function chalkPicto(image: HTMLImageElement, settings: SlateSettings): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (ctx === null) return canvas;
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = data.data;
  const [cr, cg, cb] = hexRgb(settings.chalk);
  const tint = settings.pictoTint;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i] ?? 0;
    const g = px[i + 1] ?? 0;
    const b = px[i + 2] ?? 0;
    const a = (px[i + 3] ?? 0) / 255;
    const light = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    // Encre (sombre): craie pleine et blanche; aplat (clair): voile coloré.
    const ink = Math.min(1, Math.max(0, (0.55 - light) / 0.3));
    const share = tint * (1 - ink);
    px[i] = cr + (r - cr) * share;
    px[i + 1] = cg + (g - cg) * share;
    px[i + 2] = cb + (b - cb) * share;
    px[i + 3] = 255 * a * (settings.pictoFill + (1 - settings.pictoFill) * ink);
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

/** Une ardoise branchée: son image, son matériau, et le maillage de la face écrite. */
interface SlateView {
  readonly slate: ShopSlate;
  readonly canvas: HTMLCanvasElement;
  readonly texture: CanvasTexture;
  readonly material: InkMaterial;
  /** Le volume posé où la face est branchée (`null`: pas encore, ou ardoise absente). */
  object: Object3D | null;
  /** La face d'origine, cachée tant que l'ardoise y est branchée, et son double écrit. */
  face: Mesh | null;
  overlay: Mesh | null;
  key: string;
  writing: SlateWriting;
}

export class ShopSlateLayer {
  private readonly slates: readonly ShopSlate[];
  private readonly views = new Map<string, SlateView>();
  private readonly pictos = new Map<string, HTMLCanvasElement | 'loading' | 'missing'>();
  private stamp = Number.NaN;
  private fontReady = false;
  /** Raison pour laquelle la craie n'a pas pu être injectée, `null` si tout va bien. */
  chalkError: string | null = null;
  private disposed = false;

  constructor(
    content: Content,
    placeId: string,
    private readonly uniforms: InkUniforms,
    private readonly settings: SlateSettings = SLATE_SETTINGS,
  ) {
    const place = content.places[placeId];
    this.slates = place === undefined ? [] : shopSlates(place);
    if (this.slates.length > 0) this.loadFont();
  }

  /** Nombre d'ardoises du lieu (zéro: le moteur ne garde pas le calque). */
  get size(): number {
    return this.slates.length;
  }

  /** Ce qu'écrit l'ardoise de ce meuble, `null` si elle n'est pas branchée (tests, mesure). */
  writingOf(id: string): SlateWriting | null {
    const view = this.views.get(id);
    return view?.overlay === null || view === undefined ? null : view.writing;
  }

  /**
   * À chaque image: rebranche les faces des volumes refaits (un test d'identité par ardoise),
   * puis relit ce que disent les ardoises au changement de jour et toutes les quelques minutes
   * du jeu; ne redessine que celles dont l'écriture change.
   */
  update(host: SlateHost, look: ShopLook): void {
    let attached = false;
    for (const slate of this.slates) {
      const object = host.objectOf(slate.id);
      const view = this.views.get(slate.id);
      if (object === (view?.object ?? null)) continue;
      attached = this.attach(slate, object) || attached;
    }
    const stamp = slateStamp(look.world.common.day, look.world.minutes, this.settings);
    if (stamp === this.stamp && !attached) return;
    this.stamp = stamp;
    for (const view of this.views.values()) {
      const writing = slateWriting(look, view.slate.shop, this.settings);
      const key = writingKey(writing);
      if (key === view.key) continue;
      view.key = key;
      view.writing = writing;
      this.draw(view);
    }
  }

  /** Branche la face écrite sur le volume posé; vrai si une ardoise vient d'être branchée. */
  private attach(slate: ShopSlate, object: Object3D | null): boolean {
    const view = this.views.get(slate.id) ?? this.create(slate);
    this.detach(view);
    view.object = object;
    const face = object?.getObjectByName(this.settings.faceNode);
    if (face === undefined || !isMesh(face)) return false;
    if (!face.geometry.hasAttribute('uv') || face.parent === null) return false;
    const overlay = new Mesh(face.geometry, view.material);
    overlay.name = `${this.settings.faceNode}-craie`;
    overlay.position.copy(face.position);
    overlay.quaternion.copy(face.quaternion);
    overlay.scale.copy(face.scale);
    overlay.castShadow = false;
    overlay.receiveShadow = true;
    face.visible = false;
    face.parent.add(overlay);
    view.face = face;
    view.overlay = overlay;
    return true;
  }

  /** Rend la face d'origine et retire son double (le volume peut rester en scène). */
  private detach(view: SlateView): void {
    view.overlay?.removeFromParent();
    view.overlay = null;
    if (view.face !== null) view.face.visible = true;
    view.face = null;
  }

  private create(slate: ShopSlate): SlateView {
    const { width, height } = this.settings.texture;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const texture = new CanvasTexture(canvas);
    // Haut de l'ardoise à v = 0 (UV glTF): l'image n'est pas retournée.
    texture.flipY = false;
    texture.generateMipmaps = true;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.anisotropy = 4;
    // Le nuanceur mêle la craie à la couleur d'écran de la face: aucune conversion (`NoColorSpace`).
    texture.colorSpace = NoColorSpace;
    const material = new InkMaterial(this.uniforms, {}, { uSlate: { value: texture } });
    const shaders = chalkShaders(material.vertexShader, material.fragmentShader);
    if (shaders !== null) {
      material.vertexShader = shaders.vertex;
      material.fragmentShader = shaders.fragment;
    } else if (this.chalkError === null) {
      this.chalkError = "point d'accroche du nuanceur encré introuvable";
      // eslint-disable-next-line no-console -- vraie panne, relevée par le carnet du SDK
      console.error(
        `Ardoises: craie non injectée, ardoises montrées sans écriture. ${this.chalkError}`,
      );
    }
    material.name = 'ardoise-de-boutique';
    const view: SlateView = {
      slate,
      canvas,
      texture,
      material,
      object: null,
      face: null,
      overlay: null,
      key: '',
      writing: { kind: 'blank' },
    };
    this.views.set(slate.id, view);
    return view;
  }

  private fontName(size: number): string {
    const { family, fallback, weight } = this.settings.font;
    return `${String(weight)} ${String(size)}px ${this.fontReady ? `"${family}", ` : ''}${fallback}`;
  }

  private loadFont(): void {
    void sharedFont(this.settings.font.family).then((loaded) => {
      if (this.disposed || !loaded) return;
      this.fontReady = true;
      for (const view of this.views.values()) this.draw(view);
    });
  }

  /** La vignette à la craie de cet article, chargée à la première demande. */
  private picto(item: string): HTMLCanvasElement | null {
    const known = this.pictos.get(item);
    if (known instanceof HTMLCanvasElement) return known;
    if (known !== undefined) return null;
    const url = pictoUrl(item);
    if (url === null) {
      this.pictos.set(item, 'missing');
      return null;
    }
    this.pictos.set(item, 'loading');
    const image = new Image();
    image.onload = (): void => {
      if (this.disposed) return;
      this.pictos.set(item, chalkPicto(image, this.settings));
      for (const view of this.views.values())
        if (view.writing.kind === 'need' && view.writing.item === item) this.draw(view);
    };
    image.onerror = (): void => {
      this.pictos.set(item, 'missing');
    };
    image.src = url;
    return null;
  }

  /** Écrit l'ardoise: efface, écrit à la craie, passe le grain, envoie l'image. */
  private draw(view: SlateView): void {
    const ctx = view.canvas.getContext('2d');
    if (ctx === null) return;
    const { width, height } = this.settings.texture;
    const { layout, chalk } = this.settings;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = chalk;
    ctx.strokeStyle = chalk;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const writing = view.writing;
    if (writing.kind === 'blank') {
      // Ardoise essuyée: deux traînées pâles du chiffon.
      ctx.globalAlpha = 0.08;
      ctx.lineWidth = 26;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(30, 90);
      ctx.quadraticCurveTo(width / 2, 60, width - 30, 110);
      ctx.moveTo(26, 170);
      ctx.quadraticCurveTo(width / 2, 200, width - 34, 150);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (writing.kind === 'closed') {
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.rotate((layout.closed.tiltDeg * Math.PI) / 180);
      ctx.font = this.fontName(layout.closed.size);
      ctx.fillText(writing.text, 0, 0, width - layout.margin * 2);
      ctx.restore();
    } else {
      ctx.font = this.fontName(layout.bonus.size);
      ctx.fillText(writing.bonus, width / 2, layout.bonus.y, width - layout.margin * 2);
      const picto = this.picto(writing.item);
      const size = layout.picto.size;
      if (picto !== null) ctx.drawImage(picto, (width - size) / 2, layout.picto.y, size, size);
      this.writeName(ctx, writing.name);
    }
    this.grain(ctx);
    view.texture.needsUpdate = true;
  }

  /** Le nom de l'article, à la plus grande taille qui tient en largeur (deux lignes au besoin). */
  private writeName(ctx: CanvasRenderingContext2D, name: string): void {
    const { width } = this.settings.texture;
    const { margin, name: line } = this.settings.layout;
    const room = width - margin * 2;
    for (let size = line.size; size >= line.minSize; size -= 2) {
      ctx.font = this.fontName(size);
      if (ctx.measureText(name).width <= room) {
        ctx.fillText(name, width / 2, line.y);
        return;
      }
    }
    // Trop long sur une ligne: coupé au dernier espace qui laisse deux moitiés proches.
    const words = name.split(' ');
    let best = 1;
    let gap = Infinity;
    for (let i = 1; i < words.length; i++) {
      const diff = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
      if (diff < gap) {
        gap = diff;
        best = i;
      }
    }
    const first = words.slice(0, best).join(' ');
    const second = words.slice(best).join(' ');
    const size = Math.max(line.minSize, Math.round(line.size * 0.62));
    ctx.font = this.fontName(size);
    ctx.fillText(first, width / 2, line.y - size * 0.5, room);
    ctx.fillText(second, width / 2, line.y + size * 0.5, room);
  }

  /** Grain de la craie: l'opacité de chaque point baisse un peu, d'un tirage fixe par point. */
  private grain(ctx: CanvasRenderingContext2D): void {
    const { width, height } = this.settings.texture;
    const data = ctx.getImageData(0, 0, width, height);
    const px = data.data;
    const loss = this.settings.grain;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4 + 3;
        px[i] = (px[i] ?? 0) * (1 - loss * grainAt(x, y));
      }
    ctx.putImageData(data, 0, 0);
  }

  dispose(): void {
    this.disposed = true;
    for (const view of this.views.values()) {
      this.detach(view);
      view.texture.dispose();
      view.material.dispose();
    }
    this.views.clear();
    this.pictos.clear();
  }
}
