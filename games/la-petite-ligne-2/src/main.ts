/**
 * Point d'entrée: connexion à la plateforme (ou au faux hôte) par le SDK, contenu, séance (hôte
 * ou invité), entrées, boucle à pas fixe. Le rendu 3D (L4), l'interface (L7) et le son (L9) se
 * branchent ici. L'écran du socle et ses repères d'essai ne servent plus que de repli sans WebGL2.
 */
import { connect } from '@duo/sdk';
import manifest from '../duo-game.json';
import type { GameAction } from './actions';
import { loadContent } from './donnees/charger';
import { createPlaceLoader } from './donnees/lieux-a-la-demande';
import {
  decorsOfPlace,
  lotPlaces,
  placeDecors,
  placeFiles,
  reservedResources,
} from './donnees/lots';
import { createShownTarget } from './entrees/cible-montree';
import { createPressJournal } from './entrees/journal-des-touches';
import { createControls } from './entrees/commandes';
import { showNetAlert } from './plateforme/alerte-reseau';
import { watchKeys } from './interface/clavier-perdu';
import { createInterface } from './interface/index';
import { createVeil } from './interface/voile';
import { createPictureTeller } from './plateforme/image-dite';
import { loadPlacePortraits, loadStartPortraits } from './interface/portrait';
import { characterColors, membersOf } from './rendu/couleurs-joueurs';
import { createRenderer, gameDecorModels } from './rendu/index';
import { createCharacterPreview } from './rendu/personnages/apercu';
import { createGameObjectViewer } from './rendu/objets/index';
import { createSession } from './session';
import { savedPlaces } from './sauvegarde/sauvegarde';
import { createGameAudio } from './audio/index';
import { createSurfaceLookup } from './audio/sol';
import { createLateStage } from './audio/musique/a-la-demande';
import { createGameMusic } from './audio/musique/index';
import { DEFAULT_UI_SETTINGS, memorySettings } from './interface/carnet/reglages-ui';
import { loadUiSettings, saveUiSettings } from './interface/carnet/memoire';
import { shakeSecondsFor, shakeWanted } from './interface/secousse';
import { requestCameraShake } from './rendu/camera';
import { plansOf } from './interface/carnet/plan';
import { graphicsStorageOn, machineStorage, motionReduced } from './plateforme/reglages-machine';
import {
  DEFAULT_GRAPHICS_OPTIONS,
  loadGraphicsOptions,
  saveGraphicsOptions,
} from './rendu/options';
import { SIM_HZ } from './simulation/noyau/constantes';
import { loadPlaceSystems, systemsWanted } from './simulation/noyau/systemes-de-lieu';
import { createSkittlesTable } from './simulation/quilles/table';

/** Attente du premier état chez l'invité avant de se déclarer prêt (ms), et pas de l'attente. */
const GUEST_WORLD_WAIT_MS = 5000;
const POLL_MS = 50;

const canvas = document.getElementById('scene');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('canvas #scene absent');

const duo = await connect<GameAction>({ manifest });
// Portraits dessinés: lot à part, chargé pendant la lecture des données et des modèles.
const portraitsLoaded = loadStartPortraits();
duo.reportLoading(0.2);
// Fiches de données: lot à part (`vite.config.ts`), embarqué, lu en entier avant le contenu.
const { DATA_FILES } = await import('./donnees/fichiers');
// Systèmes que déclarent les lieux du démarrage (ADR 0031); les autres arrivent avec leur lieu.
await loadPlaceSystems(systemsWanted(DATA_FILES, lotPlaces));
const content = loadContent(DATA_FILES, lotPlaces, reservedResources);
// Plans des lieux pour la carte du carnet; ceux des lieux à lots s'ajoutent à leur arrivée.
const plans = plansOf(DATA_FILES);
/** Les modèles du jeu: ceux des lieux à lots viennent avec eux, les autres avant la première image. */
const decorModels = (): ReturnType<typeof gameDecorModels> => gameDecorModels(placeDecors);
// Lieux à lots (ADR 0029): lus quand on y va, portraits et modèles compris, jamais au démarrage
// sans raison.
const places = createPlaceLoader({
  content,
  read: async (place) => {
    const [files] = await Promise.all([
      placeFiles(place),
      loadPlacePortraits(place),
      decorModels().need(decorsOfPlace(place)),
    ]);
    return files;
  },
  onLoaded: (_place, files) => {
    Object.assign(plans, plansOf(files));
  },
});
// Partie reprise (ou neuve) dans un lieu à lots: ils sont là avant la séance, donc avant l'image.
if (duo.role === 'host') {
  const saved = duo.saves.loaded;
  await places.load(saved === null ? [] : savedPlaces(saved));
  await places.load([content.settings.start.place]);
}
const session = createSession({ duo, content, places });
// Jeux incompatibles ou message refusé: dit au joueur, au-dessus de tout (ADR 0006).
const offNetAlert = session.onAlert((alert) => {
  showNetAlert(document.body, alert);
});
duo.reportLoading(0.9);

