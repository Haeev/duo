/**
 * Planche des tenues dans le vrai aperçu encré des personnages (`src/rendu/personnages/apercu.ts`,
 * celui de l'éditeur): même assemblage, mêmes matériaux, même lumière de midi, même trait.
 * La page n'ajoute qu'une chose: une pose de clip figée (`walk`, `run`, `sit`) ou couchée, posée
 * juste avant chaque dessin (le clip de repos de l'aperçu tourne dessous et cède la place).
 * Servie par Vite depuis la racine du paquet; pilotée par `capturer.cjs` (`window.planche.vue`).
 */
import { AnimationMixer, WebGLRenderer } from 'three';
import { loadContent } from '../../../src/donnees/charger';
import { ALL_DATA_FILES } from '../../../src/donnees/fichiers-outils';
import { createCharacterPreview } from '../../../src/rendu/personnages/apercu';
import { loadCharacterLibrary } from '../../../src/rendu/personnages/chargement';
import { heldToolFor, loadHeldTools } from '../../../src/rendu/personnages/outils-en-main';

const DEG = Math.PI / 180;
const canvas = document.getElementById('scene');
const content = loadContent(ALL_DATA_FILES);
const library = await loadCharacterLibrary(content.catalogue, content.morphologies);
// Outil en main pendant un geste, comme en jeu mains vides (objet montré d'office, `held.fallback`).
const tools = await loadHeldTools();
let tool = null;
let renderer = null;
const preview = await createCharacterPreview(canvas, content, library, {
  style: 'encre',
  renderer: (c) => {
    renderer = new WebGLRenderer({ canvas: c, antialias: false, preserveDrawingBuffer: true });
    renderer.info.autoReset = false;
    return renderer;
  },
});
const nuancier = await (await fetch('../nuancier.json')).json();
// Un nom peut servir dans plusieurs familles (« noisette »: peau, tissu, iris): on garde toutes ses teintes.
const named = {};
for (const family of Object.values(nuancier))
  for (const [name, hex] of family) (named[name] ??= []).push(hex.toLowerCase());

/** Pièce de vue: [emplacement, id, [noms du nuancier par zone]] vers la pièce d'un `Look`. */
function piece([slot, id, colors = []]) {
  const def = content.catalogue.pieces.find((p) => p.id === id);
  if (def === undefined) throw new Error(`pièce inconnue: ${id}`);
  const indices = colors.map((name, zone) => {
    const colors = def.zones[zone]?.colors ?? [];
    const index = colors.findIndex((hex) => (named[name] ?? [name]).includes(hex));
    if (index < 0) throw new Error(`${id}: couleur ${name} hors de la zone ${zone}`);
    return index;
  });
  return { slot, id, colors: indices };
}

let pose = null;
preview.scene.onBeforeRender = () => {
  if (pose === null) return;
  pose.apply();
  preview.scene.updateMatrixWorld(true);
};

function rootOf() {
  let found = null;
  preview.scene.traverse((o) => {
    if (found === null && o.isSkinnedMesh) found = o;
  });
  let o = found;
  while (o?.parent?.parent?.parent && o.parent.parent.parent !== preview.scene) o = o.parent;
  return o;
}

/**
 * Plongée de la caméra (degrés): l'aperçu regarde presque de face (14 degrés); `plongee` la monte vers
 * celle du jeu (35 degrés de près, davantage de loin), même distance et même lacet. Sans `plongee`, la
 * caméra d'origine.
 */
const origin = preview.stage.camera.position.clone();
const originToward = preview.stage.inkFrame?.toCamera ?? null;
function plonger(deg) {
  const camera = preview.stage.camera;
  const frame = preview.stage.inkFrame;
  if (deg === undefined) {
    camera.position.copy(origin);
    if (frame !== undefined && originToward !== null) frame.toCamera = originToward;
  } else {
    const flat = Math.hypot(origin.x, origin.z);
    const dist = Math.hypot(flat, origin.y - 0.95);
    const p = deg * DEG;
    const k = (Math.cos(p) * dist) / flat;
    camera.position.set(origin.x * k, 0.95 + Math.sin(p) * dist, origin.z * k);
    if (frame !== undefined)
      frame.toCamera = { x: (origin.x * k) / dist, y: Math.sin(p), z: (origin.z * k) / dist };
  }
  camera.lookAt(0, 0.95, 0);
  camera.updateMatrixWorld();
}

