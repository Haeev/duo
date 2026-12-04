// Mode déco refait (chantier 4.1): règles de pose des familles (`donnees-src/pose/familles.json`)
// dites en clair, gestes à deux (saisir, poser, ranger, sortir, annuler, verrou, départ d'un
// joueur), et le modèle pur de l'interface (rayon de la souris, cadrage, textes des refus).
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import {
  catchUpHand,
  frameRooms,
  groundPoint,
  pickAlong,
  rayHitsBox,
  refusalBubble,
  screenAxis,
  stockInTab,
  stockTabOf,
  stockTabs,
} from '../src/interface/deco/modele';
import { thumbUrl } from '../src/interface/pictos';
import { DECO_UI } from '../src/interface/deco/reglages';
import { DECO_TEXTS } from '../src/interface/deco/textes';
import { buildGrid, flatBuffer, pushMark } from '../src/rendu/deco/geometrie';
import { PoseEffects } from '../src/rendu/deco/pose-fx';
import { DECO_VIEW, PLACE_FX } from '../src/rendu/deco/reglages';
import { familyOf } from '../src/simulation/logement/familles';
import {
  placementVerdict,
  type Candidate,
  type PlacementVerdict,
} from '../src/simulation/logement/pose';
import { IntentSchema } from '../src/simulation/noyau/entrees';
import { interruptForPause, type Sim } from '../src/simulation/noyau/pas';
import { newSim } from './aides';
import { act, contentWith, wait } from './aides-l3';

const PLACE = 'essai-gare';
const HOUSE = 'maison-essai';

function at(sim: Sim, player: PlayerIndex, x: number, y: number): void {
  sim.world.players[player].body = { x, y, facing: 0, speed: 0 };
}

function housing(sim: Sim) {
  const state = sim.world.places[PLACE]?.housing?.[HOUSE];
  if (state === undefined) throw new Error('logement absent');
  return state;
}

function placed(sim: Sim) {
  return sim.world.places[PLACE]?.placed ?? [];
}

/** Les deux pièces de la maison d'essai restaurées, les deux joueurs dans la salle. */
function restoredSim(content?: Content): Sim {
  const sim = newSim(content);
  wait(sim, 1 / 30);
  for (const room of Object.values(housing(sim).rooms)) room.state = 'restored';
  at(sim, 0, 29.5, 11);
  at(sim, 1, 30.5, 11);
  return sim;
}

function verdictOf(sim: Sim, candidate: Candidate): PlacementVerdict | null {
  const place = sim.content.places[PLACE];
  const state = sim.world.places[PLACE];
  const def = place?.housings[HOUSE];
  if (place === undefined || state === undefined || def === undefined) throw new Error('lieu');
  return placementVerdict({
    content: sim.content,
    place,
    state,
    world: sim.world,
    housing: def,
    candidate,
    exclude: new Set(),
  });
}

function codeOf(sim: Sim, type: string, x: number, y: number, rotation: 0 | 1 | 2 | 3 = 0) {
  return verdictOf(sim, { type, x, y, rotation })?.code ?? null;
}

function put(sim: Sim, type: string, x: number, y: number, rotation: 0 | 1 | 2 | 3 = 0): string {
  const state = sim.world.places[PLACE];
  if (state === undefined) throw new Error('lieu');
  const id = `pose-${String(state.nextPlacedId++)}`;
  state.placed.push({ id, type, x, y, rotation });
  state.objects[id] = {};
  return id;
}

function refusals(events: Sim['events']): string[] {
  return events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []));
}