if (duo.role === 'guest') {
  const deadline = performance.now() + GUEST_WORLD_WAIT_MS;
  // Un lieu en cours de lecture se laisse finir: la partie ne s'ouvre pas sur une attente.
  while (!session.ready() && !session.blocked() && (places.busy() || performance.now() < deadline))
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
}
duo.reportLoading(1);
await duo.ready();
duo.input.attach(canvas);

const colors = characterColors(membersOf(session.view), duo.host, duo.guest);
/** Parcours de recette (`?sonde=1`): sonde installée, pas d'éditeur de personnage au départ. */
const probed = new URLSearchParams(location.search).get('sonde') === '1';
// Rendu 3D; sans WebGL2, repli sur le plan 2D du socle et ses repères d'essai.
// Décors chargés avant le premier lieu: sinon il garderait ses formes provisoires.
// Portraits attendus aussi: l'interface ne montre jamais de substitut à la place d'un dessin.
await Promise.all([decorModels().ready, portraitsLoaded]);
// Quilles: la partie vue de cette machine, partagée par le rendu et l'interface.
const skittles = createSkittlesTable(content, () => session.view.localIndex());
// Réglages gardés d'une partie à l'autre par Duo (volume, qualité graphique, aide...).
const storage = machineStorage(
  duo.storage,
  typeof localStorage === 'undefined' ? null : localStorage,
);
const graphicsMemory = graphicsStorageOn(storage);
const keptUi = loadUiSettings(storage, DEFAULT_UI_SETTINGS);
const reducedMedia =
  typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
// Lu au lancement: changé en jeu, il vaut tout de suite pour l'interface et la vibration, et pour
// le rendu 3D à la partie suivante.
const reducedMotion = motionReduced({
  duo: duo.ui.reducedMotion,
  system: reducedMedia?.matches === true,
  carnet: keptUi.reducedMotion,
});
const renderer = createRenderer({
  graphics: loadGraphicsOptions(graphicsMemory),
  reducedMotion,
  canvas,
  view: session.view,
  playerColors: colors,
  skittles,
});
if (renderer === null) duo.log.warn('WebGL2 indisponible: plan 2D de repli');
/** Plan 2D du socle et ses repères: un lot lu seulement sans WebGL2. */
const fallback =
  renderer !== null
    ? null
    : await Promise.all([
        import('./plateforme/ecran-socle'),
        import('./entrees/repere-essai'),
      ]).then(([base, markers]) => ({ ...base, ...markers }));
