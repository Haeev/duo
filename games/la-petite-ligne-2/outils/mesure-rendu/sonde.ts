/**
 * Sonde posée dans la page de mesure (jamais dans le jeu): après la passe de scène du rendu encré,
 * elle redessine la même scène, dans le même ordre, avec un nuanceur qui ajoute 1 par point calculé.
 * La somme divisée par la taille de l'image est le nombre d'écrans de points opaques calculés:
 * 1, chaque point est calculé une fois; 2, un point sur deux l'est pour rien.
 */
import {
  AddEquation,
  type Camera,
  CustomBlending,
  FrontSide,
  type Material,
  type Object3D,
  OneFactor,
  type Scene,
  type ShaderMaterial,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

interface Dessinable {
  readonly isMesh?: boolean;
  readonly material?: Material | Material[];
}

export interface Releve {
  /** Points opaques calculés, en écrans. */
  readonly ecrans: number;
  /** Appels de dessin et triangles de toutes les passes de l'image, ombres comprises. */
  readonly appels: number;
  readonly triangles: number;
}

declare global {
  interface Window {
    /** Mis à vrai par le banc pour l'image à mesurer (la sonde coûte une passe et une relecture). */
    sondeVoulue?: boolean;
    sondeReleve?: Releve;
    sondeScene?: (
      renderer: WebGLRenderer,
      scene: Scene,
      camera: Camera,
      profondeur: ShaderMaterial,
    ) => void;
  }
}

function matiereDe(profondeur: ShaderMaterial): ShaderMaterial {
  const copie = profondeur.clone();
  // Mêmes uniformes que le jeu (vent, temps): le clone de Three.js les aurait copiés.
  copie.uniforms = profondeur.uniforms;
  copie.fragmentShader =
    'layout(location = 0) out highp vec4 g; void main() { g = vec4(1.0 / 255.0, 0.0, 0.0, 1.0); }';
  copie.defaultAttributeValues = profondeur.defaultAttributeValues;
  copie.colorWrite = true;
  copie.side = FrontSide;
  copie.blending = CustomBlending;
  copie.blendEquation = AddEquation;
  copie.blendSrc = OneFactor;
  copie.blendDst = OneFactor;
  return copie;
}

let matiere: ShaderMaterial | null = null;
let cible: WebGLRenderTarget | null = null;

window.sondeScene = (renderer, scene, camera, profondeur) => {
  if (window.sondeVoulue !== true) return;
  const { calls, triangles } = renderer.info.render;
  const { width, height } = renderer.domElement;
  matiere ??= matiereDe(profondeur);
  if (cible?.width !== width || cible.height !== height) {
    cible?.dispose();
    cible = new WebGLRenderTarget(width, height, { depthBuffer: true });
  }
  const caches: Object3D[] = [];
  scene.traverseVisible((object) => {
    const { isMesh, material } = object as Object3D & Dessinable;
    const matiereObjet = Array.isArray(material) ? material[0] : material;
    if (matiereObjet === undefined) return;
    if (isMesh !== true || matiereObjet.transparent || !matiereObjet.depthWrite)
      caches.push(object);
  });
  for (const object of caches) object.visible = false;
  const avant = { cible: renderer.getRenderTarget(), matiere: scene.overrideMaterial };
  scene.overrideMaterial = matiere;
  renderer.setRenderTarget(cible);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  const points = new Uint8Array(width * height * 4);
  renderer.readRenderTargetPixels(cible, 0, 0, width, height, points);
  scene.overrideMaterial = avant.matiere;
  renderer.setRenderTarget(avant.cible);
  for (const object of caches) object.visible = true;
  let somme = 0;
  for (let i = 0; i < points.length; i += 4) somme += points[i] ?? 0;
  window.sondeReleve = { ecrans: somme / (width * height), appels: calls, triangles };
};