describe('règles de pose des familles', () => {
  it('dos au mur, un côté au mur, contre un mur ou un meuble, accroché au mur', () => {
    const sim = restoredSim();
    // Armoire (famille « armoire »): dos au mur nord, oui; au milieu de la salle, non.
    expect(familyOf(sim.content.props.armoire ?? fail())).toBe('armoire');
    expect(codeOf(sim, 'armoire', 28.5, 5.5, 0)).toBeNull();
    expect(codeOf(sim, 'armoire', 29.5, 9.5, 0)).toBe('no-back-wall');
    // Contre le mur nord mais tournée façade au mur: son dos ne touche rien.
    expect(codeOf(sim, 'armoire', 28.5, 5.5, 2)).toBe('no-back-wall');
    // Chevet (famille « chevet »): un côté au mur; au milieu, non.
    expect(codeOf(sim, 'table-de-chevet-miel', 29.5, 9.5)).toBe('no-side-wall');
    // Seau (famille « appoint »): contre un mur ou un meuble plein, pas au milieu du passage.
    expect(codeOf(sim, 'seau', 29.5, 9.5)).toBe('no-against');
    put(sim, 'table-essai', 29, 9.5);
    expect(codeOf(sim, 'seau', 30.5, 9.5)).toBeNull();
    // Cadre (couche murale): dos au mur seulement.
    expect(codeOf(sim, 'cadre-essai', 29.5, 11.5)).toBe('no-wall');
  });

  it('près d’un lit, un seul poêle par pièce, la place prise dit qui la prend', () => {
    const sim = restoredSim();
    const bed = put(sim, 'lit-double-essai', 28, 6, 0);
    // Chevet contre le mur nord: à côté du lit, oui; à deux mètres, non.
    expect(codeOf(sim, 'table-de-chevet-miel', 29.5, 5.5)).toBeNull();
    expect(codeOf(sim, 'table-de-chevet-miel', 31.5, 5.5)).toBe('not-near');
    // Un poêle (famille « chauffage », un au plus par pièce): le second est refusé, le premier gêne.
    const stove = put(sim, 'poele', 30.5, 9.5);
    const second = verdictOf(sim, { type: 'poele', x: 28.5, y: 10.5, rotation: 0 });
    expect(second?.code).toBe('too-many');
    expect(second?.blocker?.id).toBe(stove);
    // Dans la chambre, il a sa place.
    expect(codeOf(sim, 'poele', 35.5, 9.5)).toBeNull();
    // Chevauchement: le meuble traversé est nommé.
    const over = verdictOf(sim, { type: 'chaise-essai', x: 28.5, y: 6.5, rotation: 0 });
    expect(over?.code).toBe('overlap');
    expect(over?.blocker?.id).toBe(bed);
  });

  it('pas dans cette pièce: la fonction que la famille demande (« rooms »)', () => {
    // La salle ne permet plus que de dormir: l'établi (plan de travail: cuisine ou atelier) n'y va pas.
    const content = contentWith((files) => {
      const def = files['lieux/essai-gare/logements/maison-essai.json'] as {
        rooms: { id: string; unlocks: string[] }[];
      };
      const salle = def.rooms.find((r) => r.id === 'salle');
      if (salle !== undefined) salle.unlocks = ['sleep'];
    });
    const sim = restoredSim(content);
    expect(codeOf(sim, 'etabli', 29, 5.5, 0)).toBe('wrong-room');
    expect(codeOf(sim, 'etabli', 35, 5.5, 0)).toBeNull();
    // Le texte du refus dit où il irait.
    const def = sim.content.places[PLACE]?.housings[HOUSE];
    if (def === undefined) throw new Error('logement');
    const text = refusalBubble(sim.content, def, 'etabli', { code: 'wrong-room', blocker: null });
    expect(text).toEqual({ title: 'Pas dans cette pièce', advice: 'Il va dans : Chambre.' });
  });
});