// Son et musique: nés des événements de l'hôte et de l'état, entendus chez les deux joueurs.
const sound = createGameAudio({
  storage,
  sessionNow: () => duo.net.sessionTimeMs(),
  audio: duo.audio,
  view: session.view,
  random: duo.random('son'),
  cameraYaw: () => renderer?.cameraYaw() ?? 0,
  surfaceAt: createSurfaceLookup(session.view, (x, y) => renderer?.surfaceAt(x, y) ?? null),
  warn: (message, data) => {
    duo.log.warn(message, data);
  },
});
const music = createGameMusic({
  storage,
  sessionNow: () => duo.net.sessionTimeMs(),
  paused: () => session.paused(),
  lit: () => renderer?.lit() ?? true,
  audio: duo.audio,
  view: session.view,
  random: duo.random('musique'),
  warn: (message, data) => {
    duo.log.warn(message, data);
  },
});
// Musique jouée à l'instrument, calée sur l'heure de session; son code vient après la première image.
const stageSound = createLateStage({
  audio: duo.audio,
  music,
  sessionNow: () => duo.net.sessionTimeMs(),
  warn: (message, data) => {
    duo.log.warn(message, data);
  },
});
// Réglages du carnet: volume par le son, qualité par le rendu. Tout lieu qui a son plan a sa carte
// (les lieux d'essai n'en ont pas: l'onglet Carte le dit).
// Vignettes 3D des objets dans les menus (sac, barre, boutique).
const objectViewer = createGameObjectViewer(content.items, { reducedMotion });
if (plans.aubrune === undefined) duo.log.warn('plan d’Aubrune illisible: onglet Carte vide');
const settings = memorySettings(
  {
    get: () => renderer?.graphics() ?? DEFAULT_GRAPHICS_OPTIONS,
    set: (options) => {
      renderer?.setGraphics(options);
      saveGraphicsOptions(graphicsMemory, options);
    },
  },
  // Réglages gardés d'une séance à l'autre (aide, barre, vibration...); le volume est celui du son.
  {
    ...keptUi,
    volume: Math.round(sound.settings().master * 100),
  },
  (next) => {
    sound.setSettings({ master: next.volume / 100 });
    saveUiSettings(storage, next);
  },
  () => ({
    motionImposed: duo.ui.reducedMotion || reducedMedia?.matches === true,
    durable: duo.storage.durable,
  }),
);
// Vibration d'écran des gros coups: réglable, coupée par le mouvement réduit (jeu, Duo, système).
const offShake = session.view.onEvent((event) => {
  const seconds = shakeSecondsFor(content, event, session.view.localIndex());
  const reduced = duo.ui.reducedMotion || reducedMedia?.matches === true;
  if (seconds > 0 && shakeWanted(settings.ui(), reduced)) requestCameraShake(seconds);
});
// Thème sombre de l'interface (validé par le client le 10 novembre): `?interface=ancien` rend
// l'habillage clair d'avant, pour comparer.
if (new URLSearchParams(location.search).get('interface') !== 'ancien')
  document.documentElement.dataset.lplStyle = 'encre';
// L'interface HTML se pose sur le canevas; le repli sans WebGL2 n'en a pas besoin (plan d'essai).
const ui =
  renderer === null
    ? null
    : createInterface({
        storage,
        root: document.body,
        view: session.view,
        send: (intent) => {
          session.view.send(intent);
        },
        cameraYaw: () => renderer.cameraYaw(),
        projectToScreen: (x, y, height) => renderer.projectToScreen(x, y, height),
        keyLabel: (code) => duo.input.keyLabel(code),
        reducedMotion: duo.ui.reducedMotion,
        playerColors: colors,
        characterPreview: (surface) => createCharacterPreview(surface, content),
        onBabble: (info) => {
          sound.onBabble(info);
        },
        onCue: (cue) => {
          sound.cue(cue);
        },
        notebook: {
          settings,
          sourcesExtras: { plans },
          // Bouton « Écouter » des airs du carnet: local à ce joueur, par la régie de musique.
          listen: {
            can: (id) => music.listenable(id),
            play: (id) => {
              music.listen(id);
            },
            stop: () => {
              music.stopListening();
            },
            current: () => music.listening(),
            waits: () => music.waits(),
          },
        },
        objectViewer,
        stage: { sound: stageSound, sessionNow: () => duo.net.sessionTimeMs() },
        editorAtStart: !probed,
        veiled: () => renderer.veiled(),
        skittles: { table: skittles, input: duo.input },
        deco: { render: renderer, keysOf: (action) => duo.input.keysOf(action) },
        keysOf: (action) => duo.input.keysOf(action),
        // Le menu du jeu n'existe que si Duo le permet (pont 1.2): sinon Échap reste sa pause.
        ...(duo.platform.available ? { gameMenu: duo.platform } : {}),
      });