/**
 * Gros plan: la caméra de l'aperçu (orthographique) ne montre que `hauteur` mètres autour de la
 * hauteur `centre`. Le trait garde son épaisseur à l'écran: on voit la pièce comme à la loupe.
 */
function cadrer({ centre, hauteur }, aspect) {
  const camera = preview.stage.camera;
  const pitch = Math.atan2(
    camera.position.y - 0.95,
    Math.hypot(camera.position.x, camera.position.z),
  );
  const mid = (centre - 0.95) * Math.cos(pitch);
  camera.left = (-hauteur / 2) * aspect;
  camera.right = (hauteur / 2) * aspect;
  camera.top = mid + hauteur / 2;
  camera.bottom = mid - hauteur / 2;
  camera.updateProjectionMatrix();
}

/**
 * Une vue: `look` (`shape`, `skin`, `pieces`), `lacet` en degrés (0 de face, 180 de dos), `plongee`,
 * `clip` et `instant` (fraction du clip), `couche` (sur le dos), `largeur` et `hauteur` en points,
 * `cadre` (`centre` et `hauteur` en mètres) pour un gros plan.
 */
async function vue(v) {
  canvas.width = v.largeur;
  canvas.height = v.hauteur;
  canvas.style.width = `${v.largeur}px`;
  canvas.style.height = `${v.hauteur}px`;
  preview.resize(v.largeur, v.hauteur);
  plonger(v.plongee);
  if (v.cadre !== undefined) cadrer(v.cadre, v.largeur / v.hauteur);
  const look = { shape: v.look.shape, skin: v.look.skin ?? 2, pieces: v.look.pieces.map(piece) };
  pose = null;
  preview.setLook(look, false);
  const root = rootOf();
  const group = root.parent;
  group.rotation.set(0, 0, 0);
  group.position.set(0, 0, 0);
  if (v.clip !== undefined && v.clip !== 'idle') {
    const clip = library.clipsFor(look.shape).get(v.clip);
    if (clip === undefined) throw new Error(`clip absent: ${v.clip}`);
    // Le repos de l'aperçu s'arrête: son mélangeur réécrit chaque image ce qui respire (bassin, buste,
    // bras), alors que le nôtre, figé sur un instant, n'écrit qu'une valeur qui change (PropertyMixer).
    preview.built?.mixer.stopAllAction();
    const mixer = new AnimationMixer(root);
    mixer.clipAction(clip).play();
    const time = (v.instant ?? 0) * clip.duration;
    pose = { apply: () => mixer.setTime(time) };
  }
  tool?.removeFromParent();
  tool = null;
  const held = v.outil === false ? null : heldToolFor(content.items, v.clip ?? null, null);
  if (held !== null) {
    let body = null;
    // Le corps dessiné (le gabarit du GLB reste caché sous le squelette, avec son matériau d'origine).
    root.traverse((o) => {
      if (body === null && o.isSkinnedMesh && o.visible) body = o;
    });
    tool = tools.attach(root, held, body.material);
  }
  if (v.couche) {
    group.rotation.set(-90 * DEG, 0, 0);
    group.position.set(0, 0.18, 0.85);
  }
  preview.face((v.lacet ?? 0) * DEG);
  // Assez d'images pour que chaque programme nouveau (outil en main compris) entre en scène (`StageSort`).
  for (let i = 0; i < 12; i += 1) preview.frame(0.5);
  // L'encre saute des images en rendu logiciel: on redessine jusqu'à un vrai dessin de la pose finale.
  for (let i = 0; i < 40; i += 1) {
    renderer.info.reset();
    preview.frame(0.001);
    if (renderer.info.render.calls > 0) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  if (v.sonde !== undefined) {
    // Contrôle: positions des os nommés dans le monde (m), au lieu de l'image.
    const out = {};
    for (const name of v.sonde) {
      const bone = root.getObjectByName(name);
      if (bone !== undefined) out[name] = bone.getWorldPosition(bone.position.clone()).toArray();
    }
    return out;
  }
  return canvas.toDataURL('image/png');
}

window.planche = { vue, pret: true };