describe('gestes du mode déco à deux', () => {
  it('sortir, tourner, poser, saisir, annuler, ranger: rien ne se perd', () => {
    const sim = restoredSim();
    act(sim, 0, { type: 'deco_mode', housing: HOUSE, on: true });
    const stock = housing(sim).stock['chaise-essai'] ?? 0;
    act(sim, 0, {
      type: 'deco_take',
      housing: HOUSE,
      prop: 'chaise-essai',
      x: 29.6,
      y: 9.4,
      rotation: 0,
    });
    expect(housing(sim).stock['chaise-essai']).toBe(stock - 1);
    act(sim, 0, { type: 'deco_move', housing: HOUSE, x: 29.5, y: 9.5, rotation: 1 });
    act(sim, 0, { type: 'deco_drop', housing: HOUSE });
    const chair = placed(sim).find((p) => p.type === 'chaise-essai');
    expect(chair).toMatchObject({ x: 29.5, y: 9.5, rotation: 1 });
    const id = chair?.id ?? '';
    // Saisie puis annulation: il revient où il était.
    act(sim, 0, { type: 'deco_grab', housing: HOUSE, prop: id });
    act(sim, 0, { type: 'deco_move', housing: HOUSE, x: 28.5, y: 11.5, rotation: 2 });
    act(sim, 0, { type: 'deco_cancel', housing: HOUSE });
    expect(placed(sim).find((p) => p.id === id)).toMatchObject({ x: 29.5, y: 9.5, rotation: 1 });
    expect(housing(sim).held[0]).toBeNull();
    // Rangé (clic droit): il retourne dans l'inventaire de la maison.
    act(sim, 0, { type: 'deco_store', housing: HOUSE, prop: id });
    expect(placed(sim).some((p) => p.id === id)).toBe(false);
    expect(housing(sim).stock['chaise-essai']).toBe(stock);
    // Sorti puis rangé sans être posé: l'inventaire est intact.
    act(sim, 0, {
      type: 'deco_take',
      housing: HOUSE,
      prop: 'chaise-essai',
      x: 29.5,
      y: 9.5,
      rotation: 0,
    });
    act(sim, 0, { type: 'deco_store', housing: HOUSE, prop: null });
    expect(housing(sim).stock['chaise-essai']).toBe(stock);
  });

  it('pose refusée par une règle de famille: la raison revient, le meuble reste en main', () => {
    const sim = restoredSim();
    act(sim, 0, { type: 'deco_mode', housing: HOUSE, on: true });
    act(sim, 0, {
      type: 'deco_take',
      housing: HOUSE,
      prop: 'coffre-deco-essai',
      x: 29.5,
      y: 9.5,
      rotation: 0,
    });
    expect(refusals(act(sim, 0, { type: 'deco_drop', housing: HOUSE }))).toEqual([
      'deco-no-back-wall',
    ]);
    expect(housing(sim).held[0]?.type).toBe('coffre-deco-essai');
    act(sim, 0, { type: 'deco_move', housing: HOUSE, x: 30.5, y: 5.5, rotation: 0 });
    expect(refusals(act(sim, 0, { type: 'deco_drop', housing: HOUSE }))).toEqual([]);
    expect(placed(sim).find((p) => p.type === 'coffre-deco-essai')).toMatchObject({
      x: 30.5,
      y: 5.5,
    });
  });

  it('verrou: le meuble tenu par l’un est refusé à l’autre; au départ de celui qui le tient, il revient à sa place', () => {
    const sim = restoredSim();
    for (const p of [0, 1] as const) act(sim, p, { type: 'deco_mode', housing: HOUSE, on: true });
    const id = put(sim, 'table-essai', 29, 9.5);
    act(sim, 1, { type: 'deco_grab', housing: HOUSE, prop: id });
    act(sim, 1, { type: 'deco_move', housing: HOUSE, x: 30, y: 11.5, rotation: 1 });
    expect(refusals(act(sim, 0, { type: 'deco_grab', housing: HOUSE, prop: id }))).toEqual([
      'deco-held-by-other',
    ]);
    expect(refusals(act(sim, 0, { type: 'deco_store', housing: HOUSE, prop: id }))).toEqual([
      'deco-held-by-other',
    ]);
    // Liaison perdue ou départ (pause de la plateforme): la table reprend sa place, le verrou tombe.
    interruptForPause(sim);
    expect(housing(sim).held).toEqual([null, null]);
    expect(placed(sim).find((p) => p.id === id)).toMatchObject({ x: 29, y: 9.5, rotation: 0 });
    expect(housing(sim).decorating).toEqual([true, true]);
    expect(refusals(act(sim, 0, { type: 'deco_grab', housing: HOUSE, prop: id }))).toEqual([]);
    expect(housing(sim).held[0]?.prop).toBe(id);
    // Un meuble sorti de l'inventaire et tenu au départ retourne à l'inventaire.
    act(sim, 1, {
      type: 'deco_take',
      housing: HOUSE,
      prop: 'chaise-essai',
      x: 30,
      y: 7,
      rotation: 0,
    });
    const stock = housing(sim).stock['chaise-essai'] ?? 0;
    interruptForPause(sim);
    expect(housing(sim).stock['chaise-essai']).toBe(stock + 1);
  });

  it('les intentions acceptent les intérieurs posés au sud de la carte d’Aubrune (y vers 213)', () => {
    const move = { type: 'deco_move', housing: 'maison-du-garde', x: 21.5, y: 213.5, rotation: 1 };
    expect(v.safeParse(IntentSchema, move).success).toBe(true);
    const take = { ...move, type: 'deco_take', prop: 'chaise' };
    expect(v.safeParse(IntentSchema, take).success).toBe(true);
  });
});