// Échap appartient au jeu seulement face à un Duo qui le sait; sinon aucun gestionnaire n'est posé.
if (ui !== null && duo.platform.available)
  duo.input.onEscape(() => {
    ui.escape();
  });
// Reprise de partie: ce que la sauvegarde a donné à dire (partie neuve, invité remplacé).
if (session.notice !== null) ui?.notice(session.notice.message);
// Pause de la plateforme: on enregistre (l'hôte seul écrit; chez l'invité, refus silencieux).
duo.on('pause', () => {
  void session.saveNow();
});
// Sonde des parcours de recette, seulement sur demande de l'adresse (`?sonde=1`).
if (probed)
  void import('./plateforme/sonde-essai').then((m) => m.installTestProbe({ session, renderer }));
const controls = createControls({
  input: duo.input,
  journal: createPressJournal(duo.input, { passing: () => renderer?.passing() ?? false }),
  view: session.view,
  shownTarget: createShownTarget(session.view),
  camera: renderer,
  captured: () => ui?.capturing() ?? false,
  // Au noir, on ne marche ni n'agit à l'aveugle.
  veiled: () => renderer?.blind() ?? false,
  lit: () => renderer?.lit() ?? true,
  onLost: () => ui?.blink(),
});
// Un appui donné au noir ne survit ni à une pause, ni au départ du clavier (autre fenêtre, carnet).
duo.on('pause', controls.forget);
duo.on('resume', controls.forget);
watchKeys(window, controls.forget);
/** La vue telle que la dessine l'écran de repli: son `world()` rend l'état à afficher de l'image. */
const shown = {
  ...session.view,
  alpha: 0,
  world() {
    return session.view.frame(this.alpha);
  },
};
const veil = createVeil(document.body);
const picture = createPictureTeller((intent) => {
  session.view.send(intent);
});
duo.on('resume', picture.resync);
/** Lieu d'arrivée déjà déclaré chargé pour le voyage en cours. */
let loadedFor: string | null = null;

// Sinon le thème d'arrivée, demandé à la première image, ne serait pas encore décodé.
await Promise.all([music.readyToOpen(), sound.readyToOpen()]);
duo.loop.start({
  hz: SIM_HZ,
  step: () => {
    session.step(controls.step());
    picture.step(session.view.world(), renderer?.veiled() ?? false);
    // Dans le wagon, chaque machine construit le lieu d'arrivée puis le dit à l'hôte. Le rendu
    // le construit dès que `common.place` change; sans rendu, les données suffisent.
    const common = session.view.world()?.common;
    if (common?.phase !== 'travel') loadedFor = null;
    else if (common.travel !== null && loadedFor !== common.travel.to) {
      const to = common.travel.to;
      if (renderer === null || renderer.placeId() === to) {
        loadedFor = to;
        session.view.send({ type: 'place_loaded', place: to });
      }
    }
  },
  render: (frame) => {
    if (renderer !== null) {
      renderer.frame(frame.dt, frame.alpha);
      sound.frame(frame.dt);
      music.frame(frame.dt);
      stageSound.frame();
      // Après le rendu: la projection lit la caméra de l'image qui vient d'être dessinée.
      // En pause, les pas sont arrêtés: l'interface arrête ses horloges avec eux (un combat de
      // pêche ou une cuisson joués ici continueraient seuls, et l'hôte refuserait le résultat).
      veil.frame(renderer.veiled(), frame.dt, session.view, {
        rideFailed: renderer.rideFailed(),
        kept: controls.kept(),
      });
      ui?.frame(session.paused() ? 0 : frame.dt);
      return;
    }
    // L'image lit l'état à afficher (interpolé et prédit chez l'invité), pas l'état logique.
    shown.alpha = frame.alpha;
    fallback?.drawBaseScreen(canvas, shown, colors);
    fallback?.drawTestMarkers(canvas, shown, colors);
  },
});

duo.on('stop', () => {
  offNetAlert();
  offShake();
  ui?.dispose();
  stageSound.dispose();
  music.dispose();
  sound.dispose();
  objectViewer.dispose();
  renderer?.dispose();
  session.dispose();
  duo.dispose();
});
