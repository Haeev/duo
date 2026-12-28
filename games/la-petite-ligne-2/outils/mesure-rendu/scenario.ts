/**
 * Scénarios de durée du banc: le vrai moteur sur un petit canevas (le rendu logiciel pèse alors peu
 * à côté du travail du processeur), un monde fabriqué par l'Atelier, et la durée de chaque image.
 */
import { buildWorld, DEFAULT_MOMENT } from '../../src/atelier/monde';
import { loadContent } from '../../src/donnees/charger';
import { DATA_FILES } from '../../src/donnees/fichiers';
import type { WorldState } from '../../src/etat/monde';
import { createRenderer, gameDecorModels, type GameRenderer } from '../../src/rendu/index';
import { defaultPlayerLook } from '../../src/rendu/personnages/apparence';
import type { GameView } from '../../src/session';
import { createPlaceState } from '../../src/simulation/noyau/monde';

export interface Blocage {
  /** Plus longue image (ms) sur la fenêtre mesurée, et plus long temps de construction des tuiles. */
  readonly image: number;
  readonly tuiles: number;
  /** Plus longue image pendant l'attente (trajet, pièce): la préparation ne doit pas s'y voir. */
  readonly attente: number;
  /** La même, sans les images au noir. */
  readonly attenteVue: number;
  readonly tuilesAttente: number;
  /** Les images les plus longues: leur rang, leur durée, les programmes compilés pendant elles. */
  readonly pires: readonly Lente[];
  readonly piresAttente: readonly Lente[];
}

interface Lente {
  readonly rang: number;
  readonly ms: number;
  readonly programmes: number;
  /** Exposition de cette image (0: au noir, on ne la voit pas). */
  readonly lumiere: number;
}

export interface Fuite {
  readonly tour: number;
  readonly geometries: number;
  readonly textures: number;
}

export interface Scenarios {
  arrivee(): Promise<Blocage>;
  sortie(): Promise<Blocage>;
  fuites(tours: number): Promise<readonly Fuite[]>;
}

declare global {
  interface Window {
    scenarios?: Scenarios;
  }
}

/** Trente images par seconde: le plancher du jeu, et un pas de simulation par image. */
const DT = 1 / 30;
/** Pas de la prochaine image: la durée de la précédente si elle a été plus longue, comme en jeu. */
let pas = DT;
const content = loadContent(DATA_FILES);
let world: WorldState | null = null;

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

function monde(lieu: string, x: number, y: number): WorldState {
  const looks = ([0, 1] as const).map((index) =>
    defaultPlayerLook(index, null, content.settings.start.shapes, '#d9654f', content.catalogue),
  );
  const [a, b] = looks;
  if (a === undefined || b === undefined) throw new Error('apparences absentes');
  const debout = { pose: 'debout', x, y, facing: 0 } as const;
  return buildWorld(content, {
    place: lieu,
    moment: { ...DEFAULT_MOMENT, minutes: 600 },
    witnesses: [debout, { ...debout, x: x + 0.8 }],
    looks: [a, b],
    villagers: false,
  }).world;
}

function moteur(): GameRenderer {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'width:320px;height:180px;display:block';
  document.body.replaceChildren(canvas);
  const made = createRenderer({
    canvas,
    view,
    playerColors: ['#d9654f', '#4f8fd9'],
    style: 'encre',
    models: gameDecorModels(),
  });
  if (made === null) throw new Error('WebGL2 indisponible');
  return made;
}

const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Joue `images` images et rend la plus longue, et le plus long temps de construction des tuiles. */
async function jouer(
  r: GameRenderer,
  images: number,
  avant: () => void = () => undefined,
): Promise<{ image: number; vue: number; tuiles: number; pires: readonly Lente[] }> {
  const lentes: Lente[] = [];
  let programmes = r.stats().programs;
  let image = 0;
  let vue = 0;
  let tuiles = 0;
  for (let i = 0; i < images; i++) {
    avant();
    const debut = performance.now();
    r.frame(pas);
    const ms = performance.now() - debut;
    pas = Math.max(DT, ms / 1000);
    image = Math.max(image, ms);
    const stats = r.stats();
    if (stats.fade > 0) vue = Math.max(vue, ms);
    tuiles = Math.max(tuiles, stats.tiles?.buildMs ?? 0);
    lentes.push({
      rang: i,
      ms: Math.round(ms),
      programmes: stats.programs - programmes,
      lumiere: Math.round(stats.fade * 100) / 100,
    });
    programmes = stats.programs;
    await pause();
  }
  return { image, vue, tuiles, pires: lentes.sort((a, b) => b.ms - a.ms).slice(0, 6) };
}

window.scenarios = {
  async arrivee() {
    await gameDecorModels().ready;
    world = monde('aubrune', 204, 102.5);
    const w = world;
    w.common.phase = 'travel';
    w.common.travel = { to: 'aubrune', boarded: [true, true], loaded: [true, true], since: w.tick };
    const r = moteur();
    // Première image à part: elle charge le lieu (sol, relief), hors du constat.
    r.frame(DT);
    const attente = await jouer(r, content.settings.travel.minSeconds * 30, () => {
      w.tick += 1;
    });
    w.common.phase = 'day';
    w.common.travel = null;
    const apres = await jouer(r, 30);
    r.dispose();
    return {
      ...apres,
      attente: attente.image,
      attenteVue: attente.vue,
      tuilesAttente: attente.tuiles,
      piresAttente: attente.pires,
    };
  },
  async sortie() {
    await gameDecorModels().ready;
    const place = content.places.aubrune;
    const porte = place?.map.doors?.['porte-maison-maison-rdc'];
    const piece = place?.interiors.find((room) => room.id === 'maison-rdc');
    if (porte === undefined || piece === undefined) throw new Error('maison absente');
    world = monde('aubrune', piece.at.x + piece.width / 2, piece.at.y + piece.height / 2);
    const w = world;
    const r = moteur();
    r.frame(DT);
    const attente = await jouer(r, 150);
    w.players[0].body.x = porte.x + 1;
    w.players[0].body.y = porte.y;
    const apres = await jouer(r, 90);
    r.dispose();
    return {
      ...apres,
      attente: attente.image,
      attenteVue: attente.vue,
      tuilesAttente: attente.tuiles,
      piresAttente: attente.pires,
    };
  },
  async fuites(tours) {
    await gameDecorModels().ready;
    const place = content.places.aubrune;
    const autre = content.places['essai-gare'];
    const pieces = place?.interiors ?? [];
    if (place === undefined || autre === undefined) throw new Error('lieux absents');
    world = monde('aubrune', 204, 102.5);
    const w = world;
    w.places['essai-gare'] ??= createPlaceState(content, autre);
    const r = moteur();
    const out: Fuite[] = [];
    const poser = (x: number, y: number): void => {
      w.players[0].body.x = x;
      w.players[0].body.y = y;
    };
    for (let tour = 0; tour < tours; tour++) {
      w.common.place = 'aubrune';
      poser(204, 102.5);
      await jouer(r, 4);
      for (const piece of pieces.slice(tour % 4, (tour % 4) + 1)) {
        poser(piece.at.x + piece.width / 2, piece.at.y + piece.height / 2);
        await jouer(r, 4);
        poser(204, 116);
        await jouer(r, 4);
      }
      const { geometries, textures } = r.stats();
      out.push({ tour, geometries, textures });
      w.common.place = 'essai-gare';
      poser(10, 10);
      await jouer(r, 2);
    }
    r.dispose();
    return out;
  },
};