describe('sièges tournés vers la table à la pose', () => {
  /** Sort une chaise, l'amène à (x, y) (avec la rotation voulue du joueur, ou aucune) et la pose. */
  function seat(sim: Sim, x: number, y: number, byHand: 0 | 1 | 2 | 3 | null): number | undefined {
    act(sim, 0, { type: 'deco_mode', housing: HOUSE, on: true });
    act(sim, 0, { type: 'deco_take', housing: HOUSE, prop: 'chaise-essai', x, y, rotation: 0 });
    // Un déplacement sans rotation n'est pas un choix du joueur.
    act(sim, 0, { type: 'deco_move', housing: HOUSE, x, y, rotation: byHand ?? 0 });
    act(sim, 0, { type: 'deco_drop', housing: HOUSE });
    return placed(sim).find((p) => p.type === 'chaise-essai')?.rotation;
  }

  it('la chaise se tourne seule vers la table qu’elle touche, de chaque côté', () => {
    // Table de 2 x 1 en (30, 7.5): une chaise au sud la regarde (nord), à l'ouest (est), à l'est (ouest).
    for (const [x, y, rotation] of [
      [30.5, 8.5, 2],
      [28.5, 7.5, 1],
      [31.5, 7.5, 3],
    ] as const) {
      const sim = restoredSim();
      put(sim, 'table-essai', 30, 7.5);
      expect(seat(sim, x, y, null)).toBe(rotation);
      expect(housing(sim).held[0]).toBeNull();
    }
  });

  it('sans table à côté, ou si le joueur l’a tournée lui-même, rien ne bouge', () => {
    const alone = restoredSim();
    expect(seat(alone, 30.5, 10.5, null)).toBe(0);
    // Le joueur tourne la chaise à l'est, dos à la table: son choix fait foi.
    const chosen = restoredSim();
    put(chosen, 'table-essai', 30, 7.5);
    expect(seat(chosen, 30.5, 8.5, 1)).toBe(1);
  });

  it('une chaise posée se tourne aussi quand on la déplace, et reste si elle regarde déjà la table', () => {
    const sim = restoredSim();
    put(sim, 'table-essai', 30, 7.5);
    const id = put(sim, 'chaise-essai', 30.5, 9.5, 0);
    act(sim, 0, { type: 'deco_mode', housing: HOUSE, on: true });
    act(sim, 0, { type: 'deco_grab', housing: HOUSE, prop: id });
    act(sim, 0, { type: 'deco_move', housing: HOUSE, x: 30.5, y: 8.5, rotation: 0 });
    act(sim, 0, { type: 'deco_drop', housing: HOUSE });
    expect(placed(sim).find((p) => p.id === id)?.rotation).toBe(2);
    // Déjà face à la table: déplacée d'un pas le long du plateau, elle ne tourne pas.
    act(sim, 0, { type: 'deco_grab', housing: HOUSE, prop: id });
    act(sim, 0, { type: 'deco_move', housing: HOUSE, x: 29.5, y: 8.5, rotation: 2 });
    act(sim, 0, { type: 'deco_drop', housing: HOUSE });
    expect(placed(sim).find((p) => p.id === id)?.rotation).toBe(2);
  });

  it('déterministe: deux simulations identiques posent la même chaise', () => {
    const run = (): unknown => {
      const sim = restoredSim();
      put(sim, 'table-essai', 30, 7.5);
      seat(sim, 28.5, 7.5, null);
      return placed(sim);
    };
    expect(run()).toEqual(run());
  });
});

