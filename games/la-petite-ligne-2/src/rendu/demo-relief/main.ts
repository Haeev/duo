/**
 * Page d'essai du relief en étages (ADR 0028): Combe-Veilleuse, zone Terminus et Grand-Rue, par le
 * vrai moteur (rendu encré), sans réseau ni simulation. Le lieu est fermé dans le jeu: ses fichiers,
 * fabriqués en mémoire depuis le plan, sont donnés à la page par `outils/planche-relief.ts`, qui la
 * pilote par `window.demoRelief`. Seule, la page dit comment la lancer.
 */
import { loadContent } from '../../donnees/charger';
import { ALL_DATA_FILES } from '../../donnees/fichiers-outils';
import type { WorldState } from '../../etat/monde';
import type { GameView } from '../../session';
import { createPlaceState, createWorld } from '../../simulation/noyau/monde';
import { markLookRevealed } from '../../simulation/regles/apparence';
import { createRenderer, gameDecorModels, type GameRenderer, type RenderStats } from '../index';
import { loadStoreys } from '../lieu/porte-etages';
import { DEFAULT_GRAPHICS_OPTIONS } from '../options';
import { assembledCharacters, loadCharacterLibrary } from '../personnages/index';

export interface ReliefShot {
  /** Point visé (m). */
  readonly x: number;
  readonly y: number;
  readonly yawDeg: number;
  readonly pitchDeg: number;
  /** Largeur de la vue (m). */
  readonly width: number;
  readonly minute: number;
  /** Caméra du jeu: les joueurs sont là où elle vise, ce qui les cache s'efface. */
  readonly game: boolean;
}

export interface ReliefDemoApi {
  ready: boolean;
  /** Pose la vue, laisse les fondus finir, et rend l'image (adresse PNG) avec son relevé. */
  shoot(shot: ReliefShot): { readonly png: string; readonly stats: RenderStats };
}

declare global {
  interface Window {
    demoRelief: ReliefDemoApi;
    /** Fichiers du lieu, par chemin de `donnees/`, posés avant le chargement de la page. */
    reliefFiles?: { readonly place: string; readonly files: Record<string, unknown> };
  }
}

const SEED = 7;
/**
 * Images posées avant la photo: fondus et ambiance arrivés à leur terme; puis, `most` au plus, jusqu'à
 * ce que les tuiles soient bâties et tous les programmes mis en route.
 */
const SETTLE = { frames: 90, most: 600, dt: 1 / 20 } as const;

const canvas = document.getElementById('scene');
const panel = document.getElementById('panneau');
if (!(canvas instanceof HTMLCanvasElement) || panel === null) throw new Error('page incomplète');
const given = window.reliefFiles;
if (given === undefined) {
  panel.textContent = 'Lancer: node outils/planche-relief.ts (voir src/rendu/README.md)';
  throw new Error('lieu absent');
}
panel.hidden = true;

const content = loadContent({ ...ALL_DATA_FILES, ...given.files });
const world: WorldState = createWorld(content, SEED, [
  { id: 'demo-a', name: 'Joueur 1' },
  { id: 'demo-b', name: 'Joueur 2' },
]);
const place = content.places[given.place];
if (place === undefined) throw new Error('lieu absent du contenu');
world.places[given.place] = createPlaceState(content, place);
world.common.place = given.place;
world.common.phase = 'day';
world.common.travel = null;
// Le lieu de départ attend une photo pour montrer les visages: sans cela, deux silhouettes noires.
for (const player of [0, 1] as const) markLookRevealed(world, player);

const view: GameView = {
  content,
  role: 'host',
  world: () => world,
  frame: () => world,
  aim: () => null,
  localIndex: () => 0,
  send: () => undefined,
  onEvent: () => () => undefined,
};

// Attendus ici, pas pendant la photo: le jeu montre des mannequins tant qu'ils chargent.
const [library] = await Promise.all([
  loadCharacterLibrary(content.catalogue, content.morphologies),
  gameDecorModels().ready,
  loadStoreys(),
]);
const renderer = createRenderer({
  canvas,
  view,
  playerColors: ['#d9654f', '#4f8fd9'],
  characters: assembledCharacters({ view, library: () => library }),
  graphics: { ...DEFAULT_GRAPHICS_OPTIONS, preset: 'auto' },
});
if (renderer === null) throw new Error('WebGL2 indisponible');

/** Une tuile en construction, ou une famille de maillages pas encore mise en route. */
function busy(engine: GameRenderer): boolean {
  const { warm, tiles } = engine.stats();
  return !warm || (tiles?.pending ?? 0) > 0;
}

window.demoRelief = {
  ready: true,
  shoot(shot) {
    world.minutes = shot.minute;
    const [first, second] = world.players;
    first.body = { x: shot.x, y: shot.y, facing: Math.PI / 2, speed: 0 };
    second.body = { x: shot.x + 1.2, y: shot.y, facing: Math.PI / 2, speed: 0 };
    if (shot.game) {
      renderer.setViewOverride(null);
      renderer.setCamera(shot.yawDeg, shot.width);
    } else
      renderer.setViewOverride({
        x: shot.x,
        y: shot.y,
        yaw: (shot.yawDeg * Math.PI) / 180,
        pitch: (shot.pitchDeg * Math.PI) / 180,
        width: shot.width,
        hidePlayers: [false, false],
      });
    for (let i = 0; i < SETTLE.frames || busy(renderer); i++) {
      if (i >= SETTLE.most) throw new Error('image pas stabilisée');
      renderer.frame(SETTLE.dt);
    }
    // Lue dans la même tâche que le dessin: après, le tampon est vidé.
    const png = canvas.toDataURL('image/png');
    return { png, stats: renderer.stats() };
  },
};
