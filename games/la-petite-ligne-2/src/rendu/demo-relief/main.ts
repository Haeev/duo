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
import { createRenderer, gameDecorModels, type RenderStats } from '../index';
import { DEFAULT_GRAPHICS_OPTIONS } from '../options';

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
/** Images posées avant la photo: fondus, tuiles et ambiance arrivés à leur terme. */
const SETTLE = { frames: 90, dt: 1 / 20 } as const;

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

await gameDecorModels().ready;
const renderer = createRenderer({
  canvas,
  view,
  playerColors: ['#d9654f', '#4f8fd9'],
  graphics: { ...DEFAULT_GRAPHICS_OPTIONS, preset: 'auto' },
});
if (renderer === null) throw new Error('WebGL2 indisponible');

// Comme en jeu: le lieu attend le lot de ses étages, rien n'est dessiné avant.
do {
  renderer.frame(SETTLE.dt);
  await new Promise((resolve) => setTimeout(resolve, 50));
} while (renderer.stats().tiles === null);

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
    for (let i = 0; i < SETTLE.frames; i++) renderer.frame(SETTLE.dt);
    // Lue dans la même tâche que le dessin: après, le tampon est vidé.
    const png = canvas.toDataURL('image/png');
    return { png, stats: renderer.stats() };
  },
};