describe('modèle de l’interface du mode déco', () => {
  it('le rayon de la souris pointe le meuble le plus proche de l’œil, puis le sol', () => {
    const ray = { x: 10.5, y: 5, z: 10, dx: 0, dy: 0.5, dz: -1 };
    const low = { id: 'tapis', box: { x0: 10, y0: 9, x1: 11, y1: 11 }, z0: 0, z1: 0.05 };
    const tall = { id: 'armoire', box: { x0: 10, y0: 8, x1: 11, y1: 9 }, z0: 0, z1: 2 };
    expect(rayHitsBox(ray, low)).not.toBeNull();
    expect(pickAlong(ray, [low, tall])).toBe('armoire');
    expect(pickAlong(ray, [])).toBeNull();
    expect(groundPoint(ray)).toEqual({ x: 10.5, y: 10 });
    expect(groundPoint({ ...ray, dz: 0.2 })).toBeNull();
  });

  it('saisie confirmée en retard: la main reprend la place de l’hôte et la suit, sans la lui renvoyer', () => {
    const grabbed = { prop: 'pose-1', type: 'chaise', x: 21.5, y: 213.5, rotation: 1 as const };
    const pushed = { ...grabbed, x: 21 };
    // Saisie partie, poussée d'une case: l'hôte n'a rien dit avant `pendingUntil`, la main tombe.
    let hand = catchUpHand(null, { local: pushed, following: false }, 2000, 1500, 0);
    expect(hand).toEqual({ local: null, following: false });
    // La confirmation arrive, encore d'avant la poussée: la main la montre et la suit.
    hand = catchUpHand(grabbed, hand, 2100, 0, 0);
    expect(hand).toEqual({ local: grabbed, following: true });
    hand = catchUpHand(pushed, hand, 2200, 0, 0);
    expect(hand).toEqual({ local: pushed, following: true });
    // Une main menée par le joueur ne recule pas devant un état de l'hôte en retard.
    const mine = { local: pushed, following: false };
    expect(catchUpHand(grabbed, mine, 2300, 0, 0)).toBe(mine);
    // Juste après avoir lâché, l'état d'avant ne remet rien en main.
    const empty = { local: null, following: false };
    expect(catchUpHand(grabbed, empty, 2300, 0, 2500)).toBe(empty);
  });

  it('la pièce tient dans la partie libre de l’écran, les flèches poussent droit à l’écran', () => {
    const pitch = (DECO_VIEW.pitchDeg * Math.PI) / 180;
    const framed = frameRooms(
      [{ x: 14, y: 210, w: 10, h: 7 }],
      { width: 1536, height: 864 },
      0,
      pitch,
      { margin: DECO_VIEW.margin, min: DECO_VIEW.minWidth, max: DECO_VIEW.maxWidth },
    );
    expect(framed.width).toBeGreaterThan(10);
    expect(framed.width).toBeLessThanOrEqual(DECO_VIEW.maxWidth);
    // Le panneau est à gauche: le point visé est à gauche du milieu de la pièce.
    expect(framed.x).toBeLessThan(19);
    expect(screenAxis(0, 1, 0)).toEqual({ x: 1, y: 0 });
    expect(screenAxis(0, 0, 1)).toEqual({ x: 0, y: -1 });
    expect(screenAxis(Math.PI / 2, 1, 0)).toEqual({ x: 0, y: 1 });
  });

  it('les refus se disent en clair, avec le meuble qui gêne', () => {
    const sim = restoredSim();
    const def = sim.content.places[PLACE]?.housings[HOUSE];
    if (def === undefined) throw new Error('logement');
    const id = put(sim, 'table-essai', 29, 9.5);
    const blocker = placed(sim).find((p) => p.id === id) ?? null;
    expect(refusalBubble(sim.content, def, 'chaise-essai', { code: 'overlap', blocker })).toEqual({
      title: 'Ça traverse « table de ferme »',
      advice: 'Pose ce meuble à côté.',
    });
    expect(
      refusalBubble(sim.content, def, 'armoire', { code: 'no-back-wall', blocker: null }),
    ).toEqual({
      title: 'Contre un mur seulement',
      advice: 'Colle « armoire » à un mur, la façade vers la pièce.',
    });
    expect(
      refusalBubble(sim.content, def, 'table-de-chevet-miel', { code: 'not-near', blocker: null })
        .title,
    ).toBe('À côté d’un lit');
  });

  it('contours et grille: trait plein posable, pointillé et croix refusé, grille dans son disque', () => {
    const ok = flatBuffer(400);
    pushMark(ok, { box: { x0: 0, y0: 0, x1: 1, y1: 1 }, rotation: 0, look: 'ok' });
    // Quatre bords pleins (deux triangles chacun) et la flèche de façade.
    expect(ok.count).toBe(4 * 6 + 3);
    const refused = flatBuffer(800);
    pushMark(refused, { box: { x0: 0, y0: 0, x1: 1, y1: 1 }, rotation: null, look: 'refused' });
    expect(refused.count).toBeGreaterThan(ok.count);
    const radius = DECO_VIEW.grid.radius;
    for (const band of buildGrid())
      for (let i = 0; i < band.count; i++) {
        const x = band.positions[i * 3] ?? 0;
        const z = band.positions[i * 3 + 2] ?? 0;
        expect(Math.hypot(x, z)).toBeLessThanOrEqual(radius + DECO_VIEW.grid.strongWidth);
      }
  });

  it('onglets par famille: seulement au-delà d’une dizaine de types, jamais un onglet vide', () => {
    const sim = restoredSim();
    const types = Object.values(sim.content.props)
      .filter((p) => p.placeable)
      .map((p) => p.id);
    expect(types.length).toBeGreaterThan(DECO_UI.tabs.minTypes);
    expect(stockTabs(sim.content, types.slice(0, DECO_UI.tabs.minTypes))).toEqual([]);
    const tabs = stockTabs(sim.content, types);
    expect(tabs[0]).toBe('all');
    expect(tabs).toContain('seats');
    expect(tabs.length).toBeGreaterThan(2);
    // Chaque onglet montre au moins un type, et chaque type est sous exactement un onglet.
    const stock = types.map((t): [string, number] => [t, 1]);
    const shown = tabs.slice(1).map((tab) => stockInTab(sim.content, stock, tab).map(([t]) => t));
    for (const list of shown) expect(list.length).toBeGreaterThan(0);
    expect(shown.flat().sort()).toEqual([...types].sort());
    expect(stockInTab(sim.content, stock, 'all')).toHaveLength(types.length);
    expect(stockTabOf(sim.content.props.chaise)).toBe('seats');
    expect(stockTabOf(sim.content.props['table-a-manger'])).toBe('tables');
    // Chaque onglet a son libellé en français.
    for (const tab of tabs) expect(DECO_TEXTS.tabs[tab]).toBeTruthy();
  });

  it('la vignette dessinée existe pour les meubles de la maison, sinon l’initiale reste', () => {
    expect(thumbUrl('chaise')).not.toBeNull();
    expect(thumbUrl('un-meuble-sans-dessin')).toBeNull();
  });
});

