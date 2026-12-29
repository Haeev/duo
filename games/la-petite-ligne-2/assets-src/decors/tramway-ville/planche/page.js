/**
 * Page de la planche: le vrai moteur du jeu, le vrai arrêt « Gare » d'Hautefonte (voie noyée à
 * x = 206, quai de 12 cm dont le bord est à 2 m de l'axe), la rame et ses ouvrages posés par la page.
 * Rien n'est écrit. `window.planche.voir(vue)` rend une vue et la donne en PNG.
 */
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadContent } from '../../../../src/donnees/charger';
import { DATA_FILES } from '../../../../src/donnees/fichiers';
import { createRenderer } from '../../../../src/rendu/index';
import { DecorModels } from '../../../../src/rendu/lieu/decors';
import { DECOR_MANIFEST } from '../../../../src/rendu/lieu/decors-manifeste';
import { DEFAULT_GRAPHICS_OPTIONS } from '../../../../src/rendu/options';
import { createPlaceState, createWorld } from '../../../../src/simulation/noyau/monde';

const PLACE = 'hautefonte';
const VOIE = 206;
const ARRET = 88;
const LONGUEUR = 6.6;
const COURSE = 0.8;
const SORTIE = 0.7;

const loader = new GLTFLoader();
const models = new DecorModels(DECOR_MANIFEST, async (file) => {
  const gltf = await loader.loadAsync(`/assets/commun/decors/${file}`);
  // GLTFLoader renomme les homonymes d'un même fichier (`portes-gauche_1`): on leur rend leur nom.
  gltf.scene.traverse((o) => {
    if (typeof o.userData.name === 'string') o.name = o.userData.name;
  });
  return gltf;
});

/** Pose les parties mobiles d'une copie comme le jeu les pose (`ouvert` de 0 à 1); ligne B: sans numéro. */
function mettre(object, { ouvert = 0, archet = 1.27, ligne = 'a' }) {
  for (const cote of ['gauche', 'droite']) {
    const portes = object.getObjectByName(`portes-${cote}`);
    if (portes) portes.position.z = -COURSE * ouvert;
    const marche = object.getObjectByName(`marchepied-${cote}`);
    if (marche) marche.position.x = (cote === 'gauche' ? 1 : -1) * SORTIE * ouvert;
  }
  const pantographe = object.getObjectByName('pantographe');
  for (const lettre of ['a', 'b']) {
    const signe = object.getObjectByName(`girouette-${lettre}`);
    if (signe) signe.visible = lettre === ligne;
  }
  const numero = object.getObjectByName('numero-7');
  if (numero) numero.visible = ligne === 'a';
  if (pantographe) pantographe.scale.y = archet;
}

/** La source des modèles du moteur, qui retient les copies de la rame pour les poser. */
const rame = [];
const source = {
  instantiate(model, key, state) {
    const object = models.instantiate(model, key, state ?? null);
    if (object !== null && model.startsWith('tram-city-')) {
      rame.push(object);
      mettre(object, etat);
    }
    return object;
  },
  geometryOf: (model) => models.geometryOf(model),
};
let etat = { ouvert: 0, archet: 1.27, ligne: 'a' };

function volume(id, model, x, y, w, h, height, plus = {}) {
  return {
    id,
    model,
    x,
    y,
    w,
    h,
    rotation: 0,
    base: 0,
    height,
    shape: 'box',
    occludes: false,
    aimable: false,
    ...plus,
  };
}
const volumes = [
  volume('t-motrice', 'tram-city-motor', VOIE, ARRET, 2.4, LONGUEUR, 3.05),
  volume('t-remorque', 'tram-city-trailer', VOIE, ARRET - LONGUEUR, 2.4, LONGUEUR, 3.05),
  // Silhouettes de 1,75 m: une au bord du quai devant la portière avant, une sur la chaussée.
  volume('t-homme-quai', null, VOIE + 2.45, ARRET + 1.9, 0.42, 0.26, 1.75, {
    base: 0,
    color: '#8C4A3A',
  }),
  volume('t-homme-rue', null, VOIE - 2.2, ARRET + 0.4, 0.26, 0.42, 1.75, { color: '#3E5C7A' }),
  volume('t-tete-o', 'tram-portal', VOIE - 4, 77.3, 4, 0.6, 4.6),
  volume('t-tete-e', 'tram-portal', VOIE, 77.3, 4, 0.6, 4.6),
  volume('t-depot', 'tram-depot-door', 212, 106.75, 7.2, 0.2, 4.5, { rotation: 3 }),
];

// Hautefonte telle que `planche.mjs` vient de l'assembler depuis sa source (rien n'est écrit).
const content = loadContent({ ...DATA_FILES, ...window.hautefonte });
// Les rames du jeu passent sur la même voie: celle de la page est seule.
if (content.time.trams !== undefined) delete content.time.trams[PLACE];
// `?nu`: sans les immeubles ni le mobilier, pour tourner autour de la rame sans rien devant.
if (new URLSearchParams(window.location.search).has('nu')) {
  const { map } = content.places[PLACE];
  for (const id of Object.keys(map.buildings)) delete map.buildings[id];
  map.objects.length = 0;
}
const world = createWorld(content, 7, [
  { id: 'a', name: 'Joueur 1' },
  { id: 'b', name: 'Joueur 2' },
]);
world.places[PLACE] = createPlaceState(content, content.places[PLACE]);
world.common.place = PLACE;
const poser = (i, x, y) => Object.assign(world.players[i].body, { x, y });
poser(0, VOIE + 3.2, ARRET - 1.5);
poser(1, VOIE + 3.0, ARRET + 3.4);
world.minutes = 720;

await models.ready;
const renderer = createRenderer({
  canvas: document.getElementById('scene'),
  view: {
    content,
    role: 'host',
    world: () => world,
    frame: () => world,
    aim: () => null,
    localIndex: () => 0,
    send: () => undefined,
    onEvent: () => () => undefined,
  },
  playerColors: ['#d9654f', '#4f8fd9'],
  graphics: { ...DEFAULT_GRAPHICS_OPTIONS, preset: 'high' },
  models: source,
  allFaces: true,
  extras: (place) => (place === PLACE ? volumes : []),
});

window.planche = {
  /** `cible` (x, y), `lacet` et `plongee` en degrés, `largeur` et `hauteur` visée en mètres. */
  async voir({
    cible,
    lacet,
    plongee,
    largeur,
    hauteur = 1.2,
    minutes = 720,
    ouvert = 0,
    archet = 1.27,
    ligne = 'a',
    images = 16,
  }) {
    etat = { ouvert, archet, ligne };
    world.minutes = minutes;
    for (const object of rame) mettre(object, etat);
    renderer.setViewOverride({
      x: cible[0],
      y: cible[1],
      yaw: (lacet * Math.PI) / 180,
      pitch: (plongee * Math.PI) / 180,
      width: largeur,
      focusHeight: hauteur,
      reach: Math.max(14, largeur),
      clipBefore: 14,
    });
    for (let i = 0; i < images; i++) {
      renderer.frame(1 / 30);
      if (i % 8 === 7) await new Promise((r) => setTimeout(r, 0));
    }
    renderer.frame(1 / 30);
    return document.getElementById('scene').toDataURL('image/png');
  },
};