describe('effet de pose: rebond bref et poussière, coupés par l’option basse', () => {
  const spot = { x: 30, y: 8, halfW: 0.5, halfH: 0.5, dust: true };
  const floor = (): number => 0;

  it('rebond de 0,2 s au plus, poussière qui s’éteint, rien après', () => {
    expect(PLACE_FX.bounce.seconds).toBeLessThanOrEqual(0.2);
    const fx = new PoseEffects(false);
    fx.begin('pose-1');
    let peak = 0;
    let t = 0;
    for (; t < 1; t += 1 / 60) {
      fx.update(1 / 60, (id) => (id === 'pose-1' ? spot : null), 40, floor);
      peak = Math.max(peak, fx.bounceOf('pose-1'));
      if (t > PLACE_FX.bounce.seconds + 0.02) expect(fx.bounceOf('pose-1')).toBe(0);
    }
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(PLACE_FX.bounce.height + 1e-9);
    // Fini: plus de point, plus de signature qui relance la scène.
    expect(fx.points.visible).toBe(false);
    expect(fx.signature()).toBe(0);
    fx.dispose();
  });

  it('l’option basse des effets le coupe; un meuble jamais vu dans l’état est abandonné', () => {
    const off = new PoseEffects(false);
    off.setEnabled(false);
    off.begin('pose-1');
    off.update(1 / 60, () => spot, 40, floor);
    expect(off.bounceOf('pose-1')).toBe(0);
    expect(off.points.visible).toBe(false);
    off.dispose();
    const lost = new PoseEffects(false);
    lost.begin('pose-9');
    for (let t = 0; t < PLACE_FX.waitSeconds + 0.2; t += 1 / 30)
      lost.update(1 / 30, () => null, 40, floor);
    lost.update(1 / 30, () => spot, 40, floor);
    expect(lost.points.visible).toBe(false);
    lost.dispose();
  });

  it('un cadre au mur rebondit sans poussière', () => {
    const fx = new PoseEffects(false);
    fx.begin('pose-2');
    for (let i = 0; i < 3; i += 1) fx.update(0.03, () => ({ ...spot, dust: false }), 40, floor);
    expect(fx.bounceOf('pose-2')).toBeGreaterThan(0);
    expect(fx.points.visible).toBe(false);
    fx.dispose();
  });
});

function fail(): never {
  throw new Error('fiche absente');
}
